import type { CSSProperties } from 'react';
import type { TetrominoType } from '../utils/tetrisLogic';

export type ResinPieceId = TetrominoType | 'G';

interface ResinPaletteEntry {
  base: string;
  light: string;
  dark: string;
  glow: string;
  rim: string;
  ghostBorder: string;
  ghostFill: string;
  ghostGlow: string;
}

const BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';

/**
 * Cosmic jewel-faceted crystal palette paired with `public/blocks/*.jpg`.
 * High hue separation and luminous rim lighting inspired by Tetris Effect.
 */
export const RESIN_PALETTE: Record<ResinPieceId, ResinPaletteEntry> = {
  I: {
    base: '#16d6ee',
    light: '#a4fdff',
    dark: '#0c5e9c',
    glow: 'rgba(34, 232, 255, 0.72)',
    rim: 'rgba(176, 252, 255, 0.85)',
    ghostBorder: 'rgba(125, 249, 255, 0.9)',
    ghostFill: 'rgba(22, 214, 238, 0.16)',
    ghostGlow: 'rgba(56, 242, 255, 0.36)',
  },
  O: {
    base: '#ffbe3d',
    light: '#fff4a8',
    dark: '#b8640b',
    glow: 'rgba(255, 202, 74, 0.72)',
    rim: 'rgba(255, 244, 186, 0.88)',
    ghostBorder: 'rgba(255, 232, 133, 0.9)',
    ghostFill: 'rgba(255, 190, 61, 0.16)',
    ghostGlow: 'rgba(255, 206, 92, 0.36)',
  },
  T: {
    base: '#b36eff',
    light: '#f0c8ff',
    dark: '#5d2eb3',
    glow: 'rgba(191, 118, 255, 0.78)',
    rim: 'rgba(241, 206, 255, 0.88)',
    ghostBorder: 'rgba(228, 173, 255, 0.92)',
    ghostFill: 'rgba(179, 110, 255, 0.18)',
    ghostGlow: 'rgba(196, 125, 255, 0.4)',
  },
  S: {
    base: '#20d998',
    light: '#adffe0',
    dark: '#0d785b',
    glow: 'rgba(42, 236, 168, 0.7)',
    rim: 'rgba(182, 255, 228, 0.84)',
    ghostBorder: 'rgba(130, 255, 207, 0.9)',
    ghostFill: 'rgba(32, 217, 152, 0.16)',
    ghostGlow: 'rgba(46, 242, 166, 0.36)',
  },
  Z: {
    base: '#ff4b72',
    light: '#ffb3c0',
    dark: '#a31741',
    glow: 'rgba(255, 79, 121, 0.72)',
    rim: 'rgba(255, 190, 204, 0.86)',
    ghostBorder: 'rgba(255, 148, 170, 0.9)',
    ghostFill: 'rgba(255, 75, 114, 0.16)',
    ghostGlow: 'rgba(255, 86, 128, 0.36)',
  },
  J: {
    base: '#4c8dff',
    light: '#add2ff',
    dark: '#223ea8',
    glow: 'rgba(84, 152, 255, 0.72)',
    rim: 'rgba(184, 218, 255, 0.86)',
    ghostBorder: 'rgba(146, 197, 255, 0.9)',
    ghostFill: 'rgba(76, 141, 255, 0.17)',
    ghostGlow: 'rgba(88, 158, 255, 0.38)',
  },
  L: {
    base: '#ff7d38',
    light: '#ffd59e',
    dark: '#b83c1c',
    glow: 'rgba(255, 134, 66, 0.72)',
    rim: 'rgba(255, 219, 173, 0.86)',
    ghostBorder: 'rgba(255, 193, 128, 0.9)',
    ghostFill: 'rgba(255, 125, 56, 0.16)',
    ghostGlow: 'rgba(255, 145, 76, 0.36)',
  },
  G: {
    base: '#52688a',
    light: '#9bb4d8',
    dark: '#24324c',
    glow: 'rgba(128, 160, 208, 0.28)',
    rim: 'rgba(176, 200, 235, 0.45)',
    ghostBorder: 'rgba(148, 163, 184, 0.5)',
    ghostFill: 'rgba(82, 104, 138, 0.18)',
    ghostGlow: 'rgba(128, 160, 208, 0.22)',
  },
};

export interface ResinBlockOptions {
  /** Emphasizes the currently falling piece with brighter emissive rim bloom. */
  active?: boolean;
  /** Subtle energy boost from level / combo / B2B resonance (0..1). */
  energy?: number;
}

export function blockTextureUrl(type: ResinPieceId): string {
  return `${BASE_URL}blocks/${type.toLowerCase()}.jpg`;
}

export function resinBlockStyle(
  type: ResinPieceId,
  options: ResinBlockOptions = {},
): CSSProperties {
  const swatch = RESIN_PALETTE[type];
  const active = Boolean(options.active);
  const energy = Math.max(0, Math.min(1, options.energy ?? 0));
  const texUrl = blockTextureUrl(type);

  return {
    backgroundImage: `url("${texUrl}"), linear-gradient(145deg, ${swatch.light} 0%, ${swatch.base} 42%, ${swatch.dark} 100%)`,
    backgroundSize: 'cover, cover',
    backgroundPosition: 'center, center',
    backgroundRepeat: 'no-repeat, no-repeat',
    ['--piece-glow' as string]: swatch.glow,
    ['--piece-rim' as string]: swatch.rim,
    ['--piece-base' as string]: swatch.base,
    ['--piece-energy' as string]: active
      ? String(Math.min(1, 0.55 + energy * 0.45))
      : String(energy * 0.75),
  };
}

export function ghostBlockStyle(type: TetrominoType): CSSProperties {
  const swatch = RESIN_PALETTE[type];
  return {
    backgroundColor: swatch.ghostFill,
    borderColor: swatch.ghostBorder,
    boxShadow: `inset 0 0 9px ${swatch.ghostGlow}, 0 0 7px ${swatch.ghostGlow}`,
  };
}
