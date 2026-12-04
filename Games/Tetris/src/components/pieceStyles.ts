import type { CSSProperties } from 'react';
import type { TetrominoType } from '../utils/tetrisLogic';

export type ResinPieceId = TetrominoType | 'G';

interface ResinPaletteEntry {
  base: string;
  light: string;
  dark: string;
  ghostBorder: string;
  ghostFill: string;
}

/**
 * Warm studio-calibrated bakelite/resin tetromino palette.
 * High shape/hue separation against the matte-charcoal well without neon glare.
 */
export const RESIN_PALETTE: Record<ResinPieceId, ResinPaletteEntry> = {
  I: {
    base: '#318ea3',
    light: '#5fb7ca',
    dark: '#206575',
    ghostBorder: 'rgba(95, 183, 202, 0.62)',
    ghostFill: 'rgba(49, 142, 163, 0.14)',
  },
  O: {
    base: '#d4a02c',
    light: '#ecc566',
    dark: '#9b6e16',
    ghostBorder: 'rgba(236, 197, 102, 0.62)',
    ghostFill: 'rgba(212, 160, 44, 0.14)',
  },
  T: {
    base: '#8d5b97',
    light: '#b584be',
    dark: '#613a69',
    ghostBorder: 'rgba(181, 132, 190, 0.62)',
    ghostFill: 'rgba(141, 91, 151, 0.14)',
  },
  S: {
    base: '#4b9b6d',
    light: '#7ac499',
    dark: '#306d4a',
    ghostBorder: 'rgba(122, 196, 153, 0.62)',
    ghostFill: 'rgba(75, 155, 109, 0.14)',
  },
  Z: {
    base: '#c75246',
    light: '#e28177',
    dark: '#8f3229',
    ghostBorder: 'rgba(226, 129, 119, 0.62)',
    ghostFill: 'rgba(199, 82, 70, 0.14)',
  },
  J: {
    base: '#406da8',
    light: '#6f9ad0',
    dark: '#284975',
    ghostBorder: 'rgba(111, 154, 208, 0.62)',
    ghostFill: 'rgba(64, 109, 168, 0.14)',
  },
  L: {
    base: '#d47434',
    light: '#ec9f6a',
    dark: '#984c1b',
    ghostBorder: 'rgba(236, 159, 106, 0.62)',
    ghostFill: 'rgba(212, 116, 52, 0.14)',
  },
  G: {
    base: '#686d73',
    light: '#898f96',
    dark: '#484c52',
    ghostBorder: 'rgba(148, 154, 160, 0.5)',
    ghostFill: 'rgba(104, 109, 115, 0.14)',
  },
};

export function resinBlockStyle(type: ResinPieceId): CSSProperties {
  const swatch = RESIN_PALETTE[type];
  return {
    background: `linear-gradient(145deg, ${swatch.light} 0%, ${swatch.base} 38%, ${swatch.dark} 100%)`,
  };
}

export function ghostBlockStyle(type: TetrominoType): CSSProperties {
  const swatch = RESIN_PALETTE[type];
  return {
    backgroundColor: swatch.ghostFill,
    borderColor: swatch.ghostBorder,
  };
}
