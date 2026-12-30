/**
 * Presentation-only juice helpers. Pure enough for unit tests; the canvas and
 * App consume the mutable FxState. Never imported by the simulation step.
 */

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'ring' | 'streak';
}

export interface ScorePopup {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  subtext?: string;
  color: string;
  scale: number;
}

export interface FxState {
  /** Screen shake amplitude in field units; decays each frame. */
  shake: number;
  /** Remaining hit-stop seconds (real time); App holds the sim while > 0. */
  hitStop: number;
  /** Flash strength 0..1 for fork lock / pickup. */
  flash: number;
  /** Speed-line intensity 0..1 driven by player speed. */
  speedLines: number;
  /** Combo callout timer (seconds remaining). */
  comboPop: number;
  comboValue: number;
  /** Fresh junction switch glow pulse 0..1. */
  switchPulse: number;
  particles: Particle[];
  popups: ScorePopup[];
}

export function createFx(): FxState {
  return {
    shake: 0,
    hitStop: 0,
    flash: 0,
    speedLines: 0,
    comboPop: 0,
    comboValue: 0,
    switchPulse: 0,
    particles: [],
    popups: [],
  };
}

export function prefersReducedMotion(): boolean {
  try {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function pushParticle(fx: FxState, p: Particle, cap = 160): void {
  if (fx.particles.length >= cap) fx.particles.shift();
  fx.particles.push(p);
}

export function spawnPopup(
  fx: FxState,
  x: number,
  y: number,
  text: string,
  color = '#fde047',
  subtext?: string,
  scale = 1,
): void {
  if (fx.popups.length >= 16) fx.popups.shift();
  fx.popups.push({
    x,
    y,
    vy: prefersReducedMotion() ? -14 : -42,
    life: 0.95,
    maxLife: 0.95,
    text,
    subtext,
    color,
    scale,
  });
}

export function burstParticles(
  fx: FxState,
  x: number,
  y: number,
  color: string,
  count: number,
  speed = 80,
): void {
  if (prefersReducedMotion()) {
    fx.flash = Math.max(fx.flash, 0.35);
    return;
  }
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const mag = speed * (0.45 + Math.random() * 0.7);
    pushParticle(fx, {
      x,
      y,
      vx: Math.cos(angle) * mag,
      vy: Math.sin(angle) * mag - 20,
      life: 0.32 + Math.random() * 0.34,
      maxLife: 0.55,
      size: 1.8 + Math.random() * 2.8,
      color,
      kind: i % 3 === 0 ? 'streak' : 'spark',
    });
  }
}

export function ringBurst(fx: FxState, x: number, y: number, color: string, startSize = 8): void {
  if (prefersReducedMotion()) {
    fx.flash = Math.max(fx.flash, 0.45);
    return;
  }
  pushParticle(fx, {
    x,
    y,
    vx: 0,
    vy: 0,
    life: 0.42,
    maxLife: 0.42,
    size: startSize,
    color,
    kind: 'ring',
  });
}

/** Hit: shake + brief hit-stop + crimson & hot metallic brake sparks. */
export function triggerHit(fx: FxState, x: number, y: number): void {
  spawnPopup(fx, x, y - 28, '制動減速!', '#fb7185', 'SPEED DROP', 1.05);
  if (prefersReducedMotion()) {
    fx.flash = Math.max(fx.flash, 0.5);
    return;
  }
  fx.shake = Math.max(fx.shake, 7.5);
  fx.hitStop = Math.max(fx.hitStop, 0.055);
  burstParticles(fx, x, y, '#fb7185', 14, 125);
  burstParticles(fx, x, y + 6, '#fbbf24', 10, 145);
  ringBurst(fx, x, y, '#f43f5e', 10);
}

/** Successful dodge / near-miss. */
export function triggerNearMiss(fx: FxState, x: number, y: number): void {
  if (prefersReducedMotion()) return;
  fx.shake = Math.max(fx.shake, 2.2);
  burstParticles(fx, x, y, '#fbbf24', 8, 75);
  ringBurst(fx, x, y, 'rgba(251, 191, 36, 0.72)', 7);
}

/** Lane switch rail spark flash. */
export function triggerLaneSwitch(fx: FxState, x: number, y: number, accent = '#34d399'): void {
  fx.switchPulse = Math.max(fx.switchPulse, 0.6);
  if (prefersReducedMotion()) return;
  for (let i = 0; i < 7; i++) {
    const spread = (Math.random() - 0.5) * 95;
    pushParticle(fx, {
      x: x + (Math.random() - 0.5) * 14,
      y: y + 8,
      vx: spread,
      vy: 65 + Math.random() * 75,
      life: 0.22 + Math.random() * 0.16,
      maxLife: 0.36,
      size: 1.6 + Math.random() * 1.8,
      color: i % 2 === 0 ? '#fef08a' : accent,
      kind: 'streak',
    });
  }
  ringBurst(fx, x, y + 4, accent, 5);
}

/** Supply or score pickup. */
export function triggerPickup(fx: FxState, x: number, y: number, kind: 'supply' | 'score'): void {
  const color = kind === 'supply' ? '#34d399' : '#fde047';
  spawnPopup(
    fx,
    x,
    y - 24,
    kind === 'supply' ? '+補給回復' : '×倍率提升!',
    color,
    kind === 'supply' ? 'BUFFER UP' : 'SCORE MULT',
    1.1,
  );
  if (prefersReducedMotion()) {
    fx.flash = Math.max(fx.flash, 0.4);
    return;
  }
  burstParticles(fx, x, y, color, 18, 100);
  ringBurst(fx, x, y, color, 9);
  ringBurst(fx, x, y, '#ffffff', 4);
  fx.flash = Math.max(fx.flash, 0.55);
}

/** Fork lock / switch commit: double concentric shockwave + rail-frog switch sparks. */
export function triggerSwitch(fx: FxState, x: number, y: number, accent: string): void {
  fx.switchPulse = 1;
  spawnPopup(fx, x, y - 16, '道岔鎖定', '#67e8f9', 'ROUTE LOCKED', 0.96);
  if (prefersReducedMotion()) {
    fx.flash = Math.max(fx.flash, 0.35);
    return;
  }
  fx.shake = Math.max(fx.shake, 3.8);
  fx.flash = Math.max(fx.flash, 0.65);
  burstParticles(fx, x, y, accent, 14, 115);
  burstParticles(fx, x, y, '#fef08a', 8, 95);
  ringBurst(fx, x, y, accent, 8);
  ringBurst(fx, x, y, '#67e8f9', 3);
}

/** Branch arrival / clean delivery golden score popup. */
export function triggerBranchClear(fx: FxState, x: number, y: number, points: number, clean: boolean): void {
  spawnPopup(
    fx,
    x,
    y - 34,
    `+${points} 分`,
    clean ? '#fde047' : '#6ee7b7',
    clean ? 'CLEAN ARRIVAL' : 'ROUTE CLEAR',
    clean ? 1.2 : 1.0,
  );
  if (prefersReducedMotion()) return;
  burstParticles(fx, x, y - 10, clean ? '#fde047' : '#34d399', clean ? 16 : 10, 95);
  ringBurst(fx, x, y - 10, clean ? '#fde047' : '#34d399', 8);
}

/** Combo / streak tick. */
export function triggerCombo(fx: FxState, streak: number): void {
  fx.comboValue = streak;
  fx.comboPop = prefersReducedMotion() ? 0.45 : 0.7;
}

/** Advance juice timers; `dt` is real frame time, not sim time. */
export function tickFx(fx: FxState, dt: number, playerSpeed: number, baseSpeed: number): void {
  const reduced = prefersReducedMotion();
  if (fx.hitStop > 0) fx.hitStop = Math.max(0, fx.hitStop - dt);
  if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt * (reduced ? 40 : 22));
  if (fx.flash > 0) fx.flash = Math.max(0, fx.flash - dt * 2.8);
  if (fx.comboPop > 0) fx.comboPop = Math.max(0, fx.comboPop - dt);
  if (fx.switchPulse > 0) fx.switchPulse = Math.max(0, fx.switchPulse - dt * 2.4);

  const speedNorm = Math.max(0, Math.min(1.4, playerSpeed / Math.max(1, baseSpeed)));
  const targetLines = reduced ? 0 : Math.max(0, speedNorm - 0.85) / 0.55;
  fx.speedLines += (targetLines - fx.speedLines) * Math.min(1, dt * 6);

  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const p = fx.particles[i];
    p.life -= dt;
    if (p.kind === 'ring') {
      p.size += dt * 115;
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.kind === 'streak' ? 85 : 40) * dt;
      p.vx *= 0.97;
    }
    if (p.life <= 0) fx.particles.splice(i, 1);
  }

  for (let i = fx.popups.length - 1; i >= 0; i--) {
    const pop = fx.popups[i];
    pop.life -= dt;
    pop.y += pop.vy * dt;
    pop.vy *= 0.94;
    if (pop.life <= 0) fx.popups.splice(i, 1);
  }
}

export function shakeOffset(fx: FxState): { x: number; y: number } {
  if (fx.shake <= 0 || prefersReducedMotion()) return { x: 0, y: 0 };
  const a = fx.shake;
  return {
    x: (Math.random() - 0.5) * a * 2,
    y: (Math.random() - 0.5) * a * 1.4,
  };
}
