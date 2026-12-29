# MyCareGuard — Expo companion app

iOS-first React Native app for the **MyCareGuard** wearable: an ESP32-C3 band with a
GY-521 accelerometer that broadcasts proximity, fall, SOS, activity and battery
telemetry over BLE, plus an Apple Find My trail fetched from a self-hosted
Macless Haystack bridge.

This repo is a bare Expo SDK 58 / React Native 0.88 app written in strict
TypeScript. There is **no Expo Router router tree** — navigation is a small
state machine in `src/navigation/RootShell.tsx` with a custom tab bar, so all
screens stay in `src/screens/`.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely
renamed, moved, or removed. Before writing any code that touches an Expo, EAS,
or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo
   docs with corrections to common LLM misconceptions. Follow its links to the
   specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present). This
repo uses npm, so keep `npx`.

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint (ESLint flat config in eslint.config.js)
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Architecture

```
index.ts                    registerRootComponent(App)
App.tsx                     SafeAreaProvider → AppProvider → RootShell
src/
  theme.ts                  light/dark palettes, spacing, radius, type scale,
                            shadows, gradients, tabularNums style
  types.ts                  domain types (Telemetry, AppSettings, alerts, …)
  constants.ts              BLE UUIDs, thresholds, defaults, sensitivity presets
  data/wearers.ts           demo wearers + Penang base coordinates
  context/AppContext.tsx    composes every hook into one controller API
  hooks/
    useSettings.ts          AsyncStorage-backed persisted settings
    useAppTheme.ts          system/light/dark theme resolution
    useDeviceController.ts  owns a DeviceService, exposes telemetry + actions
    useFinder.ts            owns a HaystackService, exposes location state
    useEmergency.ts         fall/SOS/tether detection, 5 s grace, cooldown
    useToast.ts             transient in-app messages
    useNow.ts               shared ticking clock for relative timestamps
  services/
    DeviceService.ts        simulation engine + live react-native-ble-plx link
    HaystackService.ts      Find My fetch with Penang mock fallback
    StorageService.ts       validated AsyncStorage read/write
  screens/
    LiveGuardScreen.tsx     radar, vitals, actions, simulation drawer
    FindMyMapScreen.tsx     map + floating location sheet
    SettingsScreen.tsx      mode, wearers, sensitivity, bridge, contact
  components/               feature components (radar, map, emergency overlay…)
  components/ui/            Card, Row, Chip, AppButton, SegmentedControl, …
  navigation/RootShell.tsx  splash gate, tab switching, toast + overlay mounts
```

Data flow: `AppProvider` is the single source of truth. Screens read from
`useApp()`; only context actions mutate state. Services are created once via
`useState(() => new Service())` lazy initialisers and never re-created.

## BLE contract

- Device advertises as `MyCareGuard-Band`.
- Notify characteristic `0000ffe1-0000-1000-8000-00805f9b34fb`; the code
  discovers all services and matches any characteristic ending in `ffe1`,
  falling back to service `0000ffe0-…`.
- Firmware uses ESP-IDF v6.1.1 **Bluedroid** (not NimBLE); `bat` is a fixed
  placeholder `100` (no battery ADC wired) and telemetry also includes `"g":X.XX`.
- No buzzer is wired on the ESP32-C3, so the app has no Ring/Vibrate or Silence
  buzzer controls. Acknowledging an alert sends `STOP` to clear the firmware's
  alert latch and stops the phone's vibration.
- RSSI is polled every 1000 ms; reconnect retries every 5 s.
- If an Apple Offline Finding advertisement key is configured
  (`haystackAdvertisementKey`), Live mode instead runs a scan-only beacon path:
  it matches `0x004C` manufacturer data (`12 19` type/length) against the key,
  smooths advertisement RSSI with an EMA, maps it to
  `Immediate / Near / Far / Out of range`, and feeds the existing
  `Telemetry.linkState` tether alarm. The beacon is non-connectable, so GATT
  telemetry and `STOP` need the connectable band firmware instead.
- Android gates BLE behind runtime permissions even when they are declared in the
  manifest. `ensureBlePermissions()` requests `BLUETOOTH_SCAN` +
  `BLUETOOTH_CONNECT` on API 31+ and `ACCESS_FINE_LOCATION` on older releases
  before the first `manager.state()`/scan call; skipping it makes scanning fail
  silently. The `react-native-ble-plx` plugin sets `neverForLocation`, which is
  why the manifest only carries location for `maxSdkVersion=30`.

`react-native-ble-plx` is `require()`d lazily inside `DeviceService` so Expo Go
(no native module) can still boot the app in Simulation mode. Live mode reports
"development build required" instead of crashing.

## Conventions

- Import UI primitives from `src/components/ui`; don't re-style raw cards.
- Read colours from `useApp()`'s `theme.colors`, never hard-code hex values in
  screens (exception: the deliberately branded splash/emergency gradients).
- Live metrics use `typography.numeric*` plus the shared `tabularNums` style
  so digits don't jitter.
- Keep simulation deterministic, realistic and bounded: RSSI stays inside
  `-48 … -88 dBm`, battery drains slowly, and triggers reset cleanly.
- Emergency titles are exactly `FALL DETECTED`, `MANUAL SOS PRESSED`,
  `PROXIMITY TETHER BROKEN`; stacking is prevented by an alert cooldown.
- `MapCanvas` renders real Web Mercator basemap tiles from OpenStreetMap Germany
  (`tile.openstreetmap.de`, keyless; CARTO raster tiles now return an "API KEY
  REQUIRED" placeholder image with HTTP 200) with an SVG overlay for the
  24-hour trail, latest beacon, accuracy circle and geofence. Projection math
  lives in `src/utils/mapTiles.ts`; keep it dependency-free.

## Expo / native rules

- If `ios/` and `android/` directories do not exist, they are generated
  (Continuous Native Generation). Never create or edit them by hand — configure
  native behaviour in `app.json` and config plugins.
- Native iOS keys (`NSBluetoothAlwaysUsageDescription`,
  `NSBluetoothPeripheralUsageDescription`, `UIBackgroundModes: bluetooth-central`,
  local-network ATS exception) live in `app.json` under `ios.infoPlist`.
- Expo Go only includes its bundled native modules. Live BLE needs a
  development build: `npx expo run:ios` locally, or
  `eas build --profile development` in the cloud.
- Prefer recommended Expo modules over third-party libraries, and check your
  available skills before adding dependencies.
  Docs: https://docs.expo.dev/versions/latest/index.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`,
`eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode
or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun
projects, or `npx eas-cli@latest <command>` otherwise.
Docs: https://docs.expo.dev/eas/index.md

## Building a shareable Android APK on Windows

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-android-apk.ps1
```

Output: `android\app\build\outputs\apk\release\app-release.apk`. It is release
signed with the debug keystore, which is fine for sideloading on a friend's
phone but not for Play Store upload.

The script exists because this checkout lives under `Desktop\CAT project` and
CMake/ninja cannot handle either the space or the resulting long object paths:

- **Space in path** — ninja fails with `mkdir(...CAT_project/...)`. A junction
  does not help because CMake resolves it back to the real spaced path, so the
  script `robocopy`-mirrors the repo to `C:\mcg-build` and builds there. Build
  from the mirror, never in place.
- **MAX_PATH** — the Android codegen emits object paths over 260 characters.
  The ninja bundled with the Android SDK (1.10.2) hard-fails on them even with
  `LongPathsEnabled=1`; ninja ≥ 1.11 is required. The script installs
  `cmake;3.31.4` via `sdkmanager`, swaps in ninja 1.13 if needed (keeping a
  `.bak`), and pins it through `expo-build-properties` `android.cmakeVersion`
  plus `cmake.dir` in `android/local.properties`.

Install on a device with USB debugging:

```powershell
adb install -r C:\Users\<you>\Desktop\MyCareGuard.apk
```

The app is `com.mycareguard.app`. There is no emulator Bluetooth adapter, so
Live mode only finds a real beacon on a physical phone; the emulator is useful
only for checking that the UI boots and that permissions/cleartext config are
correct.

Other Windows notes that cost time:

- Set `JAVA_HOME=C:\Program Files\Java\jdk-17` and
  `ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk` before Gradle.
- Pass `-PreactNativeArchitectures=arm64-v8a,x86_64` as one quoted argument.
- `usesCleartextTraffic` must come from `expo-build-properties`; the top-level
  `android.usesCleartextTraffic` key in `app.json` is silently ignored, and a
  release build otherwise rejects `http://localhost` Haystack requests.
