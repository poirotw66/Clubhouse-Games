/**
 * Dynamic highway zones for Cyber Neon Rush.
 * Every ZONE_LENGTH meters the track transitions through a looping triad of zones
 * with distinct palettes, scoring/charge multipliers, track curvature, and hazard mixes.
 */

export type ZoneId = 'highway' | 'empStorm' | 'aurora';

export interface ZoneDef {
  id: ZoneId;
  name: string;
  subtitle: string;
  fogColor: number;
  skyColor: number;
  rimColor: number;
  accentColor: number;
  railLeft: number;
  railRight: number;
  cityPrimary: number;
  citySecondary: number;
  scoreMul: number;
  overclockMul: number;
  curvatureMul: number;
  sweepChance: number;
  trafficChance: number;
}

export const ZONE_LENGTH = 500;

export const ZONES: ZoneDef[] = [
  {
    id: 'highway',
    name: '霓虹幹線',
    subtitle: 'NEON HIGHWAY',
    fogColor: 0x050816,
    skyColor: 0x050816,
    rimColor: 0x22d3ee,
    accentColor: 0xf472b6,
    railLeft: 0x22d3ee,
    railRight: 0xf472b6,
    cityPrimary: 0x22d3ee,
    citySecondary: 0xf472b6,
    scoreMul: 1.0,
    overclockMul: 1.0,
    curvatureMul: 1.0,
    sweepChance: 0.14,
    trafficChance: 0.24,
  },
  {
    id: 'empStorm',
    name: '電波風暴',
    subtitle: 'EMP STORM',
    fogColor: 0x110728,
    skyColor: 0x13082e,
    rimColor: 0xa855f7,
    accentColor: 0x38bdf8,
    railLeft: 0xa855f7,
    railRight: 0x38bdf8,
    cityPrimary: 0xc084fc,
    citySecondary: 0x22d3ee,
    scoreMul: 1.15,
    overclockMul: 1.5,
    curvatureMul: 1.1,
    sweepChance: 0.42,
    trafficChance: 0.22,
  },
  {
    id: 'aurora',
    name: '極光超速橋',
    subtitle: 'AURORA OVERDRIVE',
    fogColor: 0x041e24,
    skyColor: 0x05252b,
    rimColor: 0x34d399,
    accentColor: 0xfbbf24,
    railLeft: 0x34d399,
    railRight: 0xfbbf24,
    cityPrimary: 0x2dd4bf,
    citySecondary: 0xfacc15,
    scoreMul: 1.5,
    overclockMul: 1.2,
    curvatureMul: 1.35,
    sweepChance: 0.28,
    trafficChance: 0.36,
  },
];

export function getZoneAt(z: number): {
  zone: ZoneDef;
  index: number;
  loop: number;
  zoneNumber: number;
  localProgress: number;
} {
  const safeZ = Math.max(0, z);
  const zoneNumber = Math.max(0, Math.floor(safeZ / ZONE_LENGTH));
  const index = zoneNumber % ZONES.length;
  const loop = Math.floor(zoneNumber / ZONES.length) + 1;
  const localProgress = (safeZ % ZONE_LENGTH) / ZONE_LENGTH;
  return {
    zone: ZONES[index],
    index,
    loop,
    zoneNumber,
    localProgress,
  };
}
