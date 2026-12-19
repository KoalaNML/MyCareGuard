/*
 * MyCareGuard ESP32-C3 band firmware
 *
 * Combines:
 *   1) Apple Offline Finding (Find My) advertisement built from a 28-byte
 *      public key (Macless Haystack / OpenHaystack compatible), broadcast as a
 *      connectable BLE advertisement so the phone can also attach over GATT.
 *   2) A small GATT telemetry service (FFE0/FFE1, Nordic-UART-like UUIDs) that
 *      streams band telemetry as JSON and accepts BUZZ/STOP commands.
 *   3) Optional MPU-6050 (GY-521) over I2C for motion/fall/activity/battery
 *      telemetry. The sensor is probed once at boot; if it is missing the
 *      firmware keeps advertising and reports safe default telemetry (no boot
 *      block, no I2C spam loop).
 *
 * Wiring (as used by the project):
 *   MPU-6050 VCC -> 3V3, GND -> GND, SDA -> GPIO8, SCL -> GPIO9, AD0 -> GND
 *
 * GATT contract (matches MyCareGuardApp/src/constants.ts):
 *   Device name:  MyCareGuard-Band
 *   Service:      0000ffe0-0000-1000-8000-00805f9b34fb
 *   Char (N/R/W): 0000ffe1-0000-1000-8000-00805f9b34fb
 *   Notify JSON:  {"fall":0|1,"sos":0|1,"activity":"walking|resting|inactive","bat":85}
 *   Commands:     "BUZZ" / "STOP" (ASCII, write or write-without-response)
 */

#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include "driver/gpio.h"
#include "driver/i2c.h"
#include "esp_bt.h"
#include "esp_bt_defs.h"
#include "esp_bt_main.h"
#include "esp_gap_ble_api.h"
#include "esp_gatt_common_api.h"
#include "esp_gatts_api.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "nvs_flash.h"

#include "key.h"

#define TAG "mcg-band"

/* ----------------------------- BLE identity ----------------------------- */
#define DEVICE_NAME "MyCareGuard-Band"

/* Legacy advertising interval units are 0.625 ms: 0x00A0 = 100 ms. */
#define ADV_INTERVAL 0x00A0

/* Nordic-UART-like service/characteristic the app already speaks. */
static const uint16_t GATTS_APP_ID = 0;

/* --------------------------- MPU-6050 / I2C ----------------------------- */
#define I2C_PORT        I2C_NUM_0
#define I2C_SDA_GPIO    GPIO_NUM_8
#define I2C_SCL_GPIO    GPIO_NUM_9
#define I2C_FREQ_HZ     400000
#define MPU_ADDR        0x68
#define MPU_REG_WHO_AM_I   0x75
#define MPU_REG_PWR_MGMT_1 0x6B
#define MPU_REG_SMPLRT_DIV 0x19
#define MPU_REG_CONFIG     0x1A
#define MPU_REG_ACCEL_CFG  0x1C
#define MPU_REG_ACCEL_XOUT 0x3B

/* Fall heuristic (tunable). Values are in g. */
#define FALL_IMPACT_G       2.4f
#define FALL_STILL_G_MIN    0.5f
#define FALL_STILL_G_MAX    1.6f
#define FALL_STILL_MS       800
#define FALL_COOLDOWN_MS    5000
#define SAMPLE_PERIOD_MS    20
#define TELEMETRY_PERIOD_MS 1000
#define INACTIVE_AFTER_MS   30000

/* ----------------------------- shared state ----------------------------- */
static uint8_t adv_data[31] = {
    0x1e,       /* AD length: 30 bytes follow */
    0xff,       /* Manufacturer Specific Data */
    0x4c, 0x00, /* Apple company identifier (little-endian 0x004C) */
    0x12, 0x19, /* Offline Finding type 0x12, length 0x19 */
    0x00,       /* status / state */
    /* 22 advertisement-key bytes + 2 first-key bits + hint are filled below */
};

/* Scan response: complete local name only. Keep <= 31 bytes.
 * (Adv data is already the 31-byte Apple OF manufacturer payload.) */
static uint8_t scan_rsp_data[] = {
    0x02, 0x01, 0x06, /* flags: LE General Discoverable, BR/EDR not supported */
    0x11, 0x09,       /* length=17, type=complete local name */
    'M', 'y', 'C', 'a', 'r', 'e', 'G', 'u', 'a', 'r', 'd', '-', 'B', 'a', 'n', 'd'
};

static esp_bd_addr_t rnd_addr = {0xFF, 0xBB, 0xCC, 0xDD, 0xEE, 0xFF};

static esp_ble_adv_params_t adv_params = {
    .adv_int_min = ADV_INTERVAL,
    .adv_int_max = ADV_INTERVAL,
    .adv_type = ADV_TYPE_IND, /* connectable so the app can attach over GATT */
    .own_addr_type = BLE_ADDR_TYPE_RANDOM,
    .peer_addr = {0},
    .peer_addr_type = BLE_ADDR_TYPE_PUBLIC,
    .channel_map = ADV_CHNL_ALL,
    .adv_filter_policy = ADV_FILTER_ALLOW_SCAN_ANY_CON_ANY,
};

static uint16_t service_handle = 0;
static uint16_t char_handle = 0;
static esp_gatt_if_t gatts_if_for_profile = 0;
static uint16_t conn_id = 0;
static bool connected = false;
static bool notify_enabled = false;
static bool adv_configured = false;

static volatile bool mpu_ready = false;
static volatile bool fall_latched = false;
static volatile bool sos_latched = false;
static volatile bool buzzer_on = false;
static volatile float latest_g = 1.0f;
static volatile int64_t last_motion_ms = 0;
static volatile int64_t impact_ms = 0;

static const uint8_t char_uuid[2] = {0xE1, 0xFF};
static const uint8_t service_uuid[2] = {0xE0, 0xFF};
static const uint8_t char_decl_uuid[2] = {0x03, 0x28}; /* GATT characteristic declaration */
static const uint8_t cccd_uuid[2] = {0x02, 0x29};      /* CCCD */
static uint8_t char_value[96] = {0};
static uint8_t cccd_value[2] = {0x00, 0x00};


static esp_gatts_attr_db_t gatt_db[] = {
    /* Service declaration */
    [0] = {
        {ESP_GATT_AUTO_RSP},
        {
            ESP_UUID_LEN_16,
            (uint8_t *)(&(uint16_t){ESP_GATT_UUID_PRI_SERVICE}),
            ESP_GATT_PERM_READ,
            2,
            2,
            (uint8_t *)service_uuid,
        },
    },
    /* Characteristic declaration */
    [1] = {
        {ESP_GATT_AUTO_RSP},
        {
            ESP_UUID_LEN_16,
            (uint8_t *)char_decl_uuid,
            ESP_GATT_PERM_READ,
            1,
            1,
            (uint8_t[]){ESP_GATT_CHAR_PROP_BIT_READ | ESP_GATT_CHAR_PROP_BIT_WRITE |
                        ESP_GATT_CHAR_PROP_BIT_WRITE_NR | ESP_GATT_CHAR_PROP_BIT_NOTIFY},
        },
    },
    /* Characteristic value */
    [2] = {
        {ESP_GATT_AUTO_RSP},
        {
            ESP_UUID_LEN_16,
            (uint8_t *)char_uuid,
            ESP_GATT_PERM_READ | ESP_GATT_PERM_WRITE,
            sizeof(char_value),
            0,
            NULL,
        },
    },
    /* CCCD */
    [3] = {
        {ESP_GATT_AUTO_RSP},
        {
            ESP_UUID_LEN_16,
            (uint8_t *)cccd_uuid,
            ESP_GATT_PERM_READ | ESP_GATT_PERM_WRITE,
            sizeof(cccd_value),
            sizeof(cccd_value),
            cccd_value,
        },
    },
};

/* ----------------------------- utilities -------------------------------- */
static int64_t now_ms(void)
{
    return esp_timer_get_time() / 1000;
}

static void build_payload(void)
{
    /* Apple rotates the address; we keep one key, so the address is stable. */
    rnd_addr[0] = MCG_ADV_KEY[0] | 0b11000000; /* random static address */
    rnd_addr[1] = MCG_ADV_KEY[1];
    rnd_addr[2] = MCG_ADV_KEY[2];
    rnd_addr[3] = MCG_ADV_KEY[3];
    rnd_addr[4] = MCG_ADV_KEY[4];
    rnd_addr[5] = MCG_ADV_KEY[5];

    /* Copy key[6..27] into payload[7..28]. */
    memcpy(&adv_data[7], &MCG_ADV_KEY[6], 22);
    /* Payload[29] carries key[0]'s top two bits; payload[30] is the hint. */
    adv_data[29] = MCG_ADV_KEY[0] >> 6;
    adv_data[30] = 0x00;
}

/* --------------------------- MPU-6050 driver ---------------------------- */
static esp_err_t mpu_write_u8(uint8_t reg, uint8_t value)
{
    uint8_t buf[2] = {reg, value};
    return i2c_master_write_to_device(I2C_PORT, MPU_ADDR, buf, sizeof(buf), pdMS_TO_TICKS(100));
}

static esp_err_t mpu_read(uint8_t reg, uint8_t *data, size_t len)
{
    return i2c_master_write_read_device(I2C_PORT, MPU_ADDR, &reg, 1, data, len, pdMS_TO_TICKS(100));
}

static bool mpu_init(void)
{
    i2c_config_t conf = {
        .mode = I2C_MODE_MASTER,
        .sda_io_num = I2C_SDA_GPIO,
        .scl_io_num = I2C_SCL_GPIO,
        .sda_pullup_en = GPIO_PULLUP_ENABLE,
        .scl_pullup_en = GPIO_PULLUP_ENABLE,
        .master.clk_speed = I2C_FREQ_HZ,
        .clk_flags = 0,
    };

    esp_err_t err = i2c_param_config(I2C_PORT, &conf);
    if (err != ESP_OK) {
        ESP_LOGW(TAG, "i2c_param_config failed: %s", esp_err_to_name(err));
        return false;
    }
    err = i2c_driver_install(I2C_PORT, conf.mode, 0, 0, 0);
    if (err != ESP_OK) {
        ESP_LOGW(TAG, "i2c_driver_install failed: %s", esp_err_to_name(err));
        return false;
    }

    uint8_t who = 0;
    err = mpu_read(MPU_REG_WHO_AM_I, &who, 1);
    if (err != ESP_OK || (who != 0x68 && who != 0x70 && who != 0x71 && who != 0x72 && who != 0x73)) {
        ESP_LOGW(TAG, "MPU-6050 not found (WHO_AM_I=0x%02x err=%s). Continuing without motion sensor.", who,
                 esp_err_to_name(err));
        i2c_driver_delete(I2C_PORT);
        return false;
    }

    /* Wake up, 1 kHz base, 100 Hz sample, +/-2g. */
    if (mpu_write_u8(MPU_REG_PWR_MGMT_1, 0x00) != ESP_OK ||
        mpu_write_u8(MPU_REG_SMPLRT_DIV, 9) != ESP_OK ||
        mpu_write_u8(MPU_REG_CONFIG, 0x03) != ESP_OK ||
        mpu_write_u8(MPU_REG_ACCEL_CFG, 0x00) != ESP_OK) {
        ESP_LOGW(TAG, "MPU-6050 configuration failed; continuing without motion sensor.");
        i2c_driver_delete(I2C_PORT);
        return false;
    }

    ESP_LOGI(TAG, "MPU-6050 ready (WHO_AM_I=0x%02x) SDA=%d SCL=%d", who, I2C_SDA_GPIO, I2C_SCL_GPIO);
    return true;
}

static bool mpu_read_g(float *out_g)
{
    uint8_t raw[6] = {0};
    if (mpu_read(MPU_REG_ACCEL_XOUT, raw, sizeof(raw)) != ESP_OK) {
        return false;
    }
    int16_t ax = (int16_t)((raw[0] << 8) | raw[1]);
    int16_t ay = (int16_t)((raw[2] << 8) | raw[3]);
    int16_t az = (int16_t)((raw[4] << 8) | raw[5]);
    /* +/-2g => 16384 LSB/g */
    float gx = ax / 16384.0f;
    float gy = ay / 16384.0f;
    float gz = az / 16384.0f;
    *out_g = sqrtf(gx * gx + gy * gy + gz * gz);
    return true;
}

/* ----------------------------- telemetry -------------------------------- */
static const char *activity_for(float g, int64_t idle_ms)
{
    if (idle_ms > INACTIVE_AFTER_MS) return "inactive";
    /* Near 1g with small movement -> resting; larger delta -> walking. */
    float delta = fabsf(g - 1.0f);
    if (delta > 0.18f) return "walking";
    return "resting";
}

static void send_telemetry(void)
{
    if (!connected || !notify_enabled || gatts_if_for_profile == 0) {
        return;
    }
    int64_t ms = now_ms();
    int64_t idle = last_motion_ms > 0 ? (ms - last_motion_ms) : (INACTIVE_AFTER_MS + 1);
    const char *activity = mpu_ready ? activity_for(latest_g, idle) : "resting";
    int bat = 100; /* no battery ADC wired; keep a stable value for now */

    float g = latest_g;
    int n = snprintf((char *)char_value, sizeof(char_value),
                     "{\"fall\":%d,\"sos\":%d,\"activity\":\"%s\",\"bat\":%d,\"g\":%.2f}",
                     fall_latched ? 1 : 0, sos_latched ? 1 : 0, activity, bat, (double)g);
    if (n <= 0) return;
    if (n > (int)sizeof(char_value)) n = sizeof(char_value);
    esp_ble_gatts_set_attr_value(char_handle, n, char_value);
    esp_ble_gatts_send_indicate(gatts_if_for_profile, conn_id, char_handle, n, char_value, false);
}

static void handle_command(const uint8_t *value, uint16_t len)
{
    char cmd[16] = {0};
    uint16_t n = len < (sizeof(cmd) - 1) ? len : (sizeof(cmd) - 1);
    for (uint16_t i = 0; i < n; i++) {
        char c = (char)value[i];
        if (c >= 'a' && c <= 'z') c = (char)(c - 'a' + 'A');
        cmd[i] = c;
    }
    ESP_LOGI(TAG, "command: '%s'", cmd);
    if (strstr(cmd, "BUZZ")) {
        buzzer_on = true;
        /* No buzzer GPIO wired by default; this is the command ACK state. */
        ESP_LOGI(TAG, "BUZZ accepted (no buzzer GPIO configured)");
    } else if (strstr(cmd, "STOP")) {
        buzzer_on = false;
        fall_latched = false;
        sos_latched = false;
        ESP_LOGI(TAG, "STOP accepted: alerts cleared");
        send_telemetry();
    }
}

/* ------------------------------ GAP / GATT ------------------------------ */
static void gap_event_handler(esp_gap_ble_cb_event_t event, esp_ble_gap_cb_param_t *param)
{
    switch (event) {
    case ESP_GAP_BLE_ADV_DATA_RAW_SET_COMPLETE_EVT: {
        esp_err_t st = param->adv_data_cmpl.status;
        ESP_LOGI(TAG, "adv data set status=%d, configuring scan response", st);
        esp_err_t err = esp_ble_gap_config_scan_rsp_data_raw(scan_rsp_data, sizeof(scan_rsp_data));
        if (err != ESP_OK) {
            ESP_LOGE(TAG, "scan rsp config failed: %s; starting advertising anyway", esp_err_to_name(err));
            esp_ble_gap_start_advertising(&adv_params);
        }
        break;
    }
    case ESP_GAP_BLE_SCAN_RSP_DATA_RAW_SET_COMPLETE_EVT: {
        esp_err_t st = param->scan_rsp_data_cmpl.status;
        ESP_LOGI(TAG, "scan response set status=%d, starting advertising", st);
        if (st != ESP_BT_STATUS_SUCCESS) {
            ESP_LOGE(TAG, "scan response rejected by controller (status=%d)", st);
        }
        esp_ble_gap_start_advertising(&adv_params);
        break;
    }
    case ESP_GAP_BLE_ADV_START_COMPLETE_EVT:
        if (param->adv_start_cmpl.status != ESP_BT_STATUS_SUCCESS) {
            ESP_LOGE(TAG, "advertising start failed: %d", param->adv_start_cmpl.status);
        } else {
            adv_configured = true;
            ESP_LOGI(TAG, "ADVERTISING STARTED as %s (connectable, 100 ms)", DEVICE_NAME);
        }
        break;
    case ESP_GAP_BLE_ADV_STOP_COMPLETE_EVT:
        ESP_LOGW(TAG, "advertising stopped (status=%d), restarting", param->adv_stop_cmpl.status);
        if (!connected) {
            esp_ble_gap_start_advertising(&adv_params);
        }
        break;
    case ESP_GAP_BLE_SET_STATIC_RAND_ADDR_EVT:
        ESP_LOGI(TAG, "random address set status=%d addr=%02x:%02x:%02x:%02x:%02x:%02x",
                 param->set_rand_addr_cmpl.status,
                 rnd_addr[0], rnd_addr[1], rnd_addr[2], rnd_addr[3], rnd_addr[4], rnd_addr[5]);
        break;
    default:
        ESP_LOGD(TAG, "GAP event: %d", event);
        break;
    }
}

static void gatts_profile_event_handler(esp_gatts_cb_event_t event, esp_gatt_if_t gatts_if,
                                        esp_ble_gatts_cb_param_t *param)
{
    switch (event) {
    case ESP_GATTS_REG_EVT: {
        gatts_if_for_profile = gatts_if;
        ESP_LOGI(TAG, "GATTS registered (app_id=%d), creating attr table", param->reg.app_id);
        esp_err_t err = esp_ble_gatts_create_attr_tab(gatt_db, gatts_if, 4, 0);
        if (err != ESP_OK) {
            ESP_LOGE(TAG, "create attr table failed: %s", esp_err_to_name(err));
        }
        break;
    }

    case ESP_GATTS_CREAT_ATTR_TAB_EVT:
        if (param->add_attr_tab.status == ESP_GATT_OK && param->add_attr_tab.num_handle == 4) {
            service_handle = param->add_attr_tab.handles[0];
            char_handle = param->add_attr_tab.handles[2];
            esp_ble_gatts_start_service(service_handle);
            ESP_LOGI(TAG, "GATT service started (service=0x%04x char=0x%04x)", service_handle, char_handle);

            /* Configure advertising only after GATT is ready. */
            esp_err_t err;
            err = esp_ble_gap_set_device_name(DEVICE_NAME);
            ESP_LOGI(TAG, "set device name: %s", esp_err_to_name(err));
            err = esp_ble_gap_set_rand_addr(rnd_addr);
            ESP_LOGI(TAG, "set rand addr: %s", esp_err_to_name(err));
            err = esp_ble_gap_config_adv_data_raw(adv_data, sizeof(adv_data));
            ESP_LOGI(TAG, "config adv data: %s (len=%u)", esp_err_to_name(err), (unsigned)sizeof(adv_data));
        } else {
            ESP_LOGE(TAG, "attr table create failed: status=%d handles=%d", param->add_attr_tab.status, param->add_attr_tab.num_handle);
        }
        break;

    case ESP_GATTS_CONNECT_EVT:
        conn_id = param->connect.conn_id;
        gatts_if_for_profile = gatts_if;
        connected = true;
        notify_enabled = false;
        ESP_LOGI(TAG, "client connected conn_id=%d", conn_id);
        break;

    case ESP_GATTS_DISCONNECT_EVT:
        ESP_LOGI(TAG, "client disconnected, restarting advertising");
        connected = false;
        notify_enabled = false;
        conn_id = 0;
        esp_ble_gap_start_advertising(&adv_params);
        break;

    case ESP_GATTS_WRITE_EVT: {
        if (param->write.handle == char_handle && param->write.len > 0) {
            handle_command(param->write.value, param->write.len);
        } else if (param->write.len == 2) {
            /* CCCD write: 0x0001 enables notifications. */
            uint16_t v = param->write.value[0] | ((uint16_t)param->write.value[1] << 8);
            notify_enabled = (v == 0x0001);
            ESP_LOGI(TAG, "notify %s", notify_enabled ? "enabled" : "disabled");
            if (notify_enabled) {
                send_telemetry();
            }
        }
        break;
    }

    default:
        break;
    }
}

static void gatts_event_handler(esp_gatts_cb_event_t event, esp_gatt_if_t gatts_if,
                                esp_ble_gatts_cb_param_t *param)
{
    if (event == ESP_GATTS_REG_EVT) {
        if (param->reg.status == ESP_GATT_OK) {
            gatts_profile_event_handler(event, gatts_if, param);
        } else {
            ESP_LOGE(TAG, "GATTS app register failed: %d", param->reg.status);
        }
        return;
    }
    gatts_profile_event_handler(event, gatts_if, param);
}

/* ----------------------------- sensor task ------------------------------ */
static void sensor_task(void *arg)
{
    (void)arg;
    int64_t last_send = 0;
    int64_t last_fall = 0;

    while (true) {
        int64_t ms = now_ms();

        if (mpu_ready) {
            float g = 1.0f;
            if (mpu_read_g(&g)) {
                latest_g = g;
                float delta = fabsf(g - 1.0f);
                if (delta > 0.12f) {
                    last_motion_ms = ms;
                }

                if (g > FALL_IMPACT_G && (ms - last_fall) > FALL_COOLDOWN_MS) {
                    impact_ms = ms;
                    last_fall = ms;
                    ESP_LOGW(TAG, "impact detected: %.2fg", g);
                    send_telemetry(); /* push the spike immediately */
                }

                if (impact_ms > 0) {
                    bool settled = (ms - impact_ms) > FALL_STILL_MS;
                    bool still = g >= FALL_STILL_G_MIN && g <= FALL_STILL_G_MAX;
                    if (settled && still) {
                        if (!fall_latched) {
                            fall_latched = true;
                            ESP_LOGW(TAG, "FALL DETECTED (%.2fg)", g);
                            send_telemetry();
                        }
                        impact_ms = 0;
                    } else if ((ms - impact_ms) > 4000) {
                        impact_ms = 0; /* false alarm / kept moving */
                    }
                }
            }
        } else {
            /* No sensor: keep last_motion_ms fresh so we don't look "inactive". */
            last_motion_ms = ms;
        }

        /* send faster while motion/impact is happening so the app sees the spike */
        int period = (impact_ms > 0 || fabsf(latest_g - 1.0f) > 0.25f) ? 200 : TELEMETRY_PERIOD_MS;
        if ((ms - last_send) >= period) {
            last_send = ms;
            send_telemetry();
        }

        vTaskDelay(pdMS_TO_TICKS(SAMPLE_PERIOD_MS));
    }
}

/* --------------------------------- main --------------------------------- */
void app_main(void)
{
    esp_err_t ret = nvs_flash_init();
    if (ret == ESP_ERR_NVS_NO_FREE_PAGES || ret == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());
        ret = nvs_flash_init();
    }
    ESP_ERROR_CHECK(ret);

    build_payload();
    ESP_LOGI(TAG, "booting. adv_key=%02x%02x..%02x addr=%02x:%02x:%02x:%02x:%02x:%02x",
             MCG_ADV_KEY[0], MCG_ADV_KEY[1], MCG_ADV_KEY[27],
             rnd_addr[0], rnd_addr[1], rnd_addr[2], rnd_addr[3], rnd_addr[4], rnd_addr[5]);

    /* BLE-only controller. */
    esp_bt_controller_config_t bt_cfg = BT_CONTROLLER_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_bt_controller_init(&bt_cfg));
    ESP_ERROR_CHECK(esp_bt_controller_enable(ESP_BT_MODE_BLE));

    esp_bluedroid_config_t bluedroid_cfg = BT_BLUEDROID_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_bluedroid_init_with_cfg(&bluedroid_cfg));
    ESP_ERROR_CHECK(esp_bluedroid_enable());

    /* Allow >20 byte attribute values. Without this the JSON telemetry is
     * truncated to MTU(23)-3 = 20 bytes and the app receives malformed JSON. */
    esp_err_t mtu_err = esp_ble_gatt_set_local_mtu(256);
    ESP_LOGI(TAG, "set local MTU 256: %s", esp_err_to_name(mtu_err));

    ESP_ERROR_CHECK(esp_ble_gap_register_callback(gap_event_handler));
    ESP_ERROR_CHECK(esp_ble_gatts_register_callback(gatts_event_handler));
    ESP_ERROR_CHECK(esp_ble_gatts_app_register(GATTS_APP_ID));

    esp_ble_tx_power_set(ESP_BLE_PWR_TYPE_ADV, ESP_PWR_LVL_P9);

    /* Probe MPU-6050 after BLE is up so a missing sensor never blocks radio. */
    mpu_ready = mpu_init();
    if (!mpu_ready) {
        ESP_LOGW(TAG, "running without MPU-6050 (beacon + GATT still active)");
    }

    last_motion_ms = now_ms();
    xTaskCreate(sensor_task, "sensor_task", 4096, NULL, 5, NULL);

    ESP_LOGI(TAG, "MyCareGuard band init complete. name=%s", DEVICE_NAME);
    while (true) {
        vTaskDelay(pdMS_TO_TICKS(10000));
        ESP_LOGI(TAG, "alive adv=%d connected=%d notify=%d mpu=%d fall=%d g=%.2f",
                 adv_configured, connected, notify_enabled, mpu_ready, fall_latched, latest_g);
    }
}
