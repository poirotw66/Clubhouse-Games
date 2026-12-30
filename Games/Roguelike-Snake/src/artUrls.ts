import type { RelicId } from './game/types';

export type EnemyArtKind = 'wisp' | 'stalker' | 'spitter' | 'boss';

/** Vite base-aware public path for relic icons. */
export function relicImageUrl(id: RelicId): string {
  return `${import.meta.env.BASE_URL}relics/${id}.jpg`;
}

/** Transparent PNG enemy sprite (primary combat rendering asset). */
export function enemySpriteUrl(kind: EnemyArtKind): string {
  return `${import.meta.env.BASE_URL}enemies/${kind}-sprite.png`;
}

/** Fallback opaque JPEG enemy portrait. */
export function enemyImageUrl(kind: EnemyArtKind): string {
  return `${import.meta.env.BASE_URL}enemies/${kind}.jpg`;
}

export function dungeonFloorUrl(): string {
  return `${import.meta.env.BASE_URL}dungeon-floor.jpg`;
}

export function dungeonWallUrl(): string {
  return `${import.meta.env.BASE_URL}wall.jpg`;
}
