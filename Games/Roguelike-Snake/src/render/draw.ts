import {
  dungeonFloorUrl,
  dungeonWallUrl,
  enemyImageUrl,
  enemySpriteUrl,
  type EnemyArtKind,
} from '../artUrls';
import { GRID } from '../game/config';
import { isHeavyDashReady, isSpikeArmed } from '../game/engine';
import { index } from '../game/level';
import type { Dir, Enemy, GameState, Vec } from '../game/types';

const COLORS = {
  backdrop: '#050811',
  floorA: '#0d1526',
  floorB: '#101b30',
  grid: 'rgba(148, 163, 184, 0.065)',
  wall: '#1e293b',
  wallTop: '#3b4a6b',
  head: '#34d399',
  tail: '#0ea5e9',
  fruit: '#fb7185',
  golden: '#fcd34d',
  cursed: '#a855f7',
  exit: '#38bdf8',
  wisp: '#7dd3fc',
  stalker: '#f97316',
  spitter: '#84cc16',
  acid: '#bef264',
  spike: '#ef4444',
  boss: '#f472b6',
};

type SpriteStatus = 'loading' | 'ready' | 'failed';

interface SpriteEntry {
  img: HTMLImageElement;
  status: SpriteStatus;
}

const spriteCache = new Map<string, SpriteEntry>();

function loadSpriteUrl(url: string): SpriteEntry | null {
  if (typeof Image === 'undefined') return null;
  let entry = spriteCache.get(url);
  if (!entry) {
    const img = new Image();
    img.decoding = 'async';
    entry = { img, status: 'loading' };
    img.onload = () => {
      if (entry) entry.status = img.naturalWidth > 0 ? 'ready' : 'failed';
    };
    img.onerror = () => {
      if (entry) entry.status = 'failed';
    };
    img.src = url;
    if (img.complete && img.naturalWidth > 0) {
      entry.status = 'ready';
    }
    spriteCache.set(url, entry);
  }
  return entry;
}

// Preload transparent enemy sprites + JPEG fallbacks + dungeon textures
const ENEMY_KINDS: readonly EnemyArtKind[] = ['wisp', 'stalker', 'spitter', 'boss'];
for (const kind of ENEMY_KINDS) {
  loadSpriteUrl(enemySpriteUrl(kind));
  loadSpriteUrl(enemyImageUrl(kind));
}
loadSpriteUrl(dungeonFloorUrl());
loadSpriteUrl(dungeonWallUrl());

// Reusable tiny offscreen canvas for silhouette-accurate transparent sprite hit-flash
let flashCanvas: HTMLCanvasElement | null = null;
function getFlashCanvas(size: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!flashCanvas) {
    flashCanvas = document.createElement('canvas');
  }
  const dim = Math.max(32, Math.min(256, Math.ceil(size)));
  if (flashCanvas.width !== dim || flashCanvas.height !== dim) {
    flashCanvas.width = dim;
    flashCanvas.height = dim;
  }
  return flashCanvas;
}

interface DrawEnemySpriteOptions {
  flipX?: boolean;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
  hitFlash?: number;
  hitColor?: string;
}

/**
 * Draws an enemy using its transparent `-sprite.png` with zero clipping.
 * Falls back cleanly to the `.jpg` portrait inside a soft feathered medallion if PNG is unavailable.
 */
function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  kind: EnemyArtKind,
  cx: number,
  cy: number,
  size: number,
  opts: DrawEnemySpriteOptions = {},
): boolean {
  const png = loadSpriteUrl(enemySpriteUrl(kind));
  const jpg = loadSpriteUrl(enemyImageUrl(kind));
  const usePng = png?.status === 'ready';
  const useJpg = !usePng && jpg?.status === 'ready';

  if (!usePng && !useJpg) return false;
  const img = (usePng ? png : jpg)!.img;
  const sx = (opts.scaleX ?? 1) * (opts.flipX ? -1 : 1);
  const sy = opts.scaleY ?? 1;
  const rot = opts.rotation ?? 0;
  const hitFlash = opts.hitFlash ?? 0;

  ctx.save();
  ctx.translate(cx, cy);
  if (rot !== 0) ctx.rotate(rot);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

  if (usePng) {
    ctx.drawImage(img, -size / 2, -size / 2, size, size);

    if (hitFlash > 0.01) {
      const off = getFlashCanvas(size);
      const octx = off?.getContext('2d');
      if (off && octx) {
        octx.clearRect(0, 0, off.width, off.height);
        octx.globalCompositeOperation = 'source-over';
        octx.drawImage(img, 0, 0, off.width, off.height);
        octx.globalCompositeOperation = 'source-in';
        octx.fillStyle = opts.hitColor ?? '#fffbeb';
        octx.fillRect(0, 0, off.width, off.height);
        octx.globalCompositeOperation = 'source-over';

        ctx.globalAlpha = Math.min(0.85, hitFlash);
        ctx.drawImage(off, -size / 2, -size / 2, size, size);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.7, hitFlash);
        ctx.drawImage(img, -size / 2, -size / 2, size, size);
      }
    }
  } else {
    // Graceful JPEG fallback framed in a clean dark-fantasy medallion (no harsh square edges)
    const r = size * 0.45;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, -r, -r, r * 2, r * 2);
    if (hitFlash > 0.01) {
      ctx.globalAlpha = Math.min(0.65, hitFlash);
      ctx.fillStyle = opts.hitColor ?? '#fffbeb';
      ctx.fillRect(-r, -r, r * 2, r * 2);
    }
  }

  ctx.restore();
  return true;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Snap instead of sliding when a move was a dash or a wrap-around. */
function interpolate(prev: Vec | undefined, current: Vec, t: number): Vec {
  if (!prev) return current;
  if (Math.abs(prev.x - current.x) + Math.abs(prev.y - current.y) > 1) return current;
  return { x: lerp(prev.x, current.x, t), y: lerp(prev.y, current.y, t) };
}

function dirToAngle(dir: Dir): number {
  if (dir === 'right') return 0;
  if (dir === 'down') return Math.PI / 2;
  if (dir === 'left') return Math.PI;
  return -Math.PI / 2;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fill();
}

function drawTerrain(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cell: number,
  now: number,
): void {
  const floor = loadSpriteUrl(dungeonFloorUrl());
  const wall = loadSpriteUrl(dungeonWallUrl());
  const floorReady = floor?.status === 'ready';
  const wallReady = wall?.status === 'ready';
  const arenaPx = GRID * cell;

  // 1. High-resolution stone rune floor plate (macro-tiled 5x5 cells so carved runes shine crisply)
  if (floorReady && floor) {
    const macroSpan = cell * 5;
    for (let ty = 0; ty < arenaPx; ty += macroSpan) {
      for (let tx = 0; tx < arenaPx; tx += macroSpan) {
        ctx.drawImage(floor.img, tx, ty, macroSpan, macroSpan);
      }
    }
    // Subtle dark obsidian veil so entities & glowing snake scales pop with high figure-ground contrast
    ctx.fillStyle = 'rgba(6, 11, 22, 0.34)';
    ctx.fillRect(0, 0, arenaPx, arenaPx);
  } else {
    ctx.fillStyle = COLORS.floorA;
    ctx.fillRect(0, 0, arenaPx, arenaPx);
  }

  // 2. Subtle tactical checkerboard for crisp turn alignment
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (state.tiles[index(x, y)] === 1) continue;
      if ((x + y) % 2 === 1) {
        ctx.fillStyle = floorReady ? 'rgba(5, 10, 20, 0.16)' : COLORS.floorB;
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }

  // Subtle floor grid hairlines
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < GRID; i++) {
    ctx.moveTo(i * cell, 0);
    ctx.lineTo(i * cell, arenaPx);
    ctx.moveTo(0, i * cell);
    ctx.lineTo(arenaPx, i * cell);
  }
  ctx.stroke();

  // 3. Soft 2.5D drop shadows cast by walls onto south/east floor tiles
  ctx.fillStyle = 'rgba(2, 6, 14, 0.46)';
  const shadowOff = Math.max(2, cell * 0.16);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (state.tiles[index(x, y)] !== 1) continue;
      const px = x * cell;
      const py = y * cell;
      if (y + 1 < GRID && state.tiles[index(x, y + 1)] !== 1) {
        ctx.fillRect(px + shadowOff * 0.4, py + cell, cell, shadowOff);
      }
      if (x + 1 < GRID && state.tiles[index(x + 1, y)] !== 1) {
        ctx.fillRect(px + cell, py + shadowOff * 0.4, shadowOff * 0.75, cell);
      }
    }
  }

  // 4. Chiseled stone masonry walls with gilded dark-fantasy top bevel
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (state.tiles[index(x, y)] !== 1) continue;
      const px = x * cell;
      const py = y * cell;

      if (wallReady && wall) {
        ctx.save();
        ctx.beginPath();
        const r = cell * 0.18;
        ctx.moveTo(px + 0.5 + r, py + 0.5);
        ctx.arcTo(px + cell - 0.5, py + 0.5, px + cell - 0.5, py + cell - 0.5, r);
        ctx.arcTo(px + cell - 0.5, py + cell - 0.5, px + 0.5, py + cell - 0.5, r);
        ctx.arcTo(px + 0.5, py + cell - 0.5, px + 0.5, py + 0.5, r);
        ctx.arcTo(px + 0.5, py + 0.5, px + cell - 0.5, py + 0.5, r);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(wall.img, px, py, cell, cell);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
        ctx.fillRect(px, py, cell, cell);
        ctx.restore();
      } else {
        ctx.fillStyle = COLORS.wall;
        roundRect(ctx, px + 0.5, py + 0.5, cell - 1, cell - 1, cell * 0.2);
      }

      // Chiseled top highlight bevel
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      roundRect(ctx, px + 2, py + 1.5, cell - 4, cell * 0.24, cell * 0.1);

      // Warm subtle antique-gold masonry edge catch-light on walls facing open floor
      if (y + 1 < GRID && state.tiles[index(x, y + 1)] !== 1) {
        ctx.fillStyle = 'rgba(217, 119, 6, 0.16)';
        ctx.fillRect(px + 2, py + cell - 2.2, cell - 4, 1.5);
      }
    }
  }

  // Subtle torchlight floor glow pools at the four inner corners (under entities)
  const flicker =
    0.88 + 0.08 * Math.sin(now / 190) + 0.04 * Math.sin(now / 83 + 1.7);
  const corners: Array<[number, number]> = [
    [cell * 1.4, cell * 1.4],
    [arenaPx - cell * 1.4, cell * 1.4],
    [cell * 1.4, arenaPx - cell * 1.4],
    [arenaPx - cell * 1.4, arenaPx - cell * 1.4],
  ];
  ctx.save();
  for (let i = 0; i < corners.length; i++) {
    const [tx, ty] = corners[i];
    const localFlicker = flicker + 0.05 * Math.sin(now / 145 + i * 2.1);
    const radius = cell * 4.4 * localFlicker;
    const grad = ctx.createRadialGradient(tx, ty, 0, tx, ty, radius);
    grad.addColorStop(0, 'rgba(251, 191, 36, 0.15)');
    grad.addColorStop(0.45, 'rgba(234, 88, 12, 0.06)');
    grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(tx - radius, ty - radius, radius * 2, radius * 2);
  }
  ctx.restore();
}

/** Atmospheric torchlight vignette + softly drifting dungeon ember & rune motes. */
function drawDungeonAtmosphere(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cell: number,
  t: number,
  now: number,
): void {
  const arenaPx = GRID * cell;

  // Subtle luminous emerald lantern aura following the serpent's head
  const headPos = state.snake[0] ? interpolate(state.prevSnake[0], state.snake[0], t) : null;
  if (headPos) {
    const hx = (headPos.x + 0.5) * cell;
    const hy = (headPos.y + 0.5) * cell;
    const heavy = isHeavyDashReady(state);
    const auraR = cell * 3.4;
    const aura = ctx.createRadialGradient(hx, hy, cell * 0.2, hx, hy, auraR);
    aura.addColorStop(0, heavy ? 'rgba(250, 204, 21, 0.13)' : 'rgba(52, 211, 153, 0.11)');
    aura.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(hx - auraR, hy - auraR, auraR * 2, auraR * 2);
  }

  // Floating dungeon ember & emerald rune motes (deterministic, zero allocation)
  const moteCount = 22;
  ctx.save();
  for (let i = 0; i < moteCount; i++) {
    const seedA = (i * 137.508) % 1;
    const seedB = (i * 73.13 + 0.37) % 1;
    const speed = 0.000018 + (i % 5) * 0.000005;
    const lifePhase = (now * speed + seedB) % 1;
    const fade = Math.sin(lifePhase * Math.PI);
    const mx = ((seedA + Math.sin(now * 0.0006 + i * 1.9) * 0.025 + 1) % 1) * arenaPx;
    const my = (1 - lifePhase) * arenaPx;
    const isRuneMote = i % 3 === 0;
    const radius = Math.max(0.9, cell * (isRuneMote ? 0.055 : 0.048) * (0.7 + 0.5 * fade));

    ctx.globalAlpha = fade * (isRuneMote ? 0.42 : 0.48);
    ctx.fillStyle = isRuneMote ? '#6ee7b7' : i % 2 === 0 ? '#fbbf24' : '#fb923c';
    ctx.beginPath();
    ctx.arc(mx, my, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Warm dark-fantasy perimeter torchlight vignette
  const cx = arenaPx / 2;
  const cy = arenaPx / 2;
  const vignette = ctx.createRadialGradient(cx, cy, arenaPx * 0.36, cx, cy, arenaPx * 0.76);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(0.75, 'rgba(3, 7, 18, 0.22)');
  vignette.addColorStop(1, 'rgba(2, 6, 15, 0.56)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, arenaPx, arenaPx);
}

function drawSpikes(ctx: CanvasRenderingContext2D, state: GameState, cell: number): void {
  for (const spike of state.spikes) {
    const px = spike.pos.x * cell;
    const py = spike.pos.y * cell;
    const armed = isSpikeArmed(state, spike.offset);

    // Forged dark-iron floor plate
    ctx.fillStyle = armed ? 'rgba(127, 29, 29, 0.42)' : 'rgba(15, 23, 42, 0.58)';
    roundRect(ctx, px + cell * 0.14, py + cell * 0.14, cell * 0.72, cell * 0.72, cell * 0.16);
    ctx.strokeStyle = armed ? 'rgba(248, 113, 113, 0.55)' : 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!armed) {
      // Retracted iron spike sockets
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(px + cell * (0.28 + i * 0.22), py + cell * 0.5, cell * 0.055, 0, Math.PI * 2);
        ctx.fill();
      }
      continue;
    }

    // Armed forged blades with crimson-tipped glint
    for (let i = 0; i < 3; i++) {
      const bx = px + cell * (0.18 + i * 0.24);
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.moveTo(bx, py + cell * 0.78);
      ctx.lineTo(bx + cell * 0.12, py + cell * 0.2);
      ctx.lineTo(bx + cell * 0.24, py + cell * 0.78);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.moveTo(bx + cell * 0.07, py + cell * 0.74);
      ctx.lineTo(bx + cell * 0.12, py + cell * 0.22);
      ctx.lineTo(bx + cell * 0.15, py + cell * 0.74);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawExit(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cell: number,
  now: number,
): void {
  if (!state.exit) return;
  const cx = (state.exit.x + 0.5) * cell;
  const cy = (state.exit.y + 0.5) * cell;
  const pulse = 0.5 + 0.5 * Math.sin(now / 220);

  // Soft floor portal bloom
  const bloom = ctx.createRadialGradient(cx, cy, cell * 0.1, cx, cy, cell * 1.15);
  bloom.addColorStop(0, 'rgba(56, 189, 248, 0.52)');
  bloom.addColorStop(0.55, 'rgba(16, 185, 129, 0.24)');
  bloom.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = bloom;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 1.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(now / 580);
  for (let ring = 0; ring < 3; ring++) {
    ctx.strokeStyle = ring === 1 ? '#34d399' : COLORS.exit;
    ctx.globalAlpha = 0.42 + 0.28 * pulse - ring * 0.08;
    ctx.lineWidth = cell * 0.1;
    ctx.beginPath();
    ctx.arc(0, 0, cell * (0.2 + ring * 0.15), ring * 1.2, ring * 1.2 + Math.PI * 1.35);
    ctx.stroke();
  }
  ctx.restore();

  // Counter-rotating gilded outer rune ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-now / 900);
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
  ctx.lineWidth = Math.max(1, cell * 0.05);
  ctx.setLineDash([cell * 0.14, cell * 0.14]);
  ctx.beginPath();
  ctx.arc(0, 0, cell * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.16 * (0.85 + pulse * 0.35), 0, Math.PI * 2);
  ctx.fill();
}

function drawFruits(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cell: number,
  now: number,
): void {
  for (const fruit of state.fruits) {
    const cx = (fruit.pos.x + 0.5) * cell;
    const cy = (fruit.pos.y + 0.5) * cell;
    const bob = Math.sin(now / 260 + fruit.pos.x * 0.9 + fruit.pos.y * 0.5) * cell * 0.055;
    const pulse = 0.5 + 0.5 * Math.sin(now / 200 + fruit.pos.x);
    const color =
      fruit.type === 'golden' ? COLORS.golden : fruit.type === 'cursed' ? COLORS.cursed : COLORS.fruit;

    // Ground shadow
    ctx.fillStyle = 'rgba(2, 6, 15, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + cell * 0.3, cell * 0.24, cell * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft glowing aura
    const aura = ctx.createRadialGradient(cx, cy + bob, cell * 0.06, cx, cy + bob, cell * 0.56);
    aura.addColorStop(0, fruit.type === 'golden' ? 'rgba(253, 224, 71, 0.5)' : fruit.type === 'cursed' ? 'rgba(168, 85, 247, 0.46)' : 'rgba(251, 113, 133, 0.42)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, cell * 0.56, 0, Math.PI * 2);
    ctx.fill();

    // Jewel-like orb body
    const orbR = cell * (fruit.type === 'golden' ? 0.28 : 0.26);
    const orbGrad = ctx.createRadialGradient(
      cx - orbR * 0.32,
      cy + bob - orbR * 0.32,
      orbR * 0.1,
      cx,
      cy + bob,
      orbR,
    );
    if (fruit.type === 'golden') {
      orbGrad.addColorStop(0, '#fef9c3');
      orbGrad.addColorStop(0.55, '#fbbf24');
      orbGrad.addColorStop(1, '#b45309');
    } else if (fruit.type === 'cursed') {
      orbGrad.addColorStop(0, '#f3e8ff');
      orbGrad.addColorStop(0.5, '#a855f7');
      orbGrad.addColorStop(1, '#4c1d95');
    } else {
      orbGrad.addColorStop(0, '#ffe4e6');
      orbGrad.addColorStop(0.45, color);
      orbGrad.addColorStop(1, '#9f1239');
    }
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, orbR, 0, Math.PI * 2);
    ctx.fill();

    // Leaf / crown glint
    if (fruit.type === 'normal') {
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.ellipse(cx + cell * 0.08, cy + bob - orbR * 0.95, cell * 0.09, cell * 0.045, -0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (fruit.type === 'golden') {
      // Rotating 4-point star sparkle
      ctx.save();
      ctx.translate(cx, cy + bob);
      ctx.rotate(now / 520 + fruit.pos.x);
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.85)';
      ctx.lineWidth = Math.max(1, cell * 0.055);
      const starR = cell * (0.36 + pulse * 0.08);
      ctx.beginPath();
      ctx.moveTo(-starR, 0);
      ctx.lineTo(starR, 0);
      ctx.moveTo(0, -starR);
      ctx.lineTo(0, starR);
      ctx.stroke();
      ctx.restore();
    } else if (fruit.type === 'cursed') {
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = Math.max(1, cell * 0.055);
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.11, cy + bob - cell * 0.11);
      ctx.lineTo(cx + cell * 0.11, cy + bob + cell * 0.11);
      ctx.moveTo(cx + cell * 0.11, cy + bob - cell * 0.11);
      ctx.lineTo(cx - cell * 0.11, cy + bob + cell * 0.11);
      ctx.stroke();
    }
  }
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  pos: Vec,
  cell: number,
  now: number,
  snakeHead?: Vec,
): void {
  const cx = (pos.x + 0.5) * cell;
  const cy = (pos.y + 0.5) * cell;
  const pulse = 0.5 + 0.5 * Math.sin(now / 210 + enemy.id * 1.3);
  const hoverY =
    enemy.type === 'wisp'
      ? Math.sin(now / 240 + enemy.id) * cell * 0.09
      : enemy.type === 'stalker'
        ? Math.sin(now / 170 + enemy.id) * cell * 0.045
        : Math.sin(now / 300 + enemy.id) * cell * 0.03;
  const breathScale =
    enemy.type === 'spitter'
      ? 1 + 0.06 * Math.sin(now / 190 + enemy.id)
      : 1 + 0.035 * Math.sin(now / 260 + enemy.id);

  // Subtle directional facing toward movement or snake head
  const moveDx = enemy.pos.x - enemy.prev.x;
  const headDx = snakeHead ? snakeHead.x - enemy.pos.x : 0;
  const flipX = moveDx !== 0 ? moveDx < 0 : headDx < 0;
  const leanTilt =
    enemy.type === 'stalker'
      ? (flipX ? -0.08 : 0.08) + Math.sin(now / 170 + enemy.id) * 0.05
      : enemy.type === 'wisp'
        ? Math.sin(now / 320 + enemy.id) * 0.07
        : 0;

  // Ground contact shadow
  ctx.fillStyle = 'rgba(2, 6, 15, 0.52)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + cell * 0.36, cell * (enemy.elite ? 0.4 : 0.33), cell * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ambient enemy type floor glow
  const glowColor =
    enemy.type === 'wisp'
      ? 'rgba(56, 189, 248, 0.30)'
      : enemy.type === 'stalker'
        ? 'rgba(249, 115, 22, 0.32)'
        : 'rgba(132, 204, 22, 0.32)';
  const auraR = cell * (enemy.elite ? 0.72 : 0.56);
  const aura = ctx.createRadialGradient(cx, cy + hoverY, cell * 0.08, cx, cy + hoverY, auraR);
  aura.addColorStop(0, glowColor);
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy + hoverY, auraR, 0, Math.PI * 2);
  ctx.fill();

  // Elite arcane shield / broken barrier ring
  if (enemy.elite) {
    const shielded = Boolean(enemy.shield && enemy.shield > 0);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((shielded ? 1 : -1) * (now / 650 + enemy.id));
    ctx.strokeStyle = shielded ? '#38bdf8' : '#c084fc';
    ctx.lineWidth = 2.2;
    ctx.shadowBlur = 12;
    ctx.shadowColor = shielded ? '#38bdf8' : '#a855f7';
    ctx.globalAlpha = 0.65 + pulse * 0.3;
    if (shielded) {
      // Arcane hexagonal rune shield
      const r = cell * (0.56 + pulse * 0.05);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, cell * (0.54 + pulse * 0.05), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Hit-flash intensity (when an elite shield breaks or hit feedback triggers)
  const hitFlash =
    enemy.hitFlashUntil && now < enemy.hitFlashUntil
      ? Math.max(0, (enemy.hitFlashUntil - now) / 360)
      : 0;

  const spriteSize = cell * (enemy.elite ? 1.18 : 1.06);
  const drewSprite = drawEnemySprite(ctx, enemy.type, cx, cy + hoverY, spriteSize, {
    flipX,
    rotation: leanTilt,
    scaleX: breathScale,
    scaleY: breathScale,
    hitFlash,
    hitColor: '#fef08a',
  });

  if (!drewSprite) {
    if (enemy.type === 'wisp') {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = COLORS.wisp;
      ctx.beginPath();
      ctx.arc(cx, cy + hoverY, cell * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(cx, cy + hoverY, cell * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx - cell * 0.08, cy + hoverY - cell * 0.04, cell * 0.05, 0, Math.PI * 2);
      ctx.arc(cx + cell * 0.08, cy + hoverY - cell * 0.04, cell * 0.05, 0, Math.PI * 2);
      ctx.fill();
    } else if (enemy.type === 'stalker') {
      ctx.fillStyle = COLORS.stalker;
      ctx.beginPath();
      ctx.moveTo(cx, cy + hoverY - cell * 0.34);
      ctx.lineTo(cx + cell * 0.32, cy + hoverY + cell * 0.28);
      ctx.lineTo(cx - cell * 0.32, cy + hoverY + cell * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath();
      ctx.arc(cx, cy + hoverY + cell * 0.02, cell * 0.08, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = COLORS.spitter;
      roundRect(ctx, cx - cell * 0.32, cy + hoverY - cell * 0.32, cell * 0.64, cell * 0.64, cell * 0.16);
      ctx.fillStyle = '#1a2e05';
      ctx.beginPath();
      ctx.arc(cx, cy + hoverY, cell * 0.14 * (1 + 0.2 * Math.sin(now / 150)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle orbiting spectral motes for wisps
  if (enemy.type === 'wisp') {
    ctx.save();
    ctx.fillStyle = '#bae6fd';
    for (let m = 0; m < 2; m++) {
      const a = now / 420 + enemy.id + m * Math.PI;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(
        cx + Math.cos(a) * cell * 0.42,
        cy + hoverY + Math.sin(a) * cell * 0.24,
        Math.max(1.2, cell * 0.055),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // Elite crown/star crest
  if (enemy.elite) {
    ctx.save();
    ctx.font = `bold ${Math.max(9, Math.floor(cell * 0.44))}px system-ui, sans-serif`;
    ctx.fillStyle = enemy.shield && enemy.shield > 0 ? '#fde047' : '#e9d5ff';
    ctx.shadowColor = enemy.shield && enemy.shield > 0 ? '#f59e0b' : '#a855f7';
    ctx.shadowBlur = 6;
    ctx.textAlign = 'center';
    ctx.fillText(enemy.shield && enemy.shield > 0 ? '★' : '✦', cx, cy + hoverY - cell * 0.54);
    ctx.restore();
  }
}

function drawBoss(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cell: number,
  now: number,
): void {
  const boss = state.boss;
  if (!boss) return;

  const x = (boss.pos.x - 1) * cell;
  const y = (boss.pos.y - 1) * cell;
  const size = cell * 3;
  const hit = now < boss.hitFlashUntil;
  const hitStrength = hit ? Math.max(0.25, (boss.hitFlashUntil - now) / 500) : 0;
  const pulse = 0.5 + 0.5 * Math.sin(now / 280);
  const hoverY = Math.sin(now / 360) * cell * 0.12;
  const breath = 1 + 0.035 * Math.sin(now / 260);
  const cx = x + size / 2;
  const cy = y + size / 2;

  // Ground boss shadow
  ctx.fillStyle = 'rgba(2, 6, 15, 0.58)';
  ctx.beginPath();
  ctx.ellipse(cx, y + size * 0.92, size * 0.44, cell * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pulsing arcane/crimson dungeon aura beneath boss
  const auraR = size * (0.86 + pulse * 0.08);
  const bossAura = ctx.createRadialGradient(cx, cy, size * 0.15, cx, cy, auraR);
  if (boss.phase2) {
    bossAura.addColorStop(0, 'rgba(244, 63, 94, 0.42)');
    bossAura.addColorStop(0.55, 'rgba(159, 18, 57, 0.24)');
    bossAura.addColorStop(1, 'rgba(159, 18, 57, 0)');
  } else {
    bossAura.addColorStop(0, 'rgba(217, 70, 239, 0.34)');
    bossAura.addColorStop(0.55, 'rgba(126, 34, 206, 0.18)');
    bossAura.addColorStop(1, 'rgba(126, 34, 206, 0)');
  }
  ctx.fillStyle = bossAura;
  ctx.beginPath();
  ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
  ctx.fill();

  // Rotating arcane boss sigil ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((boss.phase2 ? 1.5 : 0.7) * (now / 900));
  ctx.strokeStyle = boss.phase2 ? 'rgba(251, 113, 133, 0.65)' : 'rgba(232, 121, 249, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([cell * 0.32, cell * 0.22]);
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  if (state.eclipse) {
    ctx.save();
    ctx.strokeStyle = '#ffcc84';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#f196e2';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.25 * cell, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (boss.phase2) {
    ctx.save();
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 3;
    ctx.shadowBlur = 16;
    ctx.shadowColor = '#f43f5e';
    ctx.globalAlpha = 0.55 + pulse * 0.4;
    ctx.beginPath();
    ctx.arc(cx, cy, size / 2 + cell * 0.34 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const drewBoss = drawEnemySprite(ctx, 'boss', cx, cy + hoverY, size * 1.12, {
    scaleX: breath,
    scaleY: breath,
    hitFlash: hitStrength,
    hitColor: '#fff1f2',
  });

  if (!drewBoss) {
    ctx.fillStyle = hit ? '#fff1f2' : '#3f1d38';
    roundRect(ctx, x + 2, y + 2 + hoverY, size - 4, size - 4, cell * 0.5);

    ctx.fillStyle = boss.phase2 ? '#f43f5e' : COLORS.boss;
    ctx.beginPath();
    ctx.arc(cx, cy + hoverY, cell * (0.52 + pulse * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }

  // Gilded dark-fantasy Boss HP crystal pips bar
  const pipW = cell * 0.2;
  const pipGap = cell * 0.06;
  const totalW = boss.maxHp * pipW + (boss.maxHp - 1) * pipGap;
  const barX = cx - totalW / 2 - 4;
  const barY = y - cell * 0.58;
  ctx.fillStyle = 'rgba(7, 11, 22, 0.85)';
  roundRect(ctx, barX, barY - 2, totalW + 8, cell * 0.2 + 4, 4);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  for (let i = 0; i < boss.maxHp; i++) {
    const pipX = cx - totalW / 2 + i * (pipW + pipGap);
    ctx.fillStyle = i < boss.hp ? (boss.phase2 ? '#fb7185' : '#f43f5e') : 'rgba(148, 163, 184, 0.2)';
    roundRect(ctx, pipX, barY, pipW, cell * 0.2, 2);
  }

  // Tactical Break Loop visualization: Shielded vs Vulnerable Dash Window
  const isVulnerable = boss.breakUntil !== undefined && now < boss.breakUntil;
  if (isVulnerable) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(now / 360);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.6;
    ctx.shadowBlur = 12;
    ctx.shadowColor = '#f59e0b';
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, size / 2 + 6 + Math.sin(now / 140) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy);
    ctx.lineTo(cx + 14, cy);
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx, cy + 14);
    ctx.stroke();

    ctx.font = `bold ${Math.max(9, Math.floor(cell * 0.45))}px system-ui, sans-serif`;
    ctx.fillStyle = '#fde047';
    ctx.shadowColor = '#020617';
    ctx.shadowBlur = 4;
    ctx.textAlign = 'center';
    ctx.fillText('⚡ 破防弱點！衝刺打擊', cx, y + size + cell * 0.62);
    ctx.restore();
  } else {
    ctx.save();
    ctx.strokeStyle = boss.phase2 ? '#fb7185' : '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.shadowBlur = 10;
    ctx.shadowColor = boss.phase2 ? '#f43f5e' : '#38bdf8';
    ctx.globalAlpha = 0.62 + pulse * 0.3;
    ctx.beginPath();
    ctx.arc(cx, cy, size / 2 + 5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = `bold ${Math.max(9, Math.floor(cell * 0.42))}px system-ui, sans-serif`;
    ctx.fillStyle = boss.phase2 ? '#fda4af' : '#7dd3fc';
    ctx.shadowColor = '#020617';
    ctx.shadowBlur = 4;
    ctx.textAlign = 'center';
    ctx.fillText(
      boss.phase2 ? '🔥 狂暴護盾 (需脈衝破防)' : '🛡️ 毒霧護盾 (需脈衝破防)',
      cx,
      y + size + cell * 0.62,
    );
    ctx.restore();
  }
}

/**
 * Upgraded Dark-Fantasy Serpent Renderer:
 * - Smooth articulated spine connectors & glowing tapered tail
 * - Layered glowing obsidian-emerald armored dorsal scales with spine highlights
 * - Expressive glowing viper head with forked tongue flick & directional slit eyes
 * - Radiant golden/emerald surge when Coil Crush or Bullet Graze triggers
 */
function drawSnake(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cell: number,
  t: number,
  now: number,
): void {
  const n = state.snake.length;
  if (n === 0) return;

  const invulnerable = now < state.invulnUntil;
  const dashing = now < state.dashUntil;
  const heavyReady = isHeavyDashReady(state);
  const blink = invulnerable && Math.floor(now / 90) % 2 === 0;
  const energyRatio = Math.min(1, Math.max(0, state.energy / Math.max(1, state.maxEnergy)));

  // Detect active Coil Crush or Bullet Graze sigil flash for radiant serpent scale surge
  let sigilSurge = 0;
  let coilActive = false;
  for (const eff of state.effects) {
    if (eff.kind === 'coilSigil' || eff.kind === 'grazeSigil') {
      const p = (now - eff.born) / eff.life;
      if (p >= 0 && p < 1) {
        sigilSurge = Math.max(sigilSurge, 1 - p);
        if (eff.kind === 'coilSigil') coilActive = true;
      }
    }
  }

  // Compute interpolated center coordinates for every segment
  const pts: Vec[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = state.prevSnake[i] ?? state.prevSnake[state.prevSnake.length - 1];
    const p = interpolate(prev, state.snake[i], t);
    pts[i] = { x: (p.x + 0.5) * cell, y: (p.y + 0.5) * cell };
  }

  const headAngle = dirToAngle(state.dir);
  const angles: number[] = new Array(n);
  angles[0] = headAngle;
  for (let i = 1; i < n; i++) {
    const dx = pts[i - 1].x - pts[i].x;
    const dy = pts[i - 1].y - pts[i].y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01 && dist < cell * 1.8) {
      angles[i] = Math.atan2(dy, dx);
    } else {
      angles[i] = angles[i - 1];
    }
  }

  const segRadius = (i: number): number => {
    const ratio = n > 1 ? i / (n - 1) : 0;
    const taper = Math.pow(1 - ratio, 0.62);
    return cell * (0.21 + 0.25 * taper);
  };

  ctx.save();
  ctx.globalAlpha = blink ? 0.45 : 1;

  // 1. Ground contact shadow beneath entire serpent body
  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 15, 0.52)';
  for (let i = n - 1; i >= 0; i--) {
    const r = segRadius(i);
    ctx.beginPath();
    ctx.ellipse(pts[i].x + cell * 0.05, pts[i].y + cell * 0.14, r * 1.04, r * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Outer aura shadow on body during Dash, Heavy Dash, or Sigil Surge
  if (sigilSurge > 0.05) {
    ctx.shadowColor = coilActive ? '#facc15' : '#34d399';
    ctx.shadowBlur = cell * (0.8 + sigilSurge * 0.8);
  } else if (dashing) {
    ctx.shadowColor = heavyReady ? '#facc15' : '#67e8f9';
    ctx.shadowBlur = cell * (heavyReady ? 1.15 : 0.95);
  } else if (heavyReady) {
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = cell * 0.5;
  }

  // 2. Smooth glowing tail taper tip behind last segment
  if (n >= 2) {
    const tail = pts[n - 1];
    const tailAngle = angles[n - 1];
    const tailR = segRadius(n - 1);
    const tipLen = cell * 0.58;
    ctx.save();
    ctx.translate(tail.x, tail.y);
    ctx.rotate(tailAngle);
    const tailGrad = ctx.createLinearGradient(0, 0, -tipLen, 0);
    tailGrad.addColorStop(0, dashing ? '#06b6d4' : '#0c4a6e');
    tailGrad.addColorStop(0.65, sigilSurge > 0.1 ? '#fde047' : '#34d399');
    tailGrad.addColorStop(1, 'rgba(110, 231, 183, 0.15)');
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(0, -tailR * 0.88);
    ctx.quadraticCurveTo(-tipLen * 0.55, -tailR * 0.35, -tipLen, 0);
    ctx.quadraticCurveTo(-tipLen * 0.55, tailR * 0.35, 0, tailR * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 3. Articulated obsidian-emerald spine connectors between adjacent segments
  ctx.lineCap = 'round';
  for (let i = n - 1; i >= 1; i--) {
    const a = pts[i];
    const b = pts[i - 1];
    if (Math.hypot(b.x - a.x, b.y - a.y) > cell * 1.8) continue;
    const ratio = i / Math.max(1, n - 1);
    const r = (segRadius(i) + segRadius(i - 1)) * 0.5;
    ctx.strokeStyle = dashing
      ? '#083344'
      : blendColor('#052e23', '#0a2540', ratio);
    ctx.lineWidth = r * 1.82;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // 4. Layered glowing obsidian-emerald armored dorsal scales (tail -> neck)
  const pulseWaveSpeed = now / 220;
  for (let i = n - 1; i >= 1; i--) {
    const p = pts[i];
    const ratio = i / Math.max(1, n - 1);
    const r = segRadius(i);
    const wave = 0.5 + 0.5 * Math.sin(pulseWaveSpeed - i * 0.55);

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angles[i]);

    // Obsidian outer carapace plate
    const plateGrad = ctx.createRadialGradient(r * 0.15, -r * 0.2, r * 0.1, 0, 0, r * 1.15);
    if (dashing) {
      plateGrad.addColorStop(0, heavyReady ? '#fde047' : '#67e8f9');
      plateGrad.addColorStop(0.55, heavyReady ? '#b45309' : '#0e7490');
      plateGrad.addColorStop(1, '#042f2e');
    } else if (sigilSurge > 0.15) {
      plateGrad.addColorStop(0, '#fef08a');
      plateGrad.addColorStop(0.5, '#10b981');
      plateGrad.addColorStop(1, '#064e3b');
    } else {
      plateGrad.addColorStop(0, blendColor('#10b981', '#0ea5e9', ratio));
      plateGrad.addColorStop(0.58, blendColor('#065f46', '#0c4a6e', ratio));
      plateGrad.addColorStop(1, '#041714');
    }

    ctx.fillStyle = plateGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.08, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();

    // Overlapping armored dorsal chevron scale
    ctx.fillStyle =
      heavyReady && i % 2 === 1
        ? 'rgba(251, 191, 36, 0.34)'
        : `rgba(52, 211, 153, ${0.18 + wave * 0.18 + sigilSurge * 0.35})`;
    ctx.beginPath();
    ctx.moveTo(r * 0.82, 0);
    ctx.lineTo(-r * 0.15, -r * 0.72);
    ctx.lineTo(-r * 0.78, -r * 0.28);
    ctx.lineTo(-r * 0.42, 0);
    ctx.lineTo(-r * 0.78, r * 0.28);
    ctx.lineTo(-r * 0.15, r * 0.72);
    ctx.closePath();
    ctx.fill();

    // Metallic chitin scale rim highlight
    ctx.strokeStyle =
      heavyReady
        ? 'rgba(253, 224, 71, 0.55)'
        : dashing
          ? 'rgba(165, 243, 252, 0.7)'
          : 'rgba(110, 231, 183, 0.4)';
    ctx.lineWidth = Math.max(0.8, cell * 0.045);
    ctx.beginPath();
    ctx.moveTo(r * 0.72, 0);
    ctx.lineTo(-r * 0.15, -r * 0.64);
    ctx.moveTo(r * 0.72, 0);
    ctx.lineTo(-r * 0.15, r * 0.64);
    ctx.stroke();

    // Luminous dorsal spine diamond highlight
    const spineAlpha = 0.45 + wave * 0.35 * (0.4 + energyRatio * 0.6) + sigilSurge * 0.4;
    ctx.fillStyle =
      sigilSurge > 0.2 || heavyReady
        ? `rgba(254, 240, 138, ${Math.min(1, spineAlpha)})`
        : dashing
          ? `rgba(207, 250, 254, ${Math.min(1, spineAlpha)})`
          : `rgba(167, 243, 208, ${Math.min(1, spineAlpha)})`;
    ctx.beginPath();
    ctx.moveTo(r * 0.46, 0);
    ctx.lineTo(0, -r * 0.24);
    ctx.lineTo(-r * 0.48, 0);
    ctx.lineTo(0, r * 0.24);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // 5. Expressive Glowing Viper Head with Forked Tongue Flick & Directional Slit Eyes
  const head = pts[0];
  const hr = cell * 0.49;

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(headAngle);

  // Subtle golden/emerald arcane head aura during sigil trigger
  if (sigilSurge > 0.05) {
    ctx.save();
    ctx.strokeStyle = coilActive ? '#fde047' : '#34d399';
    ctx.lineWidth = Math.max(1.5, cell * 0.09);
    ctx.globalAlpha = sigilSurge * 0.85;
    ctx.beginPath();
    ctx.arc(0, 0, hr * (1.3 + (1 - sigilSurge) * 0.65), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Forked crimson tongue flick (organic cycle, faster when dashing)
  const tonguePeriod = dashing ? 650 : 2100;
  const tongueWindow = dashing ? 320 : 380;
  const tonguePhase = now % tonguePeriod;
  if (tonguePhase < tongueWindow) {
    const ext = Math.sin((tonguePhase / tongueWindow) * Math.PI);
    const wiggle = Math.sin(now / 38) * cell * 0.05 * ext;
    const baseLen = hr * 0.92;
    const tipX = baseLen + cell * 0.44 * ext;
    const forkLen = cell * 0.16 * ext;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = Math.max(1.2, cell * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(baseLen * 0.85, 0);
    ctx.quadraticCurveTo(baseLen + cell * 0.2 * ext, wiggle, tipX, wiggle * 0.6);
    // Forked V-tip
    ctx.moveTo(tipX, wiggle * 0.6);
    ctx.lineTo(tipX + forkLen, wiggle * 0.6 - forkLen * 0.85);
    ctx.moveTo(tipX, wiggle * 0.6);
    ctx.lineTo(tipX + forkLen, wiggle * 0.6 + forkLen * 0.85);
    ctx.stroke();
    ctx.restore();
  }

  // Sculpted angular viper skull silhouette
  const headGrad = ctx.createLinearGradient(-hr, 0, hr * 1.1, 0);
  if (dashing) {
    headGrad.addColorStop(0, heavyReady ? '#b45309' : '#0e7490');
    headGrad.addColorStop(0.6, heavyReady ? '#facc15' : '#22d3ee');
    headGrad.addColorStop(1, '#ecfeff');
  } else if (sigilSurge > 0.15) {
    headGrad.addColorStop(0, '#065f46');
    headGrad.addColorStop(0.55, '#34d399');
    headGrad.addColorStop(1, '#fef08a');
  } else {
    headGrad.addColorStop(0, '#053b2d');
    headGrad.addColorStop(0.55, '#10b981');
    headGrad.addColorStop(1, '#6ee7b7');
  }

  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.moveTo(hr * 1.18, 0); // tapered snout tip
  ctx.quadraticCurveTo(hr * 0.82, -hr * 0.56, hr * 0.08, -hr * 0.98); // upper brow ridge
  ctx.quadraticCurveTo(-hr * 0.58, -hr * 1.06, -hr * 0.86, -hr * 0.58); // flared obsidian jaw
  ctx.lineTo(-hr * 0.72, 0);
  ctx.lineTo(-hr * 0.86, hr * 0.58);
  ctx.quadraticCurveTo(-hr * 0.58, hr * 1.06, hr * 0.08, hr * 0.98);
  ctx.quadraticCurveTo(hr * 0.82, hr * 0.56, hr * 1.18, 0);
  ctx.closePath();
  ctx.fill();

  // Dark obsidian armor bevel outline
  ctx.strokeStyle = heavyReady ? 'rgba(253, 224, 71, 0.85)' : 'rgba(6, 78, 59, 0.95)';
  ctx.lineWidth = Math.max(1, cell * 0.06);
  ctx.stroke();

  // Glowing emerald/gold crown crest rune on forehead
  ctx.fillStyle = heavyReady || sigilSurge > 0.15 ? '#fef08a' : '#a7f3d0';
  ctx.beginPath();
  ctx.moveTo(hr * 0.45, 0);
  ctx.lineTo(-hr * 0.12, -hr * 0.28);
  ctx.lineTo(-hr * 0.56, 0);
  ctx.lineTo(-hr * 0.12, hr * 0.28);
  ctx.closePath();
  ctx.fill();

  // Expressive directional glowing slit eyes
  const eyeX = hr * 0.26;
  const eyeY = hr * 0.48;
  const eyeRx = cell * 0.135;
  const eyeRy = cell * 0.092;

  ctx.save();
  ctx.shadowColor = dashing ? '#22d3ee' : '#facc15';
  ctx.shadowBlur = cell * 0.28;
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(eyeX, side * eyeY);
    ctx.rotate(side * -0.26);

    // Eye socket rim
    ctx.fillStyle = '#041b15';
    ctx.beginPath();
    ctx.ellipse(0, 0, eyeRx * 1.18, eyeRy * 1.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing viper iris
    ctx.fillStyle = dashing ? '#a5f3fc' : heavyReady ? '#fef08a' : '#fde047';
    ctx.beginPath();
    ctx.ellipse(0, 0, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Razor-sharp directional obsidian slit pupil
    ctx.fillStyle = '#052e16';
    ctx.beginPath();
    ctx.ellipse(eyeRx * 0.18, 0, eyeRx * 0.28, eyeRy * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp specular pinpoint glint
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-eyeRx * 0.26, -eyeRy * 0.28, Math.max(0.8, cell * 0.028), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

function blendColor(from: string, to: string, t: number): string {
  const parse = (hex: string): [number, number, number] => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const [r1, g1, b1] = parse(from);
  const [r2, g2, b2] = parse(to);
  const r = Math.round(lerp(r1, r2, t));
  const g = Math.round(lerp(g1, g2, t));
  const b = Math.round(lerp(b1, b2, t));
  return `rgb(${r}, ${g}, ${b})`;
}

function drawProjectiles(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cell: number,
  t: number,
): void {
  for (const projectile of state.projectiles) {
    const pos = interpolate(projectile.prev, projectile.pos, t);
    const cx = (pos.x + 0.5) * cell;
    const cy = (pos.y + 0.5) * cell;
    const angle = dirToAngle(projectile.dir);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Directional acid motion trail for crisp Graze telegraphing
    const trailGrad = ctx.createLinearGradient(0, 0, -cell * 0.65, 0);
    trailGrad.addColorStop(0, projectile.grazed ? 'rgba(253, 224, 71, 0.75)' : 'rgba(190, 242, 100, 0.75)');
    trailGrad.addColorStop(1, 'rgba(132, 204, 22, 0)');
    ctx.fillStyle = trailGrad;
    ctx.beginPath();
    ctx.moveTo(0, -cell * 0.14);
    ctx.lineTo(-cell * 0.65, 0);
    ctx.lineTo(0, cell * 0.14);
    ctx.closePath();
    ctx.fill();

    // Outer venom glow
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = projectile.grazed ? '#fde047' : COLORS.acid;
    ctx.beginPath();
    ctx.arc(0, 0, cell * 0.28, 0, Math.PI * 2);
    ctx.fill();

    // Hot glowing core
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ecfccb';
    ctx.beginPath();
    ctx.arc(0, 0, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawArcaneHexagram(
  ctx: CanvasRenderingContext2D,
  radius: number,
): void {
  for (let tri = 0; tri < 2; tri++) {
    const offset = tri * Math.PI;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = offset + (i * Math.PI * 2) / 3 - Math.PI / 2;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
}

function drawEffects(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cell: number,
  now: number,
): void {
  for (const effect of state.effects) {
    const progress = Math.min(1, Math.max(0, (now - effect.born) / effect.life));
    if (progress >= 1) continue;
    const easeOut = 1 - Math.pow(1 - progress, 3);
    const fade = 1 - progress;
    const cx = (effect.pos.x + 0.5) * cell;
    const cy = (effect.pos.y + 0.5) * cell;

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = effect.color;
    ctx.fillStyle = effect.color;

    if (effect.kind === 'coilSigil') {
      // Radiant Golden-Emerald Arcane Sigil Flash for Coil Crush!
      const r = cell * effect.radius * (0.32 + 0.68 * easeOut);
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.15);
      glow.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
      glow.addColorStop(0.5, 'rgba(52, 211, 153, 0.28)');
      glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Rotating arcane hexagram
      ctx.translate(cx, cy);
      ctx.rotate(easeOut * 1.15);
      ctx.strokeStyle = '#fde047';
      ctx.shadowColor = '#34d399';
      ctx.shadowBlur = 14;
      ctx.lineWidth = Math.max(1.4, cell * 0.1 * fade);
      drawArcaneHexagram(ctx, r * 0.85);

      // Outer emerald rune circle
      ctx.rotate(-easeOut * 2.1);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = Math.max(1.5, cell * 0.12 * fade);
      ctx.setLineDash([cell * 0.24, cell * 0.14]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 6 radiant golden shards bursting outward
      ctx.fillStyle = '#fef08a';
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + easeOut * 0.4;
        const dist = r * (0.55 + easeOut * 0.55);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, cell * 0.11 * fade, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (effect.kind === 'grazeSigil') {
      // Radiant Golden/Emerald Arcane Spark Flash for Bullet Graze!
      const r = cell * effect.radius * (0.35 + 0.65 * easeOut);
      ctx.translate(cx, cy);
      ctx.rotate(easeOut * 0.9);
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 12;

      // Crisp 4-point arcane diamond flare
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = Math.max(1.4, cell * 0.095 * fade);
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.28, -r * 0.28);
      ctx.lineTo(r, 0);
      ctx.lineTo(r * 0.28, r * 0.28);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.28, r * 0.28);
      ctx.lineTo(-r, 0);
      ctx.lineTo(-r * 0.28, -r * 0.28);
      ctx.closePath();
      ctx.stroke();

      // Inner emerald energy flash ring
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = Math.max(1.2, cell * 0.08 * fade);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
      ctx.stroke();
    } else if (effect.kind === 'ring') {
      ctx.shadowColor = effect.color;
      ctx.shadowBlur = 8;
      ctx.lineWidth = Math.max(1.2, cell * 0.12 * fade);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * effect.radius * easeOut, 0, Math.PI * 2);
      ctx.stroke();
    } else if (effect.kind === 'burst') {
      ctx.shadowColor = effect.color;
      ctx.shadowBlur = 6;
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8 + progress * 0.35;
        const distance = cell * effect.radius * easeOut;
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(angle) * distance,
          cy + Math.sin(angle) * distance,
          cell * 0.1 * fade,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    } else {
      ctx.globalAlpha = fade * 0.52;
      roundRect(ctx, cx - cell * 0.45, cy - cell * 0.45, cell * 0.9, cell * 0.9, cell * 0.3);
    }

    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

export function drawArena(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  alpha: number,
  cell: number,
): void {
  const now = state.time + alpha * state.moveInterval;
  const t = state.phase === 'playing' ? alpha : 1;

  ctx.fillStyle = COLORS.backdrop;
  ctx.fillRect(0, 0, GRID * cell, GRID * cell);

  drawTerrain(ctx, state, cell, now);
  drawSpikes(ctx, state, cell);
  drawExit(ctx, state, cell, now);
  drawFruits(ctx, state, cell, now);
  drawBoss(ctx, state, cell, now);

  const head = state.snake[0];
  for (const enemy of state.enemies) {
    drawEnemy(ctx, enemy, interpolate(enemy.prev, enemy.pos, t), cell, now, head);
  }

  drawProjectiles(ctx, state, cell, t);
  drawSnake(ctx, state, cell, t, now);
  drawEffects(ctx, state, cell, now);
  drawDungeonAtmosphere(ctx, state, cell, t, now);
}

export { COLORS };
