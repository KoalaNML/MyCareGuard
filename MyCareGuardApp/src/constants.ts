import type {
  AppSettings,
  FallSensitivityOption,
  TetherOption,
} from './types';

export const APP_NAME = 'MyCareGuard';
export const APP_VERSION = '1.0.0';
export const APP_TAGLINE = 'Calm, continuous care — on your wrist.';

export const BLE_DEVICE_NAME = 'MyCareGuard-Band';
export const BLE_CHARACTERISTIC_UUID = '0000ffe1-0000-1000-8000-00805f9b34fb';
export const BLE_FALLBACK_SERVICE_UUID = '0000ffe0-0000-1000-8000-00805f9b34fb';
export const BLE_SCAN_TIMEOUT_MS = 15_000;
export const BLE_RSSI_POLL_MS = 1_000;
export const BLE_RECONNECT_DELAY_MS = 5_000;

/** Apple Offline Finding advertisement markers. */
export const APPLE_COMPANY_ID = 0x004c;
export const OFFLINE_FINDING_TYPE = 0x12;
export const OFFLINE_FINDING_LENGTH = 0x19;

/** A beacon that stops advertising for this long is treated as out of range. */
export const BLE_BEACON_STALE_MS = 5_000;
/** EMA weight for the latest RSSI sample (100 ms advertisements). */
export const RSSI_SMOOTHING_ALPHA = 0.22;

export const COMMAND_BUZZ = 'BUZZ';
export const COMMAND_STOP = 'STOP';

export const HAYSTACK_DEFAULT_ENDPOINT =
  'http://localhost:6176/getLocationReports';
export const HAYSTACK_REQUEST_TIMEOUT_MS = 6_500;
export const HAYSTACK_TRAIL_HOURS = 24;

export const TETHER_ALERT_DELAY_MS = 5_000;
export const ALERT_COOLDOWN_MS = 30_000;

/** RSSI calibration: -47 dBm at one metre with an indoor path loss exponent. */
export const RSSI_TX_POWER = -47;
export const RSSI_PATH_LOSS_EXPONENT = 2.9;

export const TETHER_OPTIONS: TetherOption[] = [
  {
    id: 'near',
    label: 'Near',
    rangeLabel: '~5 m',
    rssi: -65,
    description: 'Best for a home, garden or single room.',
  },
  {
    id: 'medium',
    label: 'Medium',
    rangeLabel: '~15 m',
    rssi: -78,
    description: 'Balanced for a house or small care centre.',
  },
  {
    id: 'far',
    label: 'Far',
    rangeLabel: '~30 m',
    rssi: -88,
    description: 'Wide coverage for yards and open spaces.',
  },
];

export const FALL_SENSITIVITY_OPTIONS: FallSensitivityOption[] = [
  {
    id: 'low',
    label: 'Low',
    description: 'Only hard impacts above 3.2 g.',
    impactThreshold: 3.2,
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Firm impacts above 2.6 g. Recommended.',
    impactThreshold: 2.6,
  },
  {
    id: 'high',
    label: 'High',
    description: 'Sensitive detection above 2.0 g.',
    impactThreshold: 2.0,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  wearerId: 'grandpa',
  mode: 'simulation',
  tetherSensitivity: 'medium',
  fallSensitivity: 'balanced',
  haystackEndpoint: HAYSTACK_DEFAULT_ENDPOINT,
  haystackAccessoryId: 'MCG-ESP32C3-01',
  haystackApiKey: '',
  // Test keypair generated with macless-haystack/generate_keys.py. Replace
  // both values (and firmware/esp32c3-beacon/src/key.h) for a real accessory.
  haystackAdvertisementKey: 'QFOROFOlVAgEoQ355b6bcjGMSASWKtRDGx8QKA==',
  haystackPrivateKey: 'PXmTCERIz2Wotz87le8g/uPOhchGMB6dt3vf1Q==',
  emergencyContactName: 'Nurul Hassan',
  emergencyContactPhone: '+60 12-458 7719',
  themeMode: 'system',
};

export function getTetherOption(id: TetherOption['id']): TetherOption {
  return TETHER_OPTIONS.find((option) => option.id === id) ?? TETHER_OPTIONS[1];
}

export function getFallSensitivityOption(
  id: FallSensitivityOption['id'],
): FallSensitivityOption {
  return (
    FALL_SENSITIVITY_OPTIONS.find((option) => option.id === id) ??
    FALL_SENSITIVITY_OPTIONS[1]
  );
}

export const EMERGENCY_NUMBER = '999';
