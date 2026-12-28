import React, { useEffect, useRef } from 'react';
import {
  bossPortraitImage,
  bossSpriteImage,
  craftSpriteImage,
  preloadGameAssets,
  starfieldImage,
} from '../game/assets';
import { bossFor } from '../game/cards';
import { FIELD_H, FIELD_W, FRAGMENT_ARM_SEC } from '../game/constants';
import { craftById, DEFAULT_CRAFT_ID } from '../game/crafts';
import { grazeRadius, hitboxRadius, parryRadius, rangeDamageMult } from '../game/engine';
import type { JuiceState, SpellCutIn } from '../game/juice';
import type { Bullet, CaptureBanner, Enemy, FxBeam, PowerFragment, RunState } from '../game/types';

interface Props {
  stateRef: React.MutableRefObject<RunState | null>;
  juiceRef: React.MutableRefObject<JuiceState>;
  paused: boolean;
  /** When true, skip shake / particle motion (prefers-reduced-motion). */
  reduceMotion: boolean;
}

interface Star {
  x: number;
  y: number;
  r: number;
  a: number;
  speed: number;
}

interface TrailPoint {
  x: number;
  y: number;
  life: number;
}

function buildStars(count: number): Star[] {
  // Deterministic starfield so the abyss looks the same every run start.
  let seed = 0x9e3779b9;
  const next = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: next() * FIELD_W,
      y: next() * FIELD_H,
      r: 0.4 + next() * 1.5,
      a: 0.22 + next() * 0.62,
      speed: 14 + next() * 48,
    });
  }
  return stars;
}

function drawAbyss(
  ctx: CanvasRenderingContext2D,
  stage: number,
  elapsed: number,
  stars: Star[],
  overdriveLeft: number,
  reduceMotion: boolean,
): void {
  const boss = bossFor(stage);
  const bg = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  if (overdriveLeft > 0) {
    bg.addColorStop(0, '#070c1e');
    bg.addColorStop(0.4, '#101d35');
    bg.addColorStop(0.78, '#1a1e38');
    bg.addColorStop(1, '#261b12');
  } else {
    bg.addColorStop(0, boss.stageBg[0]);
    bg.addColorStop(0.36, boss.stageBg[1]);
    bg.addColorStop(0.72, boss.stageBg[2]);
    bg.addColorStop(1, boss.stageBg[3]);
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  // Seamless vertically scrolling deep-abyss starfield texture (kept dark for bullet contrast).
  const starTex = starfieldImage();
  if (starTex) {
    const texH = FIELD_W * (starTex.naturalHeight / Math.max(1, starTex.naturalWidth));
    const scrollRate = overdriveLeft > 0 ? 12 : 28;
    const scrollY = reduceMotion ? 0 : (elapsed * scrollRate) % texH;
    ctx.save();
    ctx.globalAlpha = overdriveLeft > 0 ? 0.34 : 0.48;
    ctx.drawImage(starTex, 0, scrollY - texH, FIELD_W, texH);
    ctx.drawImage(starTex, 0, scrollY, FIELD_W, texH);
    if (scrollY + texH < FIELD_H) {
      ctx.drawImage(starTex, 0, scrollY + texH, FIELD_W, texH);
    }
    ctx.restore();
  }

  const pulse = 0.5 + 0.5 * Math.sin(elapsed * (overdriveLeft > 0 ? 4.2 : 0.7));
  const hue = boss.accentHue;

  const nebula = ctx.createRadialGradient(
    FIELD_W * 0.26,
    FIELD_H * 0.18,
    8,
    FIELD_W * 0.26,
    FIELD_H * 0.18,
    240,
  );
  nebula.addColorStop(
    0,
    overdriveLeft > 0
      ? `rgba(251, 191, 36, ${0.22 + pulse * 0.1})`
      : `hsla(${hue}, 82%, 58%, ${0.15 + pulse * 0.06})`,
  );
  nebula.addColorStop(1, `hsla(${hue}, 82%, 58%, 0)`);
  ctx.fillStyle = nebula;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  const nebula2 = ctx.createRadialGradient(
    FIELD_W * 0.78,
    FIELD_H * 0.62,
    6,
    FIELD_W * 0.78,
    FIELD_H * 0.62,
    230,
  );
  const secondaryHue = (hue + 145) % 360;
  nebula2.addColorStop(
    0,
    overdriveLeft > 0
      ? `rgba(34, 211, 238, ${0.24 + (1 - pulse) * 0.08})`
      : `hsla(${secondaryHue}, 75%, 54%, ${0.11 + (1 - pulse) * 0.05})`,
  );
  nebula2.addColorStop(1, `hsla(${secondaryHue}, 75%, 54%, 0)`);
  ctx.fillStyle = nebula2;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  const starTime = reduceMotion ? 0 : overdriveLeft > 0 ? elapsed * 0.42 : elapsed;
  for (const star of stars) {
    const y = (star.y + starTime * star.speed) % FIELD_H;
    const twinkle = reduceMotion ? 0.85 : 0.72 + 0.28 * Math.sin(elapsed * 3.1 + star.x);
    ctx.beginPath();
    ctx.arc(star.x, y, star.r, 0, Math.PI * 2);
    ctx.fillStyle =
      overdriveLeft > 0
        ? `rgba(254, 240, 138, ${star.a * twinkle})`
        : `rgba(226, 232, 240, ${star.a * twinkle})`;
    ctx.fill();
  }

  // Side depth vignette so the battlefield reads like a framed arcade tube.
  const left = ctx.createLinearGradient(0, 0, 34, 0);
  left.addColorStop(0, 'rgba(2, 4, 16, 0.76)');
  left.addColorStop(1, 'rgba(2, 4, 16, 0)');
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, 34, FIELD_H);
  const right = ctx.createLinearGradient(FIELD_W, 0, FIELD_W - 34, 0);
  right.addColorStop(0, 'rgba(2, 4, 16, 0.76)');
  right.addColorStop(1, 'rgba(2, 4, 16, 0)');
  ctx.fillStyle = right;
  ctx.fillRect(FIELD_W - 34, 0, 34, FIELD_H);

  ctx.strokeStyle =
    overdriveLeft > 0
      ? `rgba(251, 191, 36, ${0.5 + pulse * 0.3})`
      : `hsla(${hue}, 80%, 66%, 0.22)`;
  ctx.lineWidth = overdriveLeft > 0 ? 3.5 : 2;
  ctx.strokeRect(1, 1, FIELD_W - 2, FIELD_H - 2);
}

function drawOverdriveVignette(ctx: CanvasRenderingContext2D, s: RunState): void {
  if (s.overdriveLeft <= 0) return;
  const pulse = 0.5 + 0.5 * Math.sin(s.elapsed * 9);
  const fade = Math.min(1, s.overdriveLeft / 0.6);
  const alpha = (0.18 + pulse * 0.12) * fade;

  // Golden-cyan vignette around the field border (pure gradients/rects, zero arc calls).
  const topGrad = ctx.createLinearGradient(0, 0, 0, 72);
  topGrad.addColorStop(0, `rgba(251, 191, 36, ${alpha})`);
  topGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, FIELD_W, 72);

  const botGrad = ctx.createLinearGradient(0, FIELD_H, 0, FIELD_H - 72);
  botGrad.addColorStop(0, `rgba(34, 211, 238, ${alpha})`);
  botGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, FIELD_H - 72, FIELD_W, 72);

  const leftGrad = ctx.createLinearGradient(0, 0, 44, 0);
  leftGrad.addColorStop(0, `rgba(34, 211, 238, ${alpha * 0.85})`);
  leftGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, 44, FIELD_H);

  const rightGrad = ctx.createLinearGradient(FIELD_W, 0, FIELD_W - 44, 0);
  rightGrad.addColorStop(0, `rgba(251, 191, 36, ${alpha * 0.85})`);
  rightGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(FIELD_W - 44, 0, 44, FIELD_H);

  ctx.save();
  ctx.font = '800 10px Orbitron, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = `rgba(254, 240, 138, ${0.86 * fade})`;
  ctx.fillText(`✦ 深淵爆發 ${s.overdriveLeft.toFixed(1)}s`, 12, FIELD_H - 12);
  ctx.restore();
}

function drawFragment(ctx: CanvasRenderingContext2D, f: PowerFragment): void {
  const isStar = f.kind === 'star';
  const armed = isStar ? f.age >= 0.12 : f.age >= FRAGMENT_ARM_SEC;
  const pulse = 0.85 + Math.sin(f.age * (isStar ? 14 : 8)) * 0.15;
  ctx.save();
  ctx.translate(f.x, f.y);

  if (isStar) {
    const outer = 7.5 * pulse;
    const inner = 2.6 * pulse;
    ctx.rotate(f.age * 4.5);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (Math.PI * i) / 4;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#fde047';
    ctx.fill();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.95)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else {
    const size = (armed ? 6 : 4) * pulse;
    ctx.rotate(f.age * 2.2);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.7, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.7, 0);
    ctx.closePath();
    ctx.fillStyle = armed ? '#fde68a' : 'rgba(253, 230, 138, 0.45)';
    ctx.fill();
    if (armed) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFxBeams(ctx: CanvasRenderingContext2D, beams: readonly FxBeam[]): void {
  for (const beam of beams) {
    const t = Math.max(0, Math.min(1, beam.life / Math.max(0.01, beam.maxLife)));
    ctx.save();
    if (beam.kind === 'parry') {
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      ctx.lineTo(beam.x2, beam.y2);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.42 * t})`;
      ctx.lineWidth = 7 * t + 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      ctx.lineTo(beam.x2, beam.y2);
      ctx.strokeStyle = `rgba(254, 249, 195, ${0.95 * t})`;
      ctx.lineWidth = 2.6 * t + 1;
      ctx.stroke();
    } else {
      const segments = 6;
      const dx = beam.x2 - beam.x1;
      const dy = beam.y2 - beam.y1;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;

      const traceBolt = () => {
        ctx.beginPath();
        ctx.moveTo(beam.x1, beam.y1);
        for (let i = 1; i < segments; i++) {
          const frac = i / segments;
          const jitter = Math.sin(beam.id * 17.3 + i * 3.7) * 14 * (1 - Math.abs(frac - 0.5));
          ctx.lineTo(beam.x1 + dx * frac + nx * jitter, beam.y1 + dy * frac + ny * jitter);
        }
        ctx.lineTo(beam.x2, beam.y2);
      };

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      traceBolt();
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.48 * t})`;
      ctx.lineWidth = 5.5 * t + 1.5;
      ctx.stroke();

      traceBolt();
      ctx.strokeStyle = `rgba(224, 242, 254, ${0.96 * t})`;
      ctx.lineWidth = 2 * t + 0.8;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawShockwaves(ctx: CanvasRenderingContext2D, juice: JuiceState): void {
  for (const w of juice.shockwaves) {
    const t = Math.max(0, Math.min(1, w.life / Math.max(0.01, w.maxLife)));
    ctx.save();
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${w.hue}, 95%, 72%, ${0.28 * t})`;
    ctx.lineWidth = w.lineWidth * 2.4 * t + 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${w.hue}, 100%, 88%, ${0.82 * t})`;
    ctx.lineWidth = Math.max(1, w.lineWidth * t);
    ctx.stroke();
    ctx.restore();
  }
}

function drawCaptureBanner(ctx: CanvasRenderingContext2D, banner: CaptureBanner | null): void {
  if (!banner || banner.timer <= 0) return;
  const elapsed = banner.maxTimer - banner.timer;
  const enter = Math.min(1, elapsed / 0.18);
  const exit = Math.min(1, banner.timer / 0.45);
  const alpha = enter * exit;
  const y = 78 - (1 - enter) * 16;

  ctx.save();
  ctx.globalAlpha = alpha;
  const w = 276;
  const h = 46;
  const x0 = FIELD_W / 2 - w / 2;

  const grad = ctx.createLinearGradient(x0, y, x0 + w, y);
  grad.addColorStop(0, 'rgba(12, 16, 36, 0.92)');
  grad.addColorStop(0.5, 'rgba(66, 32, 6, 0.94)');
  grad.addColorStop(1, 'rgba(12, 16, 36, 0.92)');

  ctx.fillStyle = grad;
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.92)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x0, y, w, h, 10);
  } else {
    ctx.rect(x0, y, w, h);
  }
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = '900 15px "Noto Sans TC", Orbitron, sans-serif';
  ctx.fillStyle = '#fef08a';
  ctx.fillText(banner.text, FIELD_W / 2, y + 21);

  if (banner.subtext) {
    ctx.font = '700 10px "Noto Sans TC", sans-serif';
    ctx.fillStyle = '#a5f3fc';
    ctx.fillText(`${banner.subtext}・無傷無靈擊突破 +45% 爆發槽`, FIELD_W / 2, y + 37);
  }
  ctx.restore();
}

/**
 * Non-blocking arcade Spell-Card Declaration cut-in strip (uses zero ctx.arc calls).
 * Appears cleanly near the upper-middle field whenever a boss opens or changes spell cards.
 */
function drawSpellCutIn(ctx: CanvasRenderingContext2D, cutIn: SpellCutIn | null): void {
  if (!cutIn || cutIn.timer <= 0) return;
  const elapsed = cutIn.maxTimer - cutIn.timer;
  const enter = Math.min(1, elapsed / 0.24);
  const exit = Math.min(1, cutIn.timer / 0.42);
  const easeEnter = 1 - (1 - enter) * (1 - enter);
  const alpha = enter * exit * 0.92;
  const slideX = (1 - easeEnter) * 44;

  ctx.save();
  ctx.globalAlpha = alpha;
  const x0 = 18 + slideX;
  const y0 = 196;
  const w = FIELD_W - 36;
  const h = 58;

  const grad = ctx.createLinearGradient(x0, y0, x0 + w, y0);
  grad.addColorStop(0, 'rgba(6, 9, 24, 0.88)');
  grad.addColorStop(0.55, 'rgba(15, 14, 38, 0.82)');
  grad.addColorStop(1, 'rgba(6, 9, 24, 0.35)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x0, y0, w, h, 10);
  } else {
    ctx.rect(x0, y0, w, h);
  }
  ctx.fill();

  ctx.strokeStyle = cutIn.accentHex;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Left accent edge bar
  ctx.fillStyle = cutIn.accentHex;
  ctx.fillRect(x0 + 3, y0 + 8, 3, h - 16);

  // Boss portrait thumbnail
  const portrait = bossPortraitImage(cutIn.bossId);
  const thumbX = x0 + 11;
  const thumbY = y0 + 7;
  const thumbSize = 44;
  if (portrait) {
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(thumbX, thumbY, thumbSize, thumbSize, 7);
    } else {
      ctx.rect(thumbX, thumbY, thumbSize, thumbSize);
    }
    ctx.clip();
    ctx.drawImage(portrait, thumbX, thumbY, thumbSize, thumbSize);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(thumbX, thumbY, thumbSize, thumbSize);
  }

  const textX = thumbX + thumbSize + 10;
  ctx.textAlign = 'left';
  ctx.font = '800 9px Orbitron, "Noto Sans TC", sans-serif';
  ctx.fillStyle = cutIn.accentHex;
  ctx.fillText(`SPELL CARD // ${cutIn.bossName}・${cutIn.bossTitle}`, textX, y0 + 17);

  ctx.font = '900 15px "Noto Sans TC", sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(cutIn.cardName, textX, y0 + 35);

  ctx.font = '500 9px "Noto Sans TC", sans-serif';
  ctx.fillStyle = 'rgba(203, 213, 225, 0.88)';
  const shortQuote = cutIn.quote.length > 27 ? `${cutIn.quote.slice(0, 26)}…` : cutIn.quote;
  ctx.fillText(shortQuote, textX, y0 + 49);

  ctx.restore();
}

/** Rotating sacred Touhou-style Spell-Card Magic Circle rendered behind active bosses. */
function drawBossMagicCircle(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  accentHue: number,
  t: number,
  reduceMotion: boolean,
): void {
  const hpFrac = e.maxHp > 0 ? Math.max(0, Math.min(1, e.hp / e.maxHp)) : 1;
  const inPhase2 = Boolean(e.card?.phases?.some((p) => hpFrac <= p.belowHpFrac));
  const circleHue = inPhase2 ? 345 : accentHue;
  const timeFrac =
    e.card && e.card.timeLimit > 0
      ? Math.max(0, Math.min(1, 1 - e.cardElapsed / e.card.timeLimit))
      : 1;

  const spin = reduceMotion ? 0 : t * (inPhase2 ? 0.95 : 0.45);
  const pulse = reduceMotion ? 1 : 0.94 + 0.06 * Math.sin(t * (inPhase2 ? 7 : 3));
  const outerR = (inPhase2 ? 64 : 58) * pulse;
  const innerR = outerR * 0.72;

  ctx.save();

  // Soft cosmic halo behind boss sprite
  const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, outerR * 1.15);
  halo.addColorStop(0, `hsla(${circleHue}, 92%, 68%, ${inPhase2 ? 0.34 : 0.24})`);
  halo.addColorStop(0.65, `hsla(${circleHue}, 85%, 54%, ${inPhase2 ? 0.14 : 0.08})`);
  halo.addColorStop(1, `hsla(${circleHue}, 85%, 50%, 0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, outerR * 1.15, 0, Math.PI * 2);
  ctx.fill();

  // Outer dashed celestial ring
  ctx.save();
  ctx.rotate(spin);
  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, Math.PI * 2);
  ctx.strokeStyle = `hsla(${circleHue}, 90%, 74%, ${inPhase2 ? 0.56 : 0.38})`;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Rotating hexagram (two overlaid triangles)
  for (let tri = 0; tri < 2; tri++) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * 2 * i) / 3 + (tri * Math.PI) / 3;
      const x = Math.cos(a) * innerR;
      const y = Math.sin(a) * innerR;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = `hsla(${circleHue}, 95%, 78%, ${inPhase2 ? 0.45 : 0.28})`;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();

  // Counter-rotating inner runic ring
  ctx.save();
  ctx.rotate(-spin * 1.35);
  ctx.beginPath();
  ctx.arc(0, 0, innerR * 0.72, 0, Math.PI * 2);
  ctx.strokeStyle = `hsla(${(circleHue + 40) % 360}, 90%, 82%, 0.34)`;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Live spell-card countdown arc around the outer rim
  if (e.card) {
    ctx.beginPath();
    ctx.arc(0, 0, outerR + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * timeFrac);
    ctx.strokeStyle =
      timeFrac < 0.22
        ? 'rgba(248, 113, 113, 0.85)'
        : `hsla(${circleHue}, 95%, 76%, ${inPhase2 ? 0.78 : 0.58})`;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  ctx.restore();
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  stage: number,
  t: number,
  bossHitFlash: number,
  reduceMotion: boolean,
): void {
  const boss = bossFor(stage);
  ctx.save();
  ctx.translate(e.x, e.y);

  if (e.isBoss) {
    drawBossMagicCircle(ctx, e, boss.accentHue, t, reduceMotion);

    const sprite = bossSpriteImage(boss.id);
    const bobY = reduceMotion ? 0 : Math.sin(t * 2.2) * 3.5;
    const sway = reduceMotion ? 0 : Math.sin(t * 1.15) * 0.04;
    ctx.translate(0, bobY);
    ctx.rotate(sway);

    if (sprite) {
      const drawSize = boss.id === 'abyss' ? 124 : boss.id === 'frost' ? 116 : 108;
      ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);

      // Crisp additive impact shimmer on hit
      if (!reduceMotion && bossHitFlash > 0.05) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.45, bossHitFlash * 0.45);
        ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.restore();
      }
    } else {
      // Fallback silhouette while sprite decodes
      const core = ctx.createRadialGradient(0, 0, 2, 0, 0, e.r);
      core.addColorStop(0, '#fce7f3');
      core.addColorStop(0.5, boss.accentHex);
      core.addColorStop(1, 'rgba(30, 12, 58, 0.9)');
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 0.9, 0, Math.PI * 2);
      ctx.fillStyle = core;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  } else {
    // Faceted stage-tinted celestial crystal drone for midway waves
    const hue = boss.accentHue;
    const r = e.r;
    const pulse = 0.85 + 0.15 * Math.sin(t * 6 + e.id);

    // Subtle energy halo
    const aura = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.65);
    aura.addColorStop(0, `hsla(${hue}, 95%, 72%, 0.36)`);
    aura.addColorStop(1, `hsla(${hue}, 95%, 60%, 0)`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
    ctx.fill();

    // Swept crystalline drone wings pointing down
    ctx.beginPath();
    ctx.moveTo(0, r * 1.25);
    ctx.lineTo(-r * 1.25, -r * 0.35);
    ctx.lineTo(-r * 0.45, -r * 0.95);
    ctx.lineTo(0, -r * 0.5);
    ctx.lineTo(r * 0.45, -r * 0.95);
    ctx.lineTo(r * 1.25, -r * 0.35);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, -r, 0, r * 1.2);
    grad.addColorStop(0, `hsl(${hue}, 55%, 30%)`);
    grad.addColorStop(0.55, `hsl(${hue}, 78%, 62%)`);
    grad.addColorStop(1, '#f8fafc');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Glowing drone core jewel
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${(hue + 25) % 360}, 100%, 92%, 0.95)`;
    ctx.fill();

    // Radial HP ring when damaged
    const hpFrac = e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 1;
    if (hpFrac < 0.98) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpFrac);
      ctx.strokeStyle = `hsla(${hue}, 95%, 74%, 0.8)`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawBossHud(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  stage: number,
  singleCard: boolean,
): void {
  const boss = bossFor(stage);
  const w = 252;
  const x0 = FIELD_W / 2 - w / 2;
  const frac = Math.max(0, e.hp / e.maxHp);
  const timeLeft = e.card ? Math.max(0, Math.ceil(e.card.timeLimit - e.cardElapsed)) : null;
  const perfectIntact = !e.cardDamaged && !e.cardBombed;
  const totalCards = singleCard ? 1 : boss.cards.length;
  const remainingCards = singleCard ? 1 : Math.max(1, boss.cards.length - e.cardIndex);

  // Sleek dark obsidian HUD plate
  ctx.fillStyle = 'rgba(8, 7, 22, 0.9)';
  ctx.strokeStyle = perfectIntact ? 'rgba(251, 191, 36, 0.65)' : `${boss.accentHex}88`;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x0 - 8, 6, w + 16, 42, 7);
  } else {
    ctx.rect(x0 - 8, 6, w + 16, 42);
  }
  ctx.fill();
  ctx.stroke();

  // Boss name & Spell card title
  ctx.font = 'bold 10px "Noto Sans TC", monospace, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  const badge = perfectIntact ? '★ ' : '';
  ctx.fillText(e.card?.name ? `${badge}${boss.name} · ${e.card.name}` : `${boss.name}`, x0, 19);

  ctx.textAlign = 'right';
  if (timeLeft !== null) {
    ctx.fillStyle = timeLeft <= 5 ? '#f87171' : '#fbbf24';
    ctx.fillText(`${timeLeft}s · ${Math.round(frac * 100)}%`, x0 + w, 19);
  } else {
    ctx.fillStyle = boss.accentHex;
    ctx.fillText(`${Math.round(frac * 100)}%`, x0 + w, 19);
  }

  // HP track
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(x0, 24, w, 6);

  // HP gradient bar matching stage boss identity
  const bar = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  bar.addColorStop(0, '#f43f5e');
  bar.addColorStop(0.55, boss.accentHex);
  bar.addColorStop(1, '#fef08a');
  ctx.fillStyle = bar;
  ctx.fillRect(x0, 24, w * frac, 6);

  // Phase markers
  for (const phase of e.card?.phases ?? []) {
    const px = x0 + w * phase.belowHpFrac;
    const passed = frac <= phase.belowHpFrac;
    ctx.fillStyle = passed ? 'rgba(255,255,255,0.95)' : 'rgba(251,191,36,0.9)';
    ctx.fillRect(px - 1, 22, 2, 10);
  }

  // Remaining spell-card diamond pips (no ctx.arc calls!)
  const pipY = 39;
  for (let i = 0; i < totalCards; i++) {
    const px = x0 + 5 + i * 13;
    const active = i < remainingCards;
    ctx.save();
    ctx.translate(px, pipY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = active ? boss.accentHex : 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
    if (active) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-3.2, -3.2, 6.4, 6.4);
    }
    ctx.restore();
  }

  // Phase badge on right side of bottom row
  const inPhase2 = Boolean(e.card?.phases?.some((p) => frac <= p.belowHpFrac));
  ctx.textAlign = 'right';
  ctx.font = '700 8.5px Orbitron, "Noto Sans TC", sans-serif';
  ctx.fillStyle = inPhase2 ? '#fb7185' : 'rgba(203, 213, 225, 0.72)';
  ctx.fillText(inPhase2 ? 'PHASE II · 狂化彈幕' : `STAGE ${stage} · 符卡 ${e.cardIndex + 1}/${totalCards}`, x0 + w, 42);
}

function drawBullets(ctx: CanvasRenderingContext2D, bullets: Bullet[]): void {
  const buckets = new Map<number, Bullet[]>();
  for (const b of bullets) {
    const key = Math.round(b.hue / 30) * 30 + (b.isWall ? 1000 : 0);
    const list = buckets.get(key);
    if (list) list.push(b);
    else buckets.set(key, [b]);
  }

  for (const [key, list] of buckets) {
    const isWall = key >= 1000;
    const hue = key - (isWall ? 1000 : 0);

    if (!isWall) {
      ctx.beginPath();
      for (const b of list) {
        const r = b.r * 2.15;
        ctx.moveTo(b.x + r, b.y);
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = `hsla(${hue}, 100%, 62%, 0.16)`;
      ctx.fill();

      ctx.beginPath();
      for (const b of list) {
        const r = b.r * 1.55;
        ctx.moveTo(b.x + r, b.y);
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = `hsla(${hue}, 95%, 68%, 0.28)`;
      ctx.fill();
    }

    ctx.beginPath();
    for (const b of list) {
      if (isWall) {
        ctx.rect(b.x - b.r, b.y - b.r * 0.72, b.r * 2, b.r * 1.44);
      } else {
        ctx.moveTo(b.x + b.r, b.y);
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      }
    }
    ctx.fillStyle = isWall ? `hsla(${hue}, 95%, 82%, 0.98)` : `hsla(${hue}, 92%, 74%, 0.96)`;
    ctx.fill();

    // Sakurai Readability Rule: Dark outer contrast contour so bullets never disappear over flashes
    ctx.lineWidth = isWall ? 3.4 : 2.6;
    ctx.strokeStyle = 'rgba(5, 5, 15, 0.88)';
    ctx.stroke();

    ctx.lineWidth = isWall ? 2.0 : 1.2;
    ctx.strokeStyle = `hsla(${hue}, 100%, ${isWall ? 97 : 94}%, ${isWall ? 1 : 0.9})`;
    ctx.stroke();

    if (!isWall) {
      ctx.beginPath();
      for (const b of list) {
        const r = Math.max(1.2, b.r * 0.42);
        ctx.moveTo(b.x + r, b.y);
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = `hsla(${hue}, 100%, 94%, 0.98)`;
      ctx.fill();
    }
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, juice: JuiceState): void {
  for (const p of juice.particles) {
    const t = Math.max(0, p.life / p.maxLife);
    const glow = p.r * t * 2.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, glow, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${p.hue}, 95%, 68%, ${0.28 * t})`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * t, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${p.hue}, 95%, 78%, ${0.92 * t})`;
    ctx.fill();
  }
}

function drawShip(
  ctx: CanvasRenderingContext2D,
  s: RunState,
  trail: TrailPoint[],
  bankAngle: number,
  reduceMotion: boolean,
): void {
  const { px, py, focus, powerTier, craftId } = s;
  const craft = craftById(craftId || DEFAULT_CRAFT_ID);
  const hullHue = craft.hullHue;
  const beamHue = s.overdriveLeft > 0 ? 48 : craft.beamHue;

  for (let i = 0; i < trail.length; i++) {
    const p = trail[i];
    const t = p.life;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.8 + (1 - t) * 3.6, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${beamHue}, 88%, 72%, ${0.32 * t})`;
    ctx.fill();
  }

  // Overdrive radiant aura ring around the craft.
  if (s.overdriveLeft > 0) {
    const pulse = 0.65 + 0.35 * Math.sin(s.elapsed * 14);
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, 24 + pulse * 4, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(253, 224, 71, ${0.48 + pulse * 0.32})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }

  // Cosmetic muzzle beams — width/colour follow craft identity.
  const beams = Math.max(1, Math.min(7, 1 + powerTier + Math.max(0, craft.shotWidthBonus)));
  const spreadStep =
    craft.id === 'cannon' ? 10 : craft.id === 'stitch' ? 5 : craft.id === 'aegis' ? 9 : 7;
  for (let i = 0; i < beams; i++) {
    const spread = (i - (beams - 1) / 2) * spreadStep;
    const grad = ctx.createLinearGradient(px + spread, py - 16, px + spread * 0.3, 0);
    grad.addColorStop(0, `hsla(${beamHue}, 94%, 82%, 0.58)`);
    grad.addColorStop(1, `hsla(${beamHue}, 94%, 82%, 0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = focus
      ? craft.id === 'cannon'
        ? 2.4
        : 1.3
      : craft.id === 'cannon'
        ? 3.0
        : 1.9;
    ctx.beginPath();
    ctx.moveTo(px + spread, py - 16);
    ctx.lineTo(px + spread * 0.25, 8);
    ctx.stroke();
  }

  // Distinct crystalline shield-ring around 星盾・鏡反 (aegis).
  if (craft.id === 'aegis') {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(reduceMotion ? 0 : s.elapsed * 1.4);
    ctx.beginPath();
    const hexR = 23;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      const hx = Math.cos(a) * hexR;
      const hy = Math.sin(a) * hexR;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // Ship transform with smooth horizontal arcade banking
  ctx.save();
  ctx.translate(px, py);
  const bank = reduceMotion ? 0 : bankAngle;
  ctx.rotate(bank);
  ctx.scale(1 - Math.abs(bank) * 0.16, 1);

  // Dual animated plasma thruster exhaust plumes behind the nozzles
  const flicker = reduceMotion ? 0.85 : 0.72 + Math.sin(performance.now() / 36) * 0.28;
  const nozzleOffset = craft.id === 'cannon' ? 8 : craft.id === 'stitch' ? 4.5 : 6;
  const flameLen = (s.specialLeft > 0 ? 18 : 12) * flicker;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * nozzleOffset - 3.2, 15);
    ctx.lineTo(side * nozzleOffset, 15 + flameLen);
    ctx.lineTo(side * nozzleOffset + 3.2, 15);
    ctx.closePath();
    ctx.fillStyle = `hsla(${beamHue}, 95%, 68%, ${0.7 * flicker})`;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(side * nozzleOffset - 1.5, 15);
    ctx.lineTo(side * nozzleOffset, 15 + flameLen * 0.65);
    ctx.lineTo(side * nozzleOffset + 1.5, 15);
    ctx.closePath();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.88 * flicker})`;
    ctx.fill();
  }

  // Render transparent top-down starfighter sprite (or crisp fallback while loading)
  const sprite = craftSpriteImage(craft.id);
  if (sprite) {
    const drawSize = craft.id === 'cannon' || craft.id === 'aegis' ? 48 : 45;
    ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(-12, 10);
    ctx.lineTo(0, 6);
    ctx.lineTo(12, 10);
    ctx.closePath();
    ctx.fillStyle = `hsl(${hullHue}, 75%, 68%)`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

/** Active Mirror Parry golden-cyan hexagonal prism shield around aegis. */
function drawParryShield(ctx: CanvasRenderingContext2D, s: RunState): void {
  const craft = craftById(s.craftId || DEFAULT_CRAFT_ID);
  if (s.specialLeft <= 0 || craft.special.kind !== 'parry') return;
  const r = parryRadius(s);
  const pulse = 0.78 + 0.22 * Math.sin(s.elapsed * 32);

  ctx.save();
  ctx.translate(s.px, s.py);

  const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, r);
  grad.addColorStop(0, 'rgba(103, 232, 249, 0.06)');
  grad.addColorStop(0.75, `rgba(251, 191, 36, ${0.18 * pulse})`);
  grad.addColorStop(1, `rgba(254, 240, 138, ${0.42 * pulse})`);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = `rgba(253, 224, 71, ${0.88 * pulse})`;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.rotate(s.elapsed * 4.5);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * 2 * i) / 6;
    const x = Math.cos(a) * (r * 0.92);
    const y = Math.sin(a) * (r * 0.92);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.strokeStyle = `rgba(103, 232, 249, ${0.82 * pulse})`;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

/** Draws the tactical proximity reticle indicating damage falloff vs point-blank burst. */
function drawProximityArc(ctx: CanvasRenderingContext2D, s: RunState): void {
  if (s.enemies.length === 0) return;

  let nearestDist = 9999;
  for (const e of s.enemies) {
    const d = Math.hypot(e.x - s.px, e.y - s.py);
    if (e.isBoss) {
      nearestDist = d;
      break;
    }
    if (d < nearestDist) {
      nearestDist = d;
    }
  }

  const mult = rangeDamageMult(s, nearestDist);
  const isPointBlank = nearestDist <= 135 || mult >= 1.8;
  const isMid = nearestDist <= 260 && !isPointBlank;

  const arcRadius = 29;
  const startAngle = -Math.PI * 0.78;
  const endAngle = -Math.PI * 0.22;

  ctx.save();
  ctx.beginPath();
  ctx.arc(s.px, s.py, arcRadius, startAngle, endAngle);

  if (isPointBlank) {
    const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 55);
    ctx.strokeStyle = `rgba(251, 113, 133, ${pulse})`;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(s.px, s.py, arcRadius + 2.5, startAngle, endAngle);
    ctx.strokeStyle = `rgba(251, 191, 36, ${pulse * 0.9})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '800 9px Orbitron, sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.fillText(`×${mult.toFixed(2)} MAX`, s.px, s.py - arcRadius - 4);
  } else if (isMid) {
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.75)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.font = '700 8px Orbitron, sans-serif';
    ctx.fillStyle = '#a5f3fc';
    ctx.textAlign = 'center';
    ctx.fillText(`×${mult.toFixed(2)}`, s.px, s.py - arcRadius - 3);
  } else {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws the field every animation frame straight from the simulation snapshot.
 * Juice (shake / particles / shockwaves / cut-ins) is presentation-only and never feeds back into step().
 */
export function GameCanvas({ stateRef, juiceRef, paused, reduceMotion }: Props): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    preloadGameAssets();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stars = buildStars(72);
    const trail: TrailPoint[] = [];
    let trailClock = 0;
    let prevShipX = FIELD_W / 2;
    let bankAngle = 0;

    const draw = (): void => {
      rafRef.current = requestAnimationFrame(draw);
      const s = stateRef.current;
      if (!s) return;
      const juice = juiceRef.current;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
      }
      const scale = Math.min(cssW / FIELD_W, cssH / FIELD_H);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      ctx.save();
      const shakeAmt = reduceMotion ? 0 : juice.shake * 10;
      const ox = shakeAmt ? Math.sin(performance.now() / 18) * shakeAmt : 0;
      const oy = shakeAmt ? Math.cos(performance.now() / 14) * shakeAmt * 0.7 : 0;
      ctx.translate((cssW - FIELD_W * scale) / 2 + ox, (cssH - FIELD_H * scale) / 2 + oy);
      ctx.scale(scale, scale);

      drawAbyss(ctx, s.stage, s.elapsed, stars, s.overdriveLeft, reduceMotion);

      if (!reduceMotion) drawShockwaves(ctx, juice);

      for (const f of s.fragments) {
        drawFragment(ctx, f);
      }

      for (const e of s.enemies) {
        drawEnemy(ctx, e, s.stage, s.elapsed, juice.bossHitFlash, reduceMotion);
        if (e.isBoss) drawBossHud(ctx, e, s.stage, s.config.singleCard);
      }

      drawBullets(ctx, s.bullets);
      drawFxBeams(ctx, s.fxBeams);

      if (!reduceMotion) drawParticles(ctx, juice);

      // Compute smooth horizontal arcade banking angle from delta-X
      const vx = s.px - prevShipX;
      prevShipX = s.px;
      const targetBank = Math.max(-0.24, Math.min(0.24, vx * 0.085));
      bankAngle += (targetBank - bankAngle) * 0.22;

      trailClock += 1;
      if (trailClock % 2 === 0) {
        trail.push({ x: s.px, y: s.py + 14, life: 1 });
      }
      for (const p of trail) p.life -= 0.048;
      while (trail.length > 0 && trail[0].life <= 0) trail.shift();

      drawParryShield(ctx, s);

      const blinking = s.invuln > 0 && Math.floor(s.invuln * 12) % 2 === 0;
      if (!blinking) {
        drawShip(ctx, s, trail, bankAngle, reduceMotion);
        drawProximityArc(ctx, s);
      }

      drawOverdriveVignette(ctx, s);
      if (!reduceMotion) drawSpellCutIn(ctx, juice.spellCutIn);
      drawCaptureBanner(ctx, s.captureBanner);

      if (s.focus) {
        const gr = grazeRadius(s);
        ctx.beginPath();
        ctx.arc(s.px, s.py, gr, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(125,211,252,0.22)';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(s.px, s.py, gr, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(165,243,252,0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      // Player hitbox MUST stay the very last ctx.arc() call on the battlefield canvas.
      ctx.beginPath();
      ctx.arc(s.px, s.py, hitboxRadius(s), 0, Math.PI * 2);
      ctx.fillStyle = s.focus ? '#f472b6' : 'rgba(244,114,182,0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.restore();

      // Full-field flash after bomb / capture / boss kill (gated by reduceMotion).
      if (!reduceMotion && juice.flash > 0) {
        const flash = Math.min(0.62, juice.flash * 0.62);
        ctx.fillStyle = `rgba(236, 254, 255, ${flash * 0.55})`;
        ctx.fillRect(0, 0, cssW, cssH);
        ctx.fillStyle = `rgba(244, 114, 182, ${flash * 0.22})`;
        ctx.fillRect(0, 0, cssW, cssH);
      }

      if (paused) {
        ctx.fillStyle = 'rgba(4,6,20,0.62)';
        ctx.fillRect(0, 0, cssW, cssH);
      }
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [stateRef, juiceRef, paused, reduceMotion]);

  return <canvas ref={canvasRef} className="w-full h-full block touch-none" aria-label="彈幕戰場" />;
}
