import type { TowerType } from '../game/constants';
import type { Enemy } from '../game/types';

const cache = new Map<string, HTMLImageElement>();

const TOWER_TYPES: readonly TowerType[] = [
  'crossbow',
  'grinder',
  'frost',
  'coil',
  'hammer',
  'mortar',
];

const ENEMY_TYPES: readonly Enemy['type'][] = [
  'grunt',
  'runner',
  'ironclad',
  'kite',
  'gearbug',
  'bloater',
  'shellbug',
  'boss',
];

function createHeadlessPlaceholder(): HTMLImageElement {
  return {
    complete: false,
    naturalWidth: 0,
    naturalHeight: 0,
    src: '',
    decoding: 'async',
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLImageElement;
}

function load(path: string): HTMLImageElement {
  let img = cache.get(path);
  if (!img) {
    if (typeof Image === 'undefined') {
      img = createHeadlessPlaceholder();
    } else {
      img = new Image();
      img.decoding = 'async';
      const base = import.meta.env?.BASE_URL ?? '/';
      img.src = `${base}${path}`;
    }
    cache.set(path, img);
  }
  return img;
}

export function towerSprite(type: TowerType): HTMLImageElement {
  return load(`towers/${type}.jpg`);
}

export function towerTransparentSprite(type: TowerType): HTMLImageElement {
  return load(`towers/${type}-sprite.png`);
}

export function enemySprite(type: Enemy['type']): HTMLImageElement {
  return load(`enemies/${type}.jpg`);
}

export function enemyTransparentSprite(type: Enemy['type']): HTMLImageElement {
  return load(`enemies/${type}-sprite.png`);
}

export function boardFloorImage(): HTMLImageElement {
  return load('board-floor.jpg');
}

/** Draw centered sprite; returns false if not ready yet (caller may fall back). */
export function drawCenteredSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  size: number,
): boolean {
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
  return true;
}

/** Kick off loads so first draw rarely falls back. */
export function preloadBattlefieldSprites(): void {
  if (typeof Image === 'undefined') return;
  boardFloorImage();
  for (const t of TOWER_TYPES) {
    towerTransparentSprite(t);
    towerSprite(t);
  }
  for (const e of ENEMY_TYPES) {
    enemyTransparentSprite(e);
    enemySprite(e);
  }
}
