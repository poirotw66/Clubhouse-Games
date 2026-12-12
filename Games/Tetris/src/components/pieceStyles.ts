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
 * Faceted glass palette shared by the queue, control strip and both boards.
 * High shape/hue separation against the matte-charcoal well without neon glare.
 */
export const RESIN_PALETTE: Record<ResinPieceId, ResinPaletteEntry> = {
  I: {
    base: '#14b9d3',
    light: '#92faff',
    dark: '#1768b1',
    ghostBorder: 'rgba(146, 250, 255, 0.87)',
    ghostFill: 'rgba(20, 185, 211, 0.19)',
  },
  O: {
    base: '#ffb83d',
    light: '#fff297',
    dark: '#c47113',
    ghostBorder: 'rgba(255, 242, 151, 0.87)',
    ghostFill: 'rgba(255, 184, 61, 0.19)',
  },
  T: {
    base: '#ae74ff',
    light: '#edbcff',
    dark: '#6b40bf',
    ghostBorder: 'rgba(237, 188, 255, 0.87)',
    ghostFill: 'rgba(174, 116, 255, 0.19)',
  },
  S: {
    base: '#25cb95',
    light: '#aafbd5',
    dark: '#13896f',
    ghostBorder: 'rgba(170, 251, 213, 0.87)',
    ghostFill: 'rgba(37, 203, 149, 0.19)',
  },
  Z: {
    base: '#ff526a',
    light: '#ffa89d',
    dark: '#b52353',
    ghostBorder: 'rgba(255, 168, 157, 0.87)',
    ghostFill: 'rgba(255, 82, 106, 0.19)',
  },
  J: {
    base: '#5089ff',
    light: '#a1d1ff',
    dark: '#304bb9',
    ghostBorder: 'rgba(161, 209, 255, 0.87)',
    ghostFill: 'rgba(80, 137, 255, 0.19)',
  },
  L: {
    base: '#ff773f',
    light: '#ffd196',
    dark: '#ce4632',
    ghostBorder: 'rgba(255, 209, 150, 0.87)',
    ghostFill: 'rgba(255, 119, 63, 0.19)',
  },
  G: {
    base: '#496894',
    light: '#a6c7f2',
    dark: '#2a4263',
    ghostBorder: 'rgba(148, 154, 160, 0.5)',
    ghostFill: 'rgba(73, 104, 148, 0.19)',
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
