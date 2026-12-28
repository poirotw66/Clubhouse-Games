/**
 * Presentation juice driven by RunState diffs — never mutates the simulation.
 * Shake / hit-stop / particles / shockwaves / cut-ins respect prefers-reduced-motion.
 */
import { bossFor, type BossId } from './cards';
import type { RunState } from './types';

export interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  hue: number;
  r: number;
}

export interface FxShockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  hue: number;
  lineWidth: number;
}

export interface SpellCutIn {
  bossId: BossId;
  bossName: string;
  bossTitle: string;
  cardName: string;
  quote: string;
  accentHex: string;
  timer: number;
  maxTimer: number;
}

export interface JuiceState {
  shake: number;
  hitStop: number;
  /** Full-field white flash (0..1); drawn as a canvas overlay. */
  flash: number;
  /** Brief boss hit shimmer (0..1) when boss takes damage. */
  bossHitFlash: number;
  particles: FxParticle[];
  shockwaves: FxShockwave[];
  /** Non-blocking arcade spell-card declaration cut-in at top of field. */
  spellCutIn: SpellCutIn | null;
  /** Graze count at last juice pulse — used to detect streaks. */
  lastGrazePulse: number;
  /** Last graze count for per-graze sparks (finer than streak pulses). */
  lastGrazeCount: number;
  /** Boss hp snapshot for "big hit" and phase-break detection. */
  lastBossHp: number;
  lastBossId: number;
  lastBossCardId: string;
}

export function emptyJuice(): JuiceState {
  return {
    shake: 0,
    hitStop: 0,
    flash: 0,
    bossHitFlash: 0,
    particles: [],
    shockwaves: [],
    spellCutIn: null,
    lastGrazePulse: 0,
    lastGrazeCount: 0,
    lastBossHp: 0,
    lastBossId: -1,
    lastBossCardId: '',
  };
}

function burst(
  juice: JuiceState,
  x: number,
  y: number,
  hue: number,
  count: number,
  speed = 90,
): void {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (i % 3) * 0.2;
    const sp = speed * (0.55 + (i % 5) * 0.09);
    juice.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.35 + (i % 4) * 0.05,
      maxLife: 0.45,
      hue,
      r: 2 + (i % 3),
    });
  }
}

function shockwave(
  juice: JuiceState,
  x: number,
  y: number,
  maxRadius: number,
  hue: number,
  duration = 0.45,
  lineWidth = 3.5,
): void {
  juice.shockwaves.push({
    x,
    y,
    radius: 10,
    maxRadius,
    life: duration,
    maxLife: duration,
    hue,
    lineWidth,
  });
}

function triggerSpellCutIn(juice: JuiceState, stage: number, cardName: string): void {
  const b = bossFor(stage);
  juice.spellCutIn = {
    bossId: b.id,
    bossName: b.name,
    bossTitle: b.title,
    cardName,
    quote: b.quote,
    accentHex: b.accentHex,
    timer: 2.5,
    maxTimer: 2.5,
  };
}

export interface JuiceAudioHooks {
  impact: (strength: number) => void;
  combo: (step: number) => void;
  capture: () => void;
}

/**
 * Compare consecutive snapshots and queue shake / hit-stop / particles / flash / shockwaves.
 * Call only when motion is allowed; audio hooks are optional no-ops when muted.
 */
export function observeJuice(
  juice: JuiceState,
  prev: RunState | null,
  next: RunState,
  audio: JuiceAudioHooks,
): void {
  const nextBoss = next.enemies.find((e) => e.isBoss);

  if (!prev) {
    juice.lastGrazePulse = next.grazeCount;
    juice.lastGrazeCount = next.grazeCount;
    juice.lastBossHp = nextBoss?.hp ?? 0;
    juice.lastBossId = nextBoss?.id ?? -1;
    juice.lastBossCardId = nextBoss?.card?.id ?? '';
    if (nextBoss?.card) {
      triggerSpellCutIn(juice, next.stage, nextBoss.card.name);
      shockwave(juice, nextBoss.x, nextBoss.y > 0 ? nextBoss.y : 120, 145, bossFor(next.stage).accentHue, 0.55, 3);
    }
    return;
  }

  // Hit (lost a life).
  if (next.lives < prev.lives) {
    juice.shake = Math.max(juice.shake, 1.15);
    juice.hitStop = Math.max(juice.hitStop, 0.07);
    juice.flash = Math.max(juice.flash, 0.55);
    burst(juice, next.px, next.py, 350, 18, 155);
    shockwave(juice, next.px, next.py, 130, 350, 0.42, 4);
    audio.impact(0.85);
  }

  // Bomb spent — cancel sparks scale with how many bullets vanished.
  if (next.bombs < prev.bombs) {
    juice.shake = Math.max(juice.shake, 0.95);
    juice.flash = Math.max(juice.flash, 0.7);
    const cleared = Math.max(0, prev.bullets.length - next.bullets.length);
    burst(juice, next.px, next.py, 45, 22, 175);
    shockwave(juice, next.px, next.py, 280, 48, 0.62, 5.5);
    shockwave(juice, next.px, next.py, 195, 195, 0.48, 3);
    if (cleared > 0) {
      const samples = Math.min(12, Math.max(4, Math.floor(cleared / 8)));
      for (let i = 0; i < samples; i++) {
        const b = prev.bullets[(i * 7) % prev.bullets.length];
        if (b) burst(juice, b.x, b.y, 50, 3, 70);
      }
    }
    audio.impact(0.7);
  }

  // Craft special cast (cooldown jumped up from ready).
  if (next.specialCd > prev.specialCd && next.specialLeft > prev.specialLeft) {
    const isParry = next.craftId === 'aegis';
    juice.shake = Math.max(juice.shake, isParry ? 0.48 : 0.4);
    juice.flash = Math.max(juice.flash, isParry ? 0.42 : 0.35);
    burst(juice, next.px, next.py, isParry ? 48 : 190, 14, 130);
    shockwave(juice, next.px, next.py, isParry ? 92 : 76, isParry ? 48 : 195, 0.34, 3);
    audio.impact(0.38);
  }

  // Mirror Parry reflected bullets into golden counter-beams.
  if (next.parryCount > prev.parryCount) {
    const reflected = next.parryCount - prev.parryCount;
    juice.shake = Math.max(juice.shake, 0.32);
    juice.flash = Math.max(juice.flash, 0.24);
    burst(juice, next.px, next.py, 48, Math.min(16, 4 + reflected * 3), 145);
    burst(juice, next.px, next.py, 188, Math.min(8, 2 + reflected * 2), 115);
    shockwave(juice, next.px, next.py, 68, 48, 0.26, 2.4);
    audio.combo(Math.min(10, 4 + reflected));
  }

  // Graze lightning arcs fired.
  if (next.arcCount > prev.arcCount) {
    juice.shake = Math.max(juice.shake, 0.28);
    burst(juice, next.px, next.py - 8, 195, 8, 120);
    audio.combo(6);
  }

  // Abyss Overdrive activated!
  if (next.overdriveLeft > prev.overdriveLeft) {
    juice.shake = Math.max(juice.shake, 0.85);
    juice.hitStop = Math.max(juice.hitStop, 0.055);
    juice.flash = Math.max(juice.flash, 0.72);
    burst(juice, next.px, next.py, 48, 20, 195);
    burst(juice, next.px, next.py, 188, 16, 155);
    shockwave(juice, next.px, next.py, 220, 48, 0.56, 5);
    shockwave(juice, next.px, next.py, 155, 190, 0.44, 3);
    audio.capture();
  }

  // Spell capture or timeout banner.
  if (next.lastCardResult && next.lastCardResult !== prev.lastCardResult) {
    if (next.lastCardResult === 'captured') {
      juice.shake = Math.max(juice.shake, 0.55);
      juice.hitStop = Math.max(juice.hitStop, 0.05);
      juice.flash = Math.max(juice.flash, 0.6);
      const boss = nextBoss ?? prev.enemies.find((e) => e.isBoss);
      burst(juice, boss?.x ?? FIELD_CX, boss?.y ?? 120, 300, 20, 135);
      shockwave(juice, boss?.x ?? FIELD_CX, boss?.y ?? 120, 210, 300, 0.52, 4.2);
      audio.capture();
    }
  }

  // Perfect Spell Card Capture Bonus (no-hit, no-bomb) golden fireworks!
  if (next.spellsCaptured > prev.spellsCaptured) {
    juice.shake = Math.max(juice.shake, 0.9);
    juice.hitStop = Math.max(juice.hitStop, 0.075);
    juice.flash = Math.max(juice.flash, 0.78);
    const boss = nextBoss ?? prev.enemies.find((e) => e.isBoss);
    burst(juice, boss?.x ?? FIELD_CX, boss?.y ?? 120, 48, 28, 185);
    burst(juice, boss?.x ?? FIELD_CX, boss?.y ?? 120, 185, 16, 145);
    shockwave(juice, boss?.x ?? FIELD_CX, boss?.y ?? 120, 260, 48, 0.64, 5);
    audio.capture();
  }

  // Boss spawn or spell card change -> arcade declaration cut-in!
  const prevBoss = prev.enemies.find((e) => e.isBoss);
  const nextCardId = nextBoss?.card?.id ?? '';
  if (nextBoss?.card && nextCardId !== juice.lastBossCardId) {
    triggerSpellCutIn(juice, next.stage, nextBoss.card.name);
    shockwave(
      juice,
      nextBoss.x,
      nextBoss.y > 0 ? nextBoss.y : 120,
      155,
      bossFor(next.stage).accentHue,
      0.52,
      3.2,
    );
    juice.lastBossCardId = nextCardId;
  } else if (!nextBoss) {
    juice.lastBossCardId = '';
  }

  // Boss fully defeated (left the field).
  if (prevBoss && !nextBoss && next.bossSpawned) {
    juice.shake = Math.max(juice.shake, 1.35);
    juice.hitStop = Math.max(juice.hitStop, 0.1);
    juice.flash = Math.max(juice.flash, 0.85);
    burst(juice, prevBoss.x, prevBoss.y, 320, 28, 195);
    shockwave(juice, prevBoss.x, prevBoss.y, 290, 48, 0.7, 5.5);
    shockwave(juice, prevBoss.x, prevBoss.y, 210, bossFor(next.stage).accentHue, 0.52, 3.5);
    audio.impact(1);
  }

  // Midway / non-boss destroy sparks.
  if (prev.enemies.length > next.enemies.length) {
    const nextIds = new Set(next.enemies.map((e) => e.id));
    for (const e of prev.enemies) {
      if (e.isBoss || nextIds.has(e.id)) continue;
      burst(juice, e.x, e.y, bossFor(next.stage).accentHue, 9, 105);
      shockwave(juice, e.x, e.y, 44, bossFor(next.stage).accentHue, 0.25, 2.2);
    }
  }

  // Boss damage shimmer, phase break shockwave, and big-hit feedback.
  if (nextBoss && nextBoss.id === juice.lastBossId) {
    const drop = juice.lastBossHp - nextBoss.hp;
    if (drop > 0.5) {
      juice.bossHitFlash = Math.min(1, Math.max(juice.bossHitFlash, 0.45));
    }
    // Detect HP crossing a card's phase threshold
    if (nextBoss.card?.phases && nextBoss.maxHp > 0 && drop > 0) {
      const prevFrac = juice.lastBossHp / nextBoss.maxHp;
      const nextFrac = nextBoss.hp / nextBoss.maxHp;
      for (const ph of nextBoss.card.phases) {
        if (prevFrac > ph.belowHpFrac && nextFrac <= ph.belowHpFrac) {
          juice.shake = Math.max(juice.shake, 0.65);
          juice.flash = Math.max(juice.flash, 0.42);
          burst(juice, nextBoss.x, nextBoss.y, 345, 20, 155);
          shockwave(juice, nextBoss.x, nextBoss.y, 200, 345, 0.5, 4.2);
          audio.impact(0.62);
        }
      }
    }
    if (drop >= 180) {
      juice.hitStop = Math.max(juice.hitStop, 0.04);
      burst(juice, nextBoss.x, nextBoss.y, 200, 8, 70);
      audio.impact(0.4);
    }
    juice.lastBossHp = nextBoss.hp;
  } else if (nextBoss) {
    juice.lastBossId = nextBoss.id;
    juice.lastBossHp = nextBoss.hp;
  } else {
    juice.lastBossId = -1;
    juice.lastBossHp = 0;
  }

  // Per-graze micro sparks (readable feedback without drowning the field).
  const grazeDelta = next.grazeCount - juice.lastGrazeCount;
  if (grazeDelta > 0) {
    const sparks = Math.min(3, grazeDelta);
    for (let i = 0; i < sparks; i++) {
      juice.particles.push({
        x: next.px + (i - 1) * 4,
        y: next.py - 6,
        vx: (i - 1) * 18,
        vy: -40 - i * 8,
        life: 0.18,
        maxLife: 0.22,
        hue: 275,
        r: 1.6,
      });
    }
    juice.lastGrazeCount = next.grazeCount;
  }

  // Graze streak pulses (every 8 grazes after the last pulse).
  const gained = next.grazeCount - juice.lastGrazePulse;
  if (gained >= 8) {
    juice.lastGrazePulse = next.grazeCount;
    juice.hitStop = Math.max(juice.hitStop, 0.028);
    juice.flash = Math.max(juice.flash, 0.2);
    burst(juice, next.px, next.py, 280, 6, 50);
    shockwave(juice, next.px, next.py, 58, 285, 0.26, 2);
    audio.combo(Math.min(8, Math.floor(next.grazeMult)));
  }
}

const FIELD_CX = 200;

/** Advance presentation timers; does not touch the simulation clock. */
export function tickJuice(juice: JuiceState, dt: number): void {
  if (juice.shake > 0) juice.shake = Math.max(0, juice.shake - dt * 4.2);
  if (juice.hitStop > 0) juice.hitStop = Math.max(0, juice.hitStop - dt);
  if (juice.flash > 0) juice.flash = Math.max(0, juice.flash - dt * 5.5);
  if (juice.bossHitFlash > 0) juice.bossHitFlash = Math.max(0, juice.bossHitFlash - dt * 7.5);
  if (juice.spellCutIn) {
    juice.spellCutIn.timer -= dt;
    if (juice.spellCutIn.timer <= 0) juice.spellCutIn = null;
  }

  const kept: FxParticle[] = [];
  for (const p of juice.particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 40 * dt;
    kept.push(p);
  }
  juice.particles = kept.length > 140 ? kept.slice(-140) : kept;

  const keptWaves: FxShockwave[] = [];
  for (const w of juice.shockwaves) {
    w.life -= dt;
    if (w.life <= 0) continue;
    const progress = 1 - w.life / w.maxLife;
    const eased = 1 - (1 - progress) * (1 - progress);
    w.radius = 10 + (w.maxRadius - 10) * eased;
    keptWaves.push(w);
  }
  juice.shockwaves = keptWaves.length > 16 ? keptWaves.slice(-16) : keptWaves;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
