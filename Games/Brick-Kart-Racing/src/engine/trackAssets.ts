import {TRACKS, trackControlPoints, type PropKind, type TrackDef} from '../data/tracks.ts';
import {
  BOUNDARY_BARRIER_LATERAL,
  CURB_WIDTH,
  ROAD_WIDTH,
  STUD_PX,
  SURFACE_BOOST,
  SURFACE_GRASS,
  SURFACE_ROAD,
  WORLD_SIZE,
} from './constants.ts';
import {buildCenterline, pointAt, type Centerline, type Vec2} from './spline.ts';

const textureImageCache = new Map<string, HTMLImageElement>();

function loadPublicImage(path: string): HTMLImageElement {
  let img = textureImageCache.get(path);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = `${import.meta.env.BASE_URL}${path}`;
    textureImageCache.set(path, img);
  }
  return img;
}

function getTrackAlbedo(trackId: string): HTMLImageElement {
  return loadPublicImage(`tracks/${trackId}-albedo.jpg`);
}

export function getTrackSkyImage(trackId: string): HTMLImageElement {
  return loadPublicImage(`tracks/${trackId}-sky.jpg`);
}

function awaitImage(img: HTMLImageElement): Promise<void> {
  if (img.complete && img.naturalWidth > 0) return Promise.resolve();
  return new Promise((resolve) => {
    img.addEventListener('load', () => resolve(), {once: true});
    img.addEventListener('error', () => resolve(), {once: true});
  });
}

/** Load Mode-7 plates, then drop cached tracks so albedo is baked in. */
export async function preloadTrackArt(): Promise<void> {
  const waits: Promise<void>[] = [];
  for (const t of TRACKS) {
    if (t.hasPhotoArt === false) continue;
    waits.push(awaitImage(getTrackAlbedo(t.id)));
    waits.push(awaitImage(getTrackSkyImage(t.id)));
  }
  await Promise.all(waits);
  cache.clear();
}

/** Surface lookups do not need full texture precision. */
const MASK_SCALE = 2;
const CENTERLINE_SAMPLES = 720;

export interface Prop {
  x: number;
  y: number;
  kind: PropKind;
  /** Per-instance size jitter. */
  scale: number;
}

export interface ItemBrickSpot {
  x: number;
  y: number;
}

export interface CoinSpot {
  x: number;
  y: number;
}

export interface TrackAssets {
  def: TrackDef;
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  /** One byte per (MASK_SCALE-downsampled) texel: SURFACE_* code. */
  surface: Uint8Array;
  maskWidth: number;
  maskHeight: number;
  centerline: Centerline;
  props: Prop[];
  itemSpots: ItemBrickSpot[];
  coinSpots?: CoinSpot[];
  /** Start grid slots; slot 0 is the back row, where the player is placed. */
  grid: {x: number; y: number; angle: number}[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tracePath(ctx: CanvasRenderingContext2D, pts: Vec2[], step = 1): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = step; i < pts.length; i += step) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** A repeating glossy stud tile that reads as a LEGO baseplate over any base colour. */
function studPattern(ctx: CanvasRenderingContext2D): CanvasPattern {
  const tile = makeCanvas(STUD_PX, STUD_PX);
  const t = tile.getContext('2d')!;
  const c = STUD_PX / 2;
  const r = STUD_PX * 0.31;

  t.strokeStyle = 'rgba(0,0,0,0.09)';
  t.lineWidth = 1;
  t.strokeRect(0.5, 0.5, STUD_PX - 1, STUD_PX - 1);

  // Subtle drop shadow behind stud
  t.beginPath();
  t.arc(c + 0.8, c + 0.9, r, 0, Math.PI * 2);
  t.fillStyle = 'rgba(0,0,0,0.16)';
  t.fill();

  // Stud body tint
  t.beginPath();
  t.arc(c, c, r, 0, Math.PI * 2);
  t.fillStyle = 'rgba(255,255,255,0.11)';
  t.fill();

  // Glossy upper-left specular rim
  t.lineWidth = STUD_PX * 0.12;
  t.beginPath();
  t.arc(c, c, r, Math.PI * 0.8, Math.PI * 1.72);
  t.strokeStyle = 'rgba(255,255,255,0.38)';
  t.stroke();

  // Crisp lower-right shade rim
  t.beginPath();
  t.arc(c, c, r, Math.PI * -0.22, Math.PI * 0.72);
  t.strokeStyle = 'rgba(0,0,0,0.24)';
  t.stroke();

  // Tiny plastic specular catchlight dot
  t.beginPath();
  t.arc(c - r * 0.34, c - r * 0.34, Math.max(0.9, r * 0.24), 0, Math.PI * 2);
  t.fillStyle = 'rgba(255,255,255,0.36)';
  t.fill();

  return ctx.createPattern(tile, 'repeat')!;
}

function drawBoostPad(ctx: CanvasRenderingContext2D, line: Centerline, idx: number): void {
  const n = line.points.length;
  const p = line.points[idx % n];
  const tan = line.tangents[idx % n];
  const angle = Math.atan2(tan.y, tan.x);
  const len = 150;
  const wide = ROAD_WIDTH - 26;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);

  // Recessed dark motorsport housing
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-len / 2 - 5, -wide / 2 - 5, len + 10, wide + 10);

  // Vibrant glowing amber-gold to cyan boost bed
  const padGrad = ctx.createLinearGradient(-len / 2, 0, len / 2, 0);
  padGrad.addColorStop(0, '#f59e0b');
  padGrad.addColorStop(0.5, '#facc15');
  padGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = padGrad;
  ctx.fillRect(-len / 2, -wide / 2, len, wide);

  // Glossy side rails
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(-len / 2, -wide / 2, len, 4);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-len / 2, wide / 2 - 4, len, 4);

  // Layered high-contrast speed chevrons
  for (let i = 0; i < 3; i++) {
    const ox = -len / 2 + 16 + i * 42;
    ctx.fillStyle = i === 2 ? '#e0f2fe' : '#ffffff';
    ctx.beginPath();
    ctx.moveTo(ox, -wide / 2 + 9);
    ctx.lineTo(ox + 28, 0);
    ctx.lineTo(ox, wide / 2 - 9);
    ctx.lineTo(ox + 12, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawStartLine(ctx: CanvasRenderingContext2D, line: Centerline): void {
  const p = line.points[0];
  const tan = line.tangents[0];
  const angle = Math.atan2(tan.y, tan.x);
  const depth = 40;
  const cell = 20;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  const half = ROAD_WIDTH / 2;

  // Crisp gold-white framing borders along front/back of start line
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-depth / 2 - 4, -half - 2, depth + 8, ROAD_WIDTH + 4);

  for (let row = 0; row * cell < depth; row++) {
    for (let col = 0; col * cell < ROAD_WIDTH; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#111827';
      ctx.fillRect(-depth / 2 + row * cell, -half + col * cell, cell, cell);
    }
  }
  ctx.restore();
}

function buildTexture(def: TrackDef, line: Centerline, roadWidth: number): HTMLCanvasElement {
  const canvas = makeCanvas(WORLD_SIZE, WORLD_SIZE);
  const ctx = canvas.getContext('2d')!;
  const th = def.theme;
  const rand = mulberry32(def.id.length * 9173 + 17);

  ctx.fillStyle = th.ground;
  ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

  const albedo = def.hasPhotoArt === false ? null : getTrackAlbedo(def.id);
  if (albedo && albedo.complete && albedo.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.drawImage(albedo, 0, 0, WORLD_SIZE, WORLD_SIZE);
    ctx.restore();
  }

  // Loose patches so the ground is not a flat slab of colour.
  ctx.fillStyle = th.groundAlt;
  ctx.globalAlpha = albedo && albedo.complete && albedo.naturalWidth > 0 ? 0.28 : 0.55;
  for (let i = 0; i < 160; i++) {
    const x = rand() * WORLD_SIZE;
    const y = rand() * WORLD_SIZE;
    const w = 60 + rand() * 220;
    const h = 60 + rand() * 220;
    ctx.fillRect(Math.round(x / STUD_PX) * STUD_PX, Math.round(y / STUD_PX) * STUD_PX, w, h);
  }
  ctx.globalAlpha = 1;

  // Distinct procedural biome accents for Glacier Loop & Volcano Foundry.
  if (def.id === 'glacier-loop') {
    ctx.save();
    for (let i = 0; i < 65; i++) {
      const x = Math.round((rand() * WORLD_SIZE) / STUD_PX) * STUD_PX;
      const y = Math.round((rand() * WORLD_SIZE) / STUD_PX) * STUD_PX;
      const w = 48 + rand() * 140;
      const h = 24 + rand() * 64;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(240, 249, 255, 0.55)' : 'rgba(125, 211, 252, 0.35)';
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  } else if (def.id === 'volcano-foundry') {
    ctx.save();
    for (let i = 0; i < 55; i++) {
      const x = rand() * WORLD_SIZE;
      const y = rand() * WORLD_SIZE;
      const r = 28 + rand() * 75;
      const grad = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
      grad.addColorStop(0, 'rgba(255, 214, 64, 0.78)');
      grad.addColorStop(0.45, 'rgba(249, 115, 22, 0.55)');
      grad.addColorStop(1, 'rgba(124, 24, 14, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Visible outer boundary curbs / warning rumble markings
  tracePath(ctx, line.points, 2);
  ctx.lineWidth = BOUNDARY_BARRIER_LATERAL * 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([36, 36]);
  ctx.lineWidth = 8;
  ctx.strokeStyle = th.curbA;
  ctx.stroke();
  ctx.restore();

  // Crisp ambient occlusion bevel under the curb border so the track pops off terrain.
  tracePath(ctx, line.points, 2);
  ctx.lineWidth = roadWidth + CURB_WIDTH * 2 + 10;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.stroke();

  // Curb band, then the alternating stripe, then crisp white racing shoulders, then the road.
  tracePath(ctx, line.points, 2);
  ctx.lineWidth = roadWidth + CURB_WIDTH * 2;
  ctx.strokeStyle = th.curbA;
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([42, 42]);
  ctx.strokeStyle = th.curbB;
  ctx.stroke();
  ctx.restore();

  // Crisp inner white shoulder trim separating curbs from asphalt
  tracePath(ctx, line.points, 2);
  ctx.lineWidth = roadWidth + 5;
  ctx.strokeStyle = def.id === 'neon-city' ? 'rgba(56, 189, 248, 0.65)' : 'rgba(255, 255, 255, 0.62)';
  ctx.stroke();

  tracePath(ctx, line.points, 2);
  ctx.lineWidth = roadWidth;
  ctx.strokeStyle = th.road;
  ctx.stroke();

  // Worn racing groove down the middle of the road.
  ctx.save();
  ctx.globalAlpha = 0.54;
  ctx.lineWidth = roadWidth * 0.52;
  ctx.strokeStyle = th.roadAlt;
  ctx.stroke();
  ctx.restore();

  // Crisp motorsport centre dashed guide line
  ctx.save();
  ctx.setLineDash([24, 34]);
  ctx.lineWidth = 3;
  ctx.strokeStyle =
    def.id === 'neon-city'
      ? 'rgba(0, 224, 255, 0.34)'
      : def.id === 'volcano-foundry'
        ? 'rgba(251, 146, 60, 0.3)'
        : 'rgba(255, 255, 255, 0.24)';
  ctx.stroke();
  ctx.restore();

  const n = line.points.length;
  for (const frac of def.boostPads) drawBoostPad(ctx, line, Math.floor(frac * n) % n);
  drawStartLine(ctx, line);

  // Glossy baseplate studs over everything so road and ground share the brick look.
  ctx.fillStyle = studPattern(ctx);
  ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

  return canvas;
}

function buildSurfaceMask(def: TrackDef, line: Centerline, roadWidth: number): Uint8Array {
  const w = WORLD_SIZE / MASK_SCALE;
  const canvas = makeCanvas(w, w);
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, w);
  ctx.scale(1 / MASK_SCALE, 1 / MASK_SCALE);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Red channel marks road, green channel marks boost pads.
  tracePath(ctx, line.points, 2);
  ctx.lineWidth = roadWidth;
  ctx.strokeStyle = '#ff0000';
  ctx.stroke();

  const n = line.points.length;
  ctx.fillStyle = '#00ff00';
  for (const frac of def.boostPads) {
    const idx = Math.floor(frac * n) % n;
    const p = line.points[idx];
    const tan = line.tangents[idx];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(tan.y, tan.x));
    ctx.fillRect(-75, -(ROAD_WIDTH - 26) / 2, 150, ROAD_WIDTH - 26);
    ctx.restore();
  }

  const data = ctx.getImageData(0, 0, w, w).data;
  const surface = new Uint8Array(w * w);
  for (let i = 0, p = 0; i < surface.length; i++, p += 4) {
    if (data[p + 1] > 128) surface[i] = SURFACE_BOOST;
    else if (data[p] > 128) surface[i] = SURFACE_ROAD;
    else surface[i] = SURFACE_GRASS;
  }
  return surface;
}

function buildProps(def: TrackDef, line: Centerline): Prop[] {
  const rand = mulberry32(def.id.length * 4211 + 91);
  const props: Prop[] = [];
  const n = line.points.length;
  const kinds = def.theme.props;
  let k = 0;
  for (let i = 0; i < n; i += 12) {
    for (const side of [-1, 1] as const) {
      if (rand() < 0.25) continue;
      const lateral = side * (ROAD_WIDTH / 2 + 46 + rand() * 90);
      const p = pointAt(line, i, lateral);
      props.push({x: p.x, y: p.y, kind: kinds[k % kinds.length], scale: 0.85 + rand() * 0.45});
      k++;
    }
  }
  return props;
}

export function buildItemSpots(def: TrackDef, line: Centerline): ItemBrickSpot[] {
  const n = line.points.length;
  const spots: ItemBrickSpot[] = [];
  for (const frac of def.itemRows) {
    const idx = Math.floor(frac * n) % n;
    for (const lateral of [-42, 0, 42]) {
      const p = pointAt(line, idx, lateral);
      spots.push({x: p.x, y: p.y});
    }
  }
  return spots;
}

/**
 * Places gleaming golden brick coins in 3-coin arcs along strategic apexes and
 * risk-reward corners, avoiding the start grid and item rows.
 */
export function buildCoinSpots(def: TrackDef, line: Centerline): CoinSpot[] {
  const n = line.points.length;
  const spots: CoinSpot[] = [];
  const clusters = 10;
  for (let c = 0; c < clusters; c++) {
    let frac = 0.09 + (c / clusters) * 0.84;
    // Nudge slightly away from any item row so coins stay readable.
    for (const row of def.itemRows) {
      if (Math.abs(frac - row) < 0.032) {
        frac = Math.min(0.93, frac + 0.036);
      }
    }
    const baseIdx = Math.floor(frac * n) % n;
    // Measure local turn direction to hug the inside apex (or risk-reward line).
    const tPrev = line.tangents[(baseIdx - 8 + n) % n];
    const tNext = line.tangents[(baseIdx + 8) % n];
    const turnCross = tPrev.x * tNext.y - tPrev.y * tNext.x;
    const apexSign = Math.abs(turnCross) > 0.04 ? Math.sign(turnCross) : c % 2 === 0 ? -1 : 1;
    // Alternate apex-hugging and slightly wider risk-reward lines.
    const baseLateral = apexSign * (c % 3 === 2 ? 40 : 30);

    for (const offsetIdx of [-5, 0, 5]) {
      const idx = (baseIdx + offsetIdx + n) % n;
      const p = pointAt(line, idx, baseLateral);
      spots.push({x: p.x, y: p.y});
    }
  }
  return spots;
}

function buildGrid(line: Centerline): TrackAssets['grid'] {
  const n = line.points.length;
  const grid: TrackAssets['grid'] = [];
  // Slots 0 and 1 are the back row. The player takes slot 0 so the chase camera
  // starts behind the whole field instead of inside it, and so the race is a
  // climb from the back — the usual kart-racer opening.
  for (let i = 0; i < 4; i++) {
    const row = i < 2 ? 1 : 0;
    const col = i % 2;
    const idx = (n - 8 - row * 11 + n) % n;
    const p = pointAt(line, idx, col === 0 ? -34 : 34);
    const tan = line.tangents[idx];
    grid.push({x: p.x, y: p.y, angle: Math.atan2(tan.y, tan.x)});
  }
  return grid;
}

const cache = new Map<string, TrackAssets>();

/** Mirror control points across the world centre (left ↔ right). */
function maybeMirrorPoints(pts: Vec2[], mirror: boolean): Vec2[] {
  if (!mirror) return pts;
  const cx = WORLD_SIZE / 2;
  return pts.map((p) => ({x: cx * 2 - p.x, y: p.y}));
}

export function getTrackAssets(trackId: string, mirror = false): TrackAssets {
  const key = mirror ? `${trackId}|mir` : trackId;
  const cached = cache.get(key);
  if (cached) return cached;

  const def = TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
  const rawPts = maybeMirrorPoints(trackControlPoints(def), mirror);
  const assets = buildTrackAssets(def, rawPts);
  cache.set(key, assets);
  return assets;
}

export function buildTrackAssets(def: TrackDef, rawPts: Vec2[], roadWidth = ROAD_WIDTH): TrackAssets {
  const centerline = buildCenterline(rawPts, CENTERLINE_SAMPLES);
  const canvas = buildTexture(def, centerline, roadWidth);
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.getImageData(0, 0, WORLD_SIZE, WORLD_SIZE).data;

  const assets: TrackAssets = {
    def,
    width: WORLD_SIZE,
    height: WORLD_SIZE,
    pixels,
    surface: buildSurfaceMask(def, centerline, roadWidth),
    maskWidth: WORLD_SIZE / MASK_SCALE,
    maskHeight: WORLD_SIZE / MASK_SCALE,
    centerline,
    props: buildProps(def, centerline),
    itemSpots: buildItemSpots(def, centerline),
    coinSpots: buildCoinSpots(def, centerline),
    grid: buildGrid(centerline),
  };
  return assets;
}

export function surfaceAt(assets: TrackAssets, x: number, y: number): number {
  const mx = (x / MASK_SCALE) | 0;
  const my = (y / MASK_SCALE) | 0;
  if (mx < 0 || my < 0 || mx >= assets.maskWidth || my >= assets.maskHeight) return SURFACE_GRASS;
  return assets.surface[my * assets.maskWidth + mx];
}
