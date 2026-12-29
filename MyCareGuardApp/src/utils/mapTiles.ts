import type { GeoPoint } from '../types';
import { clamp } from './geo';

/** Web Mercator (EPSG:3857) helpers for slippy-map tiles. */
export const TILE_SIZE = 256;
const MAX_LATITUDE = 85.05112878;
const METERS_PER_PIXEL_AT_EQUATOR_Z0 = 156_543.03392804097;

export function worldSize(zoom: number): number {
  return TILE_SIZE * 2 ** zoom;
}

export function lngToWorldX(longitude: number, zoom: number): number {
  return ((longitude + 180) / 360) * worldSize(zoom);
}

export function latToWorldY(latitude: number, zoom: number): number {
  const clamped = clamp(latitude, -MAX_LATITUDE, MAX_LATITUDE);
  const sin = Math.sin((clamped * Math.PI) / 180);
  return (
    (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize(zoom)
  );
}

export function worldXToLng(x: number, zoom: number): number {
  return (x / worldSize(zoom)) * 360 - 180;
}

export function worldYToLat(y: number, zoom: number): number {
  const n = Math.PI * (1 - (2 * y) / worldSize(zoom));
  return (Math.atan(Math.sinh(n)) * 180) / Math.PI;
}

export function metersPerPixel(latitude: number, zoom: number): number {
  return (
    (METERS_PER_PIXEL_AT_EQUATOR_Z0 * Math.cos((latitude * Math.PI) / 180)) /
    2 ** zoom
  );
}

export type BasemapStyle = 'light_all' | 'dark_all';

/** CARTO basemaps built on OpenStreetMap data; no API key required. */
export function tileUrl(
  style: BasemapStyle,
  zoom: number,
  x: number,
  y: number,
): string {
  const subdomain = ['a', 'b', 'c', 'd'][Math.abs(x + y) % 4];
  return `https://${subdomain}.basemaps.cartocdn.com/${style}/${zoom}/${x}/${y}.png`;
}

export function geoBounds(points: GeoPoint[]): {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
} {
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const point of points) {
    minLat = Math.min(minLat, point.latitude);
    maxLat = Math.max(maxLat, point.latitude);
    minLng = Math.min(minLng, point.longitude);
    maxLng = Math.max(maxLng, point.longitude);
  }
  return { minLat, maxLat, minLng, maxLng };
}
