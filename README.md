# MyCareGuard

ESP32-C3 care band + Expo companion app.

| Folder | What it is |
| --- | --- |
| `MyCareGuardApp/` | Expo SDK 58 / React Native companion app (strict TypeScript). |
| `firmware/esp32c3-beacon/` | Apple Offline Finding (Find My) beacon firmware for the ESP32-C3. |
| `firmware/flash.ps1` | Build + flash helper for the C3. |

## Quick start (app)

```powershell
cd "MyCareGuardApp"
npx expo start
```

Live BLE needs a development build (Expo Go has no `react-native-ble-plx`):

```powershell
npx expo run:ios          # or: eas build --profile development
```

## Quick start (beacon)

The beacon is derived from
[dchristl/macless-haystack](https://github.com/dchristl/macless-haystack) but
advertises **continuously at 100 ms** (no deep sleep) so the app gets a stable
RSSI stream for real-time proximity tethering. It never touches I2C, so a
missing MPU-6050 cannot block boot.

```powershell
python -m pip install --user platformio esptool
cd firmware
.\flash.ps1 -Port COM7
```

`flash.ps1` builds through a space-free junction (`%USERPROFILE%\mcg-firmware`)
because ESP-IDF refuses paths containing spaces like `CAT project`.

The keypair lives in `firmware/esp32c3-beacon/src/key.h` (public key) and in the
app's `src/constants.ts` defaults (public + private). To roll your own:

```powershell
cd firmware
python generate_keys.py --prefix MCG -v
```

Then paste the 28-byte advertisement key into `src/key.h`, rebuild, and update
`haystackAdvertisementKey` / `haystackPrivateKey` in
`MyCareGuardApp/src/constants.ts` (or in Settings → Find My bridge).

## How live mode works

1. The C3 broadcasts the Apple Offline Finding manufacturer payload
   (`4C 00 12 19 …`), which iOS ignores unless it matches an Apple account key.
2. The app scans with `allowDuplicates: true`, parses the manufacturer data and
   matches the last 22 key bytes + top key bits against the configured key.
3. Advertisement RSSI is smoothed with an EMA, mapped to
   `Immediate / Near / Far / Out of range`, and fed into the existing
   `Telemetry.linkState` / tether-alarm path (5 s grace, haptics, emergency
   overlay).
4. If the beacon is silent for 5 s, the link drops to `out`; returning into
   range restores it automatically.

Find My location reports are fetched from a self-hosted Macless Haystack
endpoint: the app `POST`s `{ ids: [SHA-256(adv key)], days }` and decrypts the
returned Apple payloads locally with the P-224 private key
(`src/utils/findMy.ts`). Unreachable endpoints fall back to a demo Penang trail.

See `firmware/esp32c3-beacon/README.md` for pins, flashing and troubleshooting.
