# MyCareGuard ESP32-C3 beacon firmware

Find My / Apple Offline Finding beacon for the **ESP32-C3**, derived from
[dchristl/macless-haystack](https://github.com/dchristl/macless-haystack)
(`firmware/ESP32`), adapted to:

- build for `esp32c3` (RISC-V, BLE 5, native USB Serial/JTAG),
- embed the 28-byte advertisement key at compile time (`src/key.h`),
- advertise **continuously at 100 ms** instead of one 20 ms burst every 60 s,
  so the companion app gets a steady RSSI stream for proximity tethering,
- never touch I2C / the MPU-6050, so a missing accelerometer cannot block boot.

## Keypair

Generated with the official `generate_keys.py`:

| Item | Value |
| --- | --- |
| Advertisement key (public, 28 B) | `QFOROFOlVAgEoQ355b6bcjGMSASWKtRDGx8QKA==` |
| Private key (28 B) | `PXmTCERIz2Wotz87le8g/uPOhchGMB6dt3vf1Q==` |
| SHA-256(adv key), `ids` for Macless | `7UYI08PXNREVOxx4jZTnkmzDqeEvluhMI8hSKdPt3xc=` |
| Derived static BLE address | `C0:53:91:38:53:A5` |

The private key is already pre-filled as the app default in
`MyCareGuardApp/src/constants.ts`. Treat it as a test key: anyone with it can
decrypt this beacon's Find My reports.

To use your own keypair, run `python generate_keys.py --prefix MCG -v`, then
replace the byte array in `src/key.h` and the defaults in the app's
`src/constants.ts`.

## Build and flash

PlatformIO's ESP-IDF builder rejects paths that contain spaces, and this repo
lives under `CAT project`. Build through the space-free junction created by the
helper script (or create your own):

```powershell
# one-time deps (already installed in this environment)
python -m pip install --user platformio esptool

cd "C:\Users\syazr\Desktop\CAT project\firmware"
.\flash.ps1 -Port COM7
```

`flash.ps1` creates `%USERPROFILE%\mcg-firmware` as a junction to
`esp32c3-beacon`, builds there, then flashes with esptool. To build manually:

```powershell
$link = Join-Path $env:USERPROFILE 'mcg-firmware'
New-Item -ItemType Junction -Path $link -Target (Resolve-Path '.\esp32c3-beacon') | Out-Null
python -m platformio run -d $link
python -m platformio run -d $link --target upload --upload-port COM7
python -m platformio device monitor --port COM7 --baud 115200
```

Alternatively, flash the merged image with esptool directly (`$link` as above):

```powershell
python -m esptool --chip esp32c3 --port COM7 write_flash `
  0x0      "$link\.pio\build\esp32c3\bootloader.bin" `
  0x8000   "$link\.pio\build\esp32c3\partitions.bin" `
  0x10000  "$link\.pio\build\esp32c3\firmware.bin"
```

If flashing misbehaves, hold **BOOT** (GPIO9), tap **RESET**, release **BOOT**,
then retry. Erase first with `python -m esptool --chip esp32c3 --port COM7 erase_flash`.

## Verify the advertisement

The beacon is non-connectable and has no name. Use a BLE scanner (nRF Connect,
LightBlue) and look for Apple manufacturer data `4C 00 12 19` with the key
bytes above, or just point the MyCareGuard app at it in Live mode.

From a PC with a Bluetooth adapter:

```powershell
python -m pip install --user bleak
cd "C:\Users\syazr\Desktop\CAT project\firmware"
python scan_beacon.py
```

`scan_beacon.py` matches the derived address and Apple payload and prints RSSI
for every advertisement it sees.

## Notes

- Upstream's `DELAY_IN_S` / `REUSE_CYCLES` deep-sleep strategy is intentionally
  removed. This firmware is for USB-powered benchtop testing. For a battery
  build, re-introduce `esp_sleep_enable_timer_wakeup()` and expect gaps between
  advertisements (the app's out-of-range timeout must be raised accordingly).
- The beacon does **not** expose a GATT `FFE1` telemetry service; the app's
  Live mode detects this firmware by its Apple manufacturer data and uses
  scan-only RSSI. Buzzer commands require a future connectable GATT build.
