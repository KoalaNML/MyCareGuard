import type { GeoPoint, LocationReport } from '../types';

export const EARTH_RADIUS_METERS = 6_371_000;
const METERS_PER_DEGREE_LAT = 111_320;

export function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function offsetGeoPoint(
  origin: GeoPoint,
  eastMeters: number,
  northMeters: number,
): GeoPoint {
  const latitude = origin.latitude + northMeters / METERS_PER_DEGREE_LAT;
  const longitude =
    origin.longitude +
    eastMeters /
      (METERS_PER_DEGREE_LAT * Math.cos(toRadians(origin.latitude)));

  return { latitude, longitude };
}

export function trailDistanceMeters(reports: LocationReport[]): number {
  if (reports.length < 2) {
    return 0;
  }

  let total = 0;
  for (let index = 1; index < reports.length; index += 1) {
    total += haversineMeters(
      { latitude: reports[index - 1].lat, longitude: reports[index - 1].lng },
      { latitude: reports[index].lat, longitude: reports[index].lng },
    );
  }
  return total;
}

export function bearingDegrees(from: GeoPoint, to: GeoPoint): number {
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const dLng = toRadians(to.longitude - from.longitude);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return (Math.atan2(y, x) * 180) / Math.PI;
}

export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
