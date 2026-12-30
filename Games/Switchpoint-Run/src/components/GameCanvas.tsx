import React, { useEffect, useRef } from 'react';
import {
  FIELD_H,
  FIELD_W,
  LANE_COUNT,
  PLAYER_BASE_SPEED,
  PLAYER_Y,
  laneCenterX,
  type ObstacleKind,
} from '../game/constants';
import { prefersReducedMotion, shakeOffset, tickFx, type FxState } from '../game/juice';
import type { RunnerId } from '../game/profiles';
import { DEFAULT_THEME_ID, themeById, type ThemePalette } from '../game/themes';
import type { RunState } from '../game/types';

interface Props {
  stateRef: React.MutableRefObject<RunState | null>;
  fxRef: React.MutableRefObject<FxState>;
  paused: boolean;
  showNextJunction?: boolean;
}

const LANE_W = FIELD_W / LANE_COUNT;

// ── Cached Texture & Sprite Asset Loader ────────────────────────────────────

interface ImageAsset {
  img: HTMLImageElement | null;
  ready: boolean;
  failed: boolean;
}

const assetCache = new Map<string, ImageAsset>();

function getAsset(relPath: string): ImageAsset {
  const existing = assetCache.get(relPath);
  if (existing) return existing;

  const entry: ImageAsset = { img: null, ready: false, failed: false };
  assetCache.set(relPath, entry);

  if (typeof Image === 'undefined') {
    entry.failed = true;
    return entry;
  }

  const base = import.meta.env.BASE_URL || '/';
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      entry.ready = true;
    } else {
      entry.failed = true;
    }
  };
  img.onerror = () => {
    entry.failed = true;
  };
  img.src = `${base}${relPath}`;
  entry.img = img;
  return entry;
}

function preloadRailAssets(): void {
  getAsset('textures/ballast.jpg');
  getAsset('textures/signal.jpg');
  const runners: RunnerId[] = ['standard', 'express', 'freight', 'courier'];
  for (const id of runners) {
    getAsset(`runners/${id}-sprite.png`);
    getAsset(`runners/${id}.jpg`);
  }
}

function paletteOf(s: RunState | null): ThemePalette {
  const id = s?.config?.themeId ?? DEFAULT_THEME_ID;
  return (themeById(id) ?? themeById(DEFAULT_THEME_ID)!).palette;
}

// ── Trackbed, Ballast & Illuminated Rail Yard ───────────────────────────────

function drawBallast(
  ctx: CanvasRenderingContext2D,
  distance: number,
  pal: ThemePalette,
  speedLines: number,
  reduced: boolean,
): void {
  // Deep night rail-yard gradient base
  const bg = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  bg.addColorStop(0, pal.ballastTop);
  bg.addColorStop(0.55, pal.ballastMid);
  bg.addColorStop(1, pal.ballastBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  // Tactile scrolling ballast texture from textures/ballast.jpg
  const ballast = getAsset('textures/ballast.jpg');
  if (ballast.ready && ballast.img) {
    const tileW = FIELD_W;
    const aspect = ballast.img.naturalHeight / Math.max(1, ballast.img.naturalWidth);
    const tileH = Math.max(180, Math.round(tileW * aspect));
    const scroll = ((distance % tileH) + tileH) % tileH;

    ctx.save();
    ctx.globalAlpha = 0.28;
    for (let y = scroll - tileH; y < FIELD_H + tileH; y += tileH) {
      ctx.drawImage(ballast.img, 0, y, tileW, tileH);
    }
    ctx.restore();

    // Blend theme tint cleanly back over ballast for high contrast readability
    ctx.save();
    ctx.globalAlpha = 0.56;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    ctx.restore();
  }

  // Deep side tunnel/yard walls & recessed curb shadows
  const leftWall = ctx.createLinearGradient(0, 0, 22, 0);
  leftWall.addColorStop(0, 'rgba(2, 6, 12, 0.88)');
  leftWall.addColorStop(0.55, 'rgba(2, 6, 12, 0.36)');
  leftWall.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = leftWall;
  ctx.fillRect(0, 0, 22, FIELD_H);

  const rightWall = ctx.createLinearGradient(FIELD_W, 0, FIELD_W - 22, 0);
  rightWall.addColorStop(0, 'rgba(2, 6, 12, 0.88)');
  rightWall.addColorStop(0.55, 'rgba(2, 6, 12, 0.36)');
  rightWall.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rightWall;
  ctx.fillRect(FIELD_W - 22, 0, 22, FIELD_H);

  // Scrolling trackside catenary guide LEDs along outer walls
  const ledGap = 76;
  const ledScroll = ((distance % ledGap) + ledGap) % ledGap;
  for (let y = ledScroll - ledGap; y < FIELD_H + ledGap; y += ledGap) {
    ctx.fillStyle = `${pal.accent}44`;
    ctx.fillRect(2, y - 5, 4, 14);
    ctx.fillRect(FIELD_W - 6, y - 5, 4, 14);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(3, y - 1, 2, 6);
    ctx.fillRect(FIELD_W - 5, y - 1, 2, 6);
  }

  // Subtle horizontal telemetry distance ticks
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  const offset = distance % 40;
  for (let y = offset; y < FIELD_H; y += 40) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(FIELD_W - 10, y);
    ctx.stroke();
  }

  // High-speed slipstream lines — intensity rises with surplus pace
  if (speedLines > 0.02 && !reduced) {
    const count = Math.floor(5 + speedLines * 16);
    ctx.strokeStyle = `rgba(186, 230, 253, ${0.08 + speedLines * 0.24})`;
    ctx.lineWidth = 1.25;
    const scroll = (distance * (1.6 + speedLines)) % 34;
    for (let i = 0; i < count; i++) {
      const x = 18 + ((i * 97) % (FIELD_W - 36));
      const len = 22 + speedLines * 42;
      for (let y = scroll - 34; y < FIELD_H; y += 34) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + len);
        ctx.stroke();
      }
    }
  }
}

function drawTracks(
  ctx: CanvasRenderingContext2D,
  s: RunState,
  pal: ThemePalette,
  switchPulse: number,
  t: number,
  reduced: boolean,
): void {
  const distance = s.distance;
  const activeLane = s.lane;
  const sleeperGap = 22;
  const scroll = ((distance % sleeperGap) + sleeperGap) % sleeperGap;

  const approachingJunction = !s.activeBranch;
  const openLanes = approachingJunction
    ? new Set(s.pendingJunction.branches.map((b) => b.lane))
    : null;

  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const x0 = lane * LANE_W;
    const cx = x0 + LANE_W / 2;
    const railLeft = cx - 20;
    const railRight = cx + 20;
    const isActive = lane === activeLane;
    const isBlocked = approachingJunction && openLanes !== null && !openLanes.has(lane);

    // Recessed track trough shadow
    ctx.fillStyle = 'rgba(2, 6, 12, 0.34)';
    ctx.fillRect(railLeft - 10, 0, railRight - railLeft + 20, FIELD_H);

    // Active route illumination wash
    if (isActive) {
      const washColor = isBlocked ? '#f43f5e' : pal.accent;
      const pulseBoost = isBlocked ? 0.16 + Math.sin(t * 14) * 0.08 : 0.11 + switchPulse * 0.12;
      const glow = ctx.createLinearGradient(x0, 0, x0 + LANE_W, 0);
      glow.addColorStop(0, 'transparent');
      glow.addColorStop(0.5, washColor);
      glow.addColorStop(1, 'transparent');
      ctx.save();
      ctx.globalAlpha = Math.max(0.06, Math.min(0.32, pulseBoost));
      ctx.fillStyle = glow;
      ctx.fillRect(x0, 0, LANE_W, FIELD_H);
      ctx.restore();
    }

    // Timber / reinforced concrete sleepers with rail-clip bolts
    for (let y = scroll - sleeperGap; y < FIELD_H + sleeperGap; y += sleeperGap) {
      // Drop shadow beneath tie
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(railLeft - 8, y + 3, railRight - railLeft + 16, 4);

      // Sleeper body
      ctx.fillStyle = isActive ? 'rgba(64, 78, 86, 0.78)' : 'rgba(54, 48, 42, 0.72)';
      ctx.fillRect(railLeft - 8, y, railRight - railLeft + 16, 5);

      // Sleeper top bevel
      ctx.fillStyle = 'rgba(226, 232, 240, 0.09)';
      ctx.fillRect(railLeft - 8, y, railRight - railLeft + 16, 1);

      // Fastener tie-plates
      ctx.fillStyle = 'rgba(148, 163, 184, 0.36)';
      ctx.fillRect(railLeft - 3.5, y + 0.5, 7, 4);
      ctx.fillRect(railRight - 3.5, y + 0.5, 7, 4);
    }

    // Animated directional chevron pulses along the currently switched active path
    if (isActive && !reduced) {
      const chevGap = 54;
      const chevPhase = ((t * 145 + distance * 0.45) % chevGap + chevGap) % chevGap;
      ctx.save();
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const chevColor = isBlocked ? '#fb7185' : '#67e8f9';
      for (let y = FIELD_H + chevGap - chevPhase; y > 68; y -= chevGap) {
        const distFromPlayer = PLAYER_Y - y;
        const fade =
          distFromPlayer > -30 && distFromPlayer < 360
            ? Math.max(0.08, 1 - Math.abs(distFromPlayer - 120) / 260)
            : 0.08;
        ctx.strokeStyle = chevColor;
        ctx.globalAlpha = fade * (0.45 + switchPulse * 0.35);
        ctx.beginPath();
        ctx.moveTo(cx - 10, y + 6);
        ctx.lineTo(cx, y - 3);
        ctx.lineTo(cx + 10, y + 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Metallic steel rails with outer glow on active route
    if (isActive) {
      ctx.save();
      const railGlow = isBlocked ? '#f43f5e' : pal.accent;
      ctx.shadowColor = railGlow;
      ctx.shadowBlur = 10 + switchPulse * 8;
      ctx.fillStyle = isBlocked ? '#fda4af' : '#67e8f9';
      ctx.globalAlpha = 0.55 + switchPulse * 0.35;
      ctx.fillRect(railLeft - 2.5, 0, 5, FIELD_H);
      ctx.fillRect(railRight - 2.5, 0, 5, FIELD_H);
      ctx.restore();
    }

    // Steel rail dark flange
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(railLeft - 3, 0, 6, FIELD_H);
    ctx.fillRect(railRight - 3, 0, 6, FIELD_H);

    // Brushed metallic steel crown
    const railGrad = ctx.createLinearGradient(0, 0, 0, FIELD_H);
    railGrad.addColorStop(0, '#64748b');
    railGrad.addColorStop(0.45, isActive ? '#f8fafc' : pal.rail);
    railGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = railGrad;
    ctx.fillRect(railLeft - 1.6, 0, 3.2, FIELD_H);
    ctx.fillRect(railRight - 1.6, 0, 3.2, FIELD_H);

    // Razor specular highlight down the steel rail head
    ctx.fillStyle = isActive ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(railLeft - 0.4, 0, 0.9, FIELD_H);
    ctx.fillRect(railRight - 0.4, 0, 0.9, FIELD_H);
  }

  // Subtle inter-track ballast divider lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 1; i < LANE_COUNT; i++) {
    const x = LANE_W * i;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FIELD_H);
    ctx.stroke();
  }
}

// ── Switchpoint Gantry & Interlocking Signals ───────────────────────────────

function drawJunctionGantry(
  ctx: CanvasRenderingContext2D,
  s: RunState,
  lockY: number,
  pal: ThemePalette,
  t: number,
  reduced: boolean,
): void {
  const pj = s.pendingJunction;
  const openLanes = new Set(pj.branches.map((b) => b.lane));
  const strobe = reduced ? 0.75 : 0.55 + Math.sin(t * 14) * 0.45;

  // Blocked branch hazard zones + red/amber chevron stripes above lockY
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const x0 = lane * LANE_W;
    const cx = x0 + LANE_W / 2;
    const b = pj.branches.find((br) => br.lane === lane);

    if (!b) {
      const zoneTop = Math.max(0, lockY - 380);
      const zoneH = lockY - zoneTop;
      if (zoneH > 0) {
        const blockGrad = ctx.createLinearGradient(0, lockY, 0, zoneTop);
        blockGrad.addColorStop(0, `rgba(244, 63, 94, ${0.26 + strobe * 0.12})`);
        blockGrad.addColorStop(1, 'rgba(127, 29, 29, 0.05)');
        ctx.fillStyle = blockGrad;
        ctx.fillRect(x0 + 4, zoneTop, LANE_W - 8, zoneH);

        // Diagonal crimson/amber caution hatching near the lock line
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0 + 6, Math.max(zoneTop, lockY - 58), LANE_W - 12, Math.min(58, zoneH));
        ctx.clip();
        ctx.strokeStyle = `rgba(251, 113, 133, ${0.38 + strobe * 0.25})`;
        ctx.lineWidth = 4;
        for (let sx = x0 - 40; sx < x0 + LANE_W + 40; sx += 16) {
          ctx.beginPath();
          ctx.moveTo(sx, lockY);
          ctx.lineTo(sx + 26, lockY - 58);
          ctx.stroke();
        }
        ctx.restore();

        // Dashed crimson lock boundary
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 5]);
        ctx.strokeRect(x0 + 7, zoneTop, LANE_W - 14, zoneH);
        ctx.setLineDash([]);
      }
    } else {
      // Glowing interlocking switch-point frog leading into open lane
      const isAligned = s.lane === lane;
      const bladeColor = isAligned ? '#34d399' : b.speedMult < 0.95 ? '#fbbf24' : '#38bdf8';
      ctx.save();
      ctx.strokeStyle = bladeColor;
      ctx.lineWidth = isAligned ? 3 : 1.6;
      ctx.globalAlpha = isAligned ? 0.9 : 0.4;
      // V-shaped frog guide converging toward the switch lock
      ctx.beginPath();
      ctx.moveTo(cx - 20, lockY + 26);
      ctx.lineTo(cx - 12, lockY);
      ctx.moveTo(cx + 20, lockY + 26);
      ctx.lineTo(cx + 12, lockY);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Overhead steel gantry beam across lockY
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(0, lockY - 5, FIELD_W, 10);
  const lockGrad = ctx.createLinearGradient(0, lockY - 3, 0, lockY + 3);
  lockGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
  lockGrad.addColorStop(0.5, pal.accent);
  lockGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = lockGrad;
  ctx.fillRect(0, lockY - 2, FIELD_W, 4);

  // Per-lane interlocking signal lamp pods mounted on the gantry
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const cx = lane * LANE_W + LANE_W / 2;
    const isOpen = openLanes.has(lane);
    const branch = pj.branches.find((b) => b.lane === lane);
    const isAligned = s.lane === lane;

    // Signal head housing
    ctx.fillStyle = '#020617';
    ctx.fillRect(cx - 16, lockY - 11, 32, 22);
    ctx.strokeStyle = !isOpen
      ? 'rgba(244, 63, 94, 0.8)'
      : isAligned
        ? '#34d399'
        : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = isAligned ? 1.8 : 1;
    ctx.strokeRect(cx - 16, lockY - 11, 32, 22);

    // Glowing signal lamp aspect
    const lampColor = !isOpen
      ? '#f43f5e'
      : isAligned
        ? '#34d399'
        : branch && branch.speedMult < 0.95
          ? '#fbbf24'
          : '#38bdf8';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(cx, lockY, 1, cx, lockY, !isOpen ? 18 : 15);
    halo.addColorStop(0, lampColor);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = !isOpen ? 0.55 + strobe * 0.4 : isAligned ? 0.85 : 0.45;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, lockY, !isOpen ? 18 : 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, lockY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = !isOpen ? '#fecdd3' : isAligned ? '#d1fae5' : '#e0f2fe';
    ctx.fill();
  }

  // Technical stencil label
  ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
  ctx.font = 'bold 9px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`SW-${String(pj.id).padStart(2, '0')} 道岔鎖定`, 10, lockY - 12);
}

// ── Obstacles & Holographic Rewards ─────────────────────────────────────────

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  kind: ObstacleKind,
  x0: number,
  y: number,
  w: number,
  pal: ThemePalette,
  t: number,
): void {
  if (kind === 'hurdle') {
    // Low electrified hurdle barrier with amber hazard stripes
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(x0 + 4, y + 1, w - 8, 9);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(x0 + 4, y - 5, w - 8, 11);

    const bar = ctx.createLinearGradient(x0, y - 9, x0, y + 3);
    bar.addColorStop(0, '#fde047');
    bar.addColorStop(0.5, '#f59e0b');
    bar.addColorStop(1, '#b45309');
    ctx.fillStyle = bar;
    ctx.fillRect(x0 + 2, y - 9, w - 4, 8);

    // Hazard stripe ticks
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    for (let sx = x0 + 6; sx < x0 + w - 10; sx += 14) {
      ctx.fillRect(sx, y - 9, 5, 8);
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x0 + 2, y - 9, w - 4, 1.5);
  } else if (kind === 'beam') {
    // High overhead steel signal gantry with cyan laser clearance curtain
    const curtain = ctx.createLinearGradient(x0, y - 8, x0, y + 24);
    curtain.addColorStop(0, 'rgba(34, 211, 238, 0.42)');
    curtain.addColorStop(1, 'rgba(14, 116, 144, 0.08)');
    ctx.fillStyle = curtain;
    ctx.fillRect(x0 + 4, y - 6, w - 8, 30);

    // Side stanchion posts
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x0 + 2, y - 10, 7, 28);
    ctx.fillRect(x0 + w - 9, y - 10, 7, 28);
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(x0 + 4, y - 8, 2.5, 24);
    ctx.fillRect(x0 + w - 6.5, y - 8, 2.5, 24);

    // Top crossbeam
    const beam = ctx.createLinearGradient(x0, y - 20, x0, y - 7);
    beam.addColorStop(0, '#bae6fd');
    beam.addColorStop(0.45, '#38bdf8');
    beam.addColorStop(1, '#0369a1');
    ctx.fillStyle = beam;
    ctx.fillRect(x0, y - 20, w, 12);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(x0, y - 20, w, 2);
  } else {
    // Heavy rail blockade wall with pulsing red warning beacons
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(x0 + 5, y - 20, w - 6, 50);

    const wall = ctx.createLinearGradient(x0, y - 24, x0 + w, y + 24);
    wall.addColorStop(0, '#450a0a');
    wall.addColorStop(0.5, pal.hazard);
    wall.addColorStop(1, '#450a0a');
    ctx.fillStyle = wall;
    ctx.fillRect(x0 + 2, y - 24, w - 4, 48);

    // Steel cross-bracing
    ctx.strokeStyle = 'rgba(254, 202, 202, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0 + 4, y - 22);
    ctx.lineTo(x0 + w - 4, y + 22);
    ctx.moveTo(x0 + w - 4, y - 22);
    ctx.lineTo(x0 + 4, y + 22);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 226, 226, 0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 + 2, y - 24, w - 4, 48);

    // Twin flashing crimson beacon lamps on corners
    const lampAlpha = 0.55 + Math.sin(t * 14) * 0.45;
    ctx.fillStyle = `rgba(254, 202, 202, ${lampAlpha})`;
    ctx.beginPath();
    ctx.arc(x0 + 10, y - 16, 3.2, 0, Math.PI * 2);
    ctx.arc(x0 + w - 10, y - 16, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // High-contrast action icon badge (colorblind-safe motion cue)
  ctx.save();
  const center = x0 + w / 2;
  const badgeY = kind === 'beam' ? y - 13 : y;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.fillRect(center - 15, badgeY - 12, 30, 24);
  ctx.strokeStyle = kind === 'beam' ? '#38bdf8' : kind === 'hurdle' ? '#fbbf24' : '#f87171';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(center - 15, badgeY - 12, 30, 24);
  ctx.fillStyle = kind === 'beam' ? '#7dd3fc' : kind === 'hurdle' ? '#fde047' : '#fecaca';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kind === 'beam' ? '↓' : kind === 'hurdle' ? '↑' : '↔', center, badgeY + 0.5);
  ctx.restore();
}

function drawReward(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: 'supply' | 'score',
  t: number,
): void {
  const pulse = 9 + Math.sin(t * 7) * 2.2;
  const mainColor = kind === 'supply' ? '#34d399' : '#fbbf24';

  // Volumetric aura
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const aura = ctx.createRadialGradient(x, y, 2, x, y, pulse + 14);
  aura.addColorStop(0, kind === 'supply' ? 'rgba(52, 211, 153, 0.55)' : 'rgba(251, 191, 36, 0.6)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, y, pulse + 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Rotating orbital indicator ring
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 2.6);
  ctx.strokeStyle = mainColor;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, pulse + 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Core beacon orb
  ctx.beginPath();
  ctx.arc(x, y, pulse, 0, Math.PI * 2);
  const fill = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, pulse);
  if (kind === 'supply') {
    fill.addColorStop(0, '#ecfdf5');
    fill.addColorStop(0.65, '#10b981');
    fill.addColorStop(1, '#047857');
  } else {
    fill.addColorStop(0, '#fffbeb');
    fill.addColorStop(0.65, '#f59e0b');
    fill.addColorStop(1, '#b45309');
  }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#020617';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kind === 'supply' ? '+' : '×', x, y + 0.5);
  ctx.textBaseline = 'alphabetic';
}

// ── Pursuing Night High-Speed Train with Twin Volumetric Floodlights ────────

function drawPursuitTrain(
  ctx: CanvasRenderingContext2D,
  trainY: number,
  t: number,
  pal: ThemePalette,
  urgency: number,
): void {
  const bodyTop = trainY - 22;
  const bodyH = 44;

  // Massive twin volumetric locomotive floodlight cones sweeping up the tracks
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beamLen = 135 + urgency * 105;
  for (const offset of [-58, 58]) {
    const lx = FIELD_W / 2 + offset;
    const ly = bodyTop - 2;
    const cone = ctx.createLinearGradient(lx, ly, lx, ly - beamLen);
    cone.addColorStop(0, `rgba(254, 240, 138, ${0.42 + urgency * 0.25})`);
    cone.addColorStop(0.45, `rgba(251, 146, 60, ${0.16 + urgency * 0.14})`);
    cone.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(lx - 9, ly);
    ctx.lineTo(lx - 48, ly - beamLen);
    ctx.lineTo(lx + 48, ly - beamLen);
    ctx.lineTo(lx + 9, ly);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Heavy locomotive nose silhouette
  const body = ctx.createLinearGradient(20, 0, FIELD_W - 20, 0);
  body.addColorStop(0, '#450a0a');
  body.addColorStop(0.25, '#991b1b');
  body.addColorStop(0.5, pal.hazard);
  body.addColorStop(0.75, '#991b1b');
  body.addColorStop(1, '#450a0a');
  ctx.fillStyle = body;
  ctx.fillRect(22, bodyTop, FIELD_W - 44, bodyH);

  // Armored metallic roof rib & windshield visor
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(58, bodyTop + 14, FIELD_W - 116, 14);
  ctx.strokeStyle = 'rgba(254, 202, 202, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(22, bodyTop, FIELD_W - 44, bodyH);

  // Aerodynamic cowcatcher prow
  ctx.beginPath();
  ctx.moveTo(FIELD_W / 2 - 68, bodyTop);
  ctx.lineTo(FIELD_W / 2 - 36, bodyTop - 16);
  ctx.lineTo(FIELD_W / 2 + 36, bodyTop - 16);
  ctx.lineTo(FIELD_W / 2 + 68, bodyTop);
  ctx.closePath();
  const prowGrad = ctx.createLinearGradient(0, bodyTop - 16, 0, bodyTop);
  prowGrad.addColorStop(0, '#fecaca');
  prowGrad.addColorStop(1, '#b91c1c');
  ctx.fillStyle = prowGrad;
  ctx.fill();

  // High-intensity twin halogen headlights
  const flicker = 0.78 + Math.sin(t * 14) * 0.22;
  ctx.save();
  ctx.globalAlpha = flicker;
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(FIELD_W / 2 - 70, bodyTop + 2, 24, 9);
  ctx.fillRect(FIELD_W / 2 + 46, bodyTop + 2, 24, 9);
  ctx.restore();

  // Crimson emergency top strobe beacon
  const beacon = 0.5 + Math.sin(t * 18) * 0.5;
  ctx.fillStyle = `rgba(255, 228, 230, ${0.4 + beacon * 0.6})`;
  ctx.beginPath();
  ctx.arc(FIELD_W / 2, bodyTop - 8, 4 + beacon * 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PURSUIT EXPRESS · 追越列車', FIELD_W / 2, bodyTop + 24);
}

// ── Live Player Locomotive with Sprite Support, Headlight Cones & Taillights ─

interface TrailSample {
  x: number;
  y: number;
}

function drawPlayerLocomotive(
  ctx: CanvasRenderingContext2D,
  runnerId: RunnerId,
  px: number,
  tilt: number,
  jumpTimer: number,
  slideTimer: number,
  hitStunTimer: number,
  accent: string,
  t: number,
  trail: TrailSample[],
  speedLines: number,
  reduced: boolean,
): void {
  const isJumping = jumpTimer > 0;
  const isSliding = slideTimer > 0;
  const py = isJumping ? PLAYER_Y - 18 : isSliding ? PLAYER_Y + 6 : PLAYER_Y;
  const scaleY = isSliding ? 0.8 : isJumping ? 1.12 : 1.0;
  const scaleX = isSliding ? 1.16 : isJumping ? 1.08 : 1.0;

  // 1) Crimson taillight streak trails behind express / courier (and all runners at speed)
  if (!reduced && trail.length >= 2) {
    const isHighTail = runnerId === 'express' || runnerId === 'courier';
    const tailAlpha = isHighTail ? 0.9 : 0.45 + speedLines * 0.4;
    const tailWidth = isHighTail ? 3.6 : 2.2;
    const tailSpread = runnerId === 'freight' ? 11.5 : 10;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1];
        const b = trail[i];
        const frac = i / trail.length;
        ctx.strokeStyle =
          isHighTail && i > trail.length * 0.65
            ? `rgba(255, 228, 230, ${frac * tailAlpha})`
            : `rgba(244, 63, 94, ${frac * tailAlpha})`;
        ctx.lineWidth = Math.max(0.8, tailWidth * frac);
        ctx.beginPath();
        ctx.moveTo(a.x + side * tailSpread, a.y + 26 + (trail.length - i) * 4.5);
        ctx.lineTo(b.x + side * tailSpread, b.y + 26 + (trail.length - i - 1) * 4.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 2) Volumetric warm-white / cyan headlight cones projecting ahead of the train
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(tilt);
  ctx.globalCompositeOperation = 'lighter';

  const coneLen = isSliding ? 130 : 200 + speedLines * 45;
  const beamColor =
    runnerId === 'express'
      ? 'rgba(192, 132, 252, 0.25)'
      : runnerId === 'freight'
        ? 'rgba(253, 224, 71, 0.24)'
        : runnerId === 'courier'
          ? 'rgba(52, 211, 153, 0.24)'
          : 'rgba(103, 232, 249, 0.24)';

  for (const lampX of [-7.5, 7.5]) {
    const cone = ctx.createLinearGradient(lampX, -26, lampX, -26 - coneLen);
    cone.addColorStop(0, 'rgba(254, 249, 195, 0.6)');
    cone.addColorStop(0.28, beamColor);
    cone.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(lampX - 2.5, -26);
    ctx.lineTo(lampX - 24, -26 - coneLen);
    ctx.lineTo(lampX + 24, -26 - coneLen);
    ctx.lineTo(lampX + 2.5, -26);
    ctx.closePath();
    ctx.fill();
  }

  // Center tight spotlight core illuminating steel rails ahead
  const core = ctx.createRadialGradient(0, -38, 2, 0, -72, 68);
  core.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
  core.addColorStop(0.5, 'rgba(103, 232, 249, 0.14)');
  core.addColorStop(1, 'rgba(103, 232, 249, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, -58, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3) Ground contact shadow (detaches when jumping)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(
    px,
    PLAYER_Y + (isJumping ? 18 : 8),
    isJumping ? 16 : 21,
    isJumping ? 6 : 11,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = isJumping ? 'rgba(0, 0, 0, 0.38)' : 'rgba(0, 0, 0, 0.56)';
  ctx.fill();
  ctx.restore();

  // 4) Locomotive Body — Sprite (.png) -> Clipped Portrait (.jpg) -> Procedural Vector
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(tilt);
  ctx.scale(scaleX, scaleY);

  const spriteAsset = getAsset(`runners/${runnerId}-sprite.png`);
  const portraitAsset = getAsset(`runners/${runnerId}.jpg`);

  if (spriteAsset.ready && spriteAsset.img) {
    // Transparent top-down locomotive sprite (authored pointing +X, rotated -90deg to point -Y up the rail)
    const drawSize = runnerId === 'freight' ? 76 : 70;
    ctx.save();
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(spriteAsset.img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();

    // Subtle status aura rim during jump / slide / hit-stun
    if (isSliding || isJumping || hitStunTimer > 0) {
      ctx.strokeStyle =
        hitStunTimer > 0 ? '#fb7185' : isSliding ? '#38bdf8' : '#fde047';
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.ellipse(0, 0, 21, 34, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // Sleek aerodynamic Night High-Speed Railcar chassis (uses portrait texture when available)
    const hullW = runnerId === 'freight' ? 21 : 17;
    const hullH = runnerId === 'freight' ? 31 : 29;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, -hullH);
    ctx.quadraticCurveTo(hullW, -hullH * 0.65, hullW, 0);
    ctx.lineTo(hullW - 2, hullH * 0.72);
    ctx.quadraticCurveTo(0, hullH * 0.92, -(hullW - 2), hullH * 0.72);
    ctx.lineTo(-hullW, 0);
    ctx.quadraticCurveTo(-hullW, -hullH * 0.65, 0, -hullH);
    ctx.closePath();

    if (portraitAsset.ready && portraitAsset.img) {
      ctx.save();
      ctx.clip();
      ctx.drawImage(portraitAsset.img, -hullW, -hullH, hullW * 2, hullH * 2);
      // Metallic roof sheen overlay for crisp top-down contrast
      const sheen = ctx.createLinearGradient(-hullW, 0, hullW, 0);
      sheen.addColorStop(0, 'rgba(2, 6, 23, 0.55)');
      sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.16)');
      sheen.addColorStop(1, 'rgba(2, 6, 23, 0.55)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-hullW, -hullH, hullW * 2, hullH * 2);
      ctx.restore();
    } else {
      const hull = ctx.createLinearGradient(0, -hullH, 0, hullH);
      hull.addColorStop(0, '#ecfeff');
      hull.addColorStop(0.45, '#38bdf8');
      hull.addColorStop(1, '#0f172a');
      ctx.fillStyle = hull;
      ctx.fill();
    }

    // Crisp illuminated chassis rim
    ctx.strokeStyle = isSliding ? '#38bdf8' : hitStunTimer > 0 ? '#fb7185' : accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cockpit visor strip
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.ellipse(0, -8, hullW * 0.56, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Side glowing accent stripe
    ctx.fillStyle = accent;
    ctx.fillRect(-hullW + 2.5, -2, 2.2, 16);
    ctx.fillRect(hullW - 4.7, -2, 2.2, 16);
    ctx.restore();
  }

  // Dual glowing warm-white headlight diode bloom at the prow
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(254, 249, 195, 0.9)';
  ctx.beginPath();
  ctx.arc(-7.2, -25, 2.8, 0, Math.PI * 2);
  ctx.arc(7.2, -25, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Dual glowing crimson taillight diode bloom at the stern
  const tailPulse = 0.78 + Math.sin(t * 16) * 0.22;
  ctx.fillStyle = `rgba(251, 113, 133, ${tailPulse})`;
  ctx.beginPath();
  ctx.arc(-10, 26, 2.6, 0, Math.PI * 2);
  ctx.arc(10, 26, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Slide / brake sparks off the wheel bogies
  if ((isSliding || hitStunTimer > 0.2) && !reduced) {
    ctx.strokeStyle = hitStunTimer > 0.2 ? '#fb7185' : '#fde047';
    ctx.lineWidth = 1.5;
    for (const side of [-1, 1]) {
      const len = 10 + (Math.sin(t * 45 + side * 3) + 1) * 8;
      ctx.beginPath();
      ctx.moveTo(side * 13, 14);
      ctx.lineTo(side * (17 + len * 0.3), 18 + len);
      ctx.stroke();
    }
  }

  ctx.restore();
}

// ── Top Dispatch Monitor Preview Strip ──────────────────────────────────────

function drawPreviewStrip(
  ctx: CanvasRenderingContext2D,
  s: RunState,
  pal: ThemePalette,
  t: number,
  reduced: boolean,
): void {
  const pj = s.pendingJunction;
  const stripH = 72;
  const panel = ctx.createLinearGradient(0, 0, 0, stripH);
  panel.addColorStop(0, pal.previewPanel);
  panel.addColorStop(1, 'rgba(2, 8, 12, 0.84)');
  ctx.fillStyle = panel;
  ctx.fillRect(0, 0, FIELD_W, stripH);

  // Subtle glowing bottom control bezel
  ctx.strokeStyle = `${pal.accent}55`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, stripH - 0.6);
  ctx.lineTo(FIELD_W, stripH - 0.6);
  ctx.stroke();

  const blink = reduced ? 0.8 : 0.55 + Math.sin(t * 12) * 0.45;

  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const b = pj.branches.find((br) => br.lane === lane);
    const cx = LANE_W * (lane + 0.5);
    const cardX = lane * LANE_W + 6;
    const cardW = LANE_W - 12;
    const isSelected = s.lane === lane;

    // Card background
    if (!b) {
      ctx.fillStyle = isSelected
        ? `rgba(127, 29, 29, ${0.72 + blink * 0.22})`
        : 'rgba(55, 14, 18, 0.78)';
    } else if (isSelected) {
      ctx.fillStyle = 'rgba(6, 56, 44, 0.9)';
    } else {
      ctx.fillStyle = 'rgba(10, 24, 30, 0.82)';
    }
    ctx.fillRect(cardX, 8, cardW, 56);

    // Card border
    ctx.strokeStyle = !b
      ? isSelected
        ? `rgba(251, 113, 133, ${0.75 + blink * 0.25})`
        : 'rgba(248, 113, 113, 0.45)'
      : isSelected
        ? pal.accent
        : 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = isSelected ? 1.8 : 1;
    ctx.strokeRect(cardX, 8, cardW, 56);

    // Top miniature rail-signal status LED inside card
    const ledColor = !b ? '#f43f5e' : isSelected ? '#34d399' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(cardX + 10, 17, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = ledColor;
    ctx.fill();

    // Track number tag
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.font = 'bold 9px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`T${lane + 1}`, cardX + cardW - 6, 20);

    if (!b) {
      ctx.fillStyle = isSelected ? '#ffe4e6' : 'rgba(248, 113, 113, 0.95)';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✕ 封閉', cx, 44);
      continue;
    }

    const speedGlyph =
      b.speedMult > 1.05 ? '加速 ▲' : b.speedMult < 0.95 ? '減速 ▼' : '維持 ▬';
    ctx.fillStyle =
      b.speedMult > 1.05 ? '#6ee7b7' : b.speedMult < 0.95 ? '#fda4af' : '#e2e8f0';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(speedGlyph, cx, 23);

    // Obstacle density pips
    const dots = Math.min(8, b.density);
    const dotSpacing = 8;
    const startX = cx - ((dots - 1) * dotSpacing) / 2;
    for (let i = 0; i < dots; i++) {
      ctx.beginPath();
      ctx.arc(startX + i * dotSpacing, 37, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = i < 3 ? '#86efac' : i < 6 ? '#fbbf24' : '#f87171';
      ctx.fill();
    }

    const rewardText =
      b.reward === 'supply' ? '+補給' : b.reward === 'score' ? '×倍率' : '標準線';
    ctx.fillStyle =
      b.reward === 'none'
        ? 'rgba(148, 163, 184, 0.72)'
        : b.reward === 'supply'
          ? '#34d399'
          : '#fde047';
    ctx.font = 'bold 10.5px system-ui, sans-serif';
    ctx.fillText(rewardText, cx, 55);
  }
}

// ── Particles, Shockwaves & Golden Score Popups ─────────────────────────────

function drawParticlesAndPopups(ctx: CanvasRenderingContext2D, fx: FxState): void {
  // Particles & junction shockwave rings
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of fx.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1, 2.8 * alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'streak') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1, p.size * 0.75);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Floating arrival / delivery golden score popups
  for (const pop of fx.popups) {
    const lifeFrac = Math.max(0, pop.life / pop.maxLife);
    const alpha = lifeFrac < 0.25 ? lifeFrac / 0.25 : 1;
    const popScale = pop.scale * (lifeFrac > 0.85 ? 1 + (lifeFrac - 0.85) * 1.4 : 1);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pop.x, pop.y);
    ctx.scale(popScale, popScale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Crisp outline & glow for legibility over glowing tracks
    ctx.font = '900 15px Orbitron, system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
    ctx.strokeText(pop.text, 0, 0);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, 0);

    if (pop.subtext) {
      ctx.font = '700 8.5px ui-monospace, SFMono-Regular, monospace';
      ctx.lineWidth = 3;
      ctx.strokeText(pop.subtext, 0, 14);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(pop.subtext, 0, 14);
    }
    ctx.restore();
  }
}

// ── Crimson Warning Strobes (Closed Junction / Imminent Collision / Low Buffer)

function drawWarningStrobes(
  ctx: CanvasRenderingContext2D,
  s: RunState,
  t: number,
  reduced: boolean,
): void {
  const maxBuf = s.maxBuffer || 430;
  const bufferPct = s.buffer / maxBuf;

  // Check if approaching a closed lane at the pending junction
  const approachingClosed =
    !s.activeBranch &&
    s.pendingJunction.lockDistance - s.distance < 250 &&
    !s.pendingJunction.branches.some((b) => b.lane === s.lane);

  // Check imminent obstacle collision risk in current lane
  const imminentObs = s.activeBranch
    ? s.activeBranch.obstacles.find(
        (o) =>
          !o.resolved &&
          o.lane === s.lane &&
          o.absDistance - s.distance > 0 &&
          o.absDistance - s.distance < 115,
      )
    : undefined;

  const lowBuffer = bufferPct < 0.25;
  if (!approachingClosed && !lowBuffer && !imminentObs) return;

  const pulse = reduced ? 0.6 : 0.4 + Math.abs(Math.sin(t * 11)) * 0.6;
  const intensity = approachingClosed ? 0.42 : lowBuffer ? 0.36 : 0.24;

  // Pulsing crimson edge strobes on left & right boundaries
  const leftStrobe = ctx.createLinearGradient(0, 0, 42, 0);
  leftStrobe.addColorStop(0, `rgba(244, 63, 94, ${intensity * pulse})`);
  leftStrobe.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = leftStrobe;
  ctx.fillRect(0, 0, 42, FIELD_H);

  const rightStrobe = ctx.createLinearGradient(FIELD_W, 0, FIELD_W - 42, 0);
  rightStrobe.addColorStop(0, `rgba(244, 63, 94, ${intensity * pulse})`);
  rightStrobe.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = rightStrobe;
  ctx.fillRect(FIELD_W - 42, 0, 42, FIELD_H);

  // Tactical warning banner near bottom/center when heading straight into a closed branch
  if (approachingClosed) {
    ctx.save();
    ctx.globalAlpha = 0.72 + pulse * 0.28;
    ctx.fillStyle = 'rgba(136, 19, 55, 0.9)';
    ctx.fillRect(FIELD_W / 2 - 96, 82, 192, 24);
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(FIELD_W / 2 - 96, 82, 192, 24);
    ctx.fillStyle = '#ffe4e6';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚠ 股道封閉・立即切換道岔', FIELD_W / 2, 94);
    ctx.restore();
  }
}

/**
 * Draws the field every animation frame straight from the simulation
 * snapshot, reading through a ref rather than props so React never re-renders
 * at 60fps — the HUD updates a few times a second, the canvas draws itself.
 */
export function GameCanvas({
  stateRef,
  fxRef,
  paused,
  showNextJunction = true,
}: Props): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef(0);
  const lastDrawRef = useRef(performance.now());
  const visualXRef = useRef<number | null>(null);
  const trailRef = useRef<TrailSample[]>([]);

  useEffect(() => {
    preloadRailAssets();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = (now: number): void => {
      rafRef.current = requestAnimationFrame(draw);
      const s = stateRef.current;
      if (!s) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastDrawRef.current) / 1000));
      lastDrawRef.current = now;
      const reduced = prefersReducedMotion();
      const fx = fxRef.current;
      if (!paused) {
        tickFx(fx, dt, s.playerSpeed, PLAYER_BASE_SPEED * (s.speedMul ?? 1));
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (
        canvas.width !== Math.floor(cssW * dpr) ||
        canvas.height !== Math.floor(cssH * dpr)
      ) {
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
      }
      const scale = Math.min(cssW / FIELD_W, cssH / FIELD_H);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const pal = paletteOf(s);
      const shake = shakeOffset(fx);

      // Smooth visual lane interpolation for directional heading tilt & trails
      const targetX = laneCenterX(s.lane);
      if (visualXRef.current === null || s.distance < 8 || reduced) {
        visualXRef.current = targetX;
        trailRef.current = [];
      }
      const prevX = visualXRef.current;
      const lerpFactor = paused ? 0 : 1 - Math.exp(-dt * 24);
      const currentX = prevX + (targetX - prevX) * lerpFactor;
      visualXRef.current = currentX;
      const vx = (currentX - prevX) / dt;
      const tilt = reduced ? 0 : Math.max(-0.22, Math.min(0.22, vx * 0.00048));

      if (!paused) {
        const py = s.jumpTimer > 0 ? PLAYER_Y - 18 : s.slideTimer > 0 ? PLAYER_Y + 6 : PLAYER_Y;
        trailRef.current.push({ x: currentX, y: py });
        if (trailRef.current.length > 10) trailRef.current.shift();
      }

      ctx.save();
      ctx.translate(
        (cssW - FIELD_W * scale) / 2 + shake.x * scale,
        (cssH - FIELD_H * scale) / 2 + shake.y * scale,
      );
      ctx.scale(scale, scale);

      const screenY = (absDistance: number): number => PLAYER_Y - (absDistance - s.distance);

      drawBallast(ctx, s.distance, pal, fx.speedLines, reduced);
      drawTracks(ctx, s, pal, fx.switchPulse, s.elapsed, reduced);

      const pj = s.pendingJunction;
      if (!s.activeBranch) {
        const lockY = screenY(pj.lockDistance);
        if (lockY > -24 && lockY < FIELD_H + 30) {
          drawJunctionGantry(ctx, s, lockY, pal, s.elapsed, reduced);
        }
      }

      if (s.activeBranch) {
        for (const o of s.activeBranch.obstacles) {
          if (o.resolved) continue;
          const y = screenY(o.absDistance);
          if (y < -36 || y > FIELD_H + 36) continue;
          const x0 = o.lane * LANE_W + 6;
          const w = LANE_W - 12;
          drawObstacle(ctx, o.kind, x0, y, w, pal, s.elapsed);
        }

        if (!s.activeBranch.rewardCollected && s.activeBranch.reward !== 'none') {
          const y = screenY(s.activeBranch.rewardAbsDistance);
          if (y > -24 && y < FIELD_H + 24) {
            drawReward(
              ctx,
              laneCenterX(s.activeBranch.lane),
              y,
              s.activeBranch.reward,
              s.elapsed,
            );
          }
        }
      }

      const maxBuf = s.maxBuffer || 430;
      const urgency = Math.max(0, Math.min(1, 1 - s.buffer / (maxBuf * 0.55)));
      const trainY = Math.min(FIELD_H + 44, screenY(s.distance - s.buffer));
      drawPursuitTrain(ctx, trainY, s.elapsed, pal, urgency);

      const blinking = s.hitStunTimer > 0 && Math.floor(s.hitStunTimer * 14) % 2 === 0;
      if (!blinking) {
        drawPlayerLocomotive(
          ctx,
          s.config.runnerId,
          currentX,
          tilt,
          s.jumpTimer,
          s.slideTimer,
          s.hitStunTimer,
          pal.accent,
          s.elapsed,
          trailRef.current,
          fx.speedLines,
          reduced,
        );
      }

      drawParticlesAndPopups(ctx, fx);
      drawWarningStrobes(ctx, s, s.elapsed, reduced);

      if (fx.flash > 0) {
        ctx.fillStyle = `rgba(224, 242, 254, ${fx.flash * 0.22})`;
        ctx.fillRect(0, 0, FIELD_W, FIELD_H);
      }

      ctx.restore();

      if (showNextJunction) {
        ctx.save();
        ctx.translate(
          (cssW - FIELD_W * scale) / 2 + shake.x * scale,
          (cssH - FIELD_H * scale) / 2 + shake.y * scale,
        );
        ctx.scale(scale, scale);
        drawPreviewStrip(ctx, s, pal, s.elapsed, reduced);
        ctx.restore();
      }

      if (paused) {
        ctx.fillStyle = 'rgba(2, 8, 12, 0.62)';
        ctx.fillRect(0, 0, cssW, cssH);
      }
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [stateRef, fxRef, paused, showNextJunction]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block touch-none"
      aria-label="岔道跑道"
    />
  );
}
