import {roadCondition, WEATHER} from './storm';
import {CHARACTERS} from '../data/characters';
import type {TrackDef} from '../data/tracks';
import {
  BRICK_UNIT,
  CAM_DISTANCE,
  CAM_HEIGHT,
  CAM_LAG,
  FOCAL,
  FOG_END,
  FOG_START,
  HORIZON_FRAC,
  RENDER_HEIGHT,
  RENDER_WIDTH,
  ROAD_WIDTH,
} from './constants';
import {groundStartRow, hexToRgb, projectPoint, renderGround, type Camera} from './mode7';
import {driftLevel, type RaceState, type Racer} from './race';
import {frameFor, getSprites} from './sprites';
import type {SpriteSheet} from './brickModel';
import {getTrackSkyImage} from './trackAssets';

const reducedMotion =
  typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const HILL_STRIP_WIDTH = Math.round(FOCAL * Math.PI * 2);
const HILL_STRIP_HEIGHT = 128;
const SKY_TILE_W = 512;
const SKY_PLATE_W = SKY_TILE_W * 2; // Seamless mirrored 360° panoramic wrap
const SKY_PLATE_H = 256;

interface Backdrop {
  sky: HTMLCanvasElement;
  hills: HTMLCanvasElement;
  fog: [number, number, number];
  hasPhotoSky: boolean;
}

const backdrops = new Map<string, Backdrop>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildBackdrop(def: TrackDef): Backdrop {
  const th = def.theme;

  const sky = document.createElement('canvas');
  sky.width = SKY_PLATE_W;
  sky.height = SKY_PLATE_H;
  const sctx = sky.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 0, SKY_PLATE_H);
  grad.addColorStop(0, th.skyTop);
  grad.addColorStop(1, th.skyBottom);
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, SKY_PLATE_W, SKY_PLATE_H);

  const skyPhoto = def.hasPhotoArt === false ? null : getTrackSkyImage(def.id);
  const hasPhotoSky = Boolean(skyPhoto && skyPhoto.complete && skyPhoto.naturalWidth > 0);
  if (hasPhotoSky && skyPhoto) {
    sctx.save();
    sctx.globalAlpha = 0.96;
    // Left half normal, right half horizontally mirrored for a seamless 360° wrap
    sctx.drawImage(skyPhoto, 0, 0, SKY_TILE_W, SKY_PLATE_H);
    sctx.translate(SKY_PLATE_W, 0);
    sctx.scale(-1, 1);
    sctx.drawImage(skyPhoto, 0, 0, SKY_TILE_W, SKY_PLATE_H);
    sctx.restore();
  } else if (def.id === 'glacier-loop') {
    // Crisp arctic aurora ribbons & alpine starfield
    sctx.save();
    for (let i = 0; i < 3; i++) {
      const ag = sctx.createLinearGradient(0, 35 + i * 28, SKY_PLATE_W, 90 + i * 24);
      ag.addColorStop(0, 'rgba(56, 189, 248, 0)');
      ag.addColorStop(0.25, i === 1 ? 'rgba(52, 211, 153, 0.36)' : 'rgba(125, 211, 252, 0.38)');
      ag.addColorStop(0.55, 'rgba(192, 132, 252, 0.28)');
      ag.addColorStop(0.8, 'rgba(52, 211, 153, 0.3)');
      ag.addColorStop(1, 'rgba(56, 189, 248, 0)');
      sctx.fillStyle = ag;
      sctx.fillRect(0, 28 + i * 32, SKY_PLATE_W, 40);
    }
    sctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    for (let i = 0; i < 72; i++) {
      const sx = (i * 131 + 23) % SKY_PLATE_W;
      const sy = (i * 41 + 11) % Math.floor(SKY_PLATE_H * 0.56);
      sctx.fillRect(sx, sy, i % 4 === 0 ? 2.5 : 1.5, i % 4 === 0 ? 2.5 : 1.5);
    }
    sctx.restore();
  } else if (def.id === 'volcano-foundry') {
    // Glowing molten sky horizon & drifting foundry embers
    sctx.save();
    const glow = sctx.createRadialGradient(
      SKY_PLATE_W * 0.5,
      SKY_PLATE_H * 1.02,
      24,
      SKY_PLATE_W * 0.5,
      SKY_PLATE_H * 0.95,
      SKY_PLATE_W * 0.55,
    );
    glow.addColorStop(0, 'rgba(255, 196, 54, 0.68)');
    glow.addColorStop(0.45, 'rgba(234, 88, 12, 0.38)');
    glow.addColorStop(1, 'rgba(28, 7, 9, 0)');
    sctx.fillStyle = glow;
    sctx.fillRect(0, 0, SKY_PLATE_W, SKY_PLATE_H);
    for (let i = 0; i < 64; i++) {
      const sx = (i * 109 + 17) % SKY_PLATE_W;
      const sy = (i * 53 + 29) % Math.floor(SKY_PLATE_H * 0.84);
      sctx.fillStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.75)' : 'rgba(249, 115, 22, 0.62)';
      sctx.fillRect(sx, sy, 2, 2);
    }
    sctx.restore();
  }

  // Smooth atmospheric horizon haze so the sky melts seamlessly into Mode-7 fog
  const [fogR, fogG, fogB] = hexToRgb(th.fog);
  const haze = sctx.createLinearGradient(0, SKY_PLATE_H * 0.74, 0, SKY_PLATE_H);
  haze.addColorStop(0, `rgba(${fogR},${fogG},${fogB},0)`);
  haze.addColorStop(0.75, `rgba(${fogR},${fogG},${fogB},0.48)`);
  haze.addColorStop(1, `rgba(${fogR},${fogG},${fogB},0.92)`);
  sctx.fillStyle = haze;
  sctx.fillRect(0, SKY_PLATE_H * 0.74, SKY_PLATE_W, SKY_PLATE_H * 0.26);

  const hills = document.createElement('canvas');
  hills.width = HILL_STRIP_WIDTH;
  hills.height = HILL_STRIP_HEIGHT;
  const hctx = hills.getContext('2d')!;
  const rand = mulberry32(def.id.length * 7717 + 3);
  const isNeon = def.id === 'neon-city';

  // Two layers of blocky brick shapes read as hills or a skyline. Every shape
  // is also drawn one strip-width to the left so the strip tiles seamlessly.
  const box = (x: number, y: number, w: number, h: number, rimColor?: string) => {
    hctx.fillRect(x, y, w, h);
    if (x + w > HILL_STRIP_WIDTH) hctx.fillRect(x - HILL_STRIP_WIDTH, y, w, h);
    if (rimColor) {
      const prev = hctx.fillStyle;
      hctx.fillStyle = rimColor;
      hctx.fillRect(x, y, w, 2.5);
      if (x + w > HILL_STRIP_WIDTH) hctx.fillRect(x - HILL_STRIP_WIDTH, y, w, 2.5);
      hctx.fillStyle = prev;
    }
  };

  for (const layer of [0, 1]) {
    const layerColor = layer === 0 ? th.hillsFar : th.hills;
    hctx.fillStyle = layerColor;
    const rim = isNeon
      ? layer === 1
        ? 'rgba(0, 224, 255, 0.55)'
        : 'rgba(255, 47, 160, 0.4)'
      : layer === 1
        ? 'rgba(255, 255, 255, 0.2)'
        : 'rgba(255, 255, 255, 0.14)';
    const base = HILL_STRIP_HEIGHT;
    const heightScale = hasPhotoSky ? 0.68 : 0.92;
    let x = 0;
    while (x < HILL_STRIP_WIDTH) {
      const w = 58 + rand() * 140;
      const h = ((layer === 0 ? 22 : 36) + rand() * (layer === 0 ? 34 : 58)) * heightScale;
      box(x, base - h, w, h, rim);
      // Stack a smaller brick on top for a stepped silhouette.
      if (rand() < 0.55) {
        const w2 = w * (0.4 + rand() * 0.35);
        const h2 = (12 + rand() * 26) * heightScale;
        box(x + (w - w2) / 2, base - h - h2, w2, h2, rim);
      }
      // Glowing skyline window pips for Neon City
      if (isNeon && layer === 1 && w > 64) {
        for (let wy = base - h + 8; wy < base - 10; wy += 10) {
          for (let wx = x + 10; wx < x + w - 12; wx += 14) {
            if (rand() < 0.45) {
              hctx.fillStyle = rand() < 0.5 ? '#38bdf8' : '#f472b6';
              hctx.fillRect(wx, wy, 5, 4);
              if (wx + 5 > HILL_STRIP_WIDTH) hctx.fillRect(wx - HILL_STRIP_WIDTH, wy, 5, 4);
            }
          }
        }
        hctx.fillStyle = layerColor;
      }
      x += w * (layer === 0 ? 0.82 : 0.96);
    }
  }

  const bd: Backdrop = {sky, hills, fog: [fogR, fogG, fogB], hasPhotoSky};
  backdrops.set(def.id, bd);
  return bd;
}

function getBackdrop(def: TrackDef): Backdrop {
  return backdrops.get(def.id) ?? buildBackdrop(def);
}

/** Drop sky caches after track art preload so photo skies bake in. */
export function clearBackdrops(): void {
  backdrops.clear();
}

export function createCamera(player: Racer): Camera {
  return {
    x: player.x - Math.cos(player.angle) * CAM_DISTANCE,
    y: player.y - Math.sin(player.angle) * CAM_DISTANCE,
    angle: player.angle,
    height: CAM_HEIGHT,
    horizon: RENDER_HEIGHT * HORIZON_FRAC,
    focal: FOCAL,
    boostBlend: 0,
    ultraBlend: 0,
    punch: 0,
    driftBank: 0,
    wasBoosting: false,
  };
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function updateCamera(cam: Camera, player: Racer, dt: number): void {
  const lag = Math.min(1, dt * CAM_LAG);
  cam.angle += wrapAngle(player.angle - cam.angle) * lag;

  // Smooth boost & Ultra/Rocket FOV zoom-punch interpolation
  const isBoosting = player.boostTime > 0;
  const isUltraOrRocket = player.ultraBoostTime > 0 || player.rocketBoostTime > 0;
  if (isBoosting && !cam.wasBoosting) {
    cam.punch = isUltraOrRocket ? 1.0 : 0.65;
  }
  cam.wasBoosting = isBoosting;

  const boostTarget = isBoosting ? 1 : player.slipstream > 0.35 ? 0.3 : 0;
  const ultraTarget = isUltraOrRocket ? 1 : 0;
  cam.boostBlend = (cam.boostBlend ?? 0) + (boostTarget - (cam.boostBlend ?? 0)) * Math.min(1, dt * 10);
  cam.ultraBlend = (cam.ultraBlend ?? 0) + (ultraTarget - (cam.ultraBlend ?? 0)) * Math.min(1, dt * 11);
  cam.punch = Math.max(0, (cam.punch ?? 0) - dt * 2.8);

  const bankTarget = player.drifting ? player.driftDir * 12 : 0;
  cam.driftBank = (cam.driftBank ?? 0) + (bankTarget - (cam.driftBank ?? 0)) * Math.min(1, dt * 7);

  const b = cam.boostBlend;
  const u = cam.ultraBlend;
  const punch = reducedMotion?.matches ? 0 : (cam.punch ?? 0);

  const dist = CAM_DISTANCE + b * 17 + u * 9 + punch * 14;
  const rightX = -Math.sin(cam.angle);
  const rightY = Math.cos(cam.angle);
  const targetX = player.x - Math.cos(cam.angle) * dist + rightX * (cam.driftBank ?? 0);
  const targetY = player.y - Math.sin(cam.angle) * dist + rightY * (cam.driftBank ?? 0);
  cam.x += (targetX - cam.x) * Math.min(1, dt * 14);
  cam.y += (targetY - cam.y) * Math.min(1, dt * 14);

  const spinShake =
    player.spinTime > 0 && !reducedMotion?.matches ? Math.sin(performance.now() * 0.04) * 5 : 0;
  const boostMicroShake =
    u > 0.25 && !reducedMotion?.matches ? Math.sin(performance.now() * 0.09) * 1.1 * u : 0;
  cam.height = CAM_HEIGHT - b * 4.5 - u * 2.0 - punch * 2.0;
  cam.horizon = RENDER_HEIGHT * HORIZON_FRAC + spinShake + boostMicroShake + b * 3.2 + u * 1.8;
  cam.focal = FOCAL * (1 - b * 0.08 - u * 0.055 - punch * 0.05);
}

interface Billboard {
  distance: number;
  paint: () => void;
}

export interface RenderContext {
  ctx: CanvasRenderingContext2D;
  ground: ImageData;
}

export function createRenderContext(canvas: HTMLCanvasElement): RenderContext {
  canvas.width = RENDER_WIDTH;
  canvas.height = RENDER_HEIGHT;
  const ctx = canvas.getContext('2d', {alpha: false})!;
  ctx.imageSmoothingEnabled = false;
  return {ctx, ground: ctx.createImageData(RENDER_WIDTH, RENDER_HEIGHT)};
}

function fogAlpha(distance: number): number {
  if (distance <= FOG_START) return 1;
  const t = Math.min(1, (distance - FOG_START) / (FOG_END - FOG_START));
  return 1 - t;
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  sheet: SpriteSheet,
  frame: HTMLCanvasElement,
  screenX: number,
  screenY: number,
  worldScale: number,
  lift = 0,
): void {
  const ppu = sheet.scale / BRICK_UNIT;
  const s = worldScale / ppu;
  ctx.drawImage(
    frame,
    screenX - sheet.anchorX * s,
    screenY - sheet.anchorY * s - lift * worldScale,
    sheet.size * s,
    sheet.size * s,
  );
}

function drawShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** World-anchored atmospheric sun / neon halo that pans smoothly with camera yaw. */
function drawCelestialGlow(
  ctx: CanvasRenderingContext2D,
  trackId: string,
  camAngle: number,
  W: number,
  horizonRow: number,
  time: number,
): void {
  const sunAzimuth = trackId === 'desert-yard' ? 0.85 : trackId === 'neon-city' ? -1.1 : 0.55;
  const rel = wrapAngle(sunAzimuth - camAngle);
  if (Math.abs(rel) > 1.35) return;

  const sx = W * 0.5 + (rel / 1.15) * (W * 0.58);
  const sy =
    trackId === 'desert-yard'
      ? horizonRow * 0.34
      : trackId === 'neon-city'
        ? horizonRow * 0.42
        : horizonRow * 0.28;

  ctx.save();
  const pulse = 1 + Math.sin(time * 2.2) * 0.04;
  if (trackId === 'neon-city') {
    const r = 68 * pulse;
    const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, r);
    g.addColorStop(0, 'rgba(244, 114, 182, 0.55)');
    g.addColorStop(0.4, 'rgba(168, 85, 247, 0.28)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (trackId === 'desert-yard') {
    const r = 74 * pulse;
    const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, r);
    g.addColorStop(0, 'rgba(255, 251, 235, 0.9)');
    g.addColorStop(0.24, 'rgba(253, 224, 71, 0.55)');
    g.addColorStop(0.6, 'rgba(251, 146, 60, 0.22)');
    g.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (trackId === 'brick-park') {
    const r = 64 * pulse;
    const g = ctx.createRadialGradient(sx, sy, 5, sx, sy, r);
    g.addColorStop(0, 'rgba(255, 255, 240, 0.85)');
    g.addColorStop(0.26, 'rgba(254, 240, 138, 0.45)');
    g.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (trackId === 'volcano-foundry') {
    const r = 82 * pulse;
    const g = ctx.createRadialGradient(sx, horizonRow * 0.72, 10, sx, horizonRow * 0.72, r);
    g.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
    g.addColorStop(0.5, 'rgba(234, 88, 12, 0.28)');
    g.addColorStop(1, 'rgba(127, 29, 29, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, horizonRow * 0.72, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Crisp 4-point arcade starburst particle. */
function drawStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.34;
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Twin flickering jet-exhaust flames rendered behind boosting karts. */
function drawBoostFlames(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  alpha: number,
  r: Racer,
  time: number,
): void {
  const isUltra = r.ultraBoostTime > 0;
  const isRocket = r.rocketBoostTime > 0;
  const flicker = 0.84 + Math.sin(time * 54 + r.index * 2.1) * 0.22;
  const flickerB = 0.84 + Math.cos(time * 47 + r.index * 1.4) * 0.22;

  const outerColor = isUltra
    ? `hsl(${(time * 420) % 360}, 95%, 65%)`
    : isRocket
      ? '#f59e0b'
      : '#f97316';
  const midColor = isUltra ? '#e879f9' : isRocket ? '#fde047' : '#facc15';

  ctx.save();
  ctx.globalAlpha = alpha * 0.92;
  const pipeSpread = 7.5 * scale;
  const baseY = sy - 7 * scale;

  for (const [idx, ox] of ([-pipeSpread, pipeSpread] as const).entries()) {
    const fl = idx === 0 ? flicker : flickerB;
    const rx = (isUltra ? 10.5 : isRocket ? 9.5 : 8.0) * scale * fl;
    const ry = (isUltra ? 5.8 : isRocket ? 5.0 : 4.2) * scale * fl;
    const cx = sx + ox;

    // Outer radiant plume glow
    const glow = ctx.createRadialGradient(cx, baseY, rx * 0.12, cx, baseY, rx * 1.45);
    glow.addColorStop(0, midColor);
    glow.addColorStop(0.55, outerColor);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(cx, baseY, rx * 1.45, ry * 1.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright flame core
    ctx.fillStyle = midColor;
    ctx.beginPath();
    ctx.ellipse(cx, baseY, rx * 0.82, ry * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, baseY, rx * 0.44, ry * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Crisp 3-tier glowing wheel drift sparks (Blue -> Orange -> Rainbow/Purple Ultra Drift). */
function drawDriftSparks(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  alpha: number,
  level: number,
  driftDir: number,
  time: number,
): void {
  const pulse = 0.88 + Math.sin(time * 48) * 0.18;
  const wheelY = sy - 3 * scale;
  const wheelXOffset = 13.5 * scale;

  ctx.save();
  ctx.globalAlpha = alpha * 0.95;

  const isUltra = level >= 3;
  const primary = isUltra
    ? `hsl(${(time * 480) % 360}, 96%, 68%)`
    : level === 2
      ? '#fb923c'
      : '#38bdf8';
  const secondary = isUltra
    ? `hsl(${(time * 480 + 140) % 360}, 96%, 72%)`
    : level === 2
      ? '#fde047'
      : '#bae6fd';

  // Ground energy arc connecting the rear tires during Tier 2/3 charge
  const barW = (isUltra ? 36 : level === 2 ? 30 : 25) * scale * pulse;
  const barGrad = ctx.createLinearGradient(sx - barW / 2, wheelY, sx + barW / 2, wheelY);
  barGrad.addColorStop(0, 'rgba(255,255,255,0)');
  barGrad.addColorStop(0.25, primary);
  barGrad.addColorStop(0.5, '#ffffff');
  barGrad.addColorStop(0.75, secondary);
  barGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = barGrad;
  ctx.fillRect(
    sx - barW / 2,
    wheelY - 1.5 * scale,
    barW,
    Math.max(1.8, (isUltra ? 4.4 : 3.0) * scale),
  );

  // Dual rear-wheel radiant spark fans
  for (const side of [-1, 1]) {
    const wx = sx + side * wheelXOffset;
    const rad = (isUltra ? 13 : level === 2 ? 10 : 8) * scale * pulse;

    const flare = ctx.createRadialGradient(wx, wheelY, rad * 0.1, wx, wheelY, rad * 1.4);
    flare.addColorStop(0, '#ffffff');
    flare.addColorStop(0.38, primary);
    flare.addColorStop(0.72, secondary);
    flare.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(wx, wheelY, rad * 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Crackling radiating spark needles flying opposite to the drift turn
    const needles = isUltra ? 6 : level === 2 ? 4 : 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < needles; i++) {
      const jitter = Math.sin(time * 36 + i * 2.3 + side) * 0.35;
      const baseAngle = driftDir >= 0 ? Math.PI * 0.72 : Math.PI * 0.28;
      const a = baseAngle + (i - (needles - 1) / 2) * 0.36 + jitter;
      const len = (isUltra ? 16 : level === 2 ? 12 : 9) * scale * (0.75 + ((i * 37) % 10) * 0.04);
      ctx.strokeStyle =
        isUltra && i % 2 === 0
          ? `hsl(${(time * 520 + i * 65) % 360}, 98%, 74%)`
          : i % 2 === 0
            ? '#ffffff'
            : primary;
      ctx.lineWidth = Math.max(1.2, (isUltra ? 2.2 : 1.6) * scale);
      ctx.beginPath();
      ctx.moveTo(wx, wheelY);
      ctx.lineTo(wx + Math.cos(a) * len, wheelY - Math.abs(Math.sin(a)) * len * 0.78);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function renderFrame(rc: RenderContext, state: RaceState, cam: Camera): void {
  const {ctx, ground} = rc;
  const bd = getBackdrop(state.assets.def);
  const W = RENDER_WIDTH;
  const H = RENDER_HEIGHT;
  const horizonRow = Math.max(0, Math.min(H, Math.round(cam.horizon)));

  // --- Sky and panoramic backdrop -------------------------------------------
  // Pan smoothly with camera yaw across the mirrored 360° panoramic sky plate
  let skyOffset = -((cam.angle / (Math.PI * 2)) * SKY_PLATE_W * 0.85) % SKY_PLATE_W;
  if (skyOffset > 0) skyOffset -= SKY_PLATE_W;
  for (let x = skyOffset; x < W; x += SKY_PLATE_W) {
    ctx.drawImage(bd.sky, 0, 0, SKY_PLATE_W, SKY_PLATE_H, x, 0, SKY_PLATE_W, horizonRow + 3);
  }

  // World-anchored sun / desert glare / neon synthwave horizon halo
  drawCelestialGlow(ctx, state.assets.def.id, cam.angle, W, horizonRow, state.time);

  // Parallax brick skyline tucked cleanly along the horizon
  let offset = -((cam.angle / (Math.PI * 2)) * HILL_STRIP_WIDTH) % HILL_STRIP_WIDTH;
  if (offset > 0) offset -= HILL_STRIP_WIDTH;
  const hillTop = horizonRow - HILL_STRIP_HEIGHT + 4;
  ctx.save();
  ctx.globalAlpha = bd.hasPhotoSky ? 0.68 : 0.94;
  for (let x = offset; x < W; x += HILL_STRIP_WIDTH) {
    ctx.drawImage(bd.hills, x, hillTop);
  }
  ctx.restore();

  // --- Ground ---------------------------------------------------------------
  // The blit must start on the same row renderGround fills, or the seam row
  // stays as untouched transparent-black pixels.
  const groundRow = groundStartRow(cam);
  renderGround(ground, state.assets, cam, bd.fog);
  if (groundRow < H) {
    ctx.putImageData(ground, 0, 0, 0, groundRow, W, H - groundRow);
  }

  const halfW = W / 2;

  // --- Ground Tire Skid Marks (Mode-7 projected onto track surface) ---------
  if (state.skidMarks && state.skidMarks.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const s of state.skidMarks) {
      const p1 = projectPoint(cam, s.x1, s.y1);
      const p2 = projectPoint(cam, s.x2, s.y2);
      if (!p1 || !p2) continue;
      if (p1.distance > FOG_END * 0.78 && p2.distance > FOG_END * 0.78) continue;
      const sx1 = halfW + p1.screenX;
      const sy1 = cam.horizon + p1.screenY;
      const sx2 = halfW + p2.screenX;
      const sy2 = cam.horizon + p2.screenY;
      if ((sx1 < -40 && sx2 < -40) || (sx1 > W + 40 && sx2 > W + 40)) continue;
      const avgDist = (p1.distance + p2.distance) * 0.5;
      const avgScale = (p1.scale + p2.scale) * 0.5;
      const fade = Math.min(1, s.life / Math.min(1.0, s.maxLife * 0.45));
      ctx.globalAlpha = fogAlpha(avgDist) * fade;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(1.2, s.width * avgScale);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
    }
    ctx.restore();
  }

  const storm = state.storm && roadCondition(state.storm);
  if (storm) {
    const tint = ctx.createLinearGradient(0, 0, 0, H);
    tint.addColorStop(0, ['#1f326abb', '#0a1739e0', '#eb573ab0'][storm.index]);
    tint.addColorStop(0.44, ['#a7d9ff55', '#7995beaa', '#ffd58488'][storm.index]);
    tint.addColorStop(1, storm.index === 2 ? '#ff8b2711' : '#02103770');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, W, H);
  }

  // --- Billboards -----------------------------------------------------------
  const sprites = getSprites(CHARACTERS);
  const items: Billboard[] = [];

  const push = (
    x: number,
    y: number,
    paint: (sx: number, sy: number, scale: number, alpha: number) => void,
  ) => {
    const p = projectPoint(cam, x, y);
    if (!p || p.distance > FOG_END) return;
    const sx = halfW + p.screenX;
    if (sx < -160 || sx > W + 160) return;
    const sy = cam.horizon + p.screenY;
    const alpha = fogAlpha(p.distance);
    items.push({distance: p.distance, paint: () => paint(sx, sy, p.scale, alpha)});
  };

  // Start / Finish twin checkered brick gantry pylons framing index 0
  {
    const startPt = state.assets.centerline.points[0];
    const startNorm = state.assets.centerline.normals[0];
    const pylonLat = ROAD_WIDTH / 2 + 24;
    for (const side of [-1, 1] as const) {
      push(
        startPt.x + startNorm.x * pylonLat * side,
        startPt.y + startNorm.y * pylonLat * side,
        (sx, sy, scale, alpha) => {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.scale(scale, scale);
          ctx.globalAlpha = alpha;
          // Brick base & striped pillar
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-7, -86, 14, 86);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(-6, -84, 12, 12);
          for (let j = 0; j < 4; j++) {
            ctx.fillStyle = j % 2 === 0 ? '#ef4444' : '#f8fafc';
            ctx.fillRect(-5, -68 + j * 16, 10, 14);
          }
          // Glossy highlight stripe
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(-4, -84, 3, 82);
          // Checkered flag pennant pointing inward over road edge
          const dir = -side;
          const flagX = dir > 0 ? 5 : -29;
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(flagX, -82, 24, 14);
          ctx.fillStyle = '#0f172a';
          for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 4; c++) {
              if ((r + c) % 2 === 0) ctx.fillRect(flagX + c * 6, -82 + r * 7, 6, 7);
            }
          }
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(flagX, -82, 24, 14);
          ctx.restore();
        },
      );
    }
  }

  if (storm) {
    const {points, normals} = state.assets.centerline;
    for (const gate of [1, 2]) {
      const i = Math.ceil((points.length * gate) / 3);
      for (const side of [-1, 1]) {
        push(
          points[i].x + side * normals[i].x * 145,
          points[i].y + side * normals[i].y * 145,
          (x, y, scale, alpha) => {
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(scale, scale);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#0c1d38';
            ctx.fillRect(-4, -98, 8, 98);
            ctx.fillStyle = WEATHER[gate].color;
            ctx.fillRect(-19, -97, 38, 25);
            for (let j = 0; j < 4; j++) ctx.fillRect(-4, -60 + j * 14, 8, 5);
            ctx.fillStyle = '#0c1d38';
            ctx.font = 'bold 19px monospace';
            ctx.fillText('S' + (gate + 1), -11, -78);
            ctx.restore();
          },
        );
      }
    }
  }

  for (const prop of state.assets.props) {
    const sheet = sprites.props.get(prop.kind)!;
    push(prop.x, prop.y, (sx, sy, scale, alpha) => {
      ctx.globalAlpha = alpha;
      drawShadow(ctx, sx, sy, 14 * scale * prop.scale, alpha * 0.28);
      drawSprite(ctx, sheet, sheet.frames[0], sx, sy, scale * prop.scale);
      ctx.globalAlpha = 1;
    });
  }

  const spin = state.time * 2.2;
  state.assets.itemSpots.forEach((spot, i) => {
    if (!state.itemsEnabled) return;
    if (state.itemRespawn[i] > 0) return;
    const bob = Math.sin(state.time * 3 + i) * 5;
    push(spot.x, spot.y, (sx, sy, scale, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      drawShadow(ctx, sx, sy, 11 * scale, alpha * 0.32);
      // Soft golden shimmer halo behind floating item brick
      const haloR = 16 * scale * (0.92 + Math.sin(state.time * 5 + i) * 0.1);
      const halo = ctx.createRadialGradient(
        sx,
        sy - (16 + bob) * scale,
        haloR * 0.1,
        sx,
        sy - (16 + bob) * scale,
        haloR,
      );
      halo.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
      halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy - (16 + bob) * scale, haloR, 0, Math.PI * 2);
      ctx.fill();

      const sheet = sprites.itemBrick;
      drawSprite(ctx, sheet, frameFor(sheet, spin + i), sx, sy, scale, 10 + bob);
      ctx.restore();
    });
  });

  // Gleaming golden brick coins along strategic racing lines.
  state.coins.forEach((coin, i) => {
    if (coin.respawn > 0) return;
    const bob = Math.sin(state.time * 4.2 + i * 0.7) * 3.5;
    push(coin.x, coin.y, (sx, sy, scale, alpha) => {
      ctx.globalAlpha = alpha;
      drawShadow(ctx, sx, sy, 8 * scale, alpha * 0.28);
      const sheet = sprites.coin;
      drawSprite(ctx, sheet, frameFor(sheet, state.time * 4.6 + i * 0.5), sx, sy, scale * 0.9, 6 + bob);
      ctx.globalAlpha = 1;
    });
  });

  for (const bolt of state.lightningBolts) {
    const t = bolt.life / bolt.maxLife;
    push(bolt.x, bolt.y, (sx, sy, scale, alpha) => {
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha * t * 1.4);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = Math.max(2, 5 * scale);
      ctx.beginPath();
      const topY = Math.max(0, sy - 220 * scale);
      ctx.moveTo(sx + 8 * scale, topY);
      ctx.lineTo(sx - 10 * scale, topY + (sy - topY) * 0.35);
      ctx.lineTo(sx + 11 * scale, topY + (sy - topY) * 0.65);
      ctx.lineTo(sx, sy - 6 * scale);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 2.2 * scale);
      ctx.stroke();
      ctx.restore();
    });
  }

  for (const oil of state.oils) {
    push(oil.x, oil.y, (sx, sy, scale, alpha) => {
      ctx.globalAlpha = alpha * Math.min(1, oil.life);
      const sheet = sprites.oil;
      drawSprite(ctx, sheet, sheet.frames[0], sx, sy, scale);
      ctx.globalAlpha = 1;
    });
  }

  for (const h of state.homings) {
    push(h.x, h.y, (sx, sy, scale, alpha) => {
      ctx.globalAlpha = alpha;
      drawShadow(ctx, sx, sy, 9 * scale, alpha * 0.3);
      const sheet = sprites.homing;
      drawSprite(ctx, sheet, frameFor(sheet, h.angle - cam.angle), sx, sy, scale, 8);
      ctx.globalAlpha = 1;
    });
  }

  for (const p of state.particles) {
    const t = Math.max(0, Math.min(1, p.life / p.maxLife));
    const kind = p.kind ?? 'square';
    push(p.x, p.y, (sx, sy, scale, alpha) => {
      const py = sy - p.z * scale;
      if (kind === 'ring') {
        const expand = 1 - t;
        const rx = p.size * (0.35 + expand * 1.15) * scale;
        const ry = rx * 0.38;
        if (rx < 1.2) return;
        ctx.save();
        ctx.globalAlpha = alpha * t * 0.9;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, 4.2 * t * scale);
        ctx.beginPath();
        ctx.ellipse(sx, py, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.8, 1.5 * t * scale);
        ctx.stroke();
        ctx.restore();
        return;
      }

      const size = p.size * scale * (kind === 'flame' ? 0.55 + t * 0.7 : t);
      if (size < 0.7) return;

      if (kind === 'spark') {
        ctx.save();
        ctx.globalAlpha = alpha * Math.min(1, t * 1.25);
        const len = size * 1.65;
        const ang = Math.atan2(-(p.vz || 12), (p.vx ?? 0) * -Math.sin(cam.angle) + (p.vy ?? 0) * Math.cos(cam.angle));
        ctx.strokeStyle = p.color;
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1.4, size * 0.42);
        ctx.beginPath();
        ctx.moveTo(sx - Math.cos(ang) * len * 0.5, py - Math.sin(ang) * len * 0.5);
        ctx.lineTo(sx + Math.cos(ang) * len * 0.5, py + Math.sin(ang) * len * 0.5);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.8, size * 0.18);
        ctx.stroke();
        ctx.restore();
        return;
      }

      if (kind === 'flame') {
        ctx.save();
        ctx.globalAlpha = alpha * t * 0.88;
        const r = size * 0.85;
        const grad = ctx.createRadialGradient(sx, py, r * 0.12, sx, py, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, p.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      if (kind === 'star') {
        ctx.save();
        ctx.globalAlpha = alpha * Math.min(1, t * 1.3);
        drawStarburst(ctx, sx, py, size * 0.9, state.time * 8 + p.x * 0.1, p.color);
        ctx.restore();
        return;
      }

      ctx.globalAlpha = alpha * t;
      ctx.fillStyle = p.color;
      ctx.fillRect(sx - size / 2, py - size / 2, size, size);
      ctx.globalAlpha = 1;
    });
  }

  // Time-trial ghost — translucent replay of the player's best lap.
  if (state.ghostPose && state.ghostLap) {
    const g = state.ghostPose;
    const playerChar = state.racers[state.playerIndex]?.charId ?? 'red';
    const sheet = sprites.karts.get(playerChar)!;
    const yaw = g.angle - cam.angle;
    push(g.x, g.y, (sx, sy, scale, alpha) => {
      ctx.globalAlpha = alpha * 0.42;
      drawShadow(ctx, sx, sy, 17 * scale, alpha * 0.15);
      drawSprite(ctx, sheet, frameFor(sheet, yaw), sx, sy, scale);
      ctx.globalAlpha = 1;
    });
  }

  for (const r of state.racers) {
    const sheet = sprites.karts.get(r.charId)!;
    const yaw = r.angle + r.bodyYaw - cam.angle;
    push(r.x, r.y, (sx, sy, scale, alpha) => {
      ctx.globalAlpha = alpha;
      drawShadow(ctx, sx, sy, 17 * scale, alpha * 0.34);

      // Pulsing cyan magnetic aura ring around kart when Magnet Overdrive is active.
      if (r.magnetTime > 0) {
        ctx.save();
        const pulse = 1 + Math.sin(state.time * 14) * 0.12;
        ctx.globalAlpha = alpha * 0.58;
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = Math.max(1.5, 2.8 * scale);
        ctx.beginPath();
        ctx.ellipse(sx, sy - 6 * scale, 32 * scale * pulse, 13 * scale * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.24;
        ctx.fillStyle = '#06b6d4';
        ctx.fill();
        ctx.restore();
      }

      if (r.invulnTime > 0 && r.spinTime <= 0 && Math.floor(state.time * 18) % 2 === 0) {
        ctx.globalAlpha = alpha * 0.45;
      }
      drawSprite(ctx, sheet, frameFor(sheet, yaw), sx, sy, scale);
      ctx.globalAlpha = alpha;

      // Bright twin Turbo Boost / Rocket Start / Ultra Drift exhaust flames
      if (r.boostTime > 0) {
        drawBoostFlames(ctx, sx, sy, scale, alpha, r, state.time);
      }

      if (r.shields > 0) {
        const shieldSheet = sprites.shield;
        for (let i = 0; i < r.shields; i++) {
          const a = r.shieldAngle + (i / r.shields) * Math.PI * 2;
          const ox = Math.cos(a) * 30;
          const oy = Math.sin(a) * 30 * 0.4;
          drawSprite(
            ctx,
            shieldSheet,
            shieldSheet.frames[0],
            sx + ox * scale,
            sy + oy * scale,
            scale,
            14,
          );
        }
      }

      // 3-tier glowing wheel drift sparks (Blue -> Orange -> Rainbow/Purple Ultra Drift!)
      const level = r.drifting ? driftLevel(r.driftCharge) : 0;
      if (level > 0) {
        drawDriftSparks(ctx, sx, sy, scale, alpha, level, r.driftDir, state.time);
      }
      ctx.globalAlpha = 1;
    });
  }

  items.sort((a, b) => b.distance - a.distance);
  for (const it of items) it.paint();

  if (storm && storm.weather.wet > 0) {
    ctx.save();
    const t = reducedMotion?.matches ? 0 : state.time - state.countdown;
    ctx.strokeStyle = '#b5e7ff8a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < storm.weather.wet * 145; i++) {
      const x = (((i * 223 - t * 128) % W) + W) % W;
      const y = (((i * 137 + t * (370 + 60 * (i % 4))) % H) + H) % H;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 8 + (i % 8));
    }
    ctx.stroke();
    ctx.restore();
  }

  // --- Lightning Storm screen flash -----------------------------------------
  if (state.lightningFlash > 0) {
    ctx.save();
    const flashAlpha = Math.min(0.68, (state.lightningFlash / 0.55) * 0.65);
    ctx.fillStyle = `rgba(254, 249, 195, ${flashAlpha})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // --- Radial Arcade Speed-Lines & Boost Energy Vignette --------------------
  const player = state.racers[state.playerIndex];
  const isBoosting = player.boostTime > 0;
  const isSlipstreaming = !isBoosting && player.slipstream > 0.35;
  if ((isBoosting || isSlipstreaming) && !reducedMotion?.matches) {
    const isUltra = player.ultraBoostTime > 0;
    const isRocket = player.rocketBoostTime > 0;
    const cx = W / 2;
    const cy = cam.horizon + 32;

    ctx.save();

    // Subtle colored peripheral speed vignette during boost
    if (isBoosting) {
      const vig = ctx.createRadialGradient(cx, H * 0.52, W * 0.24, cx, H * 0.52, W * 0.62);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(
        1,
        isUltra
          ? 'rgba(192, 132, 252, 0.28)'
          : isRocket
            ? 'rgba(250, 204, 21, 0.24)'
            : 'rgba(56, 189, 248, 0.18)',
      );
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
    }

    const lineCount = isUltra ? 26 : isRocket ? 22 : isBoosting ? 18 : 10;
    const t = performance.now() * (isUltra ? 0.032 : 0.024);

    for (let i = 0; i < lineCount; i++) {
      const a = ((i / lineCount) * Math.PI * 2 + Math.sin(i * 1.7) * 0.12 + t * 0.22) % (Math.PI * 2);
      const phase = ((t * 55 + i * 53) % 150) / 150;
      const r0 = (isUltra ? 130 : 152) + phase * 110;
      const r1 = r0 + (isUltra ? 115 : isBoosting ? 85 : 58);

      const x0 = cx + Math.cos(a) * r0;
      const y0 = cy + Math.sin(a) * r0 * 0.62;
      const x1 = cx + Math.cos(a) * r1;
      const y1 = cy + Math.sin(a) * r1 * 0.62;

      const strokeCol = isUltra
        ? i % 3 === 0
          ? '#ffffff'
          : `hsl(${(t * 28 + i * 38) % 360}, 95%, 72%)`
        : isRocket
          ? i % 2 === 0
            ? '#fef08a'
            : '#ffffff'
          : isBoosting
            ? i % 3 === 0
              ? '#fde047'
              : '#e0f2fe'
            : '#7dd3fc';

      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, strokeCol);
      ctx.strokeStyle = grad;
      ctx.globalAlpha = isUltra ? 0.7 : isRocket ? 0.6 : isBoosting ? 0.5 : 0.34;
      ctx.lineWidth = isUltra ? 3.2 : isBoosting ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    ctx.restore();
  }
}

/** Small overhead map drawn into the HUD canvas. */
export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  state: RaceState,
  size: number,
): void {
  const line = state.assets.centerline;
  ctx.clearRect(0, 0, size, size);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of line.points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = 10;
  const scale = Math.min((size - pad * 2) / (maxX - minX), (size - pad * 2) / (maxY - minY));
  const ox = pad + ((size - pad * 2) - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = pad + ((size - pad * 2) - (maxY - minY) * scale) / 2 - minY * scale;

  ctx.beginPath();
  for (let i = 0; i < line.points.length; i += 4) {
    const p = line.points[i];
    const x = ox + p.x * scale;
    const y = oy + p.y * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 6.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(15,23,42,0.9)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  const start = line.points[0];
  ctx.fillStyle = '#facc15';
  ctx.fillRect(ox + start.x * scale - 3.5, oy + start.y * scale - 3.5, 7, 7);

  for (const r of state.racers) {
    const c = CHARACTERS.find((ch) => ch.id === r.charId)!;
    ctx.beginPath();
    ctx.arc(ox + r.x * scale, oy + r.y * scale, r.isPlayer ? 4.8 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = c.body;
    ctx.fill();
    if (r.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
}
