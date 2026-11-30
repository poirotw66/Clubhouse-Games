/**
 * Wave-tier biome definitions for Clockwork Keep.
 * Pure data and helpers safe for headless Node checks (no DOM, no randomness).
 */

export type BiomeId =
  | 'ash-workshop'
  | 'frost-clocktower'
  | 'ember-forge'
  | 'void-foundry';

export type BiomeParticleStyle = 'dust' | 'frost' | 'ember' | 'void';

export interface BiomeConfig {
  id: BiomeId;
  /** Traditional Chinese display name shown in the canvas corner badge. */
  name: string;
  /** Subtle ambient overlay applied across the darkened battlefield floor. */
  tintColor: string;
  /** Outer radial vignette tint matching the biome atmosphere. */
  vignetteColor: string;
  /** Accent hue for the biome badge and atmospheric highlights. */
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  particleStyle: BiomeParticleStyle;
  particleColors: readonly string[];
}

export const WAVES_PER_BIOME = 5;

export const BIOMES: readonly BiomeConfig[] = [
  {
    id: 'ash-workshop',
    name: '煤煙工坊',
    tintColor: 'rgba(130, 82, 34, 0.13)',
    vignetteColor: 'rgba(14, 9, 4, 0.68)',
    accentColor: '#f59e0b',
    badgeBg: 'rgba(24, 16, 8, 0.84)',
    badgeText: '#fde68a',
    particleStyle: 'dust',
    particleColors: ['#fbbf24', '#d97706', '#fde68a'],
  },
  {
    id: 'frost-clocktower',
    name: '霜凍鐘樓',
    tintColor: 'rgba(56, 189, 248, 0.14)',
    vignetteColor: 'rgba(6, 18, 32, 0.7)',
    accentColor: '#38bdf8',
    badgeBg: 'rgba(8, 22, 36, 0.86)',
    badgeText: '#bae6fd',
    particleStyle: 'frost',
    particleColors: ['#e0f2fe', '#7dd3fc', '#38bdf8'],
  },
  {
    id: 'ember-forge',
    name: '餘燼熔爐',
    tintColor: 'rgba(234, 88, 12, 0.15)',
    vignetteColor: 'rgba(30, 9, 4, 0.7)',
    accentColor: '#fb923c',
    badgeBg: 'rgba(34, 12, 6, 0.86)',
    badgeText: '#fed7aa',
    particleStyle: 'ember',
    particleColors: ['#fb923c', '#f97316', '#fde047'],
  },
  {
    id: 'void-foundry',
    name: '虛空鑄廠',
    tintColor: 'rgba(139, 92, 246, 0.15)',
    vignetteColor: 'rgba(15, 8, 30, 0.72)',
    accentColor: '#a78bfa',
    badgeBg: 'rgba(20, 12, 38, 0.86)',
    badgeText: '#ddd6fe',
    particleStyle: 'void',
    particleColors: ['#c4b5fd', '#a78bfa', '#5eead4'],
  },
] as const;

/**
 * Returns the 0-based cycling biome tier index for a given wave number.
 * Wave 0 (pre-wave prep) and waves 1-5 map to tier 0; every 5 waves advances.
 */
export function getBiomeTierIndex(wave: number): number {
  const normalizedWave = Math.max(1, Math.floor(wave));
  return Math.floor((normalizedWave - 1) / WAVES_PER_BIOME) % BIOMES.length;
}

/** Returns the active biome configuration for the current wave. */
export function getBiomeForWave(wave: number): BiomeConfig {
  return BIOMES[getBiomeTierIndex(wave)];
}

/** Formats the active 5-wave range in Traditional Chinese for the corner badge. */
export function formatBiomeWaveRange(wave: number): string {
  const normalizedWave = Math.max(1, Math.floor(wave));
  const block = Math.floor((normalizedWave - 1) / WAVES_PER_BIOME);
  const start = block * WAVES_PER_BIOME + 1;
  const end = start + WAVES_PER_BIOME - 1;
  return `第 ${start}–${end} 波`;
}
