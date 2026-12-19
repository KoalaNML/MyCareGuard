import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_SETTINGS } from '../constants';
import type { AppSettings, FallSensitivity, TetherSensitivity } from '../types';

const SETTINGS_KEY = '@mycareguard/settings/v1';
const ALERT_LOG_KEY = '@mycareguard/alert-log/v1';

const memoryStore = new Map<string, string>();

function isTetherSensitivity(value: unknown): value is TetherSensitivity {
  return value === 'near' || value === 'medium' || value === 'far';
}

function isFallSensitivity(value: unknown): value is FallSensitivity {
  return value === 'low' || value === 'balanced' || value === 'high';
}

function normalizeSettings(
  candidate: Partial<AppSettings> | null | undefined,
): AppSettings {
  if (!candidate || typeof candidate !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  const mode = candidate.mode === 'live' ? 'live' : 'simulation';
  const wearerId = candidate.wearerId === 'aisyah' ? 'aisyah' : 'grandpa';
  const themeMode =
    candidate.themeMode === 'light' || candidate.themeMode === 'dark'
      ? candidate.themeMode
      : 'system';

  return {
    wearerId,
    mode,
    tetherSensitivity: isTetherSensitivity(candidate.tetherSensitivity)
      ? candidate.tetherSensitivity
      : DEFAULT_SETTINGS.tetherSensitivity,
    fallSensitivity: isFallSensitivity(candidate.fallSensitivity)
      ? candidate.fallSensitivity
      : DEFAULT_SETTINGS.fallSensitivity,
    haystackEndpoint:
      typeof candidate.haystackEndpoint === 'string' &&
      candidate.haystackEndpoint.trim().length > 0
        ? candidate.haystackEndpoint.trim()
        : DEFAULT_SETTINGS.haystackEndpoint,
    haystackAccessoryId:
      typeof candidate.haystackAccessoryId === 'string'
        ? candidate.haystackAccessoryId.trim()
        : DEFAULT_SETTINGS.haystackAccessoryId,
    haystackApiKey:
      typeof candidate.haystackApiKey === 'string'
        ? candidate.haystackApiKey
        : '',
    haystackAdvertisementKey:
      typeof candidate.haystackAdvertisementKey === 'string'
        ? candidate.haystackAdvertisementKey.trim()
        : DEFAULT_SETTINGS.haystackAdvertisementKey,
    haystackPrivateKey:
      typeof candidate.haystackPrivateKey === 'string'
        ? candidate.haystackPrivateKey.trim()
        : DEFAULT_SETTINGS.haystackPrivateKey,
    emergencyContactName:
      typeof candidate.emergencyContactName === 'string' &&
      candidate.emergencyContactName.trim().length > 0
        ? candidate.emergencyContactName.trim()
        : DEFAULT_SETTINGS.emergencyContactName,
    emergencyContactPhone:
      typeof candidate.emergencyContactPhone === 'string' &&
      candidate.emergencyContactPhone.trim().length > 0
        ? candidate.emergencyContactPhone.trim()
        : DEFAULT_SETTINGS.emergencyContactPhone,
    themeMode,
  };
}

async function readItem(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return memoryStore.get(key) ?? null;
  }
}

async function writeItem(key: string, value: string): Promise<void> {
  memoryStore.set(key, value);
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // The in-memory mirror keeps the session working in restricted environments.
  }
}

export async function loadStoredSettings(): Promise<AppSettings> {
  const raw = await readItem(SETTINGS_KEY);
  if (!raw) {
    return { ...DEFAULT_SETTINGS };
  }

  try {
    return normalizeSettings(JSON.parse(raw) as Partial<AppSettings>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function persistSettings(settings: AppSettings): Promise<void> {
  await writeItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function clearStoredSettings(): Promise<void> {
  memoryStore.delete(SETTINGS_KEY);
  try {
    await AsyncStorage.removeItem(SETTINGS_KEY);
  } catch {
    // Ignore storage failures — defaults remain available.
  }
}

export async function persistAlertLog(payload: unknown): Promise<void> {
  await writeItem(ALERT_LOG_KEY, JSON.stringify(payload));
}

export async function clearAlertLog(): Promise<void> {
  memoryStore.delete(ALERT_LOG_KEY);
  try {
    await AsyncStorage.removeItem(ALERT_LOG_KEY);
  } catch {
    // Ignore storage failures.
  }
}
