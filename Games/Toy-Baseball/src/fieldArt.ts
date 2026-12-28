import type { TeamId } from './teams.ts';

const BASE: string =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
  '/';

const ALL_TEAMS: readonly TeamId[] = ['tigers', 'bears', 'lizards', 'hares'] as const;

interface TeamPalette {
  jersey: string;
  jerseyDark: string;
  jerseyLight: string;
  cap: string;
  pants: string;
  trim: string;
}

const TEAM_PALETTES: Record<TeamId, TeamPalette> = {
  tigers: {
    jersey: '#f59e0b',
    jerseyDark: '#b45309',
    jerseyLight: '#fde68a',
    cap: '#d97706',
    pants: '#fef3c7',
    trim: '#451a03',
  },
  bears: {
    jersey: '#ea580c',
    jerseyDark: '#9a3412',
    jerseyLight: '#fed7aa',
    cap: '#c2410c',
    pants: '#ffedd5',
    trim: '#431407',
  },
  lizards: {
    jersey: '#10b981',
    jerseyDark: '#047857',
    jerseyLight: '#a7f3d0',
    cap: '#059669',
    pants: '#ecfdf5',
    trim: '#064e3b',
  },
  hares: {
    jersey: '#8b5cf6',
    jerseyDark: '#5b21b6',
    jerseyLight: '#ddd6fe',
    cap: '#7c3aed',
    pants: '#f5f3ff',
    trim: '#2e1065',
  },
};

const cache = new Map<string, HTMLImageElement>();

function createNodeImageStub(src: string): HTMLImageElement {
  return {
    complete: false,
    naturalWidth: 0,
    naturalHeight: 0,
    src,
  } as unknown as HTMLImageElement;
}

function load(path: string): HTMLImageElement {
  let img = cache.get(path);
  if (!img) {
    const src = `${BASE}${path}`;
    if (typeof Image === 'undefined') {
      img = createNodeImageStub(src);
    } else {
      img = new Image();
      img.decoding = 'async';
      img.src = src;
    }
    cache.set(path, img);
  }
  return img;
}

function nowSec(): number {
  return typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
}

function isLoaded(img: HTMLImageElement | null | undefined): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

export function fieldSkyImage(): HTMLImageElement {
  return load('field-sky.jpg');
}

export function fieldGrassImage(): HTMLImageElement {
  return load('field-grass.jpg');
}

export function fieldDirtImage(): HTMLImageElement {
  return load('field-dirt.jpg');
}

export function batterPortrait(): HTMLImageElement {
  return load('portraits/batter.jpg');
}

export function pitcherPortrait(): HTMLImageElement {
  return load('portraits/pitcher.jpg');
}

export function teamPortraitUrl(teamId: TeamId): string {
  return `${BASE}portraits/${teamId}.jpg`;
}

export function teamPortrait(teamId: TeamId): HTMLImageElement {
  return load(`portraits/${teamId}.jpg`);
}

export function teamSprite(teamId: TeamId): HTMLImageElement {
  return load(`sprites/${teamId}-player.png`);
}

export function preloadAllFieldArt(): void {
  fieldSkyImage();
  fieldGrassImage();
  fieldDirtImage();
  batterPortrait();
  pitcherPortrait();
  for (const id of ALL_TEAMS) {
    teamPortrait(id);
    teamSprite(id);
  }
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.34,
): void {
  ctx.save();
  ctx.fillStyle = `rgba(8, 15, 28, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawOnFireAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
): void {
  const t = nowSec();
  const pulse = 0.88 + 0.16 * Math.sin(t * 9.5);
  const r = radius * pulse;

  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r * 1.45);
  glow.addColorStop(0, 'rgba(254, 240, 138, 0.52)');
  glow.addColorStop(0.55, 'rgba(249, 115, 22, 0.34)');
  glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Pulsing golden flame ring at feet
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(cx, cy + radius * 0.42, r * 0.92, r * 0.36, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Rising tiny flame tongues
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + t * 2.4;
    const fx = cx + Math.cos(angle) * r * 0.72;
    const lift = ((t * 28 + i * 7) % 14);
    const fy = cy + radius * 0.28 - lift;
    const fa = Math.max(0, 1 - lift / 14) * 0.85;
    ctx.fillStyle = i % 2 === 0 ? `rgba(254, 240, 138, ${fa})` : `rgba(251, 146, 60, ${fa})`;
    ctx.beginPath();
    ctx.arc(fx, fy, 2.4 + (1 - lift / 14) * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCircularPortrait(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  size: number,
  rimColor: string,
): boolean {
  if (!isLoaded(img)) return false;
  const r = size / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, cx - r, cy - r, size, size);
  ctx.restore();

  // Glossy toy medallion rim
  ctx.save();
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1.6, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();
  ctx.restore();
  return true;
}

export function drawBatterSprite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size = 46,
  teamId: TeamId = 'tigers',
  swingProgress = 0,
  handedness: 'right' | 'left' = 'right',
  isOnFire = false,
): boolean {
  const sprite = teamSprite(teamId);
  const portrait = teamPortrait(teamId);
  const legacy = batterPortrait();

  const useSprite = isLoaded(sprite);
  const fallbackPortrait = isLoaded(portrait) ? portrait : isLoaded(legacy) ? legacy : null;
  if (!useSprite && !fallbackPortrait) return false;

  const palette = TEAM_PALETTES[teamId] ?? TEAM_PALETTES.tigers;
  const p = Math.max(0, Math.min(1, swingProgress));
  const swingArc = Math.sin(p * Math.PI);
  const dir = handedness === 'right' ? 1 : -1;

  // Ground shadow
  drawGroundShadow(ctx, cx, cy + size * 0.44, size * 0.4, size * 0.14, 0.36);

  // Optional On-Fire golden aura
  if (isOnFire) {
    drawOnFireAura(ctx, cx, cy, size * 0.56);
  }

  ctx.save();
  // Subtle athletic stance lean/rotation during swing
  const lungeX = swingArc * 4.5 * dir;
  const crouchY = swingArc * 2;
  const leanAngle = (p > 0 ? -swingArc * 0.24 : 0.05) * dir;
  const scaleX = 1 + swingArc * 0.06;
  const scaleY = 1 - swingArc * 0.04;

  ctx.translate(cx + lungeX, cy + crouchY);
  ctx.rotate(leanAngle);
  ctx.scale(scaleX, scaleY);

  if (useSprite) {
    const aspect = sprite.naturalWidth / Math.max(1, sprite.naturalHeight);
    const drawH = size * 1.16;
    const drawW = drawH * aspect;
    if (handedness === 'left') {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
  } else if (fallbackPortrait) {
    drawCircularPortrait(
      ctx,
      fallbackPortrait,
      0,
      0,
      size,
      isOnFire ? '#fde047' : palette.jersey,
    );
  }

  ctx.restore();
  return true;
}

export function drawPitcherSprite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size = 42,
  teamId: TeamId = 'bears',
  windupPhase = 0,
  isOnFire = false,
): boolean {
  const sprite = teamSprite(teamId);
  const portrait = teamPortrait(teamId);
  const legacy = pitcherPortrait();

  const useSprite = isLoaded(sprite);
  const fallbackPortrait = isLoaded(portrait) ? portrait : isLoaded(legacy) ? legacy : null;
  if (!useSprite && !fallbackPortrait) return false;

  const palette = TEAM_PALETTES[teamId] ?? TEAM_PALETTES.bears;
  const w = Math.max(0, Math.min(1, windupPhase));
  const hop = Math.sin(w * Math.PI) * 6.5;
  const lean = Math.sin(w * Math.PI * 2) * 0.14;
  const scaleX = 1 - Math.sin(w * Math.PI) * 0.05;
  const scaleY = 1 + Math.sin(w * Math.PI) * 0.07;

  // Ground shadow shrinks slightly during hop
  const shadowScale = 1 - (hop / 22);
  drawGroundShadow(
    ctx,
    cx,
    cy + size * 0.44,
    size * 0.38 * shadowScale,
    size * 0.13 * shadowScale,
    0.34,
  );

  // Optional On-Fire flame aura
  if (isOnFire) {
    drawOnFireAura(ctx, cx, cy - hop * 0.4, size * 0.54);
  }

  ctx.save();
  ctx.translate(cx, cy - hop);
  ctx.rotate(lean);
  ctx.scale(scaleX, scaleY);

  if (useSprite) {
    const aspect = sprite.naturalWidth / Math.max(1, sprite.naturalHeight);
    const drawH = size * 1.14;
    const drawW = drawH * aspect;
    ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
  } else if (fallbackPortrait) {
    drawCircularPortrait(
      ctx,
      fallbackPortrait,
      0,
      0,
      size,
      isOnFire ? '#fde047' : palette.jersey,
    );
  }

  ctx.restore();
  return true;
}

export function drawToyFielder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  id: string,
  teamId: TeamId,
  accent: string,
  isHighlight: boolean,
  isChasing: boolean,
  isDiving: boolean,
  timeSec: number,
): void {
  const palette = TEAM_PALETTES[teamId] ?? TEAM_PALETTES.bears;
  const jerseyColor = accent || palette.jersey;

  ctx.save();

  // Highlight golden halo beneath the active fielder
  if (isHighlight) {
    const pulse = 1 + 0.12 * Math.sin(timeSec * 8);
    const halo = ctx.createRadialGradient(x, y + 6, 4, x, y + 6, 22 * pulse);
    halo.addColorStop(0, 'rgba(253, 224, 71, 0.58)');
    halo.addColorStop(0.6, 'rgba(251, 191, 36, 0.25)');
    halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y + 6, 22 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 13.5 * pulse, 6.2 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft oval ground shadow
  drawGroundShadow(
    ctx,
    x,
    y + 9,
    isDiving ? 16 : 10,
    isDiving ? 5 : 4.2,
    0.34,
  );

  // Turf dust puffs when diving
  if (isDiving) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const puffX = x - 11 - i * 4.5;
      const puffY = y + 7 - i * 1.5;
      ctx.fillStyle = `rgba(226, 232, 240, ${0.42 - i * 0.11})`;
      ctx.beginPath();
      ctx.arc(puffX, puffY, 3.6 - i * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Animated body transform
  const stride = isChasing && !isDiving ? Math.sin(timeSec * 15) : 0;
  const bobY = isChasing && !isDiving ? -Math.abs(stride) * 3.4 : isHighlight ? -Math.abs(Math.sin(timeSec * 5)) * 1.6 : 0;

  ctx.save();
  ctx.translate(x, y + bobY);
  if (isDiving) {
    ctx.rotate(0.92);
    ctx.scale(1.16, 0.9);
  } else if (isChasing) {
    ctx.rotate(stride * 0.08);
  }

  // Miniature legs & cleats
  const leftLegY = 4 + (isChasing ? stride * 2.5 : 0);
  const rightLegY = 4 - (isChasing ? stride * 2.5 : 0);

  ctx.fillStyle = palette.pants;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-4.6, 2, 3.6, 5.5 + (leftLegY - 4) * 0.4, 1.8);
  ctx.roundRect(1.0, 2, 3.6, 5.5 + (rightLegY - 4) * 0.4, 1.8);
  ctx.fill();
  ctx.stroke();

  // Cleats
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(-2.8, leftLegY + 4.4, 2.5, 1.4, 0, 0, Math.PI * 2);
  ctx.ellipse(2.8, rightLegY + 4.4, 2.5, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rounded 3D-shaded toy torso in team jersey color
  const torsoGrad = ctx.createLinearGradient(-7, -7, 7, 5);
  torsoGrad.addColorStop(0, palette.jerseyLight);
  torsoGrad.addColorStop(0.32, jerseyColor);
  torsoGrad.addColorStop(1, palette.jerseyDark);
  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = isHighlight ? '#fef08a' : palette.trim;
  ctx.lineWidth = isHighlight ? 1.6 : 1.1;
  ctx.beginPath();
  ctx.roundRect(-6.8, -5.5, 13.6, 10.5, 5);
  ctx.fill();
  ctx.stroke();

  // Jersey white chest stripe / placket detail
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -4.5);
  ctx.lineTo(0, 3.8);
  ctx.stroke();

  // Throwing arm
  ctx.fillStyle = jerseyColor;
  ctx.beginPath();
  ctx.ellipse(-7.2, -1.5, 2.4, 3.6, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Outstretched tan leather baseball glove
  const gloveX = isDiving ? 10.2 : isHighlight ? 9.2 : 8.2;
  const gloveY = isDiving ? -5.4 : -2.2;
  const gloveGrad = ctx.createRadialGradient(gloveX - 1, gloveY - 1, 0.6, gloveX, gloveY, 4.4);
  gloveGrad.addColorStop(0, '#e0a96d');
  gloveGrad.addColorStop(0.6, '#b87333');
  gloveGrad.addColorStop(1, '#7c4516');
  ctx.fillStyle = gloveGrad;
  ctx.strokeStyle = '#5c2f0c';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(gloveX, gloveY, isDiving ? 4.3 : 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Glove pocket crease
  ctx.strokeStyle = 'rgba(69, 26, 3, 0.6)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(gloveX + 0.4, gloveY, 1.8, 0.4, 2.4);
  ctx.stroke();

  // Toy head with soft 3D shading
  const headGrad = ctx.createRadialGradient(-1.8, -11.4, 1, 0, -9.8, 5.8);
  headGrad.addColorStop(0, '#fff1db');
  headGrad.addColorStop(0.65, '#f6cca2');
  headGrad.addColorStop(1, '#d69c6d');
  ctx.fillStyle = headGrad;
  ctx.strokeStyle = 'rgba(69, 26, 3, 0.55)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(0, -9.6, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tiny cheerful eyes
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-1.8, -9.0, 0.85, 0, Math.PI * 2);
  ctx.arc(1.8, -9.0, 0.85, 0, Math.PI * 2);
  ctx.fill();

  // Baseball cap crown
  const capGrad = ctx.createLinearGradient(-5, -16, 5, -10);
  capGrad.addColorStop(0, palette.jerseyLight);
  capGrad.addColorStop(0.35, palette.cap);
  capGrad.addColorStop(1, palette.jerseyDark);
  ctx.fillStyle = capGrad;
  ctx.beginPath();
  ctx.arc(0, -10.8, 5.7, Math.PI * 1.04, Math.PI * 1.96);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = palette.trim;
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Baseball cap brim
  ctx.fillStyle = palette.jerseyDark;
  ctx.beginPath();
  ctx.ellipse(1.4, -10.8, 5.8, 1.9, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Tiny cap crown button
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -16.1, 1.0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Crisp position badge underneath
  const badgeW = id.length > 2 ? 26 : 22;
  const badgeH = 12;
  const badgeY = y + 12;
  ctx.fillStyle = isHighlight ? 'rgba(251, 191, 36, 0.95)' : 'rgba(15, 23, 42, 0.84)';
  ctx.strokeStyle = isHighlight ? '#fef9c3' : jerseyColor;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(x - badgeW / 2, badgeY, badgeW, badgeH, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isHighlight ? '#1e293b' : '#f8fafc';
  ctx.font = 'bold 8.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(id, x, badgeY + badgeH / 2 + 0.5);

  ctx.restore();
}

export function drawToyRunner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  teamId: TeamId,
  accent: string,
  timeSec: number,
): void {
  const palette = TEAM_PALETTES[teamId] ?? TEAM_PALETTES.tigers;
  const jerseyColor = accent || palette.jersey;
  const stride = Math.sin(timeSec * 20);
  const bounce = -Math.abs(stride) * 3.6;

  ctx.save();

  // Dust puffs trailing behind sprinting cleats
  for (let i = 0; i < 3; i++) {
    const phase = (timeSec * 4.5 + i * 0.34) % 1;
    const px = x - 6 - phase * 14;
    const py = y + 8 - phase * 4 + (i - 1) * 2;
    const pr = 2.4 + phase * 3.2;
    ctx.fillStyle = `rgba(235, 213, 179, ${(1 - phase) * 0.55})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ground shadow
  drawGroundShadow(ctx, x, y + 9.5, 10.5, 4, 0.34);

  // Sprinting toy runner body
  ctx.translate(x, y + bounce);
  ctx.rotate(0.18 + stride * 0.08);

  // Pumping legs
  ctx.strokeStyle = palette.pants;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-1, 3);
  ctx.lineTo(-2 - stride * 5, 8.5);
  ctx.moveTo(1, 3);
  ctx.lineTo(2 + stride * 5, 8.5);
  ctx.stroke();

  // Cleats
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-2 - stride * 5, 9, 2, 0, Math.PI * 2);
  ctx.arc(2 + stride * 5, 9, 2, 0, Math.PI * 2);
  ctx.fill();

  // Rounded 3D torso
  const torsoGrad = ctx.createLinearGradient(-6, -6, 6, 5);
  torsoGrad.addColorStop(0, palette.jerseyLight);
  torsoGrad.addColorStop(0.35, jerseyColor);
  torsoGrad.addColorStop(1, palette.jerseyDark);
  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = palette.trim;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-6.2, -5.2, 12.4, 9.8, 4.6);
  ctx.fill();
  ctx.stroke();

  // Pumping arms
  ctx.strokeStyle = jerseyColor;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-4, -2);
  ctx.lineTo(-7 + stride * 4, 1.5);
  ctx.moveTo(4, -2);
  ctx.lineTo(7 - stride * 4, 1.5);
  ctx.stroke();

  // Head
  const headGrad = ctx.createRadialGradient(-1.5, -10.8, 0.8, 0, -9.2, 5.2);
  headGrad.addColorStop(0, '#fff1db');
  headGrad.addColorStop(0.7, '#f6cca2');
  headGrad.addColorStop(1, '#d69c6d');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.arc(0, -9.2, 4.9, 0, Math.PI * 2);
  ctx.fill();

  // Glossy batting helmet with ear flap & front visor
  const helmGrad = ctx.createRadialGradient(-2, -13, 1, 0, -10, 7);
  helmGrad.addColorStop(0, palette.jerseyLight);
  helmGrad.addColorStop(0.35, palette.cap);
  helmGrad.addColorStop(1, palette.trim);
  ctx.fillStyle = helmGrad;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.arc(0, -10.2, 5.8, Math.PI * 0.92, Math.PI * 2.08);
  ctx.lineTo(7.4, -9.4);
  ctx.lineTo(4.2, -8.2);
  ctx.lineTo(-4.6, -7.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Specular shine streak on batting helmet
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(-0.5, -10.5, 4.1, -Math.PI * 0.78, -Math.PI * 0.34);
  ctx.stroke();

  ctx.restore();
}
