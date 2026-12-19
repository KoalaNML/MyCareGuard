import { Buffer } from 'buffer';

import {
  HAYSTACK_DEFAULT_ENDPOINT,
  HAYSTACK_REQUEST_TIMEOUT_MS,
  HAYSTACK_TRAIL_HOURS,
} from '../constants';
import { getWearer } from '../data/wearers';
import type {
  ConnectionTestResult,
  HaystackFetchResult,
  LocationReport,
  Wearer,
  WearerId,
} from '../types';
import {
  decodeAdvertisementKey,
  hashedAdvertisementKey,
} from '../utils/beacon';
import { decryptFindMyReport } from '../utils/findMy';
import { isValidCoordinate, offsetGeoPoint } from '../utils/geo';

export interface HaystackConfiguration {
  endpoint: string;
  accessoryId: string;
  apiKey: string;
  advertisementKey: string;
  privateKey: string;
  wearerId: WearerId;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstValue(
  record: UnknownRecord,
  keys: string[],
): unknown {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) {
      return record[key];
    }
  }
  return undefined;
}

function pickNumber(record: UnknownRecord, keys: string[]): number | null {
  const value = firstValue(record, keys);
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function pickString(record: UnknownRecord, keys: string[]): string | null {
  const value = firstValue(record, keys);
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
}

function parseTimestamp(record: UnknownRecord): number {
  const value = firstValue(record, [
    'timestamp',
    'time',
    'reportedAt',
    'reported_at',
    'date',
    'lastSeen',
    'last_seen',
  ]);

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 10_000_000_000 ? value * 1000 : value;
  }

  if (typeof value === 'string') {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) {
      return numeric < 10_000_000_000 ? numeric * 1000 : numeric;
    }
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return Date.now();
}

function resolveAccuracy(record: UnknownRecord): number {
  const direct = pickNumber(record, [
    'accuracy',
    'horizontalAccuracy',
    'accuracyRadius',
    'confidenceRadius',
    'radius',
  ]);
  if (direct !== null && direct > 0 && direct <= 5_000) {
    return direct;
  }

  const confidence = pickNumber(record, ['confidence', 'confidenceScore']);
  if (confidence !== null) {
    if (confidence > 0 && confidence <= 1) {
      return Math.round((6 + (1 - confidence) * 32) * 10) / 10;
    }
    if (confidence > 1 && confidence <= 100) {
      return Math.round((5 + (100 - confidence) * 0.5) * 10) / 10;
    }
  }

  return 15;
}

function extractReportRecords(payload: unknown): unknown[] {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (!isRecord(payload)) {
    return [];
  }

  for (const key of [
    'reports',
    'locations',
    'data',
    'items',
    'results',
    'locationReports',
    'location_reports',
  ]) {
    const value = payload[key];
    if (Array.isArray(value)) {
      return value;
    }
    if (isRecord(value)) {
      const nested = extractReportRecords(value);
      if (nested.length > 0) {
        return nested;
      }
    }
  }

  if (
    firstValue(payload, ['lat', 'latitude', 'lng', 'longitude', 'lon']) !==
    undefined
  ) {
    return [payload];
  }

  return [];
}

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 100_000;
  }
  return hash;
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return `Request timed out after ${HAYSTACK_REQUEST_TIMEOUT_MS / 1000}s.`;
    }
    return error.message;
  }
  return 'The Haystack server did not respond.';
}

const LANDMARKS = [
  'Jalan Sungai Dua, Gelugor, 11700 George Town, Penang',
  'Universiti Sains Malaysia, Minden, 11800 Penang',
  'Queensbay Mall, Persiaran Bayan Indah, 11900 Penang',
  'Sungai Nibong Bus Terminal, 11700 George Town, Penang',
  'Bukit Jambul Complex, 11900 Penang',
  'Tesco Sungai Dua, 11700 George Town, Penang',
  'Jalan Sultan Azlan Shah, Gelugor, 11700 Penang',
  'Penang Bridge, Gelugor approach, Penang',
];

/**
 * Macless Haystack — Apple Find My mesh relay client.
 *
 * Fetches encrypted-location-report decryptions from a self-hosted Docker
 * endpoint. Any network failure automatically falls back to a realistic
 * 24-hour Penang trail so the Find My experience stays fully usable offline.
 */
export class HaystackService {
  private configuration: HaystackConfiguration = {
    endpoint: HAYSTACK_DEFAULT_ENDPOINT,
    accessoryId: 'MCG-ESP32C3-01',
    apiKey: '',
    advertisementKey: '',
    privateKey: '',
    wearerId: 'grandpa',
  };

  configure(configuration: HaystackConfiguration): void {
    this.configuration = { ...configuration };
  }

  getConfiguration(): HaystackConfiguration {
    return { ...this.configuration };
  }

  getWearer(): Wearer {
    return getWearer(this.configuration.wearerId);
  }

  async fetchReports(): Promise<HaystackFetchResult> {
    const startedAt = Date.now();

    try {
      const reports = await this.requestReports();
      if (reports.length === 0) {
        throw new Error('The server returned no location reports.');
      }

      return {
        reports,
        source: 'live',
        fetchedAt: Date.now(),
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      const reports = this.buildMockReports();
      return {
        reports,
        source: 'mock',
        fetchedAt: Date.now(),
        latencyMs: Date.now() - startedAt,
        error: describeError(error),
      };
    }
  }

  async testConnection(): Promise<ConnectionTestResult> {
    const startedAt = Date.now();

    try {
      const reports = await this.requestReports();
      if (reports.length === 0) {
        throw new Error('Connected, but the server returned 0 reports.');
      }

      return {
        ok: true,
        latencyMs: Date.now() - startedAt,
        reportCount: reports.length,
        source: 'live',
        message: `Connected · ${reports.length} reports available`,
      };
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - startedAt,
        reportCount: 0,
        source: 'mock',
        message: describeError(error),
      };
    }
  }

  getMockReports(): LocationReport[] {
    return this.buildMockReports();
  }

  private async requestReports(): Promise<LocationReport[]> {
    const advertisementKey = decodeAdvertisementKey(
      this.configuration.advertisementKey,
    );

    if (advertisementKey && this.configuration.privateKey.trim()) {
      return this.requestAppleReports(advertisementKey);
    }

    return this.requestJsonReports();
  }

  /**
   * Macless Haystack expects `POST {ids: [SHA-256(adv key)], days}` and replies
   * with Apple's encrypted `results[].payload`, which we decrypt locally with
   * the P-224 private key.
   */
  private async requestAppleReports(
    advertisementKey: Uint8Array,
  ): Promise<LocationReport[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
    }, HAYSTACK_REQUEST_TIMEOUT_MS);

    try {
      const endpoint =
        this.configuration.endpoint.trim() || HAYSTACK_DEFAULT_ENDPOINT;
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };

      const apiKey = this.configuration.apiKey.trim();
      if (apiKey) {
        if (apiKey.includes(':')) {
          // Macless endpoint uses HTTP Basic when protected.
          headers.Authorization = `Basic ${Buffer.from(apiKey).toString('base64')}`;
        } else {
          headers.Authorization = `Bearer ${apiKey}`;
          headers['x-api-key'] = apiKey;
        }
      }
      if (this.configuration.accessoryId.trim()) {
        headers['x-accessory-id'] = this.configuration.accessoryId.trim();
      }

      const days = Math.max(1, Math.round(HAYSTACK_TRAIL_HOURS / 24));
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ids: [hashedAdvertisementKey(advertisementKey)],
          days,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Server responded with HTTP ${response.status}.`);
      }

      const payload = (await response.json()) as unknown;
      return this.parseAppleReports(payload);
    } finally {
      clearTimeout(timeout);
    }
  }

  private async requestJsonReports(): Promise<LocationReport[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
    }, HAYSTACK_REQUEST_TIMEOUT_MS);

    try {
      const url = this.buildUrl();
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };

      if (this.configuration.apiKey.trim()) {
        headers.Authorization = `Bearer ${this.configuration.apiKey.trim()}`;
        headers['x-api-key'] = this.configuration.apiKey.trim();
      }
      if (this.configuration.accessoryId.trim()) {
        headers['x-accessory-id'] = this.configuration.accessoryId.trim();
      }

      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Server responded with HTTP ${response.status}.`);
      }

      const payload = (await response.json()) as unknown;
      return this.parseReports(payload);
    } finally {
      clearTimeout(timeout);
    }
  }

  private buildUrl(): string {
    const endpoint =
      this.configuration.endpoint.trim() || HAYSTACK_DEFAULT_ENDPOINT;

    try {
      const url = new URL(endpoint);
      if (this.configuration.accessoryId.trim()) {
        url.searchParams.set('id', this.configuration.accessoryId.trim());
        url.searchParams.set(
          'accessoryId',
          this.configuration.accessoryId.trim(),
        );
      }
      url.searchParams.set('hours', String(HAYSTACK_TRAIL_HOURS));
      return url.toString();
    } catch {
      return endpoint;
    }
  }

  private parseReports(payload: unknown): LocationReport[] {
    const wearer = this.getWearer();
    const records = extractReportRecords(payload);
    const reports: LocationReport[] = [];

    records.forEach((raw, index) => {
      if (!isRecord(raw)) {
        return;
      }

      const latitude =
        pickNumber(raw, ['lat', 'latitude', 'Latitude']) ?? Number.NaN;
      const longitude =
        pickNumber(raw, ['lng', 'lon', 'longitude', 'Longitude']) ??
        Number.NaN;

      if (!isValidCoordinate(latitude, longitude)) {
        return;
      }

      const timestamp = parseTimestamp(raw);
      const address =
        pickString(raw, [
          'address',
          'street',
          'placeName',
          'place_name',
          'label',
          'location',
        ]) ?? wearer.baseLocation.address;

      reports.push({
        id: `live-${timestamp}-${index}-${latitude.toFixed(5)}`,
        lat: latitude,
        lng: longitude,
        timestamp,
        confidence: resolveAccuracy(raw),
        address,
        source: 'live',
      });
    });

    return reports.sort((a, b) => b.timestamp - a.timestamp);
  }

  /**
   * Decrypts Apple Offline Finding reports returned by the Macless endpoint,
   * falling back to any already-decrypted lat/lng fields a custom bridge may
   * include.
   */
  private parseAppleReports(payload: unknown): LocationReport[] {
    const wearer = this.getWearer();
    const privateKey = this.configuration.privateKey.trim();
    const records = extractReportRecords(payload);
    const reports: LocationReport[] = [];

    records.forEach((raw, index) => {
      if (!isRecord(raw)) {
        return;
      }

      const encrypted = pickString(raw, [
        'payload',
        'encryptedPayload',
        'encrypted_payload',
      ]);

      if (encrypted) {
        const location = decryptFindMyReport(encrypted, privateKey);
        if (!location) {
          return;
        }

        reports.push({
          id: `apple-${location.timestamp}-${index}`,
          lat: location.latitude,
          lng: location.longitude,
          timestamp: location.timestamp,
          confidence: location.accuracy,
          address:
            pickString(raw, ['address', 'street', 'placeName', 'label']) ??
            wearer.baseLocation.address,
          source: 'live',
        });
        return;
      }

      // Custom bridge that already returns plain coordinates.
      const latitude =
        pickNumber(raw, ['lat', 'latitude', 'Latitude']) ?? Number.NaN;
      const longitude =
        pickNumber(raw, ['lng', 'lon', 'longitude', 'Longitude']) ??
        Number.NaN;
      if (!isValidCoordinate(latitude, longitude)) {
        return;
      }

      reports.push({
        id: `apple-plain-${index}-${latitude.toFixed(5)}`,
        lat: latitude,
        lng: longitude,
        timestamp: parseTimestamp(raw),
        confidence: resolveAccuracy(raw),
        address:
          pickString(raw, ['address', 'street', 'placeName', 'label']) ??
          wearer.baseLocation.address,
        source: 'live',
      });
    });

    return reports.sort((a, b) => b.timestamp - a.timestamp);
  }

  private buildMockReports(): LocationReport[] {
    const wearer = this.getWearer();
    const origin = wearer.baseLocation;
    const now = Date.now();
    const reportCount = 30;
    const spanMs = HAYSTACK_TRAIL_HOURS * 60 * 60 * 1000;
    const seed = hashString(wearer.id);

    const latestEast = Math.sin(now / 90_000) * 7;
    const latestNorth = Math.cos(now / 110_000) * 6;

    const reports: LocationReport[] = [
      {
        id: `mock-latest-${wearer.id}-${now}`,
        lat: origin.latitude + latestNorth / 111_320,
        lng:
          origin.longitude +
          latestEast /
            (111_320 * Math.cos((origin.latitude * Math.PI) / 180)),
        timestamp: now - 45_000,
        confidence: 12,
        address: origin.address,
        source: 'mock',
      },
    ];

    for (let index = 1; index < reportCount; index += 1) {
      const progress = index / (reportCount - 1);
      const radius = 35 + 265 * progress;
      const angle = seed * 0.013 + progress * Math.PI * 2.35;
      const east =
        Math.cos(angle) * radius * 0.82 +
        Math.sin(progress * 9 + seed) * 18;
      const north =
        Math.sin(angle) * radius * 0.62 +
        Math.cos(progress * 7 + seed) * 16;

      const point = offsetGeoPoint(origin, east, north);
      const timestamp =
        now - 60_000 - progress * spanMs - (index % 4) * 47_000;
      const address =
        Math.abs(east) < 90 && Math.abs(north) < 90
          ? origin.address
          : LANDMARKS[(index + seed) % LANDMARKS.length];

      reports.push({
        id: `mock-${wearer.id}-${index}-${timestamp}`,
        lat: point.latitude,
        lng: point.longitude,
        timestamp,
        confidence: 9 + ((index * 3 + seed) % 22),
        address,
        source: 'mock',
      });
    }

    return reports.sort((a, b) => b.timestamp - a.timestamp);
  }
}

export const haystackService = new HaystackService();
