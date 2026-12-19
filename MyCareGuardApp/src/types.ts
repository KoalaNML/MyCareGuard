import type { ColorScheme } from './theme';

export type WearerId = 'grandpa' | 'aisyah';
export type ActivityState = 'walking' | 'resting' | 'inactive';
export type AppMode = 'simulation' | 'live';
export type TetherSensitivity = 'near' | 'medium' | 'far';
export type FallSensitivity = 'low' | 'balanced' | 'high';
export type LinkState = 'tethered' | 'weak' | 'out' | 'connecting';
export type ProximityZone = 'immediate' | 'near' | 'far' | 'out';
export type DataSource = 'simulation' | 'ble';
export type LocationSource = 'live' | 'mock' | 'idle';
export type TabId = 'live' | 'map' | 'settings';
export type AlertKind = 'fall' | 'sos' | 'tether';
export type ToastTone = 'info' | 'success' | 'warning' | 'critical';

export interface Wearer {
  id: WearerId;
  name: string;
  shortName: string;
  initials: string;
  years: string;
  relation: string;
  accent: string;
  bandName: string;
  bandSerial: string;
  firmware: string;
  baselineBattery: number;
  baselineSteps: number;
  baseLocation: {
    latitude: number;
    longitude: number;
    address: string;
  };
  geofenceRadius: number;
}

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface LocationReport {
  id: string;
  lat: number;
  lng: number;
  timestamp: number;
  confidence: number;
  address: string;
  source: 'live' | 'mock';
}

export interface Telemetry {
  source: DataSource;
  wearerId: WearerId;
  deviceName: string;
  firmware: string;
  connected: boolean;
  bleAvailable: boolean;
  scanning: boolean;
  linkReady: boolean;
  linkState: LinkState;
  rssi: number;
  /** Exponential moving average of the RSSI samples. */
  smoothedRssi: number;
  proximityZone: ProximityZone;
  distanceMeters: number;
  battery: number;
  charging: boolean;
  activity: ActivityState;
  inactivitySeconds: number;
  steps: number;
  motionG: number;
  fall: 0 | 1;
  sos: 0 | 1;
  isBuzzing: boolean;
  lastPacketAt: number;
  updatedAt: number;
  signalHistory: number[];
  error: string | null;
}

export interface AppSettings {
  wearerId: WearerId;
  mode: AppMode;
  tetherSensitivity: TetherSensitivity;
  fallSensitivity: FallSensitivity;
  haystackEndpoint: string;
  haystackAccessoryId: string;
  haystackApiKey: string;
  /** Base64/hex 28-byte Apple Offline Finding advertisement key. */
  haystackAdvertisementKey: string;
  /** Base64 28-byte P-224 private key used to decrypt Find My reports. */
  haystackPrivateKey: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  themeMode: ColorScheme | 'system';
}

export interface EmergencyAlert {
  id: string;
  kind: AlertKind;
  title: string;
  summary: string;
  detectedAt: number;
  wearerId: WearerId;
  wearerName: string;
  latitude: number;
  longitude: number;
  address: string;
  confidence: number;
  acknowledgedAt?: number;
}

export interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface HaystackFetchResult {
  reports: LocationReport[];
  source: Exclude<LocationSource, 'idle'>;
  fetchedAt: number;
  latencyMs: number;
  error?: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  reportCount: number;
  source: Exclude<LocationSource, 'idle'>;
  message: string;
}

export interface FinderState {
  latest: LocationReport | null;
  reports: LocationReport[];
  breadcrumb: LocationReport[];
  source: LocationSource;
  loading: boolean;
  refreshing: boolean;
  lastFetchedAt: number | null;
  latencyMs: number | null;
  error: string | null;
}

export interface TetherOption {
  id: TetherSensitivity;
  label: string;
  rangeLabel: string;
  rssi: number;
  description: string;
}

export interface FallSensitivityOption {
  id: FallSensitivity;
  label: string;
  description: string;
  impactThreshold: number;
}

export interface ThemeState {
  mode: 'system' | 'light' | 'dark';
  scheme: ColorScheme;
}
