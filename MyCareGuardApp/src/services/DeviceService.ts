import { Buffer } from 'buffer';
import { PermissionsAndroid, Platform } from 'react-native';
import type {
  BleError,
  BleManager,
  Characteristic,
  Device,
  Subscription,
} from 'react-native-ble-plx';

import {
  BLE_BEACON_STALE_MS,
  BLE_CHARACTERISTIC_UUID,
  BLE_DEVICE_NAME,
  BLE_FALLBACK_SERVICE_UUID,
  BLE_RECONNECT_DELAY_MS,
  BLE_RSSI_POLL_MS,
  BLE_SCAN_TIMEOUT_MS,
  COMMAND_BUZZ,
  COMMAND_STOP,
  RSSI_SMOOTHING_ALPHA,
} from '../constants';
import { getWearer } from '../data/wearers';
import type {
  ActivityState,
  AppMode,
  ProximityZone,
  Telemetry,
  WearerId,
} from '../types';
import {
  advertisementMatchesKey,
  decodeAdvertisementKey,
  getProximityZone,
  parseOfflineFindingAdvertisement,
  smoothRssi,
} from '../utils/beacon';
import { estimateDistanceMeters, getLinkState } from '../utils/format';
import { clamp } from '../utils/geo';

type TelemetryListener = (telemetry: Telemetry) => void;

export interface DeviceConfiguration {
  mode: AppMode;
  tetherThreshold: number;
  wearerId: WearerId;
  advertisementKey: string;
}

interface SimulationState {
  rssi: number;
  battery: number;
  steps: number;
  activity: ActivityState;
  inactivitySeconds: number;
  motionG: number;
  fall: 0 | 1;
  sos: 0 | 1;
  wander: boolean;
}

function normalizeActivity(value: unknown): ActivityState {
  if (typeof value !== 'string') {
    return 'resting';
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'walking' || normalized === 'active') {
    return 'walking';
  }
  if (normalized === 'inactive' || normalized === 'still') {
    return 'inactive';
  }
  return 'resting';
}

function toNumber(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function describeBleError(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Bluetooth operation failed.';
}

/**
 * Android 12+ gates BLE behind runtime permissions. The manifest entries come
 * from the react-native-ble-plx config plugin, but the OS still needs an
 * explicit prompt before any scan or state call, otherwise the failure looks
 * like a missing beacon.
 */
async function ensureBlePermissions(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  const apiLevel = Number(Platform.Version);
  const permissions =
    apiLevel >= 31
      ? [
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]
      : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];

  const results = await PermissionsAndroid.requestMultiple(permissions);
  const denied = permissions.filter(
    (permission) => results[permission] !== PermissionsAndroid.RESULTS.GRANTED,
  );

  if (denied.length > 0) {
    throw new Error(
      'Bluetooth permission denied. Allow "Nearby devices" for MyCareGuard in Android settings, then reconnect.',
    );
  }
}

/**
 * Single source of truth for band telemetry.
 *
 * Simulation mode runs an on-device physics-ish model (RSSI walk, battery
 * drain, activity state machine). Live mode talks to the ESP32-C3 over
 * NimBLE via react-native-ble-plx. The public surface is identical in both
 * modes so the UI never needs to branch.
 */
export class DeviceService {
  private listeners = new Set<TelemetryListener>();
  private configuration: DeviceConfiguration = {
    mode: 'simulation',
    tetherThreshold: -78,
    wearerId: 'grandpa',
    advertisementKey: '',
  };

  private snapshot: Telemetry;
  private simulation: SimulationState;

  private running = false;
  private startedMode: AppMode | null = null;
  private generation = 0;

  private simulationInterval: ReturnType<typeof setInterval> | null = null;
  private rssiInterval: ReturnType<typeof setInterval> | null = null;
  private scanTimeout: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private buzzTimeout: ReturnType<typeof setTimeout> | null = null;

  private bleManager: BleManager | null = null;
  private liveDevice: Device | null = null;
  private notificationSubscription: Subscription | null = null;
  private disconnectSubscription: Subscription | null = null;
  private serviceUuid: string | null = null;
  private characteristicUuid: string | null = null;

  private attaching = false;
  private pollingRssi = false;
  private liveInactivitySeconds = 0;

  /** Apple Offline Finding beacon path (Macless Haystack firmware). */
  private beaconKey: Uint8Array | null = null;
  private beaconWatchdog: ReturnType<typeof setInterval> | null = null;
  private beaconLastSeenAt = 0;
  private beaconSmoothedRssi: number | null = null;
  private beaconLastPublishAt = 0;

  constructor(wearerId: WearerId = 'grandpa') {
    const wearer = getWearer(wearerId);
    this.simulation = {
      rssi: -56,
      battery: wearer.baselineBattery,
      steps: wearer.baselineSteps,
      activity: 'walking',
      inactivitySeconds: 0,
      motionG: 1.08,
      fall: 0,
      sos: 0,
      wander: false,
    };

    const now = Date.now();
    this.snapshot = {
      source: 'simulation',
      wearerId,
      deviceName: wearer.bandName,
      firmware: wearer.firmware,
      connected: true,
      bleAvailable: true,
      scanning: false,
      linkReady: true,
      linkState: 'tethered',
      rssi: this.simulation.rssi,
      smoothedRssi: this.simulation.rssi,
      proximityZone: 'immediate',
      distanceMeters: estimateDistanceMeters(this.simulation.rssi),
      battery: this.simulation.battery,
      charging: false,
      activity: this.simulation.activity,
      inactivitySeconds: 0,
      steps: this.simulation.steps,
      motionG: this.simulation.motionG,
      fall: 0,
      sos: 0,
      isBuzzing: false,
      lastPacketAt: now,
      updatedAt: now,
      signalHistory: [this.simulation.rssi],
      error: null,
    };
  }

  getSnapshot = (): Telemetry => this.snapshot;

  subscribe = (listener: TelemetryListener): (() => void) => {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  };

  configure(configuration: DeviceConfiguration): void {
    const modeChanged = configuration.mode !== this.configuration.mode;
    const wearerChanged = configuration.wearerId !== this.configuration.wearerId;
    const thresholdChanged =
      configuration.tetherThreshold !== this.configuration.tetherThreshold;
    const keyChanged =
      configuration.advertisementKey !== this.configuration.advertisementKey;

    this.configuration = { ...configuration };
    this.beaconKey = decodeAdvertisementKey(configuration.advertisementKey);

    if (wearerChanged) {
      this.initializeSimulation(configuration.wearerId);
      if (configuration.mode === 'simulation') {
        this.publishSimulation(true);
      }
    }

    if (thresholdChanged && !modeChanged) {
      const rssi =
        this.beaconSmoothedRssi !== null
          ? Math.round(this.beaconSmoothedRssi)
          : this.snapshot.rssi;
      const nextLinkState =
        this.snapshot.linkState === 'connecting'
          ? 'connecting'
          : getLinkState(rssi, configuration.tetherThreshold);
      const nextZone: ProximityZone =
        this.snapshot.linkState === 'connecting'
          ? this.snapshot.proximityZone
          : getProximityZone(rssi, configuration.tetherThreshold);
      this.setSnapshot({
        wearerId: configuration.wearerId,
        linkState: nextLinkState,
        proximityZone: nextZone,
      });
    }

    // Changing the beacon key while live must restart the advertisement scan;
    // otherwise the matcher keeps looking for the old key.
    if (
      keyChanged &&
      this.running &&
      this.startedMode === 'live' &&
      configuration.mode === 'live'
    ) {
      this.generation += 1;
      this.stopTransports();
      void this.startLiveScan(this.generation);
    }
  }

  start(): void {
    const mode = this.configuration.mode;

    if (this.running && this.startedMode === mode) {
      return;
    }

    this.running = true;
    this.startedMode = mode;
    this.generation += 1;
    this.stopTransports();

    if (mode === 'simulation') {
      this.startSimulation();
      return;
    }

    void this.startLiveScan(this.generation);
  }

  stop(): void {
    this.running = false;
    this.startedMode = null;
    this.generation += 1;
    this.stopTransports();
  }

  dispose(): void {
    this.stop();
    const manager = this.bleManager;
    this.bleManager = null;
    if (manager) {
      void manager.destroy().catch(() => undefined);
    }
    this.listeners.clear();
  }

  // ---------------------------------------------------------------------------
  // Simulation
  // ---------------------------------------------------------------------------

  private initializeSimulation(wearerId: WearerId): void {
    const wearer = getWearer(wearerId);
    this.simulation = {
      rssi: -56,
      battery: wearer.baselineBattery,
      steps: wearer.baselineSteps,
      activity: 'walking',
      inactivitySeconds: 0,
      motionG: 1.08,
      fall: 0,
      sos: 0,
      wander: false,
    };
  }

  private startSimulation(): void {
    this.setSnapshot({
      source: 'simulation',
      wearerId: this.configuration.wearerId,
      deviceName: getWearer(this.configuration.wearerId).bandName,
      firmware: getWearer(this.configuration.wearerId).firmware,
      connected: true,
      bleAvailable: true,
      scanning: false,
      linkReady: true,
      linkState: getLinkState(
        Math.round(this.simulation.rssi),
        this.configuration.tetherThreshold,
      ),
      rssi: Math.round(this.simulation.rssi),
      smoothedRssi: this.simulation.rssi,
      proximityZone: getProximityZone(
        Math.round(this.simulation.rssi),
        this.configuration.tetherThreshold,
      ),
      distanceMeters: estimateDistanceMeters(this.simulation.rssi),
      fall: this.simulation.fall,
      sos: this.simulation.sos,
      isBuzzing: false,
      error: null,
      charging: false,
    });
    this.simulationInterval = setInterval(() => {
      this.simulationTick();
    }, 1_000);
    this.simulationTick();
  }

  private simulationTick(): void {
    const now = Date.now();
    const state = this.simulation;

    if (state.activity === 'walking') {
      state.inactivitySeconds = 0;
      state.steps += 1 + Math.floor(Math.random() * 4);
      state.motionG = 1.18 + Math.random() * 0.72;

      if (Math.random() < 0.022) {
        state.activity = 'resting';
        state.inactivitySeconds = 0;
      }
    } else {
      state.inactivitySeconds += 1;
      state.motionG = 0.94 + Math.random() * 0.1;

      if (state.activity === 'resting' && state.inactivitySeconds >= 35) {
        if (Math.random() < 0.12) {
          state.activity = 'inactive';
        }
      }

      if (Math.random() < 0.035) {
        state.activity = 'walking';
        state.inactivitySeconds = 0;
      }
    }

    const target = state.wander
      ? -92
      : -54 + Math.sin(now / 17_000) * 2.6;
    const noise = (Math.random() * 2 - 1) * 2.2;
    const pull = state.wander ? 0.42 : 0.22;
    state.rssi = clamp(state.rssi + (target + noise - state.rssi) * pull, -96, -43);

    if (state.wander) {
      state.rssi = Math.min(state.rssi, -84);
    }

    state.battery = clamp(state.battery - 0.0022, 0, 100);
    state.motionG = state.fall === 1 ? 3.35 + Math.random() * 0.35 : state.motionG;

    this.publishSimulation(false);
  }

  private publishSimulation(resetHistory: boolean): void {
    const state = this.simulation;
    const rssi = Math.round(state.rssi);
    const linkState = getLinkState(rssi, this.configuration.tetherThreshold);
    const history = resetHistory
      ? [rssi]
      : [...this.snapshot.signalHistory, rssi].slice(-30);
    const now = Date.now();

    this.setSnapshot({
      source: 'simulation',
      wearerId: this.configuration.wearerId,
      deviceName: getWearer(this.configuration.wearerId).bandName,
      firmware: getWearer(this.configuration.wearerId).firmware,
      connected: true,
      bleAvailable: true,
      scanning: false,
      linkReady: true,
      linkState,
      rssi,
      smoothedRssi: rssi,
      proximityZone: getProximityZone(rssi, this.configuration.tetherThreshold),
      distanceMeters: estimateDistanceMeters(rssi),
      battery: Math.round(state.battery * 10) / 10,
      charging: false,
      activity: state.activity,
      inactivitySeconds: state.inactivitySeconds,
      steps: state.steps,
      motionG: Math.round(state.motionG * 100) / 100,
      fall: state.fall,
      sos: state.sos,
      lastPacketAt: now,
      signalHistory: history,
      error: null,
    });
  }

  triggerSimulatedFall(): void {
    if (this.configuration.mode !== 'simulation') {
      return;
    }
    this.simulation.fall = 1;
    this.simulation.motionG = 3.6;
    this.publishSimulation(false);
  }

  triggerSimulatedSos(): void {
    if (this.configuration.mode !== 'simulation') {
      return;
    }
    this.simulation.sos = 1;
    this.publishSimulation(false);
  }

  triggerSimulatedWander(): void {
    if (this.configuration.mode !== 'simulation') {
      return;
    }
    this.simulation.wander = true;
    this.simulation.rssi = Math.min(this.simulation.rssi, -88);
    this.publishSimulation(false);
  }

  resetSimulation(): void {
    if (this.configuration.mode !== 'simulation') {
      return;
    }
    const battery = this.simulation.battery;
    const steps = this.simulation.steps;
    this.simulation = {
      rssi: -56,
      battery,
      steps,
      activity: 'walking',
      inactivitySeconds: 0,
      motionG: 1.08,
      fall: 0,
      sos: 0,
      wander: false,
    };
    this.publishSimulation(true);
  }

  // ---------------------------------------------------------------------------
  // Commands
  // ---------------------------------------------------------------------------

  async buzz(): Promise<boolean> {
    if (this.configuration.mode === 'simulation') {
      this.flashBuzzing();
      return true;
    }

    const sent = await this.writeCommand(COMMAND_BUZZ);
    if (sent) {
      this.flashBuzzing();
    }
    return sent;
  }

  async stopBandAlarm(): Promise<boolean> {
    if (this.configuration.mode === 'simulation') {
      this.setSnapshot({ isBuzzing: false, sos: 0 });
      return true;
    }
    return this.writeCommand(COMMAND_STOP);
  }

  async acknowledgeAlerts(): Promise<void> {
    if (this.configuration.mode === 'simulation') {
      this.simulation.fall = 0;
      this.simulation.sos = 0;
      this.setSnapshot({ fall: 0, sos: 0, isBuzzing: false });
      return;
    }

    await this.writeCommand(COMMAND_STOP);
    this.setSnapshot({ fall: 0, sos: 0, isBuzzing: false });
  }

  async reconnect(): Promise<void> {
    if (this.configuration.mode !== 'live') {
      return;
    }

    this.running = true;
    this.startedMode = 'live';
    this.generation += 1;
    this.stopTransports();
    await this.startLiveScan(this.generation);
  }

  private flashBuzzing(): void {
    if (this.buzzTimeout) {
      clearTimeout(this.buzzTimeout);
    }
    this.setSnapshot({ isBuzzing: true });
    this.buzzTimeout = setTimeout(() => {
      this.buzzTimeout = null;
      this.setSnapshot({ isBuzzing: false });
    }, 1_600);
  }

  private async writeCommand(command: string): Promise<boolean> {
    const device = this.liveDevice;
    const serviceUuid = this.serviceUuid;
    const characteristicUuid = this.characteristicUuid;

    if (!device || !serviceUuid || !characteristicUuid) {
      this.setSnapshot({
        error: 'The band is not connected. Reconnect to send commands.',
      });
      return false;
    }

    const value = Buffer.from(command, 'utf8').toString('base64');
    try {
      await device.writeCharacteristicWithResponseForService(
        serviceUuid,
        characteristicUuid,
        value,
      );
      return true;
    } catch {
      try {
        await device.writeCharacteristicWithoutResponseForService(
          serviceUuid,
          characteristicUuid,
          value,
        );
        return true;
      } catch (error) {
        this.setSnapshot({
          error: `Command failed: ${describeBleError(error)}`,
        });
        return false;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Live BLE
  // ---------------------------------------------------------------------------

  private loadBleManager(): BleManager | null {
    if (this.bleManager) {
      return this.bleManager;
    }

    try {
      // Lazy load so Expo Go (which lacks the native module) can still run
      // the app in simulation mode without touching native BLE APIs.
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- the native module must only load on demand
      const bleModule = require('react-native-ble-plx') as typeof import('react-native-ble-plx');
      this.bleManager = new bleModule.BleManager();
      return this.bleManager;
    } catch {
      return null;
    }
  }

  private async startLiveScan(generation: number): Promise<void> {
    const wearer = getWearer(this.configuration.wearerId);
    const reconnectingFromBle =
      this.snapshot.source === 'ble' && this.snapshot.linkReady;

    this.setSnapshot({
      source: 'ble',
      wearerId: wearer.id,
      deviceName: wearer.bandName,
      firmware: wearer.firmware,
      connected: false,
      scanning: true,
      linkReady: reconnectingFromBle,
      linkState: 'connecting',
      rssi: -100,
      smoothedRssi: -100,
      proximityZone: 'out',
      distanceMeters: 0,
      fall: 0,
      sos: 0,
      isBuzzing: false,
      error: null,
      lastPacketAt: 0,
      signalHistory: [],
      steps: 0,
      motionG: 1,
      activity: 'resting',
      inactivitySeconds: 0,
    });

    const manager = this.loadBleManager();
    if (!manager) {
      this.setSnapshot({
        bleAvailable: false,
        scanning: false,
        connected: false,
        linkState: 'out',
        linkReady: false,
        rssi: -100,
        distanceMeters: 0,
        error:
          'Bluetooth native module unavailable. Run a development build on a physical iPhone to use Live BLE mode.',
      });
      return;
    }

    try {
      await ensureBlePermissions();
      if (!this.isCurrent(generation)) {
        return;
      }

      const state = await manager.state();
      if (!this.isCurrent(generation)) {
        return;
      }

      if (state !== 'PoweredOn') {
        const poweredOn = await this.waitForPoweredOn(manager, 8_000);
        if (!this.isCurrent(generation)) {
          return;
        }
        if (!poweredOn) {
          throw new Error(
            'Bluetooth is off. Turn on Bluetooth in Control Centre and try again.',
          );
        }
      }

      // Prefer the connectable GATT band (full telemetry + BUZZ/STOP).
      // If an Apple Offline Finding key is configured, fall back to a
      // scan-only beacon match only when GATT is not found.
      await this.startGattScan(manager, generation);
    } catch (error) {
      if (this.isCurrent(generation)) {
        this.failLive(describeBleError(error));
      }
    }
  }

  private async startGattScan(
    manager: BleManager,
    generation: number,
  ): Promise<void> {
    await manager.startDeviceScan(
      null,
      { allowDuplicates: false },
      (error: BleError | null, device: Device | null) => {
        if (!this.isCurrent(generation)) {
          void manager.stopDeviceScan().catch(() => undefined);
          return;
        }

        if (error) {
          this.failLive(describeBleError(error));
          return;
        }

        if (!device) {
          return;
        }

        const name = device.localName ?? device.name ?? '';
        if (!name.toLowerCase().includes(BLE_DEVICE_NAME.toLowerCase())) {
          return;
        }

        void manager.stopDeviceScan().catch(() => undefined);
        if (this.scanTimeout) {
          clearTimeout(this.scanTimeout);
          this.scanTimeout = null;
        }
        void this.attachDevice(device, generation);
      },
    );

    this.scanTimeout = setTimeout(() => {
      if (this.liveDevice || !this.isCurrent(generation)) {
        return;
      }
      void manager.stopDeviceScan().catch(() => undefined);
      // If a beacon-only fallback is active (or matched), don't nuke its state.
      if (this.beaconKey && this.beaconLastSeenAt > 0) {
        this.setSnapshot({
          scanning: false,
          error:
            'GATT band not found (beacon proximity is active). Flash telemetry firmware for fall/SOS/activity.',
        });
        return;
      }
      this.setSnapshot({
        scanning: false,
        error: `No ${BLE_DEVICE_NAME} found nearby. Keep the band awake and within range.`,
        linkState: 'out',
        proximityZone: 'out',
      });
    }, BLE_SCAN_TIMEOUT_MS);
  }

  /**
   * Scan-only path for the Macless Haystack / OpenHaystack beacon firmware.
   * The beacon is non-connectable: we match Apple manufacturer data against
   * the configured advertisement key and treat the advertisement RSSI as the
   * proximity signal.
   */
  private startBeaconScan(manager: BleManager, generation: number): void {
    const key = this.beaconKey;
    if (!key) {
      return;
    }

    this.beaconLastSeenAt = 0;
    this.beaconSmoothedRssi = null;
    this.beaconLastPublishAt = 0;

    this.setSnapshot({
      source: 'ble',
      deviceName: 'MyCareGuard Beacon',
      firmware: 'Macless Haystack · ESP32-C3',
      connected: false,
      bleAvailable: true,
      scanning: true,
      linkReady: false,
      linkState: 'connecting',
      rssi: -100,
      smoothedRssi: -100,
      proximityZone: 'out',
      distanceMeters: 0,
      fall: 0,
      sos: 0,
      isBuzzing: false,
      error: null,
      lastPacketAt: 0,
      signalHistory: [],
      steps: 0,
      motionG: 1,
      activity: 'resting',
      inactivitySeconds: 0,
    });

    void manager
      .startDeviceScan(
        null,
        { allowDuplicates: true },
        (error: BleError | null, device: Device | null) => {
          if (!this.isCurrent(generation)) {
            void manager.stopDeviceScan().catch(() => undefined);
            return;
          }

          if (error) {
            this.failLive(describeBleError(error));
            return;
          }

          if (!device || !device.manufacturerData) {
            return;
          }

          const advertisement = parseOfflineFindingAdvertisement(
            device.manufacturerData,
          );
          if (!advertisement || !advertisementMatchesKey(advertisement, key)) {
            return;
          }

          const now = Date.now();
          this.beaconLastSeenAt = now;
          const sample =
            typeof device.rssi === 'number' && device.rssi < 0
              ? device.rssi
              : -70;
          this.beaconSmoothedRssi = smoothRssi(
            this.beaconSmoothedRssi,
            sample,
            RSSI_SMOOTHING_ALPHA,
          );

          const wasDisconnected = !this.snapshot.connected;
          if (!wasDisconnected && now - this.beaconLastPublishAt < 400) {
            return;
          }
          this.beaconLastPublishAt = now;

          const smoothed = Math.round(this.beaconSmoothedRssi);
          this.setSnapshot({
            source: 'ble',
            connected: true,
            bleAvailable: true,
            scanning: false,
            linkReady: true,
            rssi: smoothed,
            smoothedRssi: this.beaconSmoothedRssi,
            proximityZone: getProximityZone(
              smoothed,
              this.configuration.tetherThreshold,
            ),
            distanceMeters: estimateDistanceMeters(smoothed),
            linkState: getLinkState(
              smoothed,
              this.configuration.tetherThreshold,
            ),
            lastPacketAt: now,
            signalHistory: [...this.snapshot.signalHistory, smoothed].slice(-30),
            error: null,
          });
        },
      )
      .catch((error: unknown) => {
        if (this.isCurrent(generation)) {
          this.failLive(describeBleError(error));
        }
      });

    this.startBeaconWatchdog(generation);
  }

  private startBeaconWatchdog(generation: number): void {
    if (this.beaconWatchdog) {
      clearInterval(this.beaconWatchdog);
    }

    this.beaconWatchdog = setInterval(() => {
      if (!this.isCurrent(generation) || this.beaconLastSeenAt === 0) {
        return;
      }

      const silentFor = Date.now() - this.beaconLastSeenAt;
      if (silentFor < BLE_BEACON_STALE_MS) {
        return;
      }
      if (!this.snapshot.connected && this.snapshot.proximityZone === 'out') {
        return;
      }

      this.setSnapshot({
        connected: false,
        scanning: true,
        linkState: 'out',
        proximityZone: 'out',
        rssi: -100,
        smoothedRssi: this.beaconSmoothedRssi ?? -100,
        distanceMeters: 250,
        error: 'Beacon signal lost — out of range or powered off.',
      });
    }, 1_000);
  }

  private async waitForPoweredOn(
    manager: BleManager,
    timeoutMs: number,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      let timeout: ReturnType<typeof setTimeout> | null = null;

      const subscription = manager.onStateChange((state) => {
        if (state === 'PoweredOn' && !settled) {
          settled = true;
          subscription.remove();
          if (timeout) {
            clearTimeout(timeout);
          }
          resolve(true);
        }
      }, true);

      timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          subscription.remove();
          resolve(false);
        }
      }, timeoutMs);
    });
  }

  private async attachDevice(device: Device, generation: number): Promise<void> {
    if (this.attaching || !this.isCurrent(generation)) {
      return;
    }

    this.attaching = true;

    try {
      /* Request a larger MTU so the firmware JSON telemetry (up to ~64 bytes)
       * is not truncated to the BLE default of 20 bytes. */
      const connectedDevice = await device.connect({ requestMTU: 256 });
      if (!this.isCurrent(generation)) {
        await connectedDevice.cancelConnection().catch(() => undefined);
        return;
      }

      await connectedDevice.discoverAllServicesAndCharacteristics();
      if (!this.isCurrent(generation)) {
        await connectedDevice.cancelConnection().catch(() => undefined);
        return;
      }

      let resolvedService = BLE_FALLBACK_SERVICE_UUID;
      let resolvedCharacteristic = BLE_CHARACTERISTIC_UUID;

      try {
        const services = await connectedDevice.services();
        for (const service of services) {
          const characteristics = await connectedDevice.characteristicsForService(
            service.uuid,
          );
          const match = characteristics.find((characteristic) =>
            characteristic.uuid
              .toLowerCase()
              .endsWith(BLE_CHARACTERISTIC_UUID.slice(4, 8)),
          );
          if (match) {
            resolvedService = service.uuid;
            resolvedCharacteristic = match.uuid;
            break;
          }
        }
      } catch {
        // Discovery can be incomplete on some firmware builds. Fall back to
        // the documented FFE0/FFE1 profile pair.
      }

      this.liveDevice = connectedDevice;
      this.serviceUuid = resolvedService;
      this.characteristicUuid = resolvedCharacteristic;
      this.liveInactivitySeconds = 0;

      const rssi =
        typeof connectedDevice.rssi === 'number' && connectedDevice.rssi < 0
          ? connectedDevice.rssi
          : -60;

      this.setSnapshot({
        source: 'ble',
        connected: true,
        bleAvailable: true,
        scanning: false,
        linkReady: true,
        rssi: Math.round(rssi),
        distanceMeters: estimateDistanceMeters(rssi),
        linkState: getLinkState(rssi, this.configuration.tetherThreshold),
        lastPacketAt: Date.now(),
        error: null,
      });

      this.disconnectSubscription = connectedDevice.onDisconnected(
        (error: BleError | null) => {
          if (!this.isCurrent(generation)) {
            return;
          }
          this.handleLiveDisconnect(
            error?.message ?? 'The band disconnected from this iPhone.',
          );
        },
      );

      try {
        this.notificationSubscription = connectedDevice.monitorCharacteristicForService(
          resolvedService,
          resolvedCharacteristic,
          (error: BleError | null, characteristic: Characteristic | null) => {
            if (error) {
              this.setSnapshot({
                error: `Telemetry notification error: ${describeBleError(error)}`,
              });
              return;
            }
            this.handleNotification(characteristic?.value ?? null);
          },
        );
      } catch (error) {
        this.setSnapshot({
          error: `Connected, but telemetry subscription failed: ${describeBleError(error)}`,
        });
      }

      this.startRssiPolling(connectedDevice, generation);
    } catch (error) {
      if (this.isCurrent(generation)) {
        this.failLive(
          `Could not connect to ${BLE_DEVICE_NAME}: ${describeBleError(error)}`,
        );
      }
    } finally {
      this.attaching = false;
    }
  }

  private startRssiPolling(device: Device, generation: number): void {
    if (this.rssiInterval) {
      clearInterval(this.rssiInterval);
    }

    this.rssiInterval = setInterval(() => {
      if (this.pollingRssi || !this.isCurrent(generation)) {
        return;
      }
      if (!this.liveDevice || this.liveDevice.id !== device.id) {
        return;
      }

      this.pollingRssi = true;
      void this.liveDevice
        .readRSSI()
        .then((updated) => {
          if (!this.isCurrent(generation) || !this.liveDevice) {
            return;
          }

          if (this.snapshot.activity === 'walking') {
            this.liveInactivitySeconds = 0;
          } else {
            this.liveInactivitySeconds += 1;
          }

          const rssi =
            typeof updated.rssi === 'number'
              ? Math.round(updated.rssi)
              : this.snapshot.rssi;
          const history = [...this.snapshot.signalHistory, rssi].slice(-30);
          this.setSnapshot({
            rssi,
            distanceMeters: estimateDistanceMeters(rssi),
            linkState: getLinkState(rssi, this.configuration.tetherThreshold),
            inactivitySeconds: this.liveInactivitySeconds,
            signalHistory: history,
          });
        })
        .catch(() => {
          // A transient RSSI read failure is reported by onDisconnected.
        })
        .finally(() => {
          this.pollingRssi = false;
        });
    }, BLE_RSSI_POLL_MS);
  }

  private handleNotification(base64Value: string | null): void {
    if (!base64Value) {
      return;
    }

    let raw = '';
    try {
      raw = Buffer.from(base64Value, 'base64').toString('utf8').trim();
    } catch {
      return;
    }

    if (!raw) {
      return;
    }

    try {
      const payload = JSON.parse(raw) as Record<string, unknown>;
      const activity = normalizeActivity(payload.activity);
      const battery = clamp(
        toNumber(payload.bat, this.snapshot.battery),
        0,
        100,
      );
      const fall = payload.fall === 1 || payload.fall === true ? 1 : 0;
      const sos = payload.sos === 1 || payload.sos === true ? 1 : 0;

      if (activity === 'walking') {
        this.liveInactivitySeconds = 0;
      }

      const motionG = clamp(toNumber(payload.g, this.snapshot.motionG), 0, 16);

      this.setSnapshot({
        activity,
        battery: Math.round(battery * 10) / 10,
        fall,
        sos,
        motionG: Math.round(motionG * 100) / 100,
        inactivitySeconds: this.liveInactivitySeconds,
        lastPacketAt: Date.now(),
        linkReady: true,
        error: null,
      });
    } catch {
      this.setSnapshot({
        error: `Malformed telemetry packet: ${raw.slice(0, 48)}`,
      });
    }
  }

  private handleLiveDisconnect(message: string): void {
    this.clearLiveTimers();
    this.notificationSubscription?.remove();
    this.notificationSubscription = null;
    this.disconnectSubscription?.remove();
    this.disconnectSubscription = null;
    this.liveDevice = null;
    this.serviceUuid = null;
    this.characteristicUuid = null;

    this.setSnapshot({
      connected: false,
      rssi: -100,
      distanceMeters: 250,
      linkState: 'out',
      inactivitySeconds: this.liveInactivitySeconds,
      error: message,
    });

    if (!this.running || this.configuration.mode !== 'live') {
      return;
    }

    const generation = this.generation;
    this.reconnectTimeout = setTimeout(() => {
      this.reconnectTimeout = null;
      if (this.isCurrent(generation)) {
        void this.startLiveScan(generation);
      }
    }, BLE_RECONNECT_DELAY_MS);
  }

  private failLive(message: string): void {
    this.setSnapshot({
      source: 'ble',
      connected: false,
      scanning: false,
      linkState: 'out',
      error: message,
    });
  }

  private isCurrent(generation: number): boolean {
    return (
      this.running &&
      this.configuration.mode === 'live' &&
      generation === this.generation
    );
  }

  private stopTransports(): void {
    if (this.simulationInterval) {
      clearInterval(this.simulationInterval);
      this.simulationInterval = null;
    }
    if (this.beaconWatchdog) {
      clearInterval(this.beaconWatchdog);
      this.beaconWatchdog = null;
    }
    this.beaconLastSeenAt = 0;
    this.beaconLastPublishAt = 0;
    this.beaconSmoothedRssi = null;
    this.clearLiveTimers();

    this.notificationSubscription?.remove();
    this.notificationSubscription = null;
    this.disconnectSubscription?.remove();
    this.disconnectSubscription = null;

    const manager = this.bleManager;
    if (manager) {
      void manager.stopDeviceScan().catch(() => undefined);
    }

    const device = this.liveDevice;
    this.liveDevice = null;
    this.serviceUuid = null;
    this.characteristicUuid = null;
    this.attaching = false;
    this.pollingRssi = false;

    if (device) {
      void device.cancelConnection().catch(() => undefined);
    }
  }

  private clearLiveTimers(): void {
    if (this.rssiInterval) {
      clearInterval(this.rssiInterval);
      this.rssiInterval = null;
    }
    if (this.scanTimeout) {
      clearTimeout(this.scanTimeout);
      this.scanTimeout = null;
    }
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.buzzTimeout) {
      clearTimeout(this.buzzTimeout);
      this.buzzTimeout = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Snapshot plumbing
  // ---------------------------------------------------------------------------

  private setSnapshot(patch: Partial<Telemetry>): void {
    const now = Date.now();
    this.snapshot = {
      ...this.snapshot,
      ...patch,
      updatedAt: now,
      isBuzzing: patch.isBuzzing ?? this.snapshot.isBuzzing,
    };
    this.emit();
  }

  private emit(): void {
    for (const listener of Array.from(this.listeners)) {
      listener(this.snapshot);
    }
  }
}

export const deviceService = new DeviceService();
