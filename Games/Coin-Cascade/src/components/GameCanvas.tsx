import React, { useEffect, useRef } from 'react';
import {
  EDGE_MARGIN,
  PUSHER_X0,
  PUSHER_X1,
  SHELF_LEN,
  SHELF_W,
  TRIGGER_ZONE_MARGIN,
  WALL_X0,
  WALL_X1,
} from '../game/constants';
import { coinRadius, dropTimingQuality, pusherFrontY } from '../game/engine';
import type { CoinSetDef } from '../game/progress';
import type { Peg } from '../game/tables';
import type { Coin, CoinKind, PlayerInput, RunState } from '../game/types';

interface Props {
  stateRef: React.MutableRefObject<RunState | null>;
  chuteXRef: React.MutableRefObject<number>;
  paused: boolean;
  reducedMotion: boolean;
  coinSet: CoinSetDef;
  cabinetHue: number;
  special?: PlayerInput['special'];
  feverActive?: boolean;
  feverRemainingSec?: number;
  feverRatio?: number;
  fiendPush?: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
  size: number;
}

interface BurstCoin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  vspin: number;
  tilt: number;
  r: number;
  life: number;
  hue: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
  scale?: number;
}

interface JackpotFlash {
  life: number;
  amount: number;
  tide: boolean;
}

function loadImage(path: string): HTMLImageElement {
  const img = new Image();
  img.decoding = 'async';
  img.src = `${import.meta.env.BASE_URL}${path}`;
  return img;
}

function drawCabinet(
  ctx: CanvasRenderingContext2D,
  shelf: HTMLImageElement | null,
  hue: number,
  tick: number,
  reduced: boolean,
  feverActive: boolean,
  fiendActive: boolean,
  rimPulse: number,
  rimHue: number,
): void {
  const activeHue = feverActive ? (tick * 3.6) % 360 : fiendActive ? 348 : hue;
  const accentHue = feverActive ? (activeHue + 170) % 360 : 188; // Tokyo cyan counterpart
  const pulse = reduced
    ? 0.72
    : feverActive
      ? 0.84 + 0.16 * Math.sin(tick * 0.2)
      : 0.62 + 0.38 * Math.sin(tick * 0.045);
  const rimBoost = Math.min(1, rimPulse);

  // Outer lacquered arcade cabinet housing with metallic bevel
  const housing = ctx.createLinearGradient(0, -70, 0, SHELF_LEN + 8);
  housing.addColorStop(0, '#090b16');
  housing.addColorStop(0.28, `hsl(${activeHue}, 34%, 14%)`);
  housing.addColorStop(0.78, `hsl(${activeHue}, 30%, 10%)`);
  housing.addColorStop(1, '#05060c');
  ctx.fillStyle = housing;
  ctx.fillRect(-10, -70, SHELF_W + 20, SHELF_LEN + 80);

  // Outer cabinet hairline neon bezel
  ctx.save();
  ctx.strokeStyle =
    rimBoost > 0.08
      ? `hsla(${rimHue}, 98%, 72%, ${0.55 + rimBoost * 0.45})`
      : feverActive
        ? `hsla(${activeHue}, 95%, 68%, ${0.65 * pulse})`
        : `hsla(${hue + 6}, 88%, 62%, 0.38)`;
  ctx.lineWidth = rimBoost > 0.08 ? 2.4 : 1.4;
  if (rimBoost > 0.08 || feverActive) {
    ctx.shadowColor = `hsla(${rimBoost > 0.08 ? rimHue : activeHue}, 98%, 64%, ${0.75 * Math.max(rimBoost, pulse)})`;
    ctx.shadowBlur = 14 + rimBoost * 16;
  }
  ctx.strokeRect(-8.5, -68.5, SHELF_W + 17, SHELF_LEN + 76);
  ctx.restore();

  // Playfield bed (shelf.jpg + volumetric Tokyo/Vegas rim spotlights)
  if (shelf && shelf.complete && shelf.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, SHELF_W, SHELF_LEN);
    ctx.clip();
    ctx.globalAlpha = 0.96;
    ctx.drawImage(shelf, 0, 0, SHELF_W, SHELF_LEN);
    ctx.globalAlpha = 1;

    // Subtle lacquer depth vignette — keeps shelf.jpg crisp in the center while grounding edges
    const varnish = ctx.createLinearGradient(0, 0, 0, SHELF_LEN);
    varnish.addColorStop(0, 'rgba(6, 7, 16, 0.42)');
    varnish.addColorStop(0.18, 'rgba(6, 7, 16, 0.08)');
    varnish.addColorStop(0.75, 'rgba(8, 6, 12, 0.06)');
    varnish.addColorStop(1, `hsla(${activeHue}, 75%, 52%, ${0.14 + rimBoost * 0.14})`);
    ctx.fillStyle = varnish;
    ctx.fillRect(0, 0, SHELF_W, SHELF_LEN);

    // Overhead twin cabinet spotlights + warm center key pool
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sway = reduced ? 0 : Math.sin(tick * 0.025) * 18;
    const keySpot = ctx.createRadialGradient(
      SHELF_W * 0.5 + sway * 0.45,
      SHELF_LEN * 0.34,
      14,
      SHELF_W * 0.5,
      SHELF_LEN * 0.48,
      SHELF_W * 0.62,
    );
    if (feverActive) {
      keySpot.addColorStop(0, `hsla(${activeHue}, 98%, 68%, ${0.26 * pulse})`);
      keySpot.addColorStop(0.5, `hsla(${accentHue}, 92%, 60%, ${0.14 * pulse})`);
      keySpot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      keySpot.addColorStop(0, `hsla(${hue + 6}, 95%, 68%, ${0.16 + rimBoost * 0.18})`);
      keySpot.addColorStop(0.55, `hsla(${hue + 14}, 85%, 55%, ${0.06 + rimBoost * 0.1})`);
      keySpot.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = keySpot;
    ctx.fillRect(0, 0, SHELF_W, SHELF_LEN);

    // Left warm gold rim bounce & right neon cyan rim bounce onto the shelf
    const leftBounce = ctx.createLinearGradient(WALL_X0, 0, WALL_X0 + 58, 0);
    leftBounce.addColorStop(0, `hsla(${feverActive ? activeHue : hue + 8}, 96%, 64%, ${0.22 * pulse + rimBoost * 0.25})`);
    leftBounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = leftBounce;
    ctx.fillRect(WALL_X0, 0, 58, SHELF_LEN);

    const rightBounce = ctx.createLinearGradient(WALL_X1, 0, WALL_X1 - 58, 0);
    rightBounce.addColorStop(0, `hsla(${feverActive ? accentHue : 192}, 96%, 62%, ${0.18 * pulse + rimBoost * 0.25})`);
    rightBounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rightBounce;
    ctx.fillRect(WALL_X1 - 58, 0, 58, SHELF_LEN);

    // Rim spotlight cones angling down from upper corners
    const leftCone = ctx.createRadialGradient(
      WALL_X0 + 26 + sway * 0.3,
      24,
      6,
      WALL_X0 + 78 + sway * 0.4,
      115,
      148,
    );
    leftCone.addColorStop(0, `rgba(254, 240, 138, ${0.18 + rimBoost * 0.16})`);
    leftCone.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = leftCone;
    ctx.fillRect(0, 0, SHELF_W, SHELF_LEN);

    const rightCone = ctx.createRadialGradient(
      WALL_X1 - 26 - sway * 0.3,
      24,
      6,
      WALL_X1 - 78 - sway * 0.4,
      115,
      148,
    );
    rightCone.addColorStop(0, `rgba(103, 232, 249, ${0.14 + rimBoost * 0.16})`);
    rightCone.addColorStop(1, 'rgba(103, 232, 249, 0)');
    ctx.fillStyle = rightCone;
    ctx.fillRect(0, 0, SHELF_W, SHELF_LEN);

    // Dynamic Fever golden laser curtains streaming down the playfield
    if (feverActive && !reduced) {
      for (let i = 0; i < 4; i++) {
        const streamX = WALL_X0 + 22 + i * ((WALL_X1 - WALL_X0 - 44) / 3);
        const streamProgress = ((tick * 3.8 + i * 45) % 180) / 180;
        const streamY = streamProgress * SHELF_LEN;
        const streamGrad = ctx.createLinearGradient(streamX, streamY - 28, streamX, streamY + 28);
        streamGrad.addColorStop(0, 'rgba(250, 204, 21, 0)');
        streamGrad.addColorStop(0.5, 'rgba(253, 224, 71, 0.52)');
        streamGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = streamGrad;
        ctx.fillRect(streamX - 2, streamY - 28, 4, 56);
      }
    }
    ctx.restore();

    ctx.restore();
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, SHELF_LEN);
    bg.addColorStop(0, `hsl(${activeHue}, 32%, 11%)`);
    bg.addColorStop(1, `hsl(${activeHue}, 36%, 17%)`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, SHELF_W, SHELF_LEN);
  }

  // Brushed dark-chrome side walls
  const leftWall = ctx.createLinearGradient(0, 0, WALL_X0, 0);
  leftWall.addColorStop(0, '#090c18');
  leftWall.addColorStop(0.55, '#1e2638');
  leftWall.addColorStop(0.85, '#3b4761');
  leftWall.addColorStop(1, '#0c101d');
  ctx.fillStyle = leftWall;
  ctx.fillRect(0, 0, WALL_X0, SHELF_LEN);

  const rightWall = ctx.createLinearGradient(WALL_X1, 0, SHELF_W, 0);
  rightWall.addColorStop(0, '#0c101d');
  rightWall.addColorStop(0.15, '#3b4761');
  rightWall.addColorStop(0.45, '#1e2638');
  rightWall.addColorStop(1, '#090c18');
  ctx.fillStyle = rightWall;
  ctx.fillRect(WALL_X1, 0, SHELF_W - WALL_X1, SHELF_LEN);

  // Continuous illuminated neon rail tubes along left & right cabinet walls
  ctx.save();
  const leftRailHue = rimBoost > 0.1 ? rimHue : feverActive ? activeHue : hue + 8;
  const rightRailHue = rimBoost > 0.1 ? (rimHue + 35) % 360 : feverActive ? accentHue : 192;
  const railAlpha = Math.min(1, 0.72 * pulse + rimBoost * 0.4);

  // Left neon tube
  ctx.strokeStyle = `hsla(${leftRailHue}, 98%, 70%, ${railAlpha})`;
  ctx.lineWidth = 2.4;
  ctx.shadowColor = `hsla(${leftRailHue}, 100%, 60%, ${railAlpha})`;
  ctx.shadowBlur = 10 + rimBoost * 12;
  ctx.beginPath();
  ctx.moveTo(WALL_X0 - 1.5, 6);
  ctx.lineTo(WALL_X0 - 1.5, SHELF_LEN - 4);
  ctx.stroke();

  // Right neon tube
  ctx.strokeStyle = `hsla(${rightRailHue}, 98%, 70%, ${railAlpha})`;
  ctx.shadowColor = `hsla(${rightRailHue}, 100%, 60%, ${railAlpha})`;
  ctx.beginPath();
  ctx.moveTo(WALL_X1 + 1.5, 6);
  ctx.lineTo(WALL_X1 + 1.5, SHELF_LEN - 4);
  ctx.stroke();
  ctx.restore();

  // Chase LED diodes embedded in both side rails
  const chaseIdx = reduced ? -1 : Math.floor((tick * (feverActive ? 0.45 : 0.16)) % 9);
  for (let i = 0; i < 9; i++) {
    const y = 18 + i * ((SHELF_LEN - 36) / 8);
    const isChasing = i === chaseIdx || i === (chaseIdx + 4) % 9;
    for (const side of [0, 1] as const) {
      const x = side === 0 ? WALL_X0 * 0.42 : WALL_X1 + (SHELF_W - WALL_X1) * 0.58;
      const bulbHue =
        rimBoost > 0.15
          ? rimHue
          : feverActive
            ? (activeHue + i * 38 + side * 120) % 360
            : side === 0
              ? i % 2 === 0
                ? hue + 10
                : 330
              : i % 2 === 0
                ? 190
                : hue + 10;
      const intensity = isChasing ? 1 : 0.58 * pulse + rimBoost * 0.42;
      const radius = isChasing || rimBoost > 0.2 ? 19 : 14;
      const glow = ctx.createRadialGradient(x, y, 0.8, x, y, radius);
      glow.addColorStop(0, `hsla(${bulbHue}, 100%, 84%, ${0.95 * intensity})`);
      glow.addColorStop(0.35, `hsla(${bulbHue}, 95%, 60%, ${0.42 * intensity})`);
      glow.addColorStop(1, `hsla(${bulbHue}, 85%, 50%, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, isChasing ? 3.2 : 2.5, 0, Math.PI * 2);
      ctx.fillStyle = isChasing ? '#ffffff' : '#fffbeb';
      ctx.fill();
    }
  }

  // Front drop-off cliff apron glow & metallic bevel lip
  const edgeHue = rimBoost > 0.1 ? rimHue : activeHue;
  const edgeGlow = ctx.createLinearGradient(0, SHELF_LEN - 46, 0, SHELF_LEN + 10);
  edgeGlow.addColorStop(0, `hsla(${edgeHue}, 90%, 58%, 0)`);
  edgeGlow.addColorStop(0.5, `hsla(${edgeHue}, 92%, 60%, ${0.22 * pulse + rimBoost * 0.22})`);
  edgeGlow.addColorStop(1, `hsla(${edgeHue + 16}, 100%, 70%, ${0.72 * pulse + rimBoost * 0.28})`);
  ctx.fillStyle = edgeGlow;
  ctx.fillRect(WALL_X0, SHELF_LEN - 46, WALL_X1 - WALL_X0, 56);

  // Dark metallic drop-chute sill beneath front edge
  const sill = ctx.createLinearGradient(0, SHELF_LEN - 3, 0, SHELF_LEN + 8);
  sill.addColorStop(0, 'rgba(254, 240, 138, 0.35)');
  sill.addColorStop(0.35, 'rgba(15, 18, 30, 0.85)');
  sill.addColorStop(1, 'rgba(4, 6, 12, 0.96)');
  ctx.fillStyle = sill;
  ctx.fillRect(WALL_X0, SHELF_LEN - 3, WALL_X1 - WALL_X0, 11);

  ctx.save();
  ctx.strokeStyle = `hsla(${edgeHue}, 98%, 72%, ${Math.min(1, 0.78 * pulse + rimBoost * 0.3)})`;
  ctx.lineWidth = 2.2;
  ctx.shadowColor = `hsla(${edgeHue}, 98%, 62%, ${Math.min(1, 0.65 * pulse + rimBoost * 0.35)})`;
  ctx.shadowBlur = 12 + rimBoost * 12;
  ctx.beginPath();
  ctx.moveTo(WALL_X0, SHELF_LEN);
  ctx.lineTo(WALL_X1, SHELF_LEN);
  ctx.stroke();
  ctx.restore();
}

function drawPegs(ctx: CanvasRenderingContext2D, pegs: readonly Peg[]): void {
  for (const peg of pegs) {
    // Ground shadow
    ctx.beginPath();
    ctx.ellipse(peg.x + 1.5, peg.y + 3, peg.r * 1.05, peg.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

    // Neon bumper base glow
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, peg.r + 1.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.fill();

    // Machined chrome bumper cap
    const shade = ctx.createRadialGradient(
      peg.x - peg.r * 0.32,
      peg.y - peg.r * 0.36,
      peg.r * 0.08,
      peg.x,
      peg.y,
      peg.r,
    );
    shade.addColorStop(0, '#ffffff');
    shade.addColorStop(0.28, '#cbd5e1');
    shade.addColorStop(0.68, '#475569');
    shade.addColorStop(1, '#0f172a');
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, peg.r, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Center neon core pin
    ctx.beginPath();
    ctx.arc(peg.x, peg.y, peg.r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(peg.x - peg.r * 0.1, peg.y - peg.r * 0.1, peg.r * 0.14, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

function drawEdgeBonusZones(ctx: CanvasRenderingContext2D, fiendActive: boolean): void {
  if (!fiendActive) return;
  const h = SHELF_LEN - 12;
  for (const x0 of [WALL_X0, WALL_X1 - EDGE_MARGIN]) {
    const isLeft = x0 === WALL_X0;
    const wash = ctx.createLinearGradient(x0, 0, x0 + (isLeft ? EDGE_MARGIN : -EDGE_MARGIN), 0);
    wash.addColorStop(0, 'rgba(244, 63, 94, 0.32)');
    wash.addColorStop(0.55, 'rgba(245, 158, 11, 0.15)');
    wash.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = wash;
    ctx.fillRect(x0, 8, EDGE_MARGIN, h);

    const borderX = isLeft ? WALL_X0 + EDGE_MARGIN : WALL_X1 - EDGE_MARGIN;
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.62)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(borderX, 8);
    ctx.lineTo(borderX, SHELF_LEN - 4);
    ctx.stroke();
    ctx.restore();
  }
}

function drawTriggerZone(ctx: CanvasRenderingContext2D, zoneX: number, tick: number, reduced: boolean): void {
  const zoneHalf = ((WALL_X1 - WALL_X0) * TRIGGER_ZONE_MARGIN) / 2;
  const pulse = reduced ? 0.55 : 0.45 + 0.35 * Math.sin(tick * 0.08);
  const w = zoneHalf * 4.8;
  const x0 = zoneX - w / 2;

  const wash = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  wash.addColorStop(0, 'rgba(244, 114, 182, 0)');
  wash.addColorStop(0.5, `rgba(244, 114, 182, ${0.13 * pulse})`);
  wash.addColorStop(1, 'rgba(244, 114, 182, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(x0, 4, w, SHELF_LEN - 8);

  ctx.save();
  ctx.strokeStyle = `rgba(244, 114, 182, ${0.42 + 0.35 * pulse})`;
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.8;
  ctx.strokeRect(x0, 4, w, SHELF_LEN - 8);
  ctx.restore();

  // Compact glass badge label at top of trigger lane
  ctx.save();
  ctx.fillStyle = 'rgba(15, 8, 22, 0.72)';
  ctx.beginPath();
  ctx.roundRect(zoneX - 32, 7, 64, 15, 7);
  ctx.fill();
  ctx.strokeStyle = `rgba(244, 114, 182, ${0.45 + 0.3 * pulse})`;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = `rgba(251, 207, 232, ${0.75 + 0.25 * pulse})`;
  ctx.font = '700 9px "Noto Sans TC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('彩池觸發區', zoneX, 17.5);
  ctx.restore();
}

function drawPusher(
  ctx: CanvasRenderingContext2D,
  tick: number,
  metal: HTMLImageElement | null,
  physics: RunState['config']['physics'],
  feverActive: boolean,
  fiendActive: boolean,
  rimPulse: number,
): void {
  const frontY = pusherFrontY(tick, physics);
  const backY = frontY - physics.pusherThick;
  const x0 = PUSHER_X0;
  const w = PUSHER_X1 - PUSHER_X0;
  const h = frontY - backY;
  const isPerfect = dropTimingQuality(tick, physics) === 'perfect';

  // Deep ambient occlusion shadow cast onto the playfield ahead of the pusher
  const castShadow = ctx.createLinearGradient(0, frontY, 0, frontY + 13);
  castShadow.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
  castShadow.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  castShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = castShadow;
  ctx.fillRect(x0 + 2, frontY, w - 4, 13);

  // Main brushed metal pusher body (metal.jpg)
  if (metal && metal.complete && metal.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, backY, w, h);
    ctx.clip();
    ctx.drawImage(metal, x0, backY, w, h);

    // Metallic bevel shading + dynamic specular sheen responding to pusher travel
    const gloss = ctx.createLinearGradient(0, backY, 0, frontY);
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    gloss.addColorStop(0.32, 'rgba(255, 255, 255, 0.04)');
    gloss.addColorStop(0.75, 'rgba(15, 23, 42, 0.22)');
    gloss.addColorStop(1, 'rgba(255, 251, 235, 0.34)');
    ctx.fillStyle = gloss;
    ctx.fillRect(x0, backY, w, h);

    const sheenCenter = x0 + ((frontY * 3.8) % (w * 0.7)) + w * 0.15;
    const sheen = ctx.createLinearGradient(sheenCenter - 70, backY, sheenCenter + 70, backY);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(0.5, 'rgba(255, 251, 235, 0.28)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x0, backY, w, h);
    ctx.restore();
  } else {
    const plateGrad = ctx.createLinearGradient(0, backY, 0, frontY);
    plateGrad.addColorStop(0, '#f1f5f9');
    plateGrad.addColorStop(0.5, '#94a3b8');
    plateGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = plateGrad;
    ctx.fillRect(x0, backY, w, h);
  }

  // Leading-edge neon light bar embedded in the pusher lip
  ctx.save();
  const stripColor = feverActive
    ? '#fde047'
    : fiendActive
      ? '#fb7185'
      : isPerfect
        ? '#34d399'
        : '#fbbf24';
  ctx.fillStyle = stripColor;
  ctx.shadowColor = stripColor;
  ctx.shadowBlur = feverActive || isPerfect || rimPulse > 0.2 ? 10 : 5;
  ctx.fillRect(WALL_X0 + 6, frontY - 3.2, WALL_X1 - WALL_X0 - 12, 2.4);
  ctx.restore();

  // Machined bevel catchlights and bolts
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(x0, frontY - 1.2, w, 1.2);
  ctx.fillStyle = 'rgba(10, 14, 24, 0.55)';
  ctx.fillRect(x0, backY, w, 2);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, backY + 0.5, w - 1, h - 1);

  for (const bx of [WALL_X0 + 8, WALL_X1 - 8]) {
    const by = backY + h * 0.48;
    ctx.beginPath();
    ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx - 0.5, by - 0.5, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
  }
}

function tintFor(kind: CoinKind, set: CoinSetDef): string {
  if (kind === 'heavy') return `hsla(${set.heavyHue}, 82%, 34%, 0.28)`;
  if (kind === 'trigger') return 'rgba(219, 39, 119, 0.36)';
  if (kind === 'ball') return 'rgba(14, 165, 233, 0.25)';
  if (kind === 'magnet') return 'rgba(99, 102, 241, 0.35)';
  return `hsla(${set.normalHue}, 75%, 48%, 0.06)`;
}

function drawCoinFace(
  ctx: CanvasRenderingContext2D,
  coin: Coin,
  gold: HTMLImageElement | null,
  tick: number,
  set: CoinSetDef,
  feverActive: boolean,
): void {
  const r = coinRadius(coin.kind);
  const { x, y, kind } = coin;

  // Ground contact shadow (directional from overhead cabinet lights)
  ctx.beginPath();
  ctx.ellipse(x + 1.3, y + 2.7, r * 0.98, r * 0.68, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fill();

  if (kind === 'ball') {
    const ball = ctx.createRadialGradient(x - r * 0.34, y - r * 0.38, r * 0.08, x, y, r);
    ball.addColorStop(0, '#ffffff');
    ball.addColorStop(0.28, '#bae6fd');
    ball.addColorStop(0.65, '#0284c7');
    ball.addColorStop(1, '#082f49');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = ball;
    ctx.fill();

    // Bottom caustic bounce
    ctx.beginPath();
    ctx.arc(x + r * 0.22, y + r * 0.36, r * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.48)';
    ctx.fill();

    // Studio specular highlight
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.32, r * 0.26, r * 0.14, -0.65, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    return;
  }

  if (kind === 'magnet') {
    // 3D metallic edge thickness
    ctx.beginPath();
    ctx.arc(x, y + 1.8, r, 0, Math.PI * 2);
    ctx.fillStyle = '#1e1b4b';
    ctx.fill();

    const mag = ctx.createRadialGradient(x - r * 0.28, y - r * 0.32, r * 0.08, x, y, r);
    mag.addColorStop(0, '#eef2ff');
    mag.addColorStop(0.38, '#6366f1');
    mag.addColorStop(0.85, '#312e81');
    mag.addColorStop(1, '#1e1b4b');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = mag;
    ctx.fill();
    ctx.strokeStyle = 'rgba(199, 210, 254, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // N/S glowing poles
    ctx.fillStyle = '#f87171';
    ctx.fillRect(x - r * 0.56, y - 2.1, r * 0.42, 4.2);
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(x + r * 0.14, y - 2.1, r * 0.42, 4.2);
    return;
  }

  // 3D metallic rim thickness beneath coin face
  const thickness = kind === 'heavy' ? 2.6 : 1.9;
  ctx.beginPath();
  ctx.arc(x, y + thickness, r, 0, Math.PI * 2);
  ctx.fillStyle =
    kind === 'trigger'
      ? '#831843'
      : set.id === 'jade'
        ? '#115e59'
        : set.id === 'neon'
          ? `hsl(${set.normalHue}, 75%, 24%)`
          : kind === 'heavy'
            ? '#78350f'
            : '#92400e';
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();

  if (gold && gold.complete && gold.naturalWidth > 0 && set.id === 'classic' && kind !== 'trigger') {
    ctx.drawImage(gold, x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = tintFor(kind, set);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  } else {
    const fill = ctx.createRadialGradient(x - r * 0.28, y - r * 0.34, r * 0.1, x, y, r);
    const hue = kind === 'heavy' ? set.heavyHue : set.normalHue;
    if (kind === 'trigger') {
      fill.addColorStop(0, '#fff1f2');
      fill.addColorStop(0.32, '#f472b6');
      fill.addColorStop(0.75, '#db2777');
      fill.addColorStop(1, '#831843');
    } else if (set.id === 'neon') {
      fill.addColorStop(0, `hsl(${hue}, 96%, 88%)`);
      fill.addColorStop(0.45, `hsl(${hue}, 88%, 58%)`);
      fill.addColorStop(1, `hsl(${hue}, 82%, 30%)`);
    } else if (set.id === 'jade') {
      fill.addColorStop(0, `hsl(${hue}, 55%, 82%)`);
      fill.addColorStop(0.45, `hsl(${hue}, 54%, 46%)`);
      fill.addColorStop(1, `hsl(${hue}, 44%, 24%)`);
    } else if (kind === 'heavy') {
      fill.addColorStop(0, '#fef9c3');
      fill.addColorStop(0.42, '#f59e0b');
      fill.addColorStop(1, '#78350f');
    } else {
      fill.addColorStop(0, '#fffbeb');
      fill.addColorStop(0.4, '#fde047');
      fill.addColorStop(0.8, '#d97706');
      fill.addColorStop(1, '#78350f');
    }
    ctx.fillStyle = fill;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle =
      kind === 'trigger'
        ? 'rgba(255, 241, 242, 0.65)'
        : set.id === 'neon'
          ? `hsla(${hue}, 95%, 84%, 0.6)`
          : 'rgba(120, 53, 15, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.36, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Warm golden metallic directional reflection + subtle cabinet env bounce
  const envGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  envGrad.addColorStop(0, 'rgba(255, 253, 240, 0.34)');
  envGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0)');
  envGrad.addColorStop(0.75, 'rgba(120, 53, 15, 0.14)');
  envGrad.addColorStop(1, feverActive ? 'rgba(103, 232, 249, 0.28)' : 'rgba(253, 224, 71, 0.16)');
  ctx.fillStyle = envGrad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);

  // Dynamic sweeping metallic specular glint linked to shelf position + gentle shimmer
  const shimmer = (tick * 0.032 + coin.id * 0.73 + x * 0.015 + y * 0.01) % (Math.PI * 2);
  const glintX = x + Math.cos(shimmer) * r * 0.26;
  const glintY = y - r * 0.34 + Math.sin(shimmer) * r * 0.08;
  ctx.beginPath();
  ctx.ellipse(glintX, glintY, r * 0.38, r * 0.16, -0.52, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
  ctx.fill();
  ctx.restore();

  // Crisp metallic dual-bevel rim (champagne highlight top-left, deep gold rim)
  ctx.beginPath();
  ctx.arc(x, y, r - 0.3, 0, Math.PI * 2);
  ctx.strokeStyle =
    kind === 'trigger'
      ? 'rgba(251, 113, 133, 0.96)'
      : set.id === 'neon'
        ? `hsla(${set.normalHue}, 95%, 74%, 0.95)`
        : set.id === 'jade'
          ? 'rgba(153, 246, 228, 0.72)'
          : kind === 'heavy'
            ? 'rgba(254, 240, 138, 0.92)'
            : 'rgba(253, 224, 71, 0.78)';
  ctx.lineWidth = kind === 'heavy' ? 2.1 : 1.35;
  ctx.stroke();

  // Top-left bright specular catchlight arc (gives instant physical metallic coin pop)
  ctx.beginPath();
  ctx.arc(x, y, r - 0.8, Math.PI * 1.08, Math.PI * 1.66);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Extra neon glow only on high-value trigger / neon-set coins (cheap & punchy)
  if (kind === 'trigger' || set.id === 'neon') {
    ctx.save();
    ctx.shadowBlur = kind === 'trigger' ? 12 : 8;
    ctx.shadowColor =
      kind === 'trigger' ? 'rgba(244, 114, 182, 0.9)' : `hsla(${set.normalHue}, 95%, 65%, 0.85)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle =
      kind === 'trigger' ? 'rgba(253, 164, 175, 0.95)' : `hsla(${set.normalHue}, 92%, 78%, 0.85)`;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
  }
}

function drawChute(
  ctx: CanvasRenderingContext2D,
  chuteX: number,
  cooling: boolean,
  physics?: RunState['config']['physics'],
  tick = 0,
  special: PlayerInput['special'] = 'normal',
  feverActive = false,
): void {
  const isPerfect = physics ? dropTimingQuality(tick, physics) === 'perfect' : false;

  // Machined overhead rail track with subtle ruler marks
  const trackGrad = ctx.createLinearGradient(0, -54, 0, -36);
  trackGrad.addColorStop(0, 'rgba(10, 14, 28, 0.92)');
  trackGrad.addColorStop(0.5, 'rgba(24, 32, 54, 0.88)');
  trackGrad.addColorStop(1, 'rgba(8, 10, 20, 0.95)');
  ctx.fillStyle = trackGrad;
  ctx.beginPath();
  ctx.roundRect(WALL_X0, -53, WALL_X1 - WALL_X0, 16, 4);
  ctx.fill();

  ctx.strokeStyle = feverActive
    ? 'rgba(250, 204, 21, 0.9)'
    : isPerfect
      ? 'rgba(52, 211, 153, 0.78)'
      : 'rgba(251, 191, 36, 0.36)';
  ctx.lineWidth = feverActive || isPerfect ? 1.6 : 1;
  ctx.stroke();

  // Precision guide ticks along rail
  ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
  for (let tx = WALL_X0 + 24; tx < WALL_X1 - 16; tx += 28) {
    ctx.fillRect(tx, -49, 1, 8);
  }

  // Perfect timing or Fever nozzle aura
  if ((isPerfect || feverActive) && !cooling) {
    const halo = ctx.createRadialGradient(chuteX, -6, 2, chuteX, -6, 30);
    if (feverActive) {
      halo.addColorStop(0, 'rgba(253, 224, 71, 0.95)');
      halo.addColorStop(0.45, 'rgba(244, 114, 182, 0.55)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      halo.addColorStop(0, 'rgba(52, 211, 153, 0.88)');
      halo.addColorStop(0.45, 'rgba(103, 232, 249, 0.36)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(chuteX, -6, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = feverActive ? '#fef08a' : '#6ee7b7';
    ctx.font = '800 9px Orbitron, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(feverActive ? 'FEVER 2X' : 'PERFECT', chuteX, -57);
  }

  // Sleek metallic arcade nozzle carriage
  const body = ctx.createLinearGradient(chuteX - 12, -48, chuteX + 12, -4);
  if (feverActive && !cooling) {
    body.addColorStop(0, '#fef08a');
    body.addColorStop(0.5, '#f59e0b');
    body.addColorStop(1, '#ec4899');
  } else if (isPerfect && !cooling) {
    body.addColorStop(0, '#a7f3d0');
    body.addColorStop(0.55, '#10b981');
    body.addColorStop(1, '#06b6d4');
  } else {
    body.addColorStop(0, cooling ? '#94a3b8' : '#fef3c7');
    body.addColorStop(0.5, cooling ? '#64748b' : '#f59e0b');
    body.addColorStop(1, cooling ? '#475569' : '#b45309');
  }
  ctx.beginPath();
  ctx.moveTo(chuteX - 13, -47);
  ctx.lineTo(chuteX + 13, -47);
  ctx.lineTo(chuteX + 8, -22);
  ctx.lineTo(chuteX, -3);
  ctx.lineTo(chuteX - 8, -22);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Trajectory laser
  if (feverActive && !cooling) {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(chuteX, 0);
    ctx.lineTo(chuteX, SHELF_LEN);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(chuteX - 7, 0);
    ctx.lineTo(chuteX - 7, SHELF_LEN);
    ctx.moveTo(chuteX + 7, 0);
    ctx.lineTo(chuteX + 7, SHELF_LEN);
    ctx.stroke();

    const pulseT = ((tick * 5) % 100) / 100;
    const py = pulseT * SHELF_LEN;
    ctx.beginPath();
    ctx.arc(chuteX, py, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.restore();
  } else if (isPerfect && !cooling) {
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(chuteX, 0);
    ctx.lineTo(chuteX, SHELF_LEN);
    ctx.stroke();

    const pulseT = ((tick * 4) % 100) / 100;
    const py = pulseT * SHELF_LEN;
    ctx.beginPath();
    ctx.arc(chuteX, py, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();
  } else {
    ctx.strokeStyle = cooling ? 'rgba(148, 163, 184, 0.24)' : 'rgba(251, 191, 36, 0.34)';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(chuteX, 0);
    ctx.lineTo(chuteX, SHELF_LEN);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Ghost coin landing target on pusher
  if (physics && special !== 'vibrate') {
    const frontY = pusherFrontY(tick, physics);
    const landingY = Math.max(frontY - 14, 12);
    const r = coinRadius(special);

    ctx.save();
    ctx.strokeStyle = feverActive
      ? 'rgba(253, 224, 71, 0.9)'
      : isPerfect
        ? 'rgba(52, 211, 153, 0.88)'
        : 'rgba(253, 224, 71, 0.48)';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(chuteX, landingY, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = isPerfect ? 'rgba(52, 211, 153, 0.7)' : 'rgba(103, 232, 249, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chuteX - 4, landingY);
    ctx.lineTo(chuteX + 4, landingY);
    ctx.moveTo(chuteX, landingY - 4);
    ctx.lineTo(chuteX, landingY + 4);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Draws the shelf every animation frame straight from the simulation
 * snapshot, reading through a ref so React never re-renders at 60fps.
 */
export function GameCanvas({
  stateRef,
  chuteXRef,
  paused,
  reducedMotion,
  coinSet,
  cabinetHue,
  special = 'normal',
  feverActive = false,
  feverRemainingSec = 0,
  feverRatio = 0,
  fiendPush = false,
}: Props): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef(0);
  const coinSetRef = useRef(coinSet);
  const hueRef = useRef(cabinetHue);
  const specialRef = useRef(special);
  const feverActiveRef = useRef(feverActive);
  const feverRemainingSecRef = useRef(feverRemainingSec);
  const feverRatioRef = useRef(feverRatio);
  const fiendPushRef = useRef(fiendPush);

  coinSetRef.current = coinSet;
  hueRef.current = cabinetHue;
  specialRef.current = special;
  feverActiveRef.current = feverActive;
  feverRemainingSecRef.current = feverRemainingSec;
  feverRatioRef.current = feverRatio;
  fiendPushRef.current = fiendPush;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const shelfImg = loadImage('shelf.jpg');
    const metalImg = loadImage('metal.jpg');
    const goldImg = loadImage('coin-gold.jpg');
    const sparks: Spark[] = [];
    const burstCoins: BurstCoin[] = [];
    const shockwaves: Shockwave[] = [];
    const floatingTexts: FloatingText[] = [];
    let jackpotFlash: JackpotFlash | null = null;
    let lastTeeterIds = new Set<number>();
    let previousRun: RunState | null = null;
    let lastCascadeEventTick = -1;
    let shakeAmount = 0;
    let rimPulse = 0;
    let rimHue = 45;
    let prevFever = false;

    const burstSparks = (
      cx: number,
      cy: number,
      count: number,
      tick: number,
      hueBase: number,
      speed = 3.2,
    ): void => {
      for (let i = 0; i < count; i++) {
        const n = ((tick * 1103515245 + i * 12345) >>> 0) / 0xffffffff;
        const n2 = ((tick * 1664525 + i * 1013904223) >>> 0) / 0xffffffff;
        const ang = n * Math.PI * 2;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * speed * (0.45 + n2),
          vy: Math.sin(ang) * speed * (0.35 + n) - 1.1,
          life: 1,
          hue: hueBase + n * 42,
          size: 1.6 + n2 * 2.5,
        });
      }
    };

    const spawnCoinBurst = (
      cx: number,
      cy: number,
      count: number,
      tick: number,
      hueBase = 44,
      spread = 4.6,
    ): void => {
      for (let i = 0; i < count; i++) {
        const n = ((tick * 2246822519 + i * 3266489917) >>> 0) / 0xffffffff;
        const n2 = ((tick * 668265263 + i * 374761393) >>> 0) / 0xffffffff;
        const ang = -Math.PI * (0.15 + n * 0.7);
        const spd = spread * (0.55 + n2 * 0.75);
        burstCoins.push({
          x: cx + (n - 0.5) * 44,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 1.2,
          spin: n * Math.PI * 2,
          vspin: 0.22 + n2 * 0.24,
          tilt: (n - 0.5) * 0.8,
          r: 5.5 + n2 * 3.5,
          life: 1,
          hue: hueBase + (n - 0.5) * 18,
        });
      }
    };

    const draw = (): void => {
      rafRef.current = requestAnimationFrame(draw);
      const s = stateRef.current;
      if (!s) return;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
      }
      const FIELD_W = SHELF_W;
      const FIELD_H = SHELF_LEN + 70;
      const scale = Math.min(cssW / FIELD_W, cssH / FIELD_H);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const feverOn = feverActiveRef.current;
      const feverSec = feverRemainingSecRef.current;
      if (feverOn && !prevFever) {
        shakeAmount = 14;
        rimPulse = 1;
        rimHue = 48;
        if (!reducedMotion) {
          spawnCoinBurst(SHELF_W * 0.5, SHELF_LEN * 0.55, 16, s.tick, 46, 5.4);
          shockwaves.push({
            x: SHELF_W * 0.5,
            y: SHELF_LEN * 0.5,
            r: 18,
            maxR: 220,
            life: 1,
            color: 'rgba(253, 224, 71, 0.9)',
          });
        }
      }
      prevFever = feverOn;

      if (rimPulse > 0.01) {
        rimPulse *= reducedMotion ? 0.86 : 0.94;
      } else {
        rimPulse = 0;
      }

      // Soft neon arcade ambient aura behind the cabinet
      const stage = ctx.createRadialGradient(
        cssW * 0.5,
        cssH * 0.44,
        24,
        cssW * 0.5,
        cssH * 0.5,
        Math.max(cssW, cssH) * 0.56,
      );
      if (rimPulse > 0.1) {
        stage.addColorStop(0, `hsla(${rimHue}, 95%, 60%, ${0.22 + rimPulse * 0.2})`);
        stage.addColorStop(0.45, `hsla(${(rimHue + 160) % 360}, 85%, 55%, ${0.12 + rimPulse * 0.1})`);
        stage.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        stage.addColorStop(
          0,
          feverOn ? 'rgba(250, 204, 21, 0.28)' : `hsla(${hueRef.current}, 85%, 48%, 0.18)`,
        );
        stage.addColorStop(
          0.45,
          feverOn ? 'rgba(244, 114, 182, 0.16)' : 'rgba(56, 189, 248, 0.08)',
        );
        stage.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = stage;
      ctx.fillRect(0, 0, cssW, cssH);

      ctx.save();
      ctx.translate((cssW - FIELD_W * scale) / 2, (cssH - FIELD_H * scale) / 2);
      ctx.scale(scale, scale);
      ctx.translate(0, 70);

      // Camera micro-shake recoil
      if (!reducedMotion && shakeAmount > 0.05) {
        shakeAmount *= 0.88;
        const sx = Math.sin(s.tick * 1.8) * shakeAmount;
        const sy = Math.cos(s.tick * 2.3) * shakeAmount * 0.6;
        ctx.translate(sx, sy);
      }

      drawCabinet(
        ctx,
        shelfImg,
        hueRef.current,
        s.tick,
        reducedMotion,
        feverOn,
        fiendPushRef.current,
        rimPulse,
        rimHue,
      );
      drawTriggerZone(ctx, s.triggerZoneX, s.tick, reducedMotion);
      drawEdgeBonusZones(ctx, fiendPushRef.current);
      drawPegs(ctx, s.config.physics.pegs);
      drawPusher(
        ctx,
        s.pusherTick ?? s.tick,
        metalImg,
        s.config.physics,
        feverOn,
        fiendPushRef.current,
        rimPulse,
      );

      // Sleek holographic Fever pill badge tucked cleanly at top of shelf (zero playfield clutter)
      if (feverOn) {
        ctx.save();
        const bannerY = 18;
        const pulse = 0.8 + 0.2 * Math.sin(s.tick * 0.18);
        ctx.fillStyle = 'rgba(10, 12, 24, 0.84)';
        ctx.beginPath();
        ctx.roundRect(SHELF_W * 0.5 - 76, bannerY - 12, 152, 24, 12);
        ctx.fill();

        ctx.strokeStyle = `hsla(${(s.tick * 4) % 360}, 95%, 68%, ${pulse})`;
        ctx.lineWidth = 1.6;
        ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
        ctx.shadowBlur = 10;
        ctx.stroke();

        ctx.font = '800 10.5px Orbitron, "Noto Sans TC", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.shadowBlur = 4;
        ctx.fillText(`⚡ FEVER 2X · ${feverSec.toFixed(1)}s`, SHELF_W * 0.5, bannerY + 3.5);
        ctx.restore();
      }

      // Jackpot celebration: detect burst count rise (render-only).
      const previous = previousRun && previousRun.tick <= s.tick ? previousRun : s;
      previousRun = s;
      const amount = s.potAwarded - previous.potAwarded;
      if (amount > 0) {
        shakeAmount = 18;
        rimPulse = 1;
        const tide = s.events.jackpotTideBonus;
        rimHue = tide ? 174 : 330;
        jackpotFlash = { life: reducedMotion ? 0.55 : 1, amount, tide };
        floatingTexts.push({
          x: SHELF_W * 0.5,
          y: SHELF_LEN * 0.52,
          text: tide ? `潮湧 +${Math.round(amount)}` : `彩池 +${Math.round(amount)}`,
          life: 1.4,
          color: tide ? '#5eead4' : '#fde047',
          scale: 1.25,
        });
        if (!reducedMotion) {
          burstSparks(SHELF_W * 0.5, SHELF_LEN * 0.52, tide ? 46 : 34, s.tick, tide ? 168 : 44, 5.4);
          spawnCoinBurst(SHELF_W * 0.5, SHELF_LEN * 0.62, tide ? 22 : 16, s.tick, tide ? 172 : 45, 5.8);
          shockwaves.push({
            x: SHELF_W * 0.5,
            y: SHELF_LEN * 0.48,
            r: 14,
            maxR: 210,
            life: 1,
            color: tide ? 'rgba(94, 234, 212, 0.95)' : 'rgba(253, 224, 71, 0.95)',
          });
        }
      }

      // Coin falls / cascades — rich tactile coin-fountain juice without touching sim rules.
      const diff = s.coinsRecovered - previous.coinsRecovered;
      const points = s.score - previous.score - amount;
      if (!reducedMotion && (diff > 0 || points > 0.001)) {
        const n = Math.min(14, diff);
        shakeAmount = Math.min(15, shakeAmount + n * 1.4);
        if (n >= 2) {
          rimPulse = Math.max(rimPulse, Math.min(0.65, 0.25 + n * 0.08));
          rimHue = feverOn ? 50 : 42;
        }
        burstSparks(
          SHELF_W * 0.5,
          SHELF_LEN - 6,
          (feverOn ? 10 : 5) + n * 2,
          s.tick,
          feverOn ? 48 : 42,
          feverOn ? 4.0 : 3.0,
        );
        if (n >= 2 || feverOn) {
          spawnCoinBurst(SHELF_W * 0.5, SHELF_LEN - 4, Math.min(8, n + (feverOn ? 2 : 0)), s.tick, 45, 3.8);
        }
        floatingTexts.push({
          x: SHELF_W * 0.5 + Math.sin(s.tick) * 35,
          y: SHELF_LEN - 12,
          text: points > 0.001 ? `+${points.toLocaleString('zh-Hant')}` : `+${diff} 枚`,
          life: 1.0,
          color: feverOn ? '#fde047' : '#fef3c7',
        });
      }

      if (
        !reducedMotion &&
        s.events.cascadeFinalized >= 3 &&
        s.tick > lastCascadeEventTick
      ) {
        lastCascadeEventTick = s.tick;
        const cSize = s.events.cascadeFinalized;
        shakeAmount = Math.min(16, shakeAmount + cSize * 1.9);
        rimPulse = Math.min(1, 0.55 + cSize * 0.08);
        rimHue = cSize >= 8 ? 330 : cSize >= 5 ? 190 : 45;
        burstSparks(
          SHELF_W * 0.5,
          SHELF_LEN * 0.68,
          12 + cSize * (feverOn ? 5 : 3),
          s.tick,
          feverOn ? 52 : 44,
          feverOn ? 5.2 : 4.4,
        );
        spawnCoinBurst(
          SHELF_W * 0.5,
          SHELF_LEN - 10,
          Math.min(18, 4 + cSize * 2),
          s.tick,
          feverOn ? 48 : 44,
          4.8,
        );
        if (cSize >= 5) {
          shockwaves.push({
            x: SHELF_W * 0.5,
            y: SHELF_LEN - 16,
            r: 12,
            maxR: 150 + cSize * 8,
            life: 1,
            color: cSize >= 8 ? 'rgba(244, 114, 182, 0.9)' : 'rgba(103, 232, 249, 0.9)',
          });
        }
      }

      if (!reducedMotion) {
        const nowTeeter = new Set<number>();
        for (const c of s.coins) {
          if (c.teeterSince < 0) continue;
          nowTeeter.add(c.id);
          if (!lastTeeterIds.has(c.id)) {
            burstSparks(c.x, c.y, 8, s.tick + c.id, c.kind === 'trigger' ? 330 : 45, 2.6);
          }
        }
        lastTeeterIds = nowTeeter;
      }

      // Render coins back-to-front for natural depth overlap
      const ordered = [...s.coins].sort((a, b) => a.y - b.y);
      for (const coin of ordered) {
        drawCoinFace(ctx, coin, goldImg, s.tick, coinSetRef.current, feverOn);
        if (coin.kind === 'trigger') {
          const pulse = reducedMotion ? 0.8 : 0.5 + 0.5 * Math.sin(s.tick * 0.2);
          const r = coinRadius('trigger') + 4 + pulse * 3;
          ctx.save();
          ctx.beginPath();
          ctx.arc(coin.x, coin.y, r, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(244, 114, 182, ${0.5 + 0.35 * pulse})`;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([3, 3]);
          ctx.stroke();
          ctx.restore();
        }
        if (coin.wellTimed) {
          const r = coinRadius(coin.kind) + 2.8;
          ctx.beginPath();
          ctx.arc(coin.x, coin.y, r, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.62)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }

      // Teetering cliff-edge highlight rings
      const teetering = s.coins.filter((c) => c.teeterSince >= 0);
      if (teetering.length > 0) {
        const pulse = reducedMotion ? 1 : 0.55 + 0.45 * Math.sin(s.tick * 0.36);
        for (const c of teetering) {
          const r = coinRadius(c.kind) + 4.8;
          ctx.beginPath();
          ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(254, 240, 138, ${0.72 * pulse})`;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
      }

      // Expanding neon shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i]!;
        sw.life -= reducedMotion ? 0.08 : 0.032;
        if (sw.life <= 0) {
          shockwaves.splice(i, 1);
          continue;
        }
        const t = 1 - sw.life;
        const rad = sw.r + (sw.maxR - sw.r) * (1 - (1 - t) * (1 - t));
        ctx.save();
        ctx.globalAlpha = sw.life * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 3 * sw.life + 0.8;
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3D-spinning golden coin burst particles
      if (burstCoins.length > 48) burstCoins.splice(0, burstCoins.length - 48);
      for (let i = burstCoins.length - 1; i >= 0; i--) {
        const bc = burstCoins[i]!;
        bc.x += bc.vx;
        bc.y += bc.vy;
        bc.vy += 0.16;
        bc.spin += bc.vspin;
        bc.life -= reducedMotion ? 0.08 : 0.024;
        if (bc.life <= 0) {
          burstCoins.splice(i, 1);
          continue;
        }
        const ry = Math.max(1.6, Math.abs(Math.cos(bc.spin)) * bc.r);
        ctx.save();
        ctx.globalAlpha = Math.min(1, bc.life * 1.3);
        ctx.translate(bc.x, bc.y);
        ctx.rotate(bc.tilt);
        // Coin rim edge
        ctx.beginPath();
        ctx.ellipse(0, 1.4, bc.r, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = `hsl(${bc.hue - 10}, 78%, 34%)`;
        ctx.fill();
        // Coin face
        ctx.beginPath();
        ctx.ellipse(0, 0, bc.r, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = `hsl(${bc.hue}, 96%, 64%)`;
        ctx.fill();
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Glint
        ctx.beginPath();
        ctx.ellipse(-bc.r * 0.22, -ry * 0.2, bc.r * 0.35, Math.max(0.8, ry * 0.3), 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.fill();
        ctx.restore();
      }

      // Sparks
      if (sparks.length > 110) sparks.splice(0, sparks.length - 110);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i]!;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.08;
        sp.life -= reducedMotion ? 0.08 : 0.038;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size + (1 - sp.life) * 1.2, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${sp.hue}, 98%, 74%, ${sp.life})`;
        ctx.fill();
        if (sp.life > 0.55) {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * 2.1, 0, Math.PI * 2);
          ctx.fillStyle = `hsla(${sp.hue}, 100%, 82%, ${sp.life * 0.24})`;
          ctx.fill();
        }
      }

      // Floating reward texts
      for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i]!;
        ft.y -= 0.65;
        ft.life -= reducedMotion ? 0.05 : 0.024;
        if (ft.life <= 0) {
          floatingTexts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.life);
        const px = Math.round(13 * (ft.scale ?? 1));
        ctx.font = `800 ${px}px Orbitron, "Noto Sans TC", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = ft.color;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
        ctx.shadowBlur = 6;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // Jackpot celebration flash + sunburst rays
      if (jackpotFlash) {
        const alpha = jackpotFlash.life * (jackpotFlash.tide ? 0.42 : 0.34);
        const ring = 1 - jackpotFlash.life;
        ctx.save();
        ctx.fillStyle = jackpotFlash.tide
          ? `rgba(45, 212, 191, ${alpha})`
          : `rgba(251, 191, 36, ${alpha})`;
        ctx.fillRect(0, 0, SHELF_W, SHELF_LEN);

        // Rotating radial sunburst rays behind jackpot title
        if (!reducedMotion) {
          ctx.save();
          ctx.translate(SHELF_W / 2, SHELF_LEN * 0.45);
          ctx.rotate(s.tick * 0.03);
          const rayCount = 12;
          for (let rIdx = 0; rIdx < rayCount; rIdx++) {
            ctx.rotate((Math.PI * 2) / rayCount);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(-10, -160);
            ctx.lineTo(10, -160);
            ctx.closePath();
            ctx.fillStyle = jackpotFlash.tide
              ? `rgba(153, 246, 228, ${jackpotFlash.life * 0.16})`
              : `rgba(254, 240, 138, ${jackpotFlash.life * 0.18})`;
            ctx.fill();
          }
          ctx.restore();
        }

        ctx.strokeStyle = jackpotFlash.tide
          ? `rgba(165, 243, 252, ${jackpotFlash.life})`
          : `rgba(253, 224, 71, ${jackpotFlash.life})`;
        ctx.lineWidth = 3;
        ctx.shadowBlur = 18;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.beginPath();
        ctx.arc(SHELF_W / 2, SHELF_LEN * 0.48, 28 + ring * 78, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(SHELF_W / 2, SHELF_LEN * 0.48, 12 + ring * 46, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, jackpotFlash.life * 1.2)})`;
        ctx.font = '900 23px Orbitron, "Noto Sans TC", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = jackpotFlash.tide ? 'rgba(45, 212, 191, 0.95)' : 'rgba(251, 191, 36, 0.95)';
        ctx.shadowBlur = 18;
        ctx.fillText(
          jackpotFlash.tide
            ? `潮湧彩池！+${Math.round(jackpotFlash.amount)}`
            : `彩池爆開！+${Math.round(jackpotFlash.amount)}`,
          SHELF_W / 2,
          SHELF_LEN * 0.42,
        );
        ctx.restore();

        jackpotFlash.life -= reducedMotion ? 0.06 : 0.024;
        if (jackpotFlash.life <= 0) jackpotFlash = null;
      }

      drawChute(
        ctx,
        chuteXRef.current,
        s.cooldown > 0,
        s.config.physics,
        s.pusherTick ?? s.tick,
        specialRef.current,
        feverOn,
      );

      ctx.restore();

      if (paused) {
        ctx.fillStyle = 'rgba(6, 8, 18, 0.62)';
        ctx.fillRect(0, 0, cssW, cssH);
      }
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [stateRef, chuteXRef, paused, reducedMotion]);

  return <canvas ref={canvasRef} className="w-full h-full block touch-none" aria-label="幣潮台面" />;
}
