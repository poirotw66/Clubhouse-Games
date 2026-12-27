// Toy boxer roster — distinct looks + light stat spreads for matchup feel.

export type CharacterId = 'bot' | 'bear' | 'bunny' | 'dino';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  tagline: string;
  body: string;
  accent: string;
  glove: string;
  head: string;
  /** Multiplies jab/hook damage dealt. */
  power: number;
  /** Multiplies move speed. */
  speed: number;
  /** Starting / max health. */
  health: number;
  /** Stamina regen multiplier. */
  staminaRegen: number;
  /** Traditional Chinese name for the L / super signature. */
  signatureName: string;
  signatureBlurb: string;
}

/** Vite base-aware portrait URL for select UI / HUD. Supports playable toys and league opponents. */
export function characterPortraitUrl(id: string): string {
  const base = import.meta.env.BASE_URL ?? '/';
  if (['pillow', 'rush', 'needle', 'feint', 'ironbelly', 'champ'].includes(id)) {
    return `${base}portraits/opponents/${id}.jpg`;
  }
  return `${base}portraits/${id}.jpg`;
}

/** Explicit opponent portrait helper. */
export function opponentPortraitUrl(id: string): string {
  const base = import.meta.env.BASE_URL ?? '/';
  return `${base}portraits/opponents/${id}.jpg`;
}

const ringImageCache = new Map<string, HTMLImageElement>();

function loadRingImage(path: string): HTMLImageElement {
  let img = ringImageCache.get(path);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = `${import.meta.env.BASE_URL ?? '/'}${path}`;
    ringImageCache.set(path, img);
  }
  return img;
}

export function ringSkyImage(): HTMLImageElement {
  return loadRingImage('ring-sky.jpg');
}

export function ringFloorImage(): HTMLImageElement {
  return loadRingImage('ring-floor.jpg');
}

export function fighterBodyImage(id: CharacterId | string, opponentId?: string): HTMLImageElement {
  if (opponentId && ['pillow', 'rush', 'needle', 'feint', 'ironbelly', 'champ'].includes(opponentId)) {
    return loadRingImage(`fighters/opponents/${opponentId}.png`);
  }
  return loadRingImage(`fighters/${id}.png`);
}

let tintCanvas: HTMLCanvasElement | null = null;
let tintCtx: CanvasRenderingContext2D | null = null;

function getTintBuffer(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  if (!tintCanvas) {
    tintCanvas = document.createElement('canvas');
    tintCtx = tintCanvas.getContext('2d');
  }
  if (!tintCtx) return null;
  if (tintCanvas.width !== size || tintCanvas.height !== size) {
    tintCanvas.width = size;
    tintCanvas.height = size;
  }
  return { canvas: tintCanvas, ctx: tintCtx };
}

export interface FighterBodyOptions {
  tintColor?: string;
  tintAlpha?: number;
  scale?: number;
}

/** Crisp transparent full-body vinyl toy figurine anchored with feet at +height/2. */
export function drawFighterBody(
  ctx: CanvasRenderingContext2D,
  id: CharacterId | string,
  _width: number,
  height: number,
  opponentId?: string,
  options?: FighterBodyOptions,
): boolean {
  const img = fighterBodyImage(id, opponentId);
  if (!img.complete || img.naturalWidth === 0) return false;
  const scale = options?.scale ?? 1;
  const drawSize = Math.round(height * 1.48 * scale);
  const dx = -drawSize / 2;
  const dy = height / 2 - drawSize + 4;

  if (options?.tintColor && (options.tintAlpha ?? 0) > 0) {
    const buf = getTintBuffer(drawSize);
    if (buf) {
      buf.ctx.clearRect(0, 0, drawSize, drawSize);
      buf.ctx.globalCompositeOperation = 'source-over';
      buf.ctx.globalAlpha = 1;
      buf.ctx.drawImage(img, 0, 0, drawSize, drawSize);
      buf.ctx.globalCompositeOperation = 'source-atop';
      buf.ctx.fillStyle = options.tintColor;
      buf.ctx.globalAlpha = options.tintAlpha ?? 0.6;
      buf.ctx.fillRect(0, 0, drawSize, drawSize);
      buf.ctx.globalCompositeOperation = 'source-over';
      buf.ctx.globalAlpha = 1;
      ctx.drawImage(buf.canvas, dx, dy, drawSize, drawSize);
      return true;
    }
  }

  ctx.drawImage(img, dx, dy, drawSize, drawSize);
  return true;
}

/** Kick off fighter sprite loads (safe to call often). */
export function preloadFighterBodies(): void {
  for (const id of ['bot', 'bear', 'bunny', 'dino'] as const) fighterBodyImage(id);
  for (const oppId of ['pillow', 'rush', 'needle', 'feint', 'ironbelly', 'champ'] as const) {
    fighterBodyImage('bot', oppId);
  }
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'bot',
    name: '藍拳機器人',
    tagline: '均衡・穩定',
    body: '#3b82f6',
    accent: '#93c5fd',
    glove: '#1d4ed8',
    head: '#e2e8f0',
    power: 1,
    speed: 1,
    health: 100,
    staminaRegen: 1,
    signatureName: '陀螺飛拳',
    signatureBlurb: '長預備・無法格擋・可閃避',
  },
  {
    id: 'bear',
    name: '紅絨熊仔',
    tagline: '厚血・重拳',
    body: '#b45309',
    accent: '#fbbf24',
    glove: '#7c2d12',
    head: '#fdba74',
    power: 1.15,
    speed: 0.85,
    health: 118,
    staminaRegen: 0.9,
    signatureName: '絨熊衝撞',
    signatureBlurb: '長預備・無法格擋・可閃避',
  },
  {
    id: 'bunny',
    name: '閃電兔',
    tagline: '敏捷・連刺',
    body: '#f472b6',
    accent: '#fbcfe8',
    glove: '#db2777',
    head: '#ffe4e6',
    power: 0.92,
    speed: 1.25,
    health: 92,
    staminaRegen: 1.2,
    signatureName: '閃躍迴旋',
    signatureBlurb: '長預備・無法格擋・可閃避',
  },
  {
    id: 'dino',
    name: '鐵拳恐龍',
    tagline: '爆擊・強壓',
    body: '#16a34a',
    accent: '#86efac',
    glove: '#14532d',
    head: '#bbf7d0',
    power: 1.15,
    speed: 0.95,
    health: 105,
    staminaRegen: 0.95,
    signatureName: '恐龍迴旋尾',
    signatureBlurb: '長預備・無法格擋・可閃避',
  },
];

export function getCharacter(id: CharacterId): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

/** Pick a CPU opponent different from the player's toy when possible. */
export function pickCpuOpponent(playerId: CharacterId, prefer?: CharacterId): CharacterId {
  if (prefer && prefer !== playerId) return prefer;
  const others = CHARACTERS.filter((c) => c.id !== playerId);
  return others[Math.floor(Math.random() * others.length)]?.id ?? 'bear';
}
