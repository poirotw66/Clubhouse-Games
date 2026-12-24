import React, { useEffect, useRef } from 'react';
import { FIELD_H, FIELD_W, FRAGMENT_ARM_SEC } from '../game/constants';
import { craftById, DEFAULT_CRAFT_ID } from '../game/crafts';
import { grazeRadius, hitboxRadius, parryRadius, rangeDamageMult } from '../game/engine';
import type { JuiceState } from '../game/juice';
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
      r: 0.4 + next() * 1.6,
      a: 0.25 + next() * 0.65,
      speed: 12 + next() * 48,
    });
  }
  return stars;
}

function drawAbyss(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  stars: Star[],
  overdriveLeft: number,
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  if (overdriveLeft > 0) {
    bg.addColorStop(0, '#070c1e');
    bg.addColorStop(0.4, '#101d35');
    bg.addColorStop(0.78, '#1a1e38');
    bg.addColorStop(1, '#261b12');
  } else {
    bg.addColorStop(0, '#040510');
    bg.addColorStop(0.35, '#0c0a24');
    bg.addColorStop(0.7, '#141036');
    bg.addColorStop(1, '#1c1248');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  const pulse = 0.5 + 0.5 * Math.sin(elapsed * (overdriveLeft > 0 ? 4.2 : 0.7));
  const nebula = ctx.createRadialGradient(
    FIELD_W * 0.28,
    FIELD_H * 0.18,
    8,
    FIELD_W * 0.28,
    FIELD_H * 0.18,
    240,
  );
  nebula.addColorStop(
    0,
    overdriveLeft > 0
      ? `rgba(251, 191, 36, ${0.22 + pulse * 0.1})`
      : `rgba(232, 121, 249, ${0.2 + pulse * 0.08})`,
  );
  nebula.addColorStop(1, 'rgba(232, 121, 249, 0)');
  ctx.fillStyle = nebula;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  const nebula2 = ctx.createRadialGradient(
    FIELD_W * 0.78,
    FIELD_H * 0.58,
    6,
    FIELD_W * 0.78,
    FIELD_H * 0.58,
    230,
  );
  nebula2.addColorStop(
    0,
    overdriveLeft > 0
      ? `rgba(34, 211, 238, ${0.24 + (1 - pulse) * 0.08})`
      : `rgba(45, 212, 191, ${0.14 + (1 - pulse) * 0.06})`,
  );
  nebula2.addColorStop(1, 'rgba(45, 212, 191, 0)');
  ctx.fillStyle = nebula2;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  const veil = ctx.createRadialGradient(
    FIELD_W * 0.5,
    FIELD_H * 0.92,
    20,
    FIELD_W * 0.5,
    FIELD_H * 0.92,
    280,
  );
  veil.addColorStop(
    0,
    overdriveLeft > 0 ? 'rgba(251, 191, 36, 0.18)' : 'rgba(251, 113, 133, 0.12)',
  );
  veil.addColorStop(1, 'rgba(251, 113, 133, 0)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  const starTime = overdriveLeft > 0 ? elapsed * 0.45 : elapsed;
  for (const star of stars) {
    const y = (star.y + starTime * star.speed) % FIELD_H;
    const twinkle = 0.75 + 0.25 * Math.sin(elapsed * 3 + star.x);
    ctx.beginPath();
    ctx.arc(star.x, y, star.r, 0, Math.PI * 2);
    ctx.fillStyle =
      overdriveLeft > 0
        ? `rgba(254, 240, 138, ${star.a * twinkle})`
        : `rgba(226, 232, 240, ${star.a * twinkle})`;
    ctx.fill();
  }

  const left = ctx.createLinearGradient(0, 0, 32, 0);
  left.addColorStop(0, 'rgba(2, 4, 16, 0.72)');
  left.addColorStop(1, 'rgba(2, 4, 16, 0)');
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, 32, FIELD_H);
  const right = ctx.createLinearGradient(FIELD_W, 0, FIELD_W - 32, 0);
  right.addColorStop(0, 'rgba(2, 4, 16, 0.72)');
  right.addColorStop(1, 'rgba(2, 4, 16, 0)');
  ctx.fillStyle = right;
  ctx.fillRect(FIELD_W - 32, 0, 32, FIELD_H);

  // Soft field rim so the canvas reads as a framed abyss against HUD chrome.
  ctx.strokeStyle =
    overdriveLeft > 0
      ? `rgba(251, 191, 36, ${0.48 + pulse * 0.3})`
      : 'rgba(125, 211, 252, 0.18)';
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

  // Compact active indicator at bottom-left of battlefield.
  ctx.save();
  ctx.font = '800 10px Orbitron, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = `rgba(254, 240, 138, ${0.82 * fade})`;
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
    // Shimmering 4-point golden-cyan Star Crystal from bullet alchemy.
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
      // Radiant golden-cyan Mirror Parry counter-beam.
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
      // Crackling jagged cyan-violet lightning arc from Graze Storm / Arc Graze.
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

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, t: number): void {
  ctx.save();
  ctx.translate(e.x, e.y);

  if (e.isBoss) {
    const spin = t * 0.6;
    ctx.rotate(spin * 0.08);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -e.r * 0.2);
      ctx.quadraticCurveTo(side * e.r * 1.55, -e.r * 0.4, side * e.r * 1.2, e.r * 0.55);
      ctx.quadraticCurveTo(side * e.r * 0.55, e.r * 0.15, 0, e.r * 0.35);
      ctx.closePath();
      ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
      ctx.fill();
    }
    const core = ctx.createRadialGradient(0, 0, 2, 0, 0, e.r);
    core.addColorStop(0, '#fce7f3');
    core.addColorStop(0.45, '#f472b6');
    core.addColorStop(1, 'rgba(190, 24, 93, 0.9)');
    ctx.beginPath();
    ctx.arc(0, 0, e.r * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = core;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    const sides = e.r > 18 ? 6 : 4;
    ctx.rotate(t * 0.9 + e.id);
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
      const r = e.r * (i % 2 === 0 ? 1 : 0.72);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const fill = ctx.createRadialGradient(0, 0, 1, 0, 0, e.r);
    fill.addColorStop(0, '#e2e8f0');
    fill.addColorStop(0.55, '#94a3b8');
    fill.addColorStop(1, '#475569');
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.restore();
}

function drawBossHud(ctx: CanvasRenderingContext2D, e: Enemy): void {
  const w = 240;
  const x0 = FIELD_W / 2 - w / 2;
  const frac = Math.max(0, e.hp / e.maxHp);
  const timeLeft = e.card ? Math.max(0, Math.ceil(e.card.timeLimit - e.cardElapsed)) : null;
  const perfectIntact = !e.cardDamaged && !e.cardBombed;

  // Background frame with subtle purple glow
  ctx.fillStyle = 'rgba(10, 6, 24, 0.88)';
  ctx.strokeStyle = perfectIntact ? 'rgba(251, 191, 36, 0.55)' : 'rgba(244, 114, 182, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x0 - 6, 6, w + 12, 34, 6);
  } else {
    ctx.rect(x0 - 6, 6, w + 12, 34);
  }
  ctx.fill();
  ctx.stroke();

  // Boss & Spell card title
  ctx.font = 'bold 10px monospace, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fce7f3';
  const badge = perfectIntact ? '★ ' : '';
  ctx.fillText(e.card?.name ? `${badge}BOSS: ${e.card.name}` : 'BOSS ENCOUNTER', x0, 18);

  ctx.textAlign = 'right';
  if (timeLeft !== null) {
    ctx.fillStyle = timeLeft <= 5 ? '#f87171' : '#fbbf24';
    ctx.fillText(`${timeLeft}s · ${Math.round(frac * 100)}%`, x0 + w, 18);
  } else {
    ctx.fillStyle = '#f472b6';
    ctx.fillText(`${Math.round(frac * 100)}%`, x0 + w, 18);
  }

  // HP track
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.fillRect(x0, 22, w, 6);

  // HP gradient bar
  const bar = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  bar.addColorStop(0, '#f43f5e');
  bar.addColorStop(0.5, '#f472b6');
  bar.addColorStop(1, '#c084fc');
  ctx.fillStyle = bar;
  ctx.fillRect(x0, 22, w * frac, 6);

  // Phase markers
  for (const phase of e.card?.phases ?? []) {
    const px = x0 + w * phase.belowHpFrac;
    const passed = frac <= phase.belowHpFrac;
    ctx.fillStyle = passed ? 'rgba(255,255,255,0.95)' : 'rgba(251,191,36,0.85)';
    ctx.fillRect(px - 1, 20, 2, 10);
  }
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
      // Soft bloom halo — premium field density without changing hit sizes.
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

    // Sakurai Readability Rule: Dark outer contrast contour so bullets never disappear over light flashes/explosions
    ctx.lineWidth = isWall ? 3.4 : 2.6;
    ctx.strokeStyle = 'rgba(5, 5, 15, 0.88)';
    ctx.stroke();

    // Inner bright stroke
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
): void {
  const { px, py, focus, powerTier, craftId } = s;
  const craft = craftById(craftId || DEFAULT_CRAFT_ID);
  const hullHue = craft.hullHue;
  const beamHue = s.overdriveLeft > 0 ? 48 : craft.beamHue;

  for (let i = 0; i < trail.length; i++) {
    const p = trail[i];
    const t = p.life;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2 + (1 - t) * 4, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${beamHue}, 85%, 70%, ${0.35 * t})`;
    ctx.fill();
  }

  // Overdrive radiant aura ring around the craft.
  if (s.overdriveLeft > 0) {
    const pulse = 0.65 + 0.35 * Math.sin(s.elapsed * 14);
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, 20 + pulse * 4, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(253, 224, 71, ${0.45 + pulse * 0.3})`;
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
    const grad = ctx.createLinearGradient(px + spread, py - 12, px + spread * 0.3, 0);
    grad.addColorStop(0, `hsla(${beamHue}, 90%, 80%, 0.55)`);
    grad.addColorStop(1, `hsla(${beamHue}, 90%, 80%, 0)`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = focus
      ? craft.id === 'cannon'
        ? 2.2
        : 1.2
      : craft.id === 'cannon'
        ? 2.8
        : 1.8;
    ctx.beginPath();
    ctx.moveTo(px + spread, py - 12);
    ctx.lineTo(px + spread * 0.25, 8);
    ctx.stroke();
  }

  const flicker = 0.7 + Math.sin(performance.now() / 40) * 0.3;
  ctx.beginPath();
  ctx.moveTo(px - 4, py + 8);
  ctx.lineTo(px, py + 8 + 10 * flicker);
  ctx.lineTo(px + 4, py + 8);
  ctx.closePath();
  ctx.fillStyle = `hsla(${beamHue}, 90%, 60%, ${0.55 * flicker})`;
  ctx.fill();

  // Distinct crystalline shield-ring around 星盾・鏡反 (aegis).
  if (craft.id === 'aegis') {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(s.elapsed * 1.4);
    ctx.beginPath();
    const hexR = 17;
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

  // Hull silhouette varies by craft.
  ctx.beginPath();
  if (craft.id === 'cannon') {
    ctx.moveTo(px, py - 12);
    ctx.lineTo(px - 14, py + 11);
    ctx.lineTo(px - 4, py + 4);
    ctx.lineTo(px, py + 10);
    ctx.lineTo(px + 4, py + 4);
    ctx.lineTo(px + 14, py + 11);
  } else if (craft.id === 'stitch') {
    ctx.moveTo(px, py - 16);
    ctx.lineTo(px - 8, py + 9);
    ctx.lineTo(px - 2, py + 4);
    ctx.lineTo(px, py + 8);
    ctx.lineTo(px + 2, py + 4);
    ctx.lineTo(px + 8, py + 9);
  } else if (craft.id === 'aegis') {
    // Crystalline twin-lance shield-wing hull.
    ctx.moveTo(px, py - 15);
    ctx.lineTo(px - 7, py - 4);
    ctx.lineTo(px - 13, py + 6);
    ctx.lineTo(px - 6, py + 11);
    ctx.lineTo(px, py + 7);
    ctx.lineTo(px + 6, py + 11);
    ctx.lineTo(px + 13, py + 6);
    ctx.lineTo(px + 7, py - 4);
  } else {
    ctx.moveTo(px, py - 14);
    ctx.lineTo(px - 11, py + 10);
    ctx.lineTo(px - 3, py + 5);
    ctx.lineTo(px, py + 9);
    ctx.lineTo(px + 3, py + 5);
    ctx.lineTo(px + 11, py + 10);
  }
  ctx.closePath();
  const hull = ctx.createLinearGradient(px, py - 15, px, py + 11);
  if (craft.id === 'aegis') {
    hull.addColorStop(0, '#fef9c3');
    hull.addColorStop(0.48, '#fbbf24');
    hull.addColorStop(1, '#0891b2');
  } else {
    hull.addColorStop(0, `hsl(${hullHue}, 80%, 92%)`);
    hull.addColorStop(0.45, `hsl(${hullHue}, 75%, 65%)`);
    hull.addColorStop(1, `hsl(${hullHue}, 70%, 40%)`);
  }
  ctx.fillStyle = hull;
  ctx.fill();
  ctx.strokeStyle = craft.id === 'aegis' ? 'rgba(207, 250, 254, 0.9)' : 'rgba(255,255,255,0.7)';
  ctx.lineWidth = craft.id === 'aegis' ? 1.3 : 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(
    px,
    py - 2,
    craft.id === 'cannon' ? 3.8 : 3.2,
    craft.id === 'stitch' ? 5.2 : 4.5,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle =
    craft.id === 'aegis'
      ? 'rgba(103, 232, 249, 0.92)'
      : `hsla(${(hullHue + 80) % 360}, 70%, 70%, 0.85)`;
  ctx.fill();
}

/** Active Mirror Parry golden-cyan hexagonal prism shield around aegis. */
function drawParryShield(ctx: CanvasRenderingContext2D, s: RunState): void {
  const craft = craftById(s.craftId || DEFAULT_CRAFT_ID);
  if (s.specialLeft <= 0 || craft.special.kind !== 'parry') return;
  const r = parryRadius(s);
  const pulse = 0.78 + 0.22 * Math.sin(s.elapsed * 32);

  ctx.save();
  ctx.translate(s.px, s.py);

  // Soft golden-cyan energy field.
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

  // Rotating crystalline prism ring.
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

  // Find nearest enemy or boss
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

  const arcRadius = 24;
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
 * Juice (shake / particles) is presentation-only and never feeds back into step().
 */
export function GameCanvas({ stateRef, juiceRef, paused, reduceMotion }: Props): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stars = buildStars(72);
    const trail: TrailPoint[] = [];
    let trailClock = 0;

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
      const ox = shakeAmt ? (Math.sin(performance.now() / 18) * shakeAmt) : 0;
      const oy = shakeAmt ? (Math.cos(performance.now() / 14) * shakeAmt * 0.7) : 0;
      ctx.translate((cssW - FIELD_W * scale) / 2 + ox, (cssH - FIELD_H * scale) / 2 + oy);
      ctx.scale(scale, scale);

      drawAbyss(ctx, s.elapsed, stars, s.overdriveLeft);

      for (const f of s.fragments) {
        drawFragment(ctx, f);
      }

      for (const e of s.enemies) {
        drawEnemy(ctx, e, s.elapsed);
        if (e.isBoss) drawBossHud(ctx, e);
      }

      drawBullets(ctx, s.bullets);
      drawFxBeams(ctx, s.fxBeams);

      if (!reduceMotion) drawParticles(ctx, juice);

      trailClock += 1;
      if (trailClock % 2 === 0) {
        trail.push({ x: s.px, y: s.py + 10, life: 1 });
      }
      for (const p of trail) p.life -= 0.045;
      while (trail.length > 0 && trail[0].life <= 0) trail.shift();

      drawParryShield(ctx, s);

      const blinking = s.invuln > 0 && Math.floor(s.invuln * 12) % 2 === 0;
      if (!blinking) {
        drawShip(ctx, s, trail);
        drawProximityArc(ctx, s);
      }

      drawOverdriveVignette(ctx, s);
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
      ctx.fillStyle = s.focus ? '#f472b6' : 'rgba(244,114,182,0.6)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 0.9;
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
