import type { Wearer, WearerId } from '../types';

export const WEARERS: Record<WearerId, Wearer> = {
  grandpa: {
    id: 'grandpa',
    name: 'Grandpa Ahmad',
    shortName: 'Grandpa',
    initials: 'GA',
    years: '78 years',
    relation: 'Grandfather',
    accent: '#0D9488',
    bandName: 'MyCareGuard-Band',
    bandSerial: 'MCG-C3-8F21',
    firmware: 'Bluedroid · ESP-IDF v6.1.1',
    baselineBattery: 87,
    baselineSteps: 2_146,
    baseLocation: {
      latitude: 5.35657,
      longitude: 100.30129,
      address: 'Jalan Sungai Dua, Gelugor, 11700 George Town, Penang',
    },
    geofenceRadius: 130,
  },
  aisyah: {
    id: 'aisyah',
    name: 'Aisyah',
    shortName: 'Aisyah',
    initials: 'A',
    years: '9 years',
    relation: 'Granddaughter',
    accent: '#7C3AED',
    bandName: 'MyCareGuard-Band',
    bandSerial: 'MCG-C3-A417',
    firmware: 'Bluedroid · ESP-IDF v6.1.1',
    baselineBattery: 64,
    baselineSteps: 4_508,
    baseLocation: {
      latitude: 5.34872,
      longitude: 100.30561,
      address: 'Jalan Sultan Azlan Shah, Gelugor, 11700 George Town, Penang',
    },
    geofenceRadius: 180,
  },
};

export const WEARER_LIST: Wearer[] = [WEARERS.grandpa, WEARERS.aisyah];

export function getWearer(id: WearerId): Wearer {
  return WEARERS[id] ?? WEARERS.grandpa;
}
