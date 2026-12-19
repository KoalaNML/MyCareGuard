import { Buffer } from 'buffer';
import { sha256 } from '@noble/hashes/sha2.js';

import {
  APPLE_COMPANY_ID,
  OFFLINE_FINDING_LENGTH,
  OFFLINE_FINDING_TYPE,
  RSSI_PATH_LOSS_EXPONENT,
  RSSI_TX_POWER,
} from '../constants';
import type { ProximityZone } from '../types';
import { clamp } from './geo';

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const HEX_PATTERN = /^[0-9a-fA-F]{56}$/;

function normalizeBase64(value: string): string {
  return value.trim().replace(/\s+/g, '');
}

/**
 * Decodes a 28-byte advertisement key. Accepts standard Base64 (the format
 * emitted by `generate_keys.py`) or 56 hex characters.
 */
export function decodeAdvertisementKey(value: string): Uint8Array | null {
  const trimmed = normalizeBase64(value);
  if (!trimmed) {
    return null;
  }

  if (HEX_PATTERN.test(trimmed)) {
    const bytes = new Uint8Array(28);
    for (let index = 0; index < 28; index += 1) {
      bytes[index] = Number.parseInt(trimmed.slice(index * 2, index * 2 + 2), 16);
    }
    return bytes;
  }

  if (!BASE64_PATTERN.test(trimmed)) {
    return null;
  }

  try {
    const buffer = Buffer.from(trimmed, 'base64');
    if (buffer.length !== 28) {
      return null;
    }
    // Reject non-canonical input such as "AAAA" that silently decodes short.
    const canonical = buffer.toString('base64').replace(/=+$/, '');
    if (canonical !== trimmed.replace(/=+$/, '')) {
      return null;
    }
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

export function formatAdvertisementKey(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

/** SHA-256 over the 28-byte advertisement key, Base64 (`ids` for Macless). */
export function hashedAdvertisementKey(bytes: Uint8Array): string {
  return Buffer.from(sha256(bytes)).toString('base64');
}

/** Static BLE address derived by the firmware from the key. */
export function derivedBleAddress(bytes: Uint8Array): string {
  const address = [
    bytes[0] | 0xc0,
    bytes[1],
    bytes[2],
    bytes[3],
    bytes[4],
    bytes[5],
  ];
  return address.map((byte) => byte.toString(16).padStart(2, '0')).join(':');
}

export interface OfflineFindingAdvertisement {
  status: number;
  /** Last 22 bytes of the 28-byte advertisement key. */
  keyTail: Uint8Array;
  /** The two most significant bits of key[0] (`key[0] >> 6`). */
  keyTopBits: number;
  hint: number;
}

/**
 * Parses the manufacturer data Base64 string exposed by react-native-ble-plx.
 *
 * iOS/Android return the manufacturer data without the AD length/type bytes:
 *   4C 00 12 19 <status> <22 key bytes> <key[0] >> 6> <hint>
 */
export function parseOfflineFindingAdvertisement(
  manufacturerData: string,
): OfflineFindingAdvertisement | null {
  const bytes = decodeBase64(manufacturerData);
  if (!bytes || bytes.length < 29) {
    return null;
  }

  if (
    bytes[0] !== (APPLE_COMPANY_ID & 0xff) ||
    bytes[1] !== ((APPLE_COMPANY_ID >> 8) & 0xff) ||
    bytes[2] !== OFFLINE_FINDING_TYPE ||
    bytes[3] !== OFFLINE_FINDING_LENGTH
  ) {
    return null;
  }

  return {
    status: bytes[4],
    keyTail: bytes.slice(5, 27),
    keyTopBits: bytes[27] & 0x03,
    hint: bytes[28],
  };
}

function decodeBase64(value: string): Uint8Array | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const buffer = Buffer.from(trimmed, 'base64');
    return buffer.length > 0 ? new Uint8Array(buffer) : null;
  } catch {
    return null;
  }
}

/** True when the advertisement was produced by the given 28-byte key. */
export function advertisementMatchesKey(
  advertisement: OfflineFindingAdvertisement,
  key: Uint8Array,
): boolean {
  if (key.length !== 28 || advertisement.keyTail.length !== 22) {
    return false;
  }
  for (let index = 0; index < 22; index += 1) {
    if (advertisement.keyTail[index] !== key[index + 6]) {
      return false;
    }
  }
  return advertisement.keyTopBits === key[0] >> 6;
}

/** Exponential moving average used to de-jitter the 100 ms advertisement RSSI. */
export function smoothRssi(
  previous: number | null,
  sample: number,
  alpha: number,
): number {
  if (previous === null || !Number.isFinite(previous)) {
    return sample;
  }
  return previous + alpha * (sample - previous);
}

/**
 * Maps smoothed RSSI onto a human zone. Boundaries are anchored to the
 * configured tether threshold: tethered = immediate/near, weak = far,
 * below the weak band = out of range.
 */
export function getProximityZone(
  rssi: number,
  threshold: number,
): ProximityZone {
  if (rssi >= threshold + 10) {
    return 'immediate';
  }
  if (rssi >= threshold) {
    return 'near';
  }
  if (rssi >= threshold - 10) {
    return 'far';
  }
  return 'out';
}

export const PROXIMITY_ZONE_LABEL: Record<ProximityZone, string> = {
  immediate: 'Immediate',
  near: 'Near',
  far: 'Far',
  out: 'Out of range',
};

export function estimateDistanceFromRssi(rssi: number): number {
  const safeRssi = clamp(rssi, -100, -30);
  const exponent = (RSSI_TX_POWER - safeRssi) / (10 * RSSI_PATH_LOSS_EXPONENT);
  return clamp(10 ** exponent, 0.3, 250);
}
