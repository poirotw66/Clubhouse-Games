// Canvas toy silhouettes — readable characters with wind-up tells + high/low guards.

import { drawFighterBody, type CharacterDef } from './characters';
import type { ActiveAttack, Height, PunchPhase } from './combat';

export const BOXER_WIDTH = 60;
export const BOXER_HEIGHT = 120;

export type DrawAction =
  | 'IDLE'
  | 'JAB'
  | 'HOOK'
  | 'SIGNATURE'
  | 'BLOCK'
  | 'DODGE'
  | 'HIT'
  | 'KO'
  | 'PARRY'
  | 'STAGGER';

export interface DrawBoxerState {
  x: number;
  y: number;
  facing: 1 | -1;
  action: DrawAction;
  actionTimer: number;
  character: CharacterDef;
  height: Height;
  attack: ActiveAttack | null;
  stunRatio?: number;
  opponentId?: string;
  scale?: number;
  corner?: 'red' | 'blue';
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
}

function drawAccessory(
  ctx: CanvasRenderingContext2D,
  id: CharacterDef['id'],
  accent: string,
  facing: 1 | -1,
): void {
  ctx.fillStyle = accent;
  if (id === 'bunny') {
    roundRect(ctx, -18, -BOXER_HEIGHT / 2 - 58, 10, 32, 5);
    ctx.fill();
    roundRect(ctx, 8, -BOXER_HEIGHT / 2 - 58, 10, 32, 5);
    ctx.fill();
  } else if (id === 'bear') {
    ctx.beginPath();
    ctx.arc(-18, -BOXER_HEIGHT / 2 - 28, 10, 0, Math.PI * 2);
    ctx.arc(18, -BOXER_HEIGHT / 2 - 28, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'bot') {
    ctx.fillRect(-2, -BOXER_HEIGHT / 2 - 48, 4, 18);
    ctx.beginPath();
    ctx.arc(0, -BOXER_HEIGHT / 2 - 52, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'dino') {
    ctx.beginPath();
    ctx.moveTo(-8, -BOXER_HEIGHT / 2 - 28);
    ctx.lineTo(0, -BOXER_HEIGHT / 2 - 52);
    ctx.lineTo(8, -BOXER_HEIGHT / 2 - 28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accent;
    roundRect(ctx, facing === 1 ? 8 : -28, -BOXER_HEIGHT / 2 - 18, 20, 12, 4);
    ctx.fill();
  }
}

function phaseProgress(attack: ActiveAttack): number {
  const p = attack.profile;
  if (attack.phase === 'windup') return 1 - attack.phaseTimer / Math.max(0.001, p.windup);
  if (attack.phase === 'active') return 1 - attack.phaseTimer / Math.max(0.001, p.active);
  return 1 - attack.phaseTimer / Math.max(0.001, p.recovery);
}

function gloveY(height: Height, crouch = 0): number {
  return height === 'low' ? 14 + crouch : -24 + crouch;
}

/** Draw a glossy 3D-shaded toy boxing glove with cuff band and specular highlight. */
function drawGlossyGlove(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  facing: 1 | -1,
  glowColor?: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 16;
  }

  // Cuff behind the glove
  ctx.fillStyle = '#0f172a';
  roundRect(ctx, facing === 1 ? -radius * 1.15 : radius * 0.25, -radius * 0.65, radius * 0.9, radius * 1.3, 5);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  roundRect(ctx, facing === 1 ? -radius * 1.05 : radius * 0.35, -radius * 0.55, radius * 0.65, radius * 1.1, 4);
  ctx.fill();

  // Main padded glove sphere with 3D radial highlight
  const grad = ctx.createRadialGradient(
    -facing * radius * 0.2,
    -radius * 0.35,
    radius * 0.15,
    0,
    0,
    radius * 1.1,
  );
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.28, color);
  grad.addColorStop(0.85, color);
  grad.addColorStop(1, '#0f172a');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.08, radius * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 2.2;
  ctx.strokeStyle = glowColor ?? 'rgba(15, 23, 42, 0.85)';
  ctx.stroke();

  // Glossy specular shine dot
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.ellipse(facing * radius * 0.15, -radius * 0.38, radius * 0.36, radius * 0.18, -0.3 * facing, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** High-contrast pill callout so height & unblockable tells are always readable over any backdrop. */
function drawBadgePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bgColor: string,
  borderColor: string,
  textColor = '#ffffff',
): void {
  ctx.save();
  ctx.font = '900 12px sans-serif';
  const metrics = ctx.measureText(text);
  const padX = 8;
  const w = Math.max(30, metrics.width + padX * 2);
  const h = 22;
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 6;
  ctx.fillStyle = bgColor;
  roundRect(ctx, x - w / 2, y - h / 2, w, h, 11);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

function drawWindupTell(
  ctx: CanvasRenderingContext2D,
  facing: 1 | -1,
  height: Height,
  progress: number,
  gloveColor: string,
  kind: string,
  unblockable: boolean,
): void {
  const pull = 22 + progress * (kind === 'signature' ? 36 : kind === 'hook' ? 28 : 18);
  const y = gloveY(height);
  const gx = -facing * pull;
  const radius = kind === 'signature' ? 20 : kind === 'hook' ? 18 : 15;
  const glow = unblockable
    ? '#e879f9'
    : height === 'high'
      ? '#38bdf8'
      : '#fb923c';

  ctx.save();
  // Coiled charge ring around the pulled-back glove
  ctx.strokeStyle = unblockable
    ? `rgba(232,121,249,${0.4 + progress * 0.55})`
    : height === 'high'
      ? `rgba(56,189,248,${0.3 + progress * 0.5})`
      : `rgba(251,146,60,${0.3 + progress * 0.5})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(gx, y, radius + 6 + (1 - progress) * 14, 0, Math.PI * 2);
  ctx.stroke();

  // Motion charge lines behind the coiled glove
  ctx.strokeStyle = `rgba(255,255,255,${0.25 + progress * 0.55})`;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (const dy of [-7, 0, 7]) {
    ctx.beginPath();
    ctx.moveTo(gx - facing * (radius + 6), y + dy);
    ctx.lineTo(gx - facing * (radius + 20 + progress * 10), y + dy);
    ctx.stroke();
  }

  drawGlossyGlove(ctx, gx, y, radius, gloveColor, facing, glow);
  ctx.restore();
}

function drawActivePunch(
  ctx: CanvasRenderingContext2D,
  facing: 1 | -1,
  height: Height,
  progress: number,
  gloveColor: string,
  accentColor: string,
  kind: string,
  unblockable: boolean,
): void {
  const y = gloveY(height);
  const glow = unblockable ? '#e879f9' : kind === 'hook' ? '#fbbf24' : '#38bdf8';

  ctx.save();
  if (kind === 'jab') {
    const ext = progress < 0.45 ? (progress / 0.45) * 78 : 78 - ((progress - 0.45) / 0.55) * 78;
    const gx = facing * (24 + ext);

    // Speed smear trail
    const trail = ctx.createLinearGradient(facing * 12, y, gx, y);
    trail.addColorStop(0, 'rgba(255,255,255,0)');
    trail.addColorStop(0.55, `${accentColor}aa`);
    trail.addColorStop(1, 'rgba(255,255,255,0.85)');
    ctx.strokeStyle = trail;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(facing * 12, y);
    ctx.lineTo(gx, y);
    ctx.stroke();

    drawGlossyGlove(ctx, gx, y, 17, gloveColor, facing, glow);
  } else {
    // Sweeping Hook / Signature punch with dramatic curved arc smear
    const swing = Math.min(1, progress * 1.15);
    const angle = -0.75 + swing * (Math.PI * 0.95);
    const radius = kind === 'signature' ? 74 : 66;
    const gx = facing * (14 + Math.sin(swing * Math.PI * 0.85) * radius);
    const gy = y + (height === 'low' ? 10 : -4) - Math.cos(angle) * (height === 'low' ? 12 : 22) * 0.45;

    ctx.strokeStyle = unblockable ? 'rgba(232,121,249,0.75)' : 'rgba(251,191,36,0.7)';
    ctx.lineWidth = kind === 'signature' ? 18 : 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(facing * 4, y + (height === 'low' ? 12 : -10));
    ctx.quadraticCurveTo(facing * (radius * 0.65), y - (height === 'low' ? -18 : 26), gx, gy);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.stroke();

    drawGlossyGlove(ctx, gx, gy, kind === 'signature' ? 23 : 20, gloveColor, facing, glow);
  }
  ctx.restore();
}

function drawGuardShield(
  ctx: CanvasRenderingContext2D,
  facing: 1 | -1,
  height: Height,
  gloveColor: string,
): void {
  const isHigh = height === 'high';
  const y = isHigh ? -26 : 16;
  const x = facing * 34;
  const primary = isHigh ? '#38bdf8' : '#fb923c';
  const fill = isHigh ? 'rgba(56, 189, 248, 0.24)' : 'rgba(251, 146, 60, 0.24)';

  ctx.save();
  // Energy guard arc in front of guarded zone
  ctx.shadowColor = primary;
  ctx.shadowBlur = 14;
  ctx.fillStyle = fill;
  ctx.strokeStyle = primary;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  if (facing === 1) {
    ctx.arc(x - 10, y, 28, -Math.PI * 0.42, Math.PI * 0.42);
  } else {
    ctx.arc(x + 10, y, 28, Math.PI - Math.PI * 0.42, Math.PI + Math.PI * 0.42);
  }
  ctx.stroke();

  // Raised/tucked guard gloves
  drawGlossyGlove(ctx, x - facing * 4, y - 4, 15, gloveColor, facing, primary);
  drawGlossyGlove(ctx, x - facing * 12, y + 8, 14, gloveColor, facing);

  drawBadgePill(
    ctx,
    x + facing * 12,
    y - 32,
    isHigh ? '上擋' : '下擋',
    isHigh ? 'rgba(14, 116, 144, 0.92)' : 'rgba(154, 52, 18, 0.92)',
    primary,
  );
  ctx.restore();
}

export function drawToyBoxer(ctx: CanvasRenderingContext2D, b: DrawBoxerState): void {
  const char = b.character;
  const scale = b.scale ?? 1;
  ctx.save();

  const isCrouching = b.height === 'low' && (b.action === 'IDLE' || b.action === 'BLOCK');
  const crouch = isCrouching ? 16 * scale : 0;
  const now = Date.now();
  const bounce = b.action === 'KO' ? 0 : Math.sin(now / 180 + (b.facing === 1 ? 0 : 1.6)) * 2.5 * scale;

  ctx.translate(b.x + BOXER_WIDTH / 2, b.y + BOXER_HEIGHT / 2);

  // Grounded contact shadow + red/blue corner mat ring
  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
  ctx.beginPath();
  const shadowScale = b.action === 'DODGE' ? 1.25 : b.action === 'KO' ? 1.45 : 1;
  ctx.ellipse(0, BOXER_HEIGHT / 2 + 2, 46 * shadowScale * scale, 12 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  if (b.corner) {
    ctx.strokeStyle = b.corner === 'red' ? 'rgba(244, 63, 94, 0.58)' : 'rgba(59, 130, 246, 0.58)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, BOXER_HEIGHT / 2 + 2, 50 * shadowScale * scale, 13.5 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Apply lively action posture transforms around the feet pivot
  let bodyOffsetX = 0;
  let bodyOffsetY = bounce + crouch;
  let bodyRotate = 0;
  let scaleX = 1;
  let scaleY = 1;

  if (b.action === 'IDLE') {
    const breath = Math.sin(now / 180 + (b.facing === 1 ? 0 : 1.6));
    scaleX = isCrouching ? 1.07 : 1 - breath * 0.025;
    scaleY = isCrouching ? 0.89 : 1 + breath * 0.025;
  } else if (b.action === 'BLOCK') {
    bodyOffsetX = -b.facing * 5 * scale;
    scaleX = isCrouching ? 1.08 : 1.02;
    scaleY = isCrouching ? 0.88 : 0.96;
  } else if (b.action === 'HIT') {
    bodyOffsetX = (Math.random() * 7 - 3.5) - b.facing * 8;
    bodyOffsetY += Math.random() * 5 - 2.5;
    bodyRotate = b.facing * -0.18;
  } else if (b.action === 'KO') {
    const elapsed = 2.0 - b.actionTimer;
    const fallProgress = Math.min(1, Math.max(0, elapsed / 0.75));
    bodyRotate = b.facing * (-Math.PI / 2) * fallProgress;
    bodyOffsetY = (BOXER_HEIGHT / 2 - 14) * fallProgress;
    bodyOffsetX = -b.facing * 26 * fallProgress;
  } else if (b.action === 'PARRY') {
    bodyRotate = b.facing * -0.07;
    scaleX = 1.05;
    scaleY = 1.03;
  } else if (b.action === 'STAGGER') {
    bodyRotate = b.facing * -0.26 + Math.sin(now / 70) * 0.06;
    bodyOffsetX = Math.sin(now / 55) * 4;
  } else if (b.action === 'DODGE') {
    const progress = b.actionTimer > 0 ? 1 - b.actionTimer / 0.3 : 0;
    const dip = Math.sin(progress * Math.PI);
    bodyOffsetY += 24 * dip * scale;
    bodyOffsetX = -b.facing * 18 * dip * scale;
    bodyRotate = -b.facing * 0.22 * dip;
  } else if (b.attack && (b.action === 'JAB' || b.action === 'HOOK' || b.action === 'SIGNATURE')) {
    const progress = phaseProgress(b.attack);
    if (b.attack.phase === 'windup') {
      const coil = Math.min(1, progress);
      bodyOffsetX = -b.facing * (b.attack.kind === 'jab' ? 8 : 15) * coil * scale;
      bodyOffsetY += (b.attack.height === 'low' ? 14 : 4) * coil * scale;
      bodyRotate = -b.facing * (b.attack.kind === 'jab' ? 0.08 : 0.16) * coil;
      scaleX = 1 - coil * 0.04;
      scaleY = 1 + coil * 0.03;
    } else if (b.attack.phase === 'active') {
      const lunge = Math.sin(Math.min(1, progress) * Math.PI);
      bodyOffsetX = b.facing * (b.attack.kind === 'jab' ? 14 : 22) * (0.45 + lunge * 0.55) * scale;
      bodyOffsetY += (b.attack.height === 'low' ? 12 : -2) * scale;
      bodyRotate = b.facing * (b.attack.kind === 'jab' ? 0.09 : 0.16);
      scaleX = 1.06;
      scaleY = 0.96;
    } else {
      const rec = 1 - Math.min(1, progress);
      bodyOffsetX = b.facing * 10 * rec * scale;
      bodyRotate = b.facing * 0.08 * rec;
    }
  }

  ctx.translate(bodyOffsetX, bodyOffsetY);
  ctx.rotate(bodyRotate);

  // Dodge speed afterimage ghost
  if (b.action === 'DODGE') {
    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.translate(b.facing * 20 * scale, -10 * scale);
    ctx.scale(b.facing * scaleX, scaleY);
    drawFighterBody(ctx, char.id, BOXER_WIDTH, BOXER_HEIGHT, b.opponentId, {
      tintColor: '#38bdf8',
      tintAlpha: 0.75,
      scale,
    });
    ctx.restore();
  }

  const flashHit = b.action === 'HIT';
  const isStagger = b.action === 'STAGGER';
  const isParry = b.action === 'PARRY';

  ctx.save();
  ctx.scale(b.facing * scaleX, scaleY);
  ctx.shadowColor = isParry
    ? 'rgba(96, 165, 250, 0.9)'
    : flashHit
      ? 'rgba(255, 255, 255, 0.85)'
      : 'rgba(2, 6, 23, 0.7)';
  ctx.shadowBlur = isParry ? 22 : flashHit ? 18 : 10;
  ctx.shadowOffsetY = isParry || flashHit ? 0 : 4;

  const usedPlate = drawFighterBody(ctx, char.id, BOXER_WIDTH, BOXER_HEIGHT, b.opponentId, {
    tintColor: flashHit ? '#ffffff' : isStagger ? '#60a5fa' : isParry ? '#93c5fd' : undefined,
    tintAlpha: flashHit ? 0.72 : isStagger ? 0.42 : isParry ? 0.25 : 0,
    scale,
  });
  ctx.restore();

  if (!usedPlate) {
    // Fallback procedural silhouette only while sprite is still loading
    ctx.fillStyle = char.body;
    if (flashHit) {
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#ffffff';
    } else if (isParry) {
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#60a5fa';
    } else if (isStagger) {
      ctx.fillStyle = '#71717a';
    }
    roundRect(ctx, -BOXER_WIDTH / 2, -BOXER_HEIGHT / 2, BOXER_WIDTH, BOXER_HEIGHT, 14);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = char.head;
    roundRect(ctx, -18, -BOXER_HEIGHT / 2 - 32, 36, 34, 12);
    ctx.fill();
    drawAccessory(ctx, char.id, char.accent, b.facing);

    ctx.fillStyle = '#0f172a';
    const eyeX = b.facing === 1 ? 4 : -12;
    ctx.fillRect(eyeX, -BOXER_HEIGHT / 2 - 18, 6, 6);
    ctx.fillRect(eyeX + (b.facing === 1 ? 10 : -10), -BOXER_HEIGHT / 2 - 18, 6, 6);
  } else if (isParry) {
    // Glowing blue parry aura ring around the toy boxer
    ctx.save();
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.92)';
    ctx.shadowColor = '#3b82f6';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, -14 * scale, 56 * scale, 78 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle low-stance badge near boots when actively crouching in IDLE
  if (isCrouching && b.action === 'IDLE') {
    drawBadgePill(ctx, 0, BOXER_HEIGHT / 2 - 6, '下段', 'rgba(154, 52, 18, 0.88)', '#fb923c', '#ffedd5');
  }

  // Stun warning ring above the head
  if ((b.stunRatio ?? 0) > 0.55) {
    const alpha = 0.4 + (b.stunRatio! - 0.55) * 1.25;
    ctx.save();
    ctx.strokeStyle = `rgba(250, 204, 21, ${Math.min(1, alpha)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -BOXER_HEIGHT / 2 - 42 * scale, (26 + b.stunRatio! * 10) * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Dizzy / KO orbiting stars above head
  if (b.action === 'KO' || b.action === 'HIT' || b.action === 'STAGGER') {
    const starsCount = b.action === 'KO' ? 5 : b.action === 'STAGGER' ? 4 : 3;
    const radius = (b.action === 'STAGGER' ? 32 : 42) * scale;
    const time = performance.now() / 190;
    for (let i = 0; i < starsCount; i++) {
      const angle = time + (i * Math.PI * 2) / starsCount;
      const sx = Math.cos(angle) * radius;
      const sy = Math.sin(angle) * radius * 0.28 - 88 * scale;
      ctx.fillStyle = b.action === 'STAGGER' ? '#60a5fa' : '#fde047';
      ctx.beginPath();
      ctx.arc(sx, sy, 4 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const gloveColor = char.glove;
  const attack = b.attack;

  if (attack && (b.action === 'JAB' || b.action === 'HOOK' || b.action === 'SIGNATURE')) {
    const progress = phaseProgress(attack);
    const unblockable = attack.kind === 'signature' || Boolean(attack.profile.unblockable);
    if (attack.phase === 'windup') {
      drawWindupTell(ctx, b.facing, attack.height, progress, gloveColor, attack.kind, unblockable);
      // High-contrast floating tell pill positioned cleanly above/in front so it's never occluded
      const badgeX = b.facing * 42 * scale;
      const badgeY = (attack.height === 'high' ? -66 : -6) * scale;
      drawBadgePill(
        ctx,
        badgeX,
        badgeY,
        attack.height === 'high' ? '↑ 上' : '↓ 下',
        attack.height === 'high' ? 'rgba(14, 116, 144, 0.95)' : 'rgba(154, 52, 18, 0.95)',
        attack.height === 'high' ? '#38bdf8' : '#fb923c',
      );
      if (unblockable) {
        drawBadgePill(
          ctx,
          badgeX,
          badgeY - 26,
          '⚡ 閃避!',
          'rgba(134, 25, 143, 0.96)',
          '#f0abfc',
          '#fdf4ff',
        );
      }
    } else if (attack.phase === 'active') {
      drawActivePunch(ctx, b.facing, attack.height, progress, gloveColor, char.accent, attack.kind, unblockable);
    } else {
      drawActivePunch(
        ctx,
        b.facing,
        attack.height,
        0.82 + progress * 0.18,
        gloveColor,
        char.accent,
        attack.kind === 'jab' ? 'jab' : 'hook',
        unblockable,
      );
    }
  } else if (b.action === 'BLOCK') {
    drawGuardShield(ctx, b.facing, b.height, gloveColor);
  } else if (!usedPlate && (b.action === 'IDLE' || b.action === 'DODGE')) {
    // Only draw fallback idle gloves if transparent sprite is not yet loaded
    const y = gloveY(b.height === 'low' ? 'low' : 'high');
    drawGlossyGlove(ctx, b.facing * 24, y, 13, gloveColor, b.facing);
    drawGlossyGlove(ctx, -b.facing * 20, y, 13, gloveColor, b.facing);
  }

  ctx.restore();
}

/**
 * Render an individual high-velocity spark line with glowing core and directional tail.
 */
export function drawSparkLine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string,
  alpha = 1,
  lineLength = 16,
  lineWidth = 2.5,
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  const speed = Math.hypot(vx, vy);
  const dirX = speed > 0.001 ? vx / speed : 1;
  const dirY = speed > 0.001 ? vy / speed : 0;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - dirX * lineLength, y - dirY * lineLength);
  ctx.stroke();
  ctx.restore();
}

export interface SparkParticleLike {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  kind?: string;
  lineLength?: number;
  lineWidth?: number;
}

/**
 * Render radiant golden/red counter impact spark lines radiating outward (Sakurai fx-005 / gameplay-core-001).
 */
export function drawCounterSparkLines(
  ctx: CanvasRenderingContext2D,
  particles: SparkParticleLike[],
): void {
  for (const p of particles) {
    if (p.kind === 'spark') {
      drawSparkLine(
        ctx,
        p.x,
        p.y,
        p.vx,
        p.vy,
        p.color,
        p.life,
        p.lineLength ?? 16,
        p.lineWidth ?? 2.5,
      );
    }
  }
}

export type { PunchPhase };
