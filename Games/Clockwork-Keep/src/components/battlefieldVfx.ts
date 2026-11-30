/**
 * Steampunk clockwork combat visual effects:
 * - Animated crossbow bolts, mortar ballistic shells with detached ground shadows & explosions
 * - Tesla coil lightning chain arcs, frost mist pulses, hammer smash shockwaves, Overdrive arcs
 * - Additive ('lighter') glow layers, hit-flashes, micro camera shake, directional shatter particles,
 *   fading floor decals (capped pool), and biome-driven ambient particles.
 */
import { getBiomeForWave, type BiomeConfig, type BiomeId } from '../game/biomes.ts';
import { chainTargets, enemiesInRange, selectPrimaryTarget } from '../game/combat.ts';
import { CHAIN_RADIUS, GRID_H, GRID_W, TOWER_DEFS } from '../game/constants.ts';
import { resolveTowerStats } from '../game/economy.ts';
import type { Enemy, GameState, Tower } from '../game/types.ts';
import { playImpact, playTone } from '@clubhouse/shared/synthAudio';

export const CELL = 64;
export const MAX_FLOOR_DECALS = 80;
export const HIT_FLASH_DURATION = 0.08;
export const MIN_CAMERA_SHAKE_PX = 1;
export const MAX_CAMERA_SHAKE_PX = 3;
export const AMBIENT_PARTICLE_COUNT = 28;
const MORTAR_ARC_PEAK_PX = 50;

export interface Projectile {
  id: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  targetX: number;
  targetY: number;
  progress: number;
  speed: number;
  type: 'crossbow' | 'mortar';
  color: string;
  splashRadius?: number;
}

export interface Beam {
  id: number;
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
  life: number;
  maxLife: number;
  type: 'coil' | 'frost' | 'hammer' | 'grinder' | 'mortar' | 'overdrive';
  radius?: number;
  cx?: number;
  cy?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  shape?: 'dot' | 'gear' | 'spark';
  rotation?: number;
  spin?: number;
}

export interface FloorDecal {
  id: number;
  x: number;
  y: number;
  kind: 'gear' | 'scorch' | 'oil';
  radius: number;
  rotation: number;
  teeth: number;
  color: string;
  life: number;
  maxLife: number;
  initialAlpha: number;
}

export interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  color: string;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface TowerVisualState {
  currentAimAngle: number;
  targetAimAngle: number;
  recoilOffset: number;
  muzzleFlashLife: number;
  muzzleFlashColor: string;
}

export interface VfxManager {
  projectiles: Projectile[];
  beams: Beam[];
  particles: Particle[];
  decals: FloorDecal[];
  ambientParticles: AmbientParticle[];
  ambientBiomeId: BiomeId | null;
  floatingTexts: FloatingText[];
  hitFlashes: Map<number, number>;
  towerVisuals: Map<number, TowerVisualState>;
  shakeTime: number;
  shakeDuration: number;
  shakeIntensity: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  elapsed: number;
  nextId: number;
  isAttract?: boolean;
}

export function createVfxManager(isAttract = false): VfxManager {
  return {
    projectiles: [],
    beams: [],
    particles: [],
    decals: [],
    ambientParticles: [],
    ambientBiomeId: null,
    floatingTexts: [],
    hitFlashes: new Map(),
    towerVisuals: new Map(),
    shakeTime: 0,
    shakeDuration: 0,
    shakeIntensity: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    elapsed: 0,
    nextId: 1,
    isAttract,
  };
}

/**
 * Quadratic parabolic elevation above the linear ground shadow for mortar shells.
 * Returns 0 at t=0 and t=1, peaking at `peakHeight` when t=0.5.
 */
export function computeParabolicArcOffset(progress: number, peakHeight = MORTAR_ARC_PEAK_PX): number {
  const t = Math.max(0, Math.min(1, progress));
  return 4 * t * (1 - t) * peakHeight;
}

/**
 * Ground shadow shrinks smoothly as the mortar shell gains altitude.
 */
export function computeMortarShadowScale(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  return 1 - 0.38 * (4 * t * (1 - t));
}

/**
 * Triggers a micro camera shake whose amplitude is clamped to [1, 3] px.
 * Completely suppressed when in attract / preview mode.
 */
export function triggerCameraShake(
  vfx: VfxManager,
  intensity: number,
  duration = 0.14,
): void {
  if (vfx.isAttract) return;
  const clamped = Math.max(MIN_CAMERA_SHAKE_PX, Math.min(MAX_CAMERA_SHAKE_PX, intensity));
  vfx.shakeIntensity = Math.min(MAX_CAMERA_SHAKE_PX, Math.max(vfx.shakeIntensity, clamped));
  vfx.shakeTime = Math.max(vfx.shakeTime, duration);
  vfx.shakeDuration = Math.max(vfx.shakeDuration, duration);
  updateCameraShakeOffsets(vfx);
}

function updateCameraShakeOffsets(vfx: VfxManager): void {
  if (vfx.shakeTime <= 0 || vfx.shakeDuration <= 0) {
    vfx.shakeOffsetX = 0;
    vfx.shakeOffsetY = 0;
    return;
  }
  const decay = Math.max(0, Math.min(1, vfx.shakeTime / vfx.shakeDuration));
  const amp = Math.min(MAX_CAMERA_SHAKE_PX, vfx.shakeIntensity * decay);
  const angle = vfx.elapsed * 95 + vfx.shakeTime * 140;
  vfx.shakeOffsetX = Math.max(-MAX_CAMERA_SHAKE_PX, Math.min(MAX_CAMERA_SHAKE_PX, Math.cos(angle) * amp));
  vfx.shakeOffsetY = Math.max(
    -MAX_CAMERA_SHAKE_PX,
    Math.min(MAX_CAMERA_SHAKE_PX, Math.sin(angle * 1.37) * amp),
  );
}

/**
 * Inserts a persistent floor decal into the capped pool (evicting oldest when full).
 */
export function spawnFloorDecal(vfx: VfxManager, decal: Omit<FloorDecal, 'id'>): void {
  while (vfx.decals.length >= MAX_FLOOR_DECALS) {
    vfx.decals.shift();
  }
  vfx.decals.push({ id: vfx.nextId++, ...decal });
}

/**
 * Renders a toothed brass/iron clockwork gear centered at (x, y).
 * Shared by corner HUD gears, floor decals, and flying gear shatter particles.
 */
export function drawBrassGear(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  teeth: number,
  angle: number,
  fillColor: string,
  strokeColor: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  const toothDepth = radius * 0.24;
  const innerRadius = radius - toothDepth;
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a1 = i * step;
    const a2 = a1 + step * 0.25;
    const a3 = a1 + step * 0.5;
    const a4 = a1 + step * 0.75;
    ctx.lineTo(Math.cos(a1) * innerRadius, Math.sin(a1) * innerRadius);
    ctx.lineTo(Math.cos(a2) * radius, Math.sin(a2) * radius);
    ctx.lineTo(Math.cos(a3) * radius, Math.sin(a3) * radius);
    ctx.lineTo(Math.cos(a4) * innerRadius, Math.sin(a4) * innerRadius);
  }
  ctx.closePath();
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(0.9, radius * 0.09);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = '#1c1409';
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = strokeColor;
  ctx.fill();
  ctx.restore();
}

let lastMortarSoundTime = 0;
export function playMortarBoom(): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastMortarSoundTime < 80) return;
  lastMortarSoundTime = now;
  playImpact(0.65);
  playTone(55, 'sawtooth', 0.22, 0.02, 0.09);
  playTone(40, 'sine', 0.28, 0.04, 0.08);
}

let lastTeslaSoundTime = 0;
export function playTeslaZap(): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastTeslaSoundTime < 70) return;
  lastTeslaSoundTime = now;
  playTone(720, 'sawtooth', 0.07, 0, 0.06);
  playTone(980, 'square', 0.05, 0.015, 0.05);
  playTone(450, 'triangle', 0.09, 0.03, 0.04);
}

let lastHammerSoundTime = 0;
export function playHammerCrunch(): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastHammerSoundTime < 70) return;
  lastHammerSoundTime = now;
  playImpact(0.85);
  playTone(85, 'square', 0.14, 0, 0.08);
  playTone(130, 'triangle', 0.1, 0.02, 0.07);
}

let lastRicochetSoundTime = 0;
export function playArmorRicochet(): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastRicochetSoundTime < 60) return;
  lastRicochetSoundTime = now;
  playTone(1200, 'triangle', 0.07, 0, 0.07);
  playTone(1800, 'sine', 0.05, 0.01, 0.05);
  playTone(480, 'square', 0.05, 0.02, 0.04);
}

let lastBossAlertSoundTime = 0;
export function playBossAlertTone(): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastBossAlertSoundTime < 1000) return;
  lastBossAlertSoundTime = now;
  playTone(110, 'sawtooth', 0.45, 0, 0.12);
  playTone(146.83, 'square', 0.35, 0.12, 0.1);
  playTone(82.4, 'sawtooth', 0.6, 0.25, 0.14);
  playImpact(1.0);
}

/**
 * Keyboard input recognizer for Sakurai gameplay-ux-009 Rapid Retry.
 * Detects Space, Enter, or KeyR (r / R).
 */
export function isRapidRetryKey(event: { key: string; code?: string }): boolean {
  const { key, code } = event;
  return (
    key === ' ' ||
    key === 'Enter' ||
    key === 'r' ||
    key === 'R' ||
    code === 'Space' ||
    code === 'Enter' ||
    code === 'KeyR'
  );
}

interface BurstOptions {
  count: number;
  baseAngle?: number;
  spread?: number;
  speedMin: number;
  speedRange: number;
  size: number;
  life: number;
  colorAt: (index: number) => string;
  shapeAt?: (index: number) => Particle['shape'];
  biasVx?: number;
  biasVy?: number;
}

function emitParticleBurst(vfx: VfxManager, x: number, y: number, opts: BurstOptions): void {
  const base = opts.baseAngle ?? 0;
  const spread = opts.spread ?? Math.PI * 2;
  for (let i = 0; i < opts.count; i++) {
    const ang = base + (Math.random() - 0.5) * spread;
    const spd = opts.speedMin + Math.random() * opts.speedRange;
    const shape = opts.shapeAt ? opts.shapeAt(i) : 'spark';
    vfx.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd + (opts.biasVx ?? 0),
      vy: Math.sin(ang) * spd + (opts.biasVy ?? 0),
      color: opts.colorAt(i),
      size: shape === 'gear' ? opts.size * 1.45 : opts.size,
      life: opts.life,
      maxLife: opts.life,
      shape,
      rotation: shape === 'gear' ? Math.random() * Math.PI * 2 : undefined,
      spin: shape === 'gear' ? (Math.random() - 0.5) * 14 : undefined,
    });
  }
}

export function getMuzzleFlashColor(type: Tower['type'], branch: Tower['branch']): string {
  if (branch === 'b') {
    return '#22d3ee';
  }
  switch (type) {
    case 'crossbow':
      return '#fbbf24';
    case 'grinder':
      return '#f97316';
    case 'frost':
      return '#38bdf8';
    case 'coil':
      return '#c084fc';
    case 'hammer':
      return '#f59e0b';
    case 'mortar':
      return '#ea580c';
    default:
      return '#fbbf24';
  }
}

function spawnTowerFireVfx(
  vfx: VfxManager,
  state: GameState,
  t: Tower,
  isOverdrive: boolean,
  isAttract = false,
): void {
  const cx = t.x * CELL + CELL / 2;
  const cy = t.y * CELL + CELL / 2;
  const stats = resolveTowerStats(t);
  const def = TOWER_DEFS[t.type];
  const targetsAir = stats.targetsAir ?? def.targetsAir;
  const inRange = enemiesInRange(state.enemies, t.x + 0.5, t.y + 0.5, stats.range, targetsAir);
  const primary = selectPrimaryTarget(inRange);

  const aimAngle = primary
    ? Math.atan2(primary.worldY * CELL - cy, primary.worldX * CELL - cx)
    : -Math.PI / 2;

  let vis = vfx.towerVisuals.get(t.id);
  if (!vis) {
    vis = {
      currentAimAngle: aimAngle,
      targetAimAngle: aimAngle,
      recoilOffset: 0,
      muzzleFlashLife: 0,
      muzzleFlashColor: '#fbbf24',
    };
    vfx.towerVisuals.set(t.id, vis);
  }
  vis.targetAimAngle = aimAngle;
  vis.recoilOffset = isOverdrive ? 6 : 4;
  vis.muzzleFlashLife = 0.1;
  vis.muzzleFlashColor = isOverdrive ? '#fef08a' : getMuzzleFlashColor(t.type, t.branch);

  if (isOverdrive) {
    emitParticleBurst(vfx, cx, cy - 10, {
      count: 3,
      baseAngle: -Math.PI / 2,
      spread: 1.2,
      speedMin: 40,
      speedRange: 50,
      size: 3.5,
      life: 0.35,
      colorAt: () => '#fbbf24',
    });
  }

  if (t.type === 'frost') {
    vfx.beams.push({
      id: vfx.nextId++,
      points: [{ x: cx, y: cy }],
      color: '#38bdf8',
      width: 3,
      life: 0.3,
      maxLife: 0.3,
      type: 'frost',
      radius: stats.range * CELL,
      cx,
      cy,
    });
    return;
  }

  if (t.type === 'grinder') {
    vfx.beams.push({
      id: vfx.nextId++,
      points: [{ x: cx, y: cy }],
      color: isOverdrive ? '#f59e0b' : '#fb923c',
      width: isOverdrive ? 3 : 2,
      life: 0.22,
      maxLife: 0.22,
      type: 'grinder',
      cx,
      cy,
    });
    emitParticleBurst(vfx, cx, cy, {
      count: isOverdrive ? 10 : 6,
      speedMin: 60,
      speedRange: 80,
      size: 2.8,
      life: 0.25,
      colorAt: () => (isOverdrive ? '#fde047' : '#f97316'),
    });
    return;
  }

  if (!primary) return;
  const tx = primary.worldX * CELL;
  const ty = primary.worldY * CELL;

  if (t.type === 'crossbow') {
    vfx.projectiles.push({
      id: vfx.nextId++,
      startX: cx,
      startY: cy,
      currentX: cx,
      currentY: cy,
      targetX: tx,
      targetY: ty,
      progress: 0,
      speed: isOverdrive ? 7.0 : 5.2,
      type: 'crossbow',
      color: isOverdrive ? '#fef08a' : '#fbbf24',
    });
  } else if (t.type === 'mortar') {
    const splashR = (stats.splashRadius ?? def.splashRadius ?? 1.5) * CELL;
    vfx.projectiles.push({
      id: vfx.nextId++,
      startX: cx,
      startY: cy,
      currentX: cx,
      currentY: cy,
      targetX: tx,
      targetY: ty,
      progress: 0,
      speed: isOverdrive ? 2.6 : 1.9,
      type: 'mortar',
      color: isOverdrive ? '#f97316' : '#ea580c',
      splashRadius: splashR,
    });
  } else if (t.type === 'coil') {
    if (!isAttract) playTeslaZap();
    const chainMax = stats.chainTargets ?? def.chainTargets ?? 3;
    const chained = chainTargets(primary, inRange, chainMax, CHAIN_RADIUS);
    vfx.beams.push({
      id: vfx.nextId++,
      points: [{ x: cx, y: cy }, ...chained.map((c) => ({ x: c.worldX * CELL, y: c.worldY * CELL }))],
      color: isOverdrive ? '#c084fc' : '#a78bfa',
      width: isOverdrive ? 4 : 3,
      life: 0.24,
      maxLife: 0.24,
      type: 'coil',
    });
  } else if (t.type === 'hammer') {
    if (!isAttract) {
      playHammerCrunch();
      triggerCameraShake(vfx, 1.8, 0.11);
    }
    vfx.beams.push({
      id: vfx.nextId++,
      points: [{ x: tx, y: ty }],
      color: '#c45c26',
      width: isOverdrive ? 4.5 : 3,
      life: 0.26,
      maxLife: 0.26,
      type: 'hammer',
      cx: tx,
      cy: ty,
    });
  }
}

function spawnEnemyDamageAndDeathVfx(
  vfx: VfxManager,
  e: Enemy,
  prevHp: number | undefined,
  isOverdrive: boolean,
  isAttract = false,
): void {
  const ex = e.worldX * CELL;
  const ey = e.worldY * CELL;

  if (prevHp !== undefined && e.hp < prevHp) {
    vfx.hitFlashes.set(e.id, HIT_FLASH_DURATION);
    if (e.type === 'boss' && !isAttract) {
      triggerCameraShake(vfx, e.dead ? 3.0 : 1.5, 0.14);
    }
    if (e.type === 'ironclad') {
      if (!isAttract) playArmorRicochet();
      emitParticleBurst(vfx, ex, ey, {
        count: isOverdrive ? 8 : 5,
        baseAngle: -Math.PI / 2,
        spread: Math.PI * 1.2,
        speedMin: 70,
        speedRange: 80,
        size: 2.6,
        life: 0.22,
        colorAt: (i) => (i % 2 === 0 ? '#f8fafc' : '#38bdf8'),
      });
    } else {
      emitParticleBurst(vfx, ex, ey, {
        count: isOverdrive ? 5 : 3,
        speedMin: 30,
        speedRange: 50,
        size: 2,
        life: 0.2,
        colorAt: () => (isOverdrive ? '#fef08a' : '#fde047'),
      });
    }
  }

  if (!e.dead || (prevHp !== undefined && prevHp <= 0)) return;

  const isBoss = e.type === 'boss';
  vfx.floatingTexts.push({
    id: vfx.nextId++,
    x: ex,
    y: ey - 12,
    text: isOverdrive ? `+${e.killReward}⚙ 🔥` : `+${e.killReward}⚙`,
    color: isOverdrive ? '#fef08a' : '#facc15',
    life: 0.85,
    maxLife: 0.85,
  });

  const dirLen = Math.hypot(e.dirX, e.dirY);
  const normX = dirLen > 0 ? e.dirX / dirLen : 1;
  const normY = dirLen > 0 ? e.dirY / dirLen : 0;
  const baseAngle = Math.atan2(normY, normX);

  emitParticleBurst(vfx, ex, ey, {
    count: (isBoss ? 14 : 9) + (isOverdrive ? 4 : 0),
    baseAngle,
    spread: 1.5,
    speedMin: 60,
    speedRange: isBoss ? 90 : 65,
    size: isBoss ? 3.6 : 2.8,
    life: 0.44,
    biasVx: normX * 28,
    biasVy: normY * 28,
    shapeAt: (i) => (i % 3 === 0 ? 'gear' : 'spark'),
    colorAt: (i) =>
      i % 3 === 0 ? (i % 2 === 0 ? '#d97706' : '#94a3b8') : isOverdrive ? '#fef08a' : '#fb923c',
  });

  spawnFloorDecal(vfx, {
    x: ex,
    y: ey,
    kind: isBoss ? 'scorch' : 'oil',
    radius: isBoss ? 24 : 13 + Math.random() * 5,
    rotation: Math.random() * Math.PI * 2,
    teeth: 0,
    color: isBoss ? '#451a03' : '#0f172a',
    life: isBoss ? 10 : 7.5,
    maxLife: isBoss ? 10 : 7.5,
    initialAlpha: isBoss ? 0.65 : 0.52,
  });

  const gearCount = isBoss ? 2 : 1;
  for (let g = 0; g < gearCount; g++) {
    const offsetAngle = baseAngle + (g === 0 ? 0.5 : -0.7);
    const offsetDist = 5 + Math.random() * 10;
    spawnFloorDecal(vfx, {
      x: ex + Math.cos(offsetAngle) * offsetDist,
      y: ey + Math.sin(offsetAngle) * offsetDist,
      kind: 'gear',
      radius: isBoss ? 9 : 5.5 + Math.random() * 2.5,
      rotation: Math.random() * Math.PI * 2,
      teeth: g % 2 === 0 ? 8 : 6,
      color: g % 2 === 0 ? '#b45309' : '#64748b',
      life: 8.5,
      maxLife: 8.5,
      initialAlpha: 0.72,
    });
  }
}

export function spawnCombatVfx(
  vfx: VfxManager,
  state: GameState,
  prevTowers: Map<number, number>,
  prevEnemies: Map<number, number>,
  prevCombo = 0,
  isAttract?: boolean,
): void {
  if (isAttract !== undefined) vfx.isAttract = isAttract;
  const attract = Boolean(vfx.isAttract);
  const isOverdrive = state.overdriveRemaining > 0;

  for (const t of state.towers) {
    const prevCooldown = prevTowers.get(t.id);
    const stats = resolveTowerStats(t);
    const minFireCooldown = (1 / stats.fireRate) * 0.75;
    if (prevCooldown !== undefined && t.cooldown > prevCooldown && t.cooldown >= minFireCooldown) {
      spawnTowerFireVfx(vfx, state, t, isOverdrive, attract);
    }
  }

  for (const e of state.enemies) {
    spawnEnemyDamageAndDeathVfx(vfx, e, prevEnemies.get(e.id), isOverdrive, attract);
  }

  if (state.currentCombo >= 3 && state.currentCombo > prevCombo && state.enemies.length > 0) {
    const lead = state.enemies[0];
    const lx = lead ? lead.worldX * CELL : (GRID_W * CELL) / 2;
    const ly = lead ? lead.worldY * CELL - 28 : (GRID_H * CELL) / 2;
    const comboLabel =
      state.currentCombo >= 10
        ? `🔥 ${state.currentCombo}x 發條狂暴!`
        : state.currentCombo >= 5
          ? `⚡ ${state.currentCombo}x 連擊!`
          : `${state.currentCombo}x 連擊`;
    vfx.floatingTexts.push({
      id: vfx.nextId++,
      x: lx,
      y: ly,
      text: comboLabel,
      color: state.currentCombo >= 10 ? '#f43f5e' : state.currentCombo >= 5 ? '#f97316' : '#38bdf8',
      life: 0.95,
      maxLife: 0.95,
    });
  }
}

/**
 * Spawns golden steam, Overdrive lightning arcs, and flying cogs when Overdrive activates.
 */
export function spawnOverdriveVfx(vfx: VfxManager, state: GameState, isAttract?: boolean): void {
  if (isAttract !== undefined) vfx.isAttract = isAttract;
  if (!vfx.isAttract) {
    triggerCameraShake(vfx, 2.6, 0.18);
  }

  for (let idx = 0; idx < state.towers.length; idx++) {
    const t = state.towers[idx];
    const cx = t.x * CELL + CELL / 2;
    const cy = t.y * CELL + CELL / 2;
    vfx.beams.push({
      id: vfx.nextId++,
      points: [{ x: cx, y: cy }],
      color: '#f59e0b',
      width: 4,
      life: 0.55,
      maxLife: 0.55,
      type: 'overdrive',
      cx,
      cy,
    });

    if (idx > 0) {
      const prev = state.towers[idx - 1];
      vfx.beams.push({
        id: vfx.nextId++,
        points: [
          { x: prev.x * CELL + CELL / 2, y: prev.y * CELL + CELL / 2 },
          { x: cx, y: cy },
        ],
        color: '#fde047',
        width: 3,
        life: 0.45,
        maxLife: 0.45,
        type: 'overdrive',
      });
    }

    emitParticleBurst(vfx, cx, cy, {
      count: 10,
      speedMin: 60,
      speedRange: 90,
      size: 3.2,
      life: 0.45,
      shapeAt: (i) => (i % 3 === 0 ? 'gear' : 'spark'),
      colorAt: (i) => (i % 2 === 0 ? '#fde047' : '#ea580c'),
    });
  }

  vfx.floatingTexts.push({
    id: vfx.nextId++,
    x: (GRID_W * CELL) / 2,
    y: (GRID_H * CELL) / 2 - 30,
    text: '⚙️🔥 發條超頻全開！ 🔥⚙️',
    color: '#fbbf24',
    life: 1.4,
    maxLife: 1.4,
  });
}

function makeAmbientParticle(biome: BiomeConfig, randomPos: boolean): AmbientParticle {
  const boardW = GRID_W * CELL;
  const boardH = GRID_H * CELL;
  const color = biome.particleColors[Math.floor(Math.random() * biome.particleColors.length)];
  const style = biome.particleStyle;
  let vx = 10 + Math.random() * 14;
  let vy = -6 + Math.random() * 12;
  if (style === 'ember') {
    vx = (Math.random() - 0.35) * 18;
    vy = -(16 + Math.random() * 20);
  } else if (style === 'frost') {
    vx = (Math.random() - 0.5) * 14;
    vy = 14 + Math.random() * 18;
  } else if (style === 'void') {
    vx = (Math.random() - 0.5) * 16;
    vy = (Math.random() - 0.5) * 16;
  }
  return {
    x: randomPos ? Math.random() * boardW : style === 'dust' ? 0 : Math.random() * boardW,
    y: randomPos
      ? Math.random() * boardH
      : style === 'ember'
        ? boardH + 4
        : style === 'frost'
          ? -4
          : Math.random() * boardH,
    vx,
    vy,
    size: style === 'frost' ? 1.8 + Math.random() * 1.6 : 1.4 + Math.random() * 1.5,
    alpha: 0.22 + Math.random() * 0.32,
    phase: Math.random() * Math.PI * 2,
    color,
  };
}

function updateAmbientParticles(vfx: VfxManager, dt: number, wave: number): void {
  const biome = getBiomeForWave(wave);
  if (vfx.ambientBiomeId !== biome.id || vfx.ambientParticles.length === 0) {
    vfx.ambientBiomeId = biome.id;
    vfx.ambientParticles = Array.from({ length: AMBIENT_PARTICLE_COUNT }, () =>
      makeAmbientParticle(biome, true),
    );
  }
  const boardW = GRID_W * CELL;
  const boardH = GRID_H * CELL;
  for (let i = 0; i < vfx.ambientParticles.length; i++) {
    const ap = vfx.ambientParticles[i];
    ap.phase += dt * 2.2;
    const sway = biome.particleStyle === 'frost' ? Math.sin(ap.phase) * 10 : Math.cos(ap.phase) * 5;
    ap.x += (ap.vx + sway) * dt;
    ap.y += ap.vy * dt;
    if (ap.x < -8 || ap.x > boardW + 8 || ap.y < -8 || ap.y > boardH + 8) {
      vfx.ambientParticles[i] = makeAmbientParticle(biome, false);
    }
  }
}

export function updateVfx(vfx: VfxManager, dt: number, wave = 1, isAttract?: boolean): void {
  if (isAttract !== undefined) vfx.isAttract = isAttract;
  const attract = Boolean(vfx.isAttract);
  vfx.elapsed += dt;

  for (const [id, remaining] of vfx.hitFlashes.entries()) {
    const next = remaining - dt;
    if (next <= 0) vfx.hitFlashes.delete(id);
    else vfx.hitFlashes.set(id, next);
  }

  // Update tower visual states: recoil decay, muzzle flash decay, smooth aim interpolation
  for (const vis of vfx.towerVisuals.values()) {
    if (vis.recoilOffset > 0) {
      vis.recoilOffset = Math.max(0, vis.recoilOffset - dt * 25);
    }
    if (vis.muzzleFlashLife > 0) {
      vis.muzzleFlashLife = Math.max(0, vis.muzzleFlashLife - dt);
    }
    const diff = ((vis.targetAimAngle - vis.currentAimAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    vis.currentAimAngle += diff * Math.min(1, dt * 14);
  }

  if (vfx.shakeTime > 0) {
    vfx.shakeTime = Math.max(0, vfx.shakeTime - dt);
    if (vfx.shakeTime <= 0) {
      vfx.shakeIntensity = 0;
      vfx.shakeDuration = 0;
    }
    updateCameraShakeOffsets(vfx);
  }

  for (let i = vfx.projectiles.length - 1; i >= 0; i--) {
    const p = vfx.projectiles[i];
    p.progress += dt * p.speed;
    const clampedProgress = Math.min(1, p.progress);
    p.currentX = p.startX + (p.targetX - p.startX) * clampedProgress;
    p.currentY = p.startY + (p.targetY - p.startY) * clampedProgress;

    if (p.type === 'mortar' && p.progress < 1 && Math.random() < 0.45) {
      const arcOffset = computeParabolicArcOffset(clampedProgress);
      vfx.particles.push({
        x: p.currentX + (Math.random() - 0.5) * 3,
        y: p.currentY - arcOffset + (Math.random() - 0.5) * 3,
        vx: (Math.random() - 0.5) * 12,
        vy: -8 - Math.random() * 14,
        color: Math.random() < 0.5 ? '#fb923c' : '#fde047',
        size: 2.4,
        life: 0.22,
        maxLife: 0.22,
        shape: 'spark',
      });
    }

    if (p.progress >= 1) {
      vfx.projectiles.splice(i, 1);
      if (p.type === 'mortar' && p.splashRadius) {
        if (!attract) {
          playMortarBoom();
          triggerCameraShake(vfx, 2.2, 0.14);
        }
        vfx.beams.push({
          id: vfx.nextId++,
          points: [{ x: p.targetX, y: p.targetY }],
          color: '#ea580c',
          width: 3,
          life: 0.34,
          maxLife: 0.34,
          type: 'mortar',
          radius: p.splashRadius,
          cx: p.targetX,
          cy: p.targetY,
        });
        spawnFloorDecal(vfx, {
          x: p.targetX,
          y: p.targetY,
          kind: 'scorch',
          radius: Math.min(28, Math.max(14, p.splashRadius * 0.32)),
          rotation: Math.random() * Math.PI * 2,
          teeth: 0,
          color: '#291509',
          life: 7.0,
          maxLife: 7.0,
          initialAlpha: 0.58,
        });
        emitParticleBurst(vfx, p.targetX, p.targetY, {
          count: 12,
          speedMin: 45,
          speedRange: 80,
          size: 3.3,
          life: 0.34,
          colorAt: (s) => (s % 3 === 0 ? '#fde047' : s % 3 === 1 ? '#f97316' : '#ea580c'),
        });
      }
    }
  }

  for (let i = vfx.beams.length - 1; i >= 0; i--) {
    vfx.beams[i].life -= dt;
    if (vfx.beams[i].life <= 0) vfx.beams.splice(i, 1);
  }

  for (let i = vfx.particles.length - 1; i >= 0; i--) {
    const pt = vfx.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.rotation !== undefined && pt.spin !== undefined) pt.rotation += pt.spin * dt;
    if (pt.life <= 0) vfx.particles.splice(i, 1);
  }

  for (let i = vfx.decals.length - 1; i >= 0; i--) {
    vfx.decals[i].life -= dt;
    if (vfx.decals[i].life <= 0) vfx.decals.splice(i, 1);
  }

  for (let i = vfx.floatingTexts.length - 1; i >= 0; i--) {
    const ft = vfx.floatingTexts[i];
    ft.life -= dt;
    ft.y -= 26 * dt;
    if (ft.life <= 0) vfx.floatingTexts.splice(i, 1);
  }

  updateAmbientParticles(vfx, dt, wave);
}

/**
 * Draws persistent fading floor decals (scorch marks, oil stains, broken gears)
 * beneath towers and units.
 */
export function drawFloorDecals(ctx: CanvasRenderingContext2D, vfx: VfxManager): void {
  for (const d of vfx.decals) {
    const lifeRatio = Math.max(0, d.life / d.maxLife);
    const alpha = d.initialAlpha * Math.min(1, lifeRatio * 1.4);
    if (alpha <= 0.01) continue;

    ctx.save();
    ctx.globalAlpha = alpha;
    if (d.kind === 'gear') {
      drawBrassGear(ctx, d.x, d.y, d.radius, d.teeth, d.rotation, d.color, '#1c1409');
    } else if (d.kind === 'scorch') {
      const grad = ctx.createRadialGradient(d.x, d.y, 2, d.x, d.y, d.radius);
      grad.addColorStop(0, 'rgba(10, 6, 4, 0.85)');
      grad.addColorStop(0.55, 'rgba(55, 24, 10, 0.45)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius, d.radius * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Draws biome-specific atmospheric floating particles using additive blending.
 */
export function drawAmbientParticles(ctx: CanvasRenderingContext2D, vfx: VfxManager): void {
  if (vfx.ambientParticles.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const ap of vfx.ambientParticles) {
    ctx.globalAlpha = ap.alpha;
    ctx.fillStyle = ap.color;
    ctx.beginPath();
    ctx.arc(ap.x, ap.y, ap.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function strokeLightningPath(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  jitterAmp = 11,
): void {
  ctx.beginPath();
  for (let k = 0; k < points.length - 1; k++) {
    const p1 = points[k];
    const p2 = points[k + 1];
    if (k === 0) ctx.moveTo(p1.x, p1.y);
    const segments = 4;
    const dx = (p2.x - p1.x) / segments;
    const dy = (p2.y - p1.y) / segments;
    const len = Math.hypot(-dy, dx);
    const normX = len > 0 ? -dy / len : 0;
    const normY = len > 0 ? dx / len : 0;
    for (let s = 1; s < segments; s++) {
      const jitter = (Math.random() - 0.5) * jitterAmp;
      ctx.lineTo(p1.x + dx * s + normX * jitter, p1.y + dy * s + normY * jitter);
    }
    ctx.lineTo(p2.x, p2.y);
  }
}

function drawAdditiveBeams(ctx: CanvasRenderingContext2D, beams: Beam[]): void {
  if (beams.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const b of beams) {
    const alpha = Math.max(0, b.life / b.maxLife);
    if (b.type === 'frost' && b.cx !== undefined && b.cy !== undefined && b.radius) {
      const curR = b.radius * (1 - alpha * 0.4);
      const grad = ctx.createRadialGradient(b.cx, b.cy, curR * 0.2, b.cx, b.cy, curR);
      grad.addColorStop(0, `rgba(56, 189, 248, ${alpha * 0.06})`);
      grad.addColorStop(0.75, `rgba(56, 189, 248, ${alpha * 0.24})`);
      grad.addColorStop(1, `rgba(186, 230, 253, ${alpha * 0.05})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, curR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(186, 230, 253, ${alpha * 0.8})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (b.type === 'mortar' && b.cx !== undefined && b.cy !== undefined && b.radius) {
      const curR = b.radius * (1 - alpha * 0.28);
      const grad = ctx.createRadialGradient(b.cx, b.cy, 2, b.cx, b.cy, curR);
      grad.addColorStop(0, `rgba(254, 240, 138, ${alpha * 0.72})`);
      grad.addColorStop(0.45, `rgba(249, 115, 22, ${alpha * 0.48})`);
      grad.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, curR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(254, 215, 170, ${alpha * 0.9})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (b.type === 'hammer' && b.cx !== undefined && b.cy !== undefined) {
      const curR = 40 * (1 - alpha * 0.7);
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, curR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 146, 60, ${alpha * 0.85})`;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = `rgba(254, 240, 138, ${alpha * 0.9})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (b.type === 'grinder' && b.cx !== undefined && b.cy !== undefined) {
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, 27, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 146, 60, ${alpha * 0.75})`;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    } else if (b.type === 'overdrive') {
      if (b.points.length >= 2) {
        strokeLightningPath(ctx, b.points, 14);
        ctx.strokeStyle = `rgba(245, 158, 11, ${alpha * 0.5})`;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = `rgba(254, 240, 138, ${alpha * 0.9})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (b.cx !== undefined && b.cy !== undefined) {
        ctx.beginPath();
        ctx.arc(b.cx, b.cy, 36 * (1 - alpha * 0.65), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 191, 36, ${alpha * 0.8})`;
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
    } else if (b.type === 'coil' && b.points.length >= 2) {
      strokeLightningPath(ctx, b.points, 12);
      ctx.strokeStyle = `rgba(139, 92, 246, ${alpha * 0.45})`;
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.strokeStyle = `rgba(196, 181, 253, ${alpha * 0.85})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawVfx(ctx: CanvasRenderingContext2D, vfx: VfxManager): void {
  drawAdditiveBeams(ctx, vfx.beams);

  for (const p of vfx.projectiles) {
    if (p.type !== 'mortar') continue;
    const shadowScale = computeMortarShadowScale(p.progress);
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${0.46 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(p.currentX, p.currentY, 6.5 * shadowScale, 3.6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const p of vfx.projectiles) {
    ctx.save();
    if (p.type === 'crossbow') {
      const angle = Math.atan2(p.targetY - p.startY, p.targetX - p.startX);
      ctx.translate(p.currentX, p.currentY);
      ctx.rotate(angle);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.fillRect(-13, -3, 18, 6);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-8, -1.5, 14, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(4, -1, 3.5, 2);
    } else if (p.type === 'mortar') {
      const shellY = p.currentY - computeParabolicArcOffset(p.progress);
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(p.currentX, shellY, 1, p.currentX, shellY, 12);
      glow.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
      glow.addColorStop(0.5, 'rgba(249, 115, 22, 0.6)');
      glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.currentX, shellY, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.arc(p.currentX, shellY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const pt of vfx.particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (pt.shape === 'gear') {
      drawBrassGear(
        ctx,
        pt.x,
        pt.y,
        pt.size * (0.65 + 0.35 * alpha),
        6,
        pt.rotation ?? 0,
        pt.color,
        '#1c1409',
      );
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  for (const ft of vfx.floatingTexts) {
    const alpha = Math.max(0, ft.life / ft.maxLife);
    ctx.save();
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = ft.color;
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}

/**
 * Continuously tracks and updates the aim angle for each tower toward its primary target in range.
 */
export function updateTowerAimAngles(
  vfx: VfxManager,
  towers: Tower[],
  enemies: Enemy[],
): void {
  const currentTowerIds = new Set<number>();
  for (const t of towers) {
    currentTowerIds.add(t.id);
    const stats = resolveTowerStats(t);
    const def = TOWER_DEFS[t.type];
    const targetsAir = stats.targetsAir ?? def.targetsAir;
    const inRange = enemiesInRange(enemies, t.x + 0.5, t.y + 0.5, stats.range, targetsAir);
    const primary = selectPrimaryTarget(inRange);
    if (primary) {
      const cx = t.x * CELL + CELL / 2;
      const cy = t.y * CELL + CELL / 2;
      const tx = primary.worldX * CELL;
      const ty = primary.worldY * CELL;
      const angle = Math.atan2(ty - cy, tx - cx);
      let vis = vfx.towerVisuals.get(t.id);
      if (!vis) {
        vis = {
          currentAimAngle: angle,
          targetAimAngle: angle,
          recoilOffset: 0,
          muzzleFlashLife: 0,
          muzzleFlashColor: '#fbbf24',
        };
        vfx.towerVisuals.set(t.id, vis);
      } else {
        vis.targetAimAngle = angle;
      }
    }
  }

  // Clean up sold towers
  for (const id of vfx.towerVisuals.keys()) {
    if (!currentTowerIds.has(id)) {
      vfx.towerVisuals.delete(id);
    }
  }
}
