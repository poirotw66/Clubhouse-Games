/**
 * Cached runtime asset loader for Danmaku-Abyss sprites, portraits, and backdrop textures.
 * Safe in headless/Node environments (returns null when `Image` is unavailable).
 */
import type { BossId } from './cards';

const BASE = './';

const CRAFT_IDS = ['swift', 'cannon', 'stitch', 'aegis'] as const;
const BOSS_IDS: readonly BossId[] = ['lantern', 'tide', 'frost', 'ash', 'abyss'] as const;

const imageCache = new Map<string, HTMLImageElement>();

function loadImage(url: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const cached = imageCache.get(url);
  if (cached) {
    return cached.complete && cached.naturalWidth > 0 ? cached : null;
  }
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  imageCache.set(url, img);
  return null;
}

export function craftSpriteUrl(craftId: string): string {
  const safe = (CRAFT_IDS as readonly string[]).includes(craftId) ? craftId : 'swift';
  return `${BASE}crafts/${safe}-sprite.png`;
}

export function craftPortraitUrl(craftId: string): string {
  const safe = (CRAFT_IDS as readonly string[]).includes(craftId) ? craftId : 'swift';
  return `${BASE}crafts/${safe}.jpg`;
}

export function bossSpriteUrl(bossId: BossId): string {
  return `${BASE}bosses/${bossId}-sprite.png`;
}

export function bossPortraitUrl(bossId: BossId): string {
  return `${BASE}bosses/${bossId}.jpg`;
}

export function titleBgUrl(): string {
  return `${BASE}title-bg.jpg`;
}

export function starfieldUrl(): string {
  return `${BASE}textures/starfield.jpg`;
}

export function craftSpriteImage(craftId: string): HTMLImageElement | null {
  return loadImage(craftSpriteUrl(craftId));
}

export function bossSpriteImage(bossId: BossId): HTMLImageElement | null {
  return loadImage(bossSpriteUrl(bossId));
}

export function bossPortraitImage(bossId: BossId): HTMLImageElement | null {
  return loadImage(bossPortraitUrl(bossId));
}

export function starfieldImage(): HTMLImageElement | null {
  return loadImage(starfieldUrl());
}

/** Pre-warm all battlefield sprites, portraits, and scrolling starfield in the background. */
export function preloadGameAssets(): void {
  if (typeof Image === 'undefined') return;
  loadImage(starfieldUrl());
  for (const id of CRAFT_IDS) {
    loadImage(craftSpriteUrl(id));
    loadImage(craftPortraitUrl(id));
  }
  for (const id of BOSS_IDS) {
    loadImage(bossSpriteUrl(id));
    loadImage(bossPortraitUrl(id));
  }
}
