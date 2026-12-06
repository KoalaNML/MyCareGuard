import { RSSI_PATH_LOSS_EXPONENT, RSSI_TX_POWER } from '../constants';
import type { ActivityState, LinkState } from '../types';
import { clamp } from './geo';

export function estimateDistanceMeters(rssi: number): number {
  const safeRssi = clamp(rssi, -100, -30);
  const exponent = (RSSI_TX_POWER - safeRssi) / (10 * RSSI_PATH_LOSS_EXPONENT);
  const meters = 10 ** exponent;
  return clamp(meters, 0.3, 250);
}

export function getLinkState(rssi: number, threshold: number): LinkState {
  if (rssi >= threshold) {
    return 'tethered';
  }
  if (rssi >= threshold - 10) {
    return 'weak';
  }
  return 'out';
}

export function distanceParts(meters: number): { value: string; unit: string } {
  if (meters >= 1000) {
    return { value: (meters / 1000).toFixed(1), unit: 'km' };
  }
  if (meters >= 10) {
    return { value: String(Math.round(meters)), unit: 'm' };
  }
  return { value: meters.toFixed(1), unit: 'm' };
}

export function formatDistance(meters: number): string {
  const { value, unit } = distanceParts(meters);
  return `${value} ${unit}`;
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const seconds = Math.floor(Math.max(0, now - timestamp) / 1000);

  if (seconds < 10) {
    return 'just now';
  }
  if (seconds < 60) {
    return `${seconds} secs ago`;
  }

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes} min${minutes === 1 ? '' : 's'} ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  }

  const days = Math.floor(hours / 24);
  if (days === 1) {
    return 'yesterday';
  }
  if (days < 7) {
    return `${days} days ago`;
  }

  return new Date(timestamp).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });
}

export function formatShortRelative(
  timestamp: number,
  now = Date.now(),
): string {
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h`;
  }
  return `${Math.floor(hours / 24)}d`;
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  if (safe < 60) {
    return `${safe}s`;
  }
  const minutes = Math.floor(safe / 60);
  if (minutes < 60) {
    return `${minutes}m ${pad(safe % 60)}s`;
  }
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${pad(minutes % 60)}m`;
}

export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
}

export function formatClock(timestamp: number, withSeconds = false): string {
  const date = new Date(timestamp);
  const base = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return withSeconds ? `${base}:${pad(date.getSeconds())}` : base;
}

export function formatExactTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const weekday = date.toLocaleDateString(undefined, { weekday: 'short' });
  const day = date.getDate();
  const month = date.toLocaleDateString(undefined, { month: 'short' });
  return `${weekday}, ${day} ${month} · ${formatClock(timestamp, true)}`;
}

export function formatConfidence(radiusMeters: number): string {
  if (radiusMeters >= 1000) {
    return `±${(radiusMeters / 1000).toFixed(1)} km`;
  }
  return `±${Math.round(radiusMeters)} m`;
}

export function gpsConfidenceScore(radiusMeters: number): number {
  return Math.round(clamp(100 - radiusMeters * 1.55, 58, 98));
}

export function formatCoordinates(latitude: number, longitude: number): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

export function formatCoordinatePair(
  latitude: number,
  longitude: number,
): string {
  const latHemisphere = latitude >= 0 ? 'N' : 'S';
  const lngHemisphere = longitude >= 0 ? 'E' : 'W';
  return `${Math.abs(latitude).toFixed(5)}° ${latHemisphere}  ·  ${Math.abs(
    longitude,
  ).toFixed(5)}° ${lngHemisphere}`;
}

export function formatSteps(steps: number): string {
  return String(Math.max(0, Math.round(steps))).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ',',
  );
}

export function sanitizePhoneNumber(phone: string): string {
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  return hasPlus ? `+${digits}` : digits;
}

export function isValidPhoneNumber(phone: string): boolean {
  return sanitizePhoneNumber(phone).replace(/\D/g, '').length >= 7;
}

export function activityLabel(activity: ActivityState): string {
  switch (activity) {
    case 'walking':
      return 'Walking';
    case 'resting':
      return 'Resting';
    case 'inactive':
      return 'Prolonged Inactivity';
    default:
      return 'Resting';
  }
}

export function activityDescription(activity: ActivityState): string {
  switch (activity) {
    case 'walking':
      return 'Steady gait detected by the GY-521.';
    case 'resting':
      return 'Low movement — seated or taking a pause.';
    case 'inactive':
      return 'No meaningful motion detected for a while.';
    default:
      return 'Low movement — seated or taking a pause.';
  }
}

export function linkLabel(linkState: LinkState): string {
  switch (linkState) {
    case 'tethered':
      return 'BLE Tethered';
    case 'weak':
      return 'Weak Signal';
    case 'out':
      return 'Out of Range';
    case 'connecting':
      return 'Connecting';
    default:
      return 'BLE Tethered';
  }
}

export function titleCase(value: string): string {
  return value.length
    ? `${value.charAt(0).toUpperCase()}${value.slice(1)}`
    : value;
}

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
