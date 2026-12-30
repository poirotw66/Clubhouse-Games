import {startStorm, roadCondition, sampleStorm, type StormRun} from './storm.ts';
import {CHARACTERS, DIFFICULTIES, type DifficultyId} from '../data/characters.ts';
import {rivalForChar, type RivalStyle} from '../data/rivals.ts';
import {
  BOUNDARY_BARRIER_LATERAL,
  BOUNDARY_SHOULDER_LATERAL,
  EMERGENCY_RESPAWN_LATERAL,
  HOMING_SPEED,
  HOMING_WARNING_DIST,
  LAP_TOTAL,
  MAX_LATERAL,
  RACER_COUNT,
  SURFACE_BOOST,
  SURFACE_GRASS,
} from './constants.ts';
import {poseAt, type GhostLap, type GhostSample} from './ghost.ts';
import {
  bestLapKey,
  DEFAULT_RACE_OPTIONS,
  migrateBestTimesMap,
  type RaceMode,
  type RaceOptions,
} from './raceOptions.ts';
import {
  calculateDraftAccelMult,
  calculateDraftTopSpeed,
  findSlipstreamTarget,
  SLIP_ACCEL_MULT,
  SLIP_SPEED_MULT,
} from './slipstream.ts';
import {indexDelta, lateralOffset, nearestIndex, pointAt} from './spline.ts';
import {getTrackAssets, surfaceAt, type TrackAssets} from './trackAssets.ts';

export type {RaceMode, RaceOptions};
export {bestLapKey, DEFAULT_RACE_OPTIONS, migrateBestTimesMap};

export type ItemId =
  | 'boost'
  | 'oil'
  | 'homing'
  | 'shield'
  | 'triple-boost'
  | 'lightning'
  | 'magnet';

export interface RaceInput {
  steer: number;
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  useItem: boolean;
}

export interface Racer {
  index: number;
  charId: string;
  name: string;
  isPlayer: boolean;

  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  /** Forward speed, cached for HUD and AI. */
  speed: number;
  /** Extra body yaw while sliding, for the sprite only. */
  bodyYaw: number;

  drifting: boolean;
  driftDir: number;
  driftCharge: number;
  boostTime: number;
  /** Remaining purple-electric Level 3 Ultra Turbo boost duration. */
  ultraBoostTime: number;
  /** Remaining golden Rocket Start exhaust flare duration. */
  rocketBoostTime: number;
  spinTime: number;
  slipTime: number;
  invulnTime: number;

  item: ItemId | null;
  /** Remaining uses for multi-charge items like triple-boost (0 when empty). */
  itemCharges: number;
  itemRoll: number;
  shields: number;
  shieldAngle: number;
  /** Remaining active Magnet Overdrive duration in seconds. */
  magnetTime: number;
  /** Collected golden brick coins (0..MAX_COINS); each grants +1.2% top speed. */
  coins: number;

  lastIdx: number;
  progress: number;
  lap: number;
  /** Highest lap index banked so far; never decreases. */
  lapsCompleted: number;
  place: number;
  finished: boolean;
  finishTime: number;
  lapTimes: number[];
  lapStart: number;

  cpuOffset: number;
  cpuItemTimer: number;
  cpuNoise: number;
  /** Stable cup entrant id (`player` or charId). */
  entrantId: string;
  /** CPU personality; null for the human player. */
  rival: RivalStyle | null;
  /** 0..1 draft strength this frame (HUD / juice). */
  slipstream: number;
}

export interface OilDrop {
  x: number;
  y: number;
  life: number;
  owner: number;
}

export interface Homing {
  x: number;
  y: number;
  angle: number;
  life: number;
  owner: number;
  target: number;
  warningCooldown?: number;
}

export interface TrackCoin {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  /** Seconds until this coin respawns; 0 means active and collectable. */
  respawn: number;
}

export interface LightningBolt {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export type ParticleKind = 'square' | 'spark' | 'flame' | 'star' | 'ring';

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind?: ParticleKind;
}

export interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  width: number;
  color: string;
}

export type RacePhase = 'countdown' | 'racing' | 'finished';

export interface RaceState {
  assets: TrackAssets;
  racers: Racer[];
  oils: OilDrop[];
  homings: Homing[];
  coins: TrackCoin[];
  lightningBolts: LightningBolt[];
  /** Screen flash intensity (seconds remaining) after a Lightning Storm strike. */
  lightningFlash: number;
  particles: Particle[];
  /** Ground tire skid marks left during drifts, slips, and hard braking. */
  skidMarks: SkidMark[];
  /** Respawn timer per item brick spot; 0 means available. */
  itemRespawn: number[];
  phase: RacePhase;
  countdown: number;
  /** Countdown value when player began holding throttle; null when released. */
  rocketHoldStart: number | null;
  /** True once Rocket Start triggered at GO for this race. */
  rocketStartTriggered: boolean;
  time: number;
  laps: number;
  difficulty: DifficultyId;
  mode: RaceMode;
  storm: StormRun | null;
  mirror: boolean;
  itemsEnabled: boolean;
  events: string[];
  playerIndex: number;
  /** Remaining soft launch assist (easy tier only). */
  startAssist: number;
  /** Best-lap ghost for time trial (null when absent). */
  ghostLap: GhostLap | null;
  /** Interpolated ghost pose this frame. */
  ghostPose: GhostSample | null;
}

export interface CreateRaceExtras {
  /** Optional prebuilt circuit for an isolated practice session. */
  assets?: TrackAssets;
  /** Explicit CPU roster (Grand Prix keeps rivals stable across races). */
  cpuRoster?: {charId: string; name?: string; rival?: RivalStyle}[];
  /** Time-trial ghost to replay. */
  ghost?: GhostLap | null;
}

const BASE_TOP_SPEED = 330;
const BASE_ACCEL = 285;
const BRAKE_FORCE = 430;
const REVERSE_TOP = 110;
const GRASS_SPEED = 0.5;
const LATERAL_GRIP = 9;
const DRIFT_GRIP = 2.6;
const TURN_RATE = 2.15;
const BOOST_TOP_MULT = 1.5;
const ULTRA_BOOST_TOP_MULT = 1.62;
const BOOST_ACCEL = 780;
/** How fast speed above the current ceiling bleeds away, in units/s². */
const SPEED_BLEED = 260;
const KART_COLLIDE_DIST = 30;
const ITEM_PICKUP_DIST = 26;
const OIL_HIT_DIST = 22;
const HOMING_HIT_DIST = 26;

export const MAX_COINS = 10;
export const COIN_SPEED_BONUS = 0.012;
export const COIN_PICKUP_DIST = 26;
export const COIN_RESPAWN_TIME = 8.0;
export const ROCKET_START_WINDOW = 0.95;
export const ROCKET_START_BOOST = 0.85;
export const TRIPLE_BOOST_DURATION = 0.72;
export const LIGHTNING_SPIN_DURATION = 1.35;
export const MAGNET_DURATION = 4.5;
export const MAGNET_TOP_SPEED_MULT = 1.1;
export const MAGNET_COIN_RADIUS = 175;
export const MAGNET_BUMP_DIST = 54;

export {
  BOUNDARY_SHOULDER_LATERAL,
  BOUNDARY_BARRIER_LATERAL,
  EMERGENCY_RESPAWN_LATERAL,
  HOMING_SPEED,
  HOMING_WARNING_DIST,
  MAX_LATERAL,
};

import {DRIFT_LEVELS, driftFill, driftLevel} from './drift.ts';
export {DRIFT_LEVELS, driftFill, driftLevel};

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function char(id: string) {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function createRace(
  trackId: string,
  playerCharId: string,
  difficulty: DifficultyId,
  options: RaceOptions = DEFAULT_RACE_OPTIONS,
  extras: CreateRaceExtras = {},
): RaceState {
  const storm = options.mode === 'storm' ? startStorm(options.tire) : null;
  const laps = storm ? 1 : options.laps ?? LAP_TOTAL;
  const assets = extras.assets ?? getTrackAssets(trackId, options.mirror);
  const n = assets.centerline.points.length;
  const count = storm || options.mode === 'timeTrial' ? 1 : RACER_COUNT;

  const defaultCpu = CHARACTERS.filter((c) => c.id !== playerCharId);
  type CpuSlot = {charId: string; name?: string; rival?: RivalStyle};
  const cpuSlots: CpuSlot[] =
    extras.cpuRoster && extras.cpuRoster.length > 0
      ? extras.cpuRoster
      : defaultCpu.map((c) => ({charId: c.id, rival: rivalForChar(c.id)}));

  const racers: Racer[] = [];
  for (let i = 0; i < count; i++) {
    const spot = assets.grid[Math.min(i, assets.grid.length - 1)];
    const gridIdx = nearestIndex(assets.centerline, spot.x, spot.y, -1);
    const isPlayer = i === 0;
    const slot: CpuSlot = isPlayer
      ? {charId: playerCharId}
      : cpuSlots[(i - 1) % cpuSlots.length];
    const c = char(slot.charId);
    const rival = isPlayer ? null : (slot.rival ?? rivalForChar(c.id));
    const lineBias = rival?.lineBias ?? (i - 1.5) * 22;
    racers.push({
      index: i,
      charId: c.id,
      name: slot.name ?? c.name,
      isPlayer,
      x: spot.x,
      y: spot.y,
      angle: spot.angle,
      vx: 0,
      vy: 0,
      speed: 0,
      bodyYaw: 0,
      drifting: false,
      driftDir: 0,
      driftCharge: 0,
      boostTime: 0,
      ultraBoostTime: 0,
      rocketBoostTime: 0,
      spinTime: 0,
      slipTime: 0,
      invulnTime: 0,
      item: null,
      itemCharges: 0,
      itemRoll: 0,
      shields: 0,
      shieldAngle: 0,
      magnetTime: 0,
      coins: 0,
      lastIdx: gridIdx,
      progress: gridIdx - n,
      lap: 1,
      lapsCompleted: 0,
      place: i + 1,
      finished: false,
      finishTime: 0,
      lapTimes: [],
      lapStart: 0,
      cpuOffset: lineBias,
      cpuItemTimer: 1 + i * 0.4,
      cpuNoise: Math.random() * Math.PI * 2,
      entrantId: isPlayer ? 'player' : c.id,
      rival,
      slipstream: 0,
    });
  }

  const ghostLap =
    options.mode === 'timeTrial' && extras.ghost && extras.ghost.trackId === trackId
      ? extras.ghost
      : null;

  const coinSpots = storm ? [] : (assets.coinSpots ?? []);
  const coins: TrackCoin[] = coinSpots.map((spot) => ({
    x: spot.x,
    y: spot.y,
    baseX: spot.x,
    baseY: spot.y,
    respawn: 0,
  }));

  const state: RaceState = {
    assets,
    racers,
    oils: [],
    homings: [],
    coins,
    lightningBolts: [],
    lightningFlash: 0,
    particles: [],
    skidMarks: [],
    itemRespawn: new Array(assets.itemSpots.length).fill(0),
    phase: 'countdown',
    countdown: 3.6,
    rocketHoldStart: null,
    rocketStartTriggered: false,
    time: 0,
    laps,
    difficulty,
    mode: options.mode,
    mirror: options.mirror,
    storm,
    itemsEnabled: storm || options.mode === 'timeTrial' ? false : options.itemsEnabled,
    events: [],
    playerIndex: 0,
    startAssist: 0,
    ghostLap,
    ghostPose: null,
  };
  updatePlaces(state);
  return state;
}

export function rollItem(place: number): ItemId {
  const table: Record<number, [ItemId, number][]> = {
    1: [
      ['oil', 0.35],
      ['shield', 0.25],
      ['boost', 0.2],
      ['magnet', 0.15],
      ['homing', 0.05],
    ],
    2: [
      ['oil', 0.18],
      ['shield', 0.2],
      ['boost', 0.24],
      ['homing', 0.15],
      ['magnet', 0.15],
      ['triple-boost', 0.08],
    ],
    3: [
      ['oil', 0.08],
      ['shield', 0.12],
      ['boost', 0.2],
      ['homing', 0.18],
      ['magnet', 0.12],
      ['triple-boost', 0.18],
      ['lightning', 0.12],
    ],
    4: [
      ['shield', 0.1],
      ['boost', 0.15],
      ['homing', 0.18],
      ['magnet', 0.12],
      ['triple-boost', 0.25],
      ['lightning', 0.2],
    ],
  };
  const rows = table[Math.min(4, Math.max(1, place))];
  let r = Math.random();
  for (const [id, p] of rows) {
    r -= p;
    if (r <= 0) return id;
  }
  return 'boost';
}

function spawnParticle(state: RaceState, p: Particle): void {
  if (state.particles.length > 360) state.particles.shift();
  state.particles.push(p);
}

function spawnSkidMark(state: RaceState, s: SkidMark): void {
  if (!state.skidMarks) state.skidMarks = [];
  if (state.skidMarks.length > 260) state.skidMarks.shift();
  state.skidMarks.push(s);
}

function dropCoinsOnHit(state: RaceState, r: Racer, amount = 2): void {
  const lost = Math.min(r.coins, amount);
  if (lost <= 0) return;
  r.coins = Math.max(0, r.coins - lost);
  if (r.isPlayer) state.events.push('coin-drop');
  for (let i = 0; i < lost * 3; i++) {
    spawnParticle(state, {
      x: r.x + (Math.random() - 0.5) * 30,
      y: r.y + (Math.random() - 0.5) * 30,
      z: 16 + Math.random() * 14,
      vz: 40 + Math.random() * 35,
      life: 0.65,
      maxLife: 0.65,
      size: 8,
      color: '#fde047',
    });
  }
}

function spinOut(state: RaceState, r: Racer, duration = 1.35): void {
  if (r.invulnTime > 0 || r.spinTime > 0) return;
  if (r.shields > 0) {
    r.shields--;
    r.invulnTime = 0.6;
    state.events.push(r.isPlayer ? 'shield-block' : 'shield-block-cpu');
    return;
  }
  r.spinTime = duration;
  r.invulnTime = duration + 0.7;
  r.boostTime = 0;
  r.ultraBoostTime = 0;
  r.rocketBoostTime = 0;
  r.drifting = false;
  r.driftCharge = 0;
  dropCoinsOnHit(state, r, 2);
  state.events.push(r.isPlayer ? 'player-hit' : 'cpu-hit');
  for (let i = 0; i < 10; i++) {
    spawnParticle(state, {
      x: r.x + (Math.random() - 0.5) * 26,
      y: r.y + (Math.random() - 0.5) * 26,
      z: 18 + Math.random() * 22,
      vz: 20 + Math.random() * 30,
      life: 0.7,
      maxLife: 0.7,
      size: 7,
      color: '#ffe066',
    });
  }
}

export function useItem(state: RaceState, r: Racer): void {
  if (!r.item || r.spinTime > 0) return;
  const item = r.item;

  if (item === 'triple-boost') {
    const remaining = (r.itemCharges > 0 ? r.itemCharges : 3) - 1;
    if (remaining > 0) {
      r.item = 'triple-boost';
      r.itemCharges = remaining;
    } else {
      r.item = null;
      r.itemCharges = 0;
    }
    r.boostTime = Math.max(r.boostTime, TRIPLE_BOOST_DURATION);
    state.events.push(r.isPlayer ? 'boost' : 'boost-cpu');
    for (let i = 0; i < 8; i++) {
      spawnParticle(state, {
        x: r.x - Math.cos(r.angle) * 24 + (Math.random() - 0.5) * 18,
        y: r.y - Math.sin(r.angle) * 24 + (Math.random() - 0.5) * 18,
        z: 10 + Math.random() * 10,
        vz: 34,
        life: 0.45,
        maxLife: 0.45,
        size: 9,
        color: i % 2 === 0 ? '#fde047' : '#fb923c',
      });
    }
    return;
  }

  r.item = null;
  r.itemCharges = 0;

  if (item === 'boost') {
    r.boostTime = Math.max(r.boostTime, 1.5);
    state.events.push(r.isPlayer ? 'boost' : 'boost-cpu');
    return;
  }
  if (item === 'shield') {
    r.shields = 3;
    state.events.push('shield-up');
    return;
  }
  if (item === 'magnet') {
    r.magnetTime = Math.max(r.magnetTime, MAGNET_DURATION);
    state.events.push(r.isPlayer ? 'magnet-up' : 'magnet-up-cpu');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      spawnParticle(state, {
        x: r.x + Math.cos(a) * 28,
        y: r.y + Math.sin(a) * 28,
        z: 12,
        vz: 24,
        life: 0.5,
        maxLife: 0.5,
        size: 8,
        color: '#22d3ee',
      });
    }
    return;
  }
  if (item === 'lightning') {
    state.lightningFlash = 0.55;
    state.events.push('lightning');
    for (const o of state.racers) {
      if (o.index === r.index || o.finished) continue;
      if (o.progress <= r.progress) continue;
      state.lightningBolts.push({
        x: o.x,
        y: o.y,
        life: 0.48,
        maxLife: 0.48,
      });
      spinOut(state, o, LIGHTNING_SPIN_DURATION);
    }
    return;
  }
  if (item === 'oil') {
    const bx = r.x - Math.cos(r.angle) * 44;
    const by = r.y - Math.sin(r.angle) * 44;
    state.oils.push({x: bx, y: by, life: 22, owner: r.index});
    state.events.push('drop');
    return;
  }

  // Homing brick: chase whoever is one place ahead.
  const ahead = state.racers
    .filter((o) => o.index !== r.index && o.progress > r.progress)
    .sort((a, b) => a.progress - b.progress)[0];
  state.homings.push({
    x: r.x + Math.cos(r.angle) * 42,
    y: r.y + Math.sin(r.angle) * 42,
    angle: r.angle,
    life: 7,
    owner: r.index,
    target: ahead ? ahead.index : -1,
  });
  state.events.push('fire');
}

function driveCpu(state: RaceState, r: Racer, dt: number): RaceInput {
  const line = state.assets.centerline;
  const diff = DIFFICULTIES.find((d) => d.id === state.difficulty)!;
  const style = r.rival ?? rivalForChar(r.charId);

  r.cpuNoise += dt * 0.7;
  const wander = Math.sin(r.cpuNoise) * 20 * (1.2 - diff.cpuSkill);
  let offset = r.cpuOffset + wander;

  // Steer around dropped oil that lies close to the intended line.
  for (const oil of state.oils) {
    const d = Math.hypot(oil.x - r.x, oil.y - r.y);
    if (d > 190 || d < 10) continue;
    const toward = Math.atan2(oil.y - r.y, oil.x - r.x);
    if (Math.abs(wrapAngle(toward - r.angle)) < 0.45) {
      const idx = nearestIndex(line, oil.x, oil.y, r.lastIdx);
      const oilLat = lateralOffset(line, idx, oil.x, oil.y);
      offset = oilLat > 0 ? oilLat - 62 : oilLat + 62;
    }
  }
  offset = Math.max(-58, Math.min(58, offset));

  const lookahead = 10 + Math.min(26, r.speed * 0.055);
  const target = pointAt(line, r.lastIdx + lookahead, offset);
  const desired = Math.atan2(target.y - r.y, target.x - r.x);
  const delta = wrapAngle(desired - r.angle);

  const steer = Math.max(-1, Math.min(1, delta * 2.6));
  const sharp = Math.abs(delta);

  r.cpuItemTimer -= dt;
  let wantItem = false;
  if (r.item !== null && r.cpuItemTimer <= 0) {
    // Defensive rivals hold shields longer; brawlers fire as soon as the timer hits.
    const holdShield = r.item === 'shield' && style.defensive > 0.55 && r.place === 1;
    const saveHoming = r.item === 'homing' && r.place === 1 && style.defensive > 0.45;
    const saveLightning = r.item === 'lightning' && r.place === 1;
    wantItem = !holdShield && !saveHoming && !saveLightning;
    if (wantItem) {
      if (r.item === 'triple-boost' && r.itemCharges > 1) {
        r.cpuItemTimer = 0.85 + Math.random() * 0.45;
      } else {
        r.cpuItemTimer = diff.cpuItemDelay * style.itemDelayScale + Math.random() * 1.5;
      }
    } else {
      r.cpuItemTimer = 0.4 + style.defensive * 0.8;
    }
  }

  const driftReady =
    sharp > style.driftThreshold &&
    sharp < 1.35 &&
    r.speed > 160 &&
    diff.cpuSkill > 0.62;

  return {
    steer,
    throttle: true,
    brake: sharp > 1.05 && r.speed > 230 + style.aggression * 10,
    drift: driftReady,
    useItem: wantItem,
  };
}

function stepRacer(state: RaceState, r: Racer, input: RaceInput, dt: number): void {
  const c = char(r.charId);
  const line = state.assets.centerline;
  const n = line.points.length;
  const diff = DIFFICULTIES.find((d) => d.id === state.difficulty)!;

  r.invulnTime = Math.max(0, r.invulnTime - dt);
  r.slipTime = Math.max(0, r.slipTime - dt);
  r.itemRoll = Math.max(0, r.itemRoll - dt);
  r.magnetTime = Math.max(0, r.magnetTime - dt);
  r.ultraBoostTime = Math.max(0, r.ultraBoostTime - dt);
  r.rocketBoostTime = Math.max(0, r.rocketBoostTime - dt);
  r.shieldAngle += dt * 3.4;

  const boostingAtEntry = r.boostTime > 0;
  const surf = surfaceAt(state.assets, r.x, r.y);
  const onRoad = surf !== SURFACE_GRASS;
  if (surf === SURFACE_BOOST && r.spinTime <= 0) {
    if (r.boostTime < 0.9) state.events.push(r.isPlayer ? 'boost' : 'boost-cpu');
    r.boostTime = Math.max(r.boostTime, 0.95);
  }

  if (r.spinTime > 0) {
    r.spinTime -= dt;
    r.angle += dt * 11;
    r.drifting = false;
    input = {steer: 0, throttle: false, brake: false, drift: false, useItem: false};
  }

  if (input.useItem) useItem(state, r);

  // --- Steering -------------------------------------------------------------
  // Allow a powered turn away from the verge even when the nose is against a wall.
  const onShoulder = Math.abs(lateralOffset(line, r.lastIdx, r.x, r.y)) > BOUNDARY_SHOULDER_LATERAL;
  const minTurn = onShoulder && (input.throttle || input.brake) ? 0.5 : 0;
  const speedFactor = Math.max(minTurn, Math.min(1, Math.abs(r.speed) / 70));
  const road = state.storm && roadCondition(state.storm);
  const agility = (TURN_RATE * c.grip) / (0.72 + 0.28 * c.weight);

  if (r.spinTime <= 0) {
    if (input.drift && !r.drifting && Math.abs(input.steer) > 0.25 && r.speed > 130) {
      r.drifting = true;
      r.driftDir = Math.sign(input.steer);
      r.driftCharge = 0;
      state.events.push('drift-start');
    }
    if (r.drifting && (!input.drift || r.speed < 70)) {
      const level = driftLevel(r.driftCharge);
      if (level > 0) {
        const boostDur = DRIFT_LEVELS[level - 1].boost;
        r.boostTime = Math.max(r.boostTime, boostDur);
        const burstPalette =
          level === 3
            ? ['#c084fc', '#f472b6', '#38bdf8', '#facc15', '#ffffff']
            : level === 2
              ? ['#fb923c', '#facc15', '#ffffff']
              : ['#38bdf8', '#7dd3fc', '#ffffff'];
        const burstCount = level === 3 ? 18 : level === 2 ? 12 : 8;
        if (level === 3) {
          r.ultraBoostTime = Math.max(r.ultraBoostTime, boostDur);
          spawnParticle(state, {
            x: r.x,
            y: r.y,
            z: 8,
            vz: 4,
            life: 0.42,
            maxLife: 0.42,
            size: 56,
            color: '#e879f9',
            kind: 'ring',
          });
        } else if (level === 2) {
          spawnParticle(state, {
            x: r.x,
            y: r.y,
            z: 7,
            vz: 4,
            life: 0.34,
            maxLife: 0.34,
            size: 42,
            color: '#fb923c',
            kind: 'ring',
          });
        }
        for (let i = 0; i < burstCount; i++) {
          const ang = r.angle + Math.PI + (Math.random() - 0.5) * 1.4;
          const spd = 70 + Math.random() * (level === 3 ? 150 : 95);
          spawnParticle(state, {
            x: r.x - Math.cos(r.angle) * 22 + (Math.random() - 0.5) * 18,
            y: r.y - Math.sin(r.angle) * 22 + (Math.random() - 0.5) * 18,
            z: 8 + Math.random() * 14,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            vz: 38 + Math.random() * 34,
            life: level === 3 ? 0.54 : 0.4,
            maxLife: level === 3 ? 0.54 : 0.4,
            size: level === 3 ? 11 : 9,
            color: burstPalette[i % burstPalette.length],
            kind: i % 3 === 0 ? 'star' : 'spark',
          });
        }
        state.events.push(r.isPlayer ? `mini-turbo-${level}` : 'boost-cpu');
      }
      r.drifting = false;
      r.driftDir = 0;
      r.driftCharge = 0;
    }

    if (r.drifting) {
      const oldLevel = driftLevel(r.driftCharge);
      r.driftCharge += dt;
      const newLevel = driftLevel(r.driftCharge);
      if (r.isPlayer && newLevel > oldLevel && newLevel >= 1 && newLevel <= 3) {
        state.events.push(`drift-tier-${newLevel}`);
      }
      // Steering into the slide tightens it, away from it opens it up.
      const bias = 0.62 + 0.38 * Math.max(0, input.steer * r.driftDir);
      r.angle += r.driftDir * agility * 1.25 * bias * speedFactor * dt;
      r.bodyYaw += (r.driftDir * 0.42 - r.bodyYaw) * Math.min(1, dt * 8);
    } else {
      const slip = r.slipTime > 0 ? -0.7 : 1;
      r.angle += input.steer * agility * speedFactor * slip * dt;
      r.bodyYaw += (input.steer * 0.12 - r.bodyYaw) * Math.min(1, dt * 8);
    }
  }
  if (r.slipTime > 0) r.angle += dt * 3.2;

  // --- Longitudinal ---------------------------------------------------------
  const fx = Math.cos(r.angle);
  const fy = Math.sin(r.angle);
  const rx = -fy;
  const ry = fx;

  let topSpeed = (road?.speed ?? 1) * BASE_TOP_SPEED * c.topSpeed * (onRoad ? 1 : GRASS_SPEED);
  // Track coins grant +1.2% permanent top speed per coin, up to +12% at 10 coins.
  if (r.coins > 0) {
    topSpeed *= 1 + Math.min(MAX_COINS, r.coins) * COIN_SPEED_BONUS;
  }
  if (r.magnetTime > 0) {
    topSpeed *= MAGNET_TOP_SPEED_MULT;
  }
  if (!r.isPlayer) {
    const style = r.rival ?? rivalForChar(r.charId);
    topSpeed *= diff.cpuSpeed * style.aggression;
    // Fair rubber banding: help laggards a little, cap leaders — scaled by personality.
    const player = state.racers[state.playerIndex];
    const gap = (player.progress - r.progress) / n;
    const band = Math.max(-0.05, Math.min(0.09, gap * 0.2)) * style.rubberBandScale;
    topSpeed *= 1 + band;
  }
  // Easy tier: brief launch cushion so the player doesn't stall off the line.
  const assist = r.isPlayer && state.startAssist > 0 ? 1.08 : 1;
  topSpeed *= assist;

  // Slipstream / draft behind a faster kart ahead.
  r.slipstream = 0;
  if (r.spinTime <= 0 && r.boostTime <= 0) {
    const others = state.racers
      .filter((o) => o.index !== r.index && !o.finished)
      .map((o) => ({x: o.x, y: o.y, angle: o.angle, speed: o.speed}));
    const draft = findSlipstreamTarget(
      {x: r.x, y: r.y, angle: r.angle, speed: r.speed},
      others,
    );
    if (draft) {
      r.slipstream = draft.strength;
      topSpeed = calculateDraftTopSpeed(topSpeed, draft.strength);
      if (r.isPlayer && draft.strength > 0.45 && Math.random() < dt * 2.5) {
        state.events.push('slipstream');
      }
    }
  }

  if (r.boostTime > 0) {
    topSpeed *= r.ultraBoostTime > 0 ? ULTRA_BOOST_TOP_MULT : BOOST_TOP_MULT;
    r.boostTime = Math.max(0, r.boostTime - dt);
  }

  let vf = r.vx * fx + r.vy * fy;
  let vl = r.vx * rx + r.vy * ry;

  const slipAccel = calculateDraftAccelMult(r.slipstream);
  const accelRate =
    (r.boostTime > 0 ? BOOST_ACCEL : input.throttle ? BASE_ACCEL * c.accel * slipAccel : 0) *
    (r.isPlayer && state.startAssist > 0 ? 1.18 : 1);
  if (accelRate > 0) {
    // Acceleration never pushes past the current ceiling. Speed above it only
    // ever comes from a boost that has since expired, and bleeds off below.
    vf = Math.min(vf + accelRate * dt, Math.max(vf, topSpeed));
  } else if (input.brake) {
    vf -= BRAKE_FORCE * dt;
  }
  if (input.brake && !input.throttle && vf < 0) vf = Math.max(vf, -REVERSE_TOP);

  if (vf > topSpeed) vf = Math.max(topSpeed, vf - SPEED_BLEED * dt);
  if (!input.throttle && !input.brake) vf -= vf * Math.min(1, dt * 1.1);
  if (!onRoad) vf -= vf * Math.min(1, dt * 1.6);
  if (r.spinTime > 0) vf -= vf * Math.min(1, dt * 2.4);

  const trackGrip = state.assets.def?.gripScale ?? 1;
  const grip =
    (road?.grip ?? 1) *
    trackGrip *
    (r.drifting ? DRIFT_GRIP : LATERAL_GRIP) *
    (onRoad ? 1 : 0.55) *
    c.grip;
  vl *= Math.exp(-grip * dt);

  r.vx = fx * vf + rx * vl;
  r.vy = fy * vf + ry * vl;
  r.speed = vf;

  r.x += r.vx * dt;
  r.y += r.vy * dt;

  // --- Track position, laps -------------------------------------------------
  const idx = nearestIndex(line, r.x, r.y, r.lastIdx);
  const delta = indexDelta(r.lastIdx, idx, n);
  r.progress += delta;
  r.lastIdx = idx;

  const lateral = lateralOffset(line, idx, r.x, r.y);
  const absLat = Math.abs(lateral);
  const side = Math.sign(lateral) || 1;

  // Soft outer-shoulder scrub: progressive speed penalty when driving outside the normal track bounds
  if (absLat > BOUNDARY_SHOULDER_LATERAL) {
    const excess = absLat - BOUNDARY_SHOULDER_LATERAL;
    // Drag must preserve reverse and allow acceleration from a standstill.
    vf *= Math.exp(-(1 + excess / 30) * dt);
    vl *= Math.exp(-7.0 * dt);
    r.speed = vf;
    r.vx = fx * vf + rx * vl;
    r.vy = fy * vf + ry * vl;
  }

  // Boundary curbs & soft barrier bounce before emergency teleport
  if (absLat >= BOUNDARY_BARRIER_LATERAL) {
    // Project onto the track normal, not the kart's local sideways axis.
    const normal = line.normals[idx];
    const over = lateral - side * BOUNDARY_BARRIER_LATERAL;
    r.x -= normal.x * over;
    r.y -= normal.y * over;
    const outward = r.vx * normal.x + r.vy * normal.y;
    if (outward * side > 0) {
      // Retain 75% along the wall and bounce 45% of the outward speed inward.
      r.vx = 0.75 * r.vx - 1.2 * outward * normal.x;
      r.vy = 0.75 * r.vy - 1.2 * outward * normal.y;
      r.speed = r.vx * fx + r.vy * fy;
      if (r.isPlayer && Math.abs(outward) > 20) state.events.push('heavy-bump');
    }
  }

  // Emergency respawn failsafe if kart breaches far outer boundary
  if (absLat > EMERGENCY_RESPAWN_LATERAL) {
    const home = pointAt(line, idx, side * 40);
    r.x = home.x;
    r.y = home.y;
    const tan = line.tangents[idx];
    r.angle = Math.atan2(tan.y, tan.x);
    r.vx = 0;
    r.vy = 0;
    r.speed = 0;
    r.drifting = false;
    if (r.isPlayer) {
      state.events.push('wall-collision');
      state.events.push('respawn');
    }
  }

  if (!r.finished) {
    if (state.storm) {
      sampleStorm(state.storm, r.progress / n, state.time, dt, r.speed, onRoad, !boostingAtEntry && r.boostTime > 0);
    }
    // `lapsCompleted` is a high-water mark, so drifting back over the line and
    // across it again cannot bank the same lap twice.
    const lapsDone = Math.floor(r.progress / n);
    if (lapsDone > r.lapsCompleted) {
      r.lapsCompleted = lapsDone;
      r.lapTimes.push(state.time - r.lapStart);
      r.lapStart = state.time;
      if (r.lapsCompleted >= state.laps) {
        r.finished = true;
        r.finishTime = state.time;
        state.events.push(r.isPlayer ? 'player-finish' : 'cpu-finish');
      } else if (r.isPlayer) {
        state.events.push('lap');
      }
    }
    r.lap = Math.min(state.laps, r.lapsCompleted + 1);
  }

  // --- Trail effects --------------------------------------------------------
  if (r.boostTime > 0 && Math.random() < dt * 85) {
    const isUltra = r.ultraBoostTime > 0;
    const isRocket = r.rocketBoostTime > 0;
    const ultraColors = ['#c084fc', '#f472b6', '#38bdf8', '#fde047'];
    const boostColor = isUltra
      ? ultraColors[Math.floor(state.time * 24 + Math.random() * 4) % ultraColors.length]
      : isRocket
        ? Math.random() < 0.5
          ? '#fde047'
          : '#fb923c'
        : Math.random() < 0.45
          ? '#fde047'
          : '#ff7b1a';
    const sidePipe = Math.random() < 0.5 ? -8 : 8;
    spawnParticle(state, {
      x: r.x - fx * 26 + rx * sidePipe + (Math.random() - 0.5) * 6,
      y: r.y - fy * 26 + ry * sidePipe + (Math.random() - 0.5) * 6,
      z: 7 + Math.random() * 6,
      vx: -fx * (55 + Math.random() * 45) + (Math.random() - 0.5) * 24,
      vy: -fy * (55 + Math.random() * 45) + (Math.random() - 0.5) * 24,
      vz: 18 + Math.random() * 14,
      life: 0.34,
      maxLife: 0.34,
      size: isUltra || isRocket ? 12 : 10,
      color: boostColor,
      kind: 'flame',
    });
  }
  if (r.magnetTime > 0 && Math.random() < dt * 36) {
    const a = Math.random() * Math.PI * 2;
    spawnParticle(state, {
      x: r.x + Math.cos(a) * 26,
      y: r.y + Math.sin(a) * 26,
      z: 10 + Math.random() * 12,
      vz: 18,
      life: 0.35,
      maxLife: 0.35,
      size: 7,
      color: Math.random() < 0.5 ? '#22d3ee' : '#a5f3fc',
      kind: 'star',
    });
  }

  // Ground tire skid marks on asphalt, sand, snow, or neon track during drifts & slips
  const skidding = (r.drifting && Math.abs(r.speed) > 85) || r.slipTime > 0;
  if (skidding && dt > 0) {
    const trackId = state.assets.def?.id;
    const dLvl = r.drifting ? driftLevel(r.driftCharge) : 0;
    const segLen = Math.max(5, Math.min(24, Math.abs(r.speed) * dt * 1.15));
    const skidColor = !onRoad
      ? trackId === 'desert-yard'
        ? 'rgba(138, 86, 32, 0.52)'
        : trackId === 'glacier-loop'
          ? 'rgba(186, 230, 253, 0.62)'
          : 'rgba(42, 62, 28, 0.45)'
      : trackId === 'desert-yard'
        ? 'rgba(92, 64, 38, 0.5)'
        : trackId === 'glacier-loop'
          ? 'rgba(224, 242, 254, 0.62)'
          : trackId === 'neon-city' && dLvl >= 2
            ? dLvl === 3
              ? 'rgba(192, 132, 252, 0.56)'
              : 'rgba(251, 146, 60, 0.48)'
            : dLvl === 3
              ? 'rgba(88, 28, 135, 0.55)'
              : 'rgba(15, 18, 26, 0.52)';
    const vxDir = Math.abs(r.speed) > 1 ? r.vx / Math.hypot(r.vx, r.vy || 1) : fx;
    const vyDir = Math.abs(r.speed) > 1 ? r.vy / Math.hypot(r.vx, r.vy || 1) : fy;
    for (const side of [-12, 12]) {
      const wx = r.x - fx * 17 + rx * side;
      const wy = r.y - fy * 17 + ry * side;
      spawnSkidMark(state, {
        x1: wx - vxDir * segLen,
        y1: wy - vyDir * segLen,
        x2: wx,
        y2: wy,
        life: 3.4,
        maxLife: 3.4,
        width: dLvl >= 2 ? 4.4 : 3.4,
        color: skidColor,
      });
    }
  }

  // Crisp 3-tier glowing drift sparks (Tier 1 Blue -> Tier 2 Orange -> Tier 3 Rainbow/Purple Ultra Drift!)
  if (r.drifting && Math.abs(r.speed) > 80) {
    const level = driftLevel(r.driftCharge);
    const spawnRate = level === 3 ? 110 : level === 2 ? 85 : level === 1 ? 68 : 44;
    if (Math.random() < dt * spawnRate) {
      const rainbow = ['#c084fc', '#f472b6', '#38bdf8', '#facc15', '#a855f7', '#ffffff'];
      const tierColors = [
        ['#e2e8f0', '#cbd5e1'],
        ['#38bdf8', '#7dd3fc', '#ffffff'],
        ['#fb923c', '#facc15', '#ffffff'],
        rainbow,
      ][level];
      const sparkCount = level === 3 ? 2 : 1;
      for (let s = 0; s < sparkCount; s++) {
        const wheelSide = s === 0 ? -r.driftDir * 13 : r.driftDir * 13;
        const outDir = -r.driftDir;
        const jitter = (Math.random() - 0.5) * 32;
        const col = tierColors[Math.floor(Math.random() * tierColors.length)];
        spawnParticle(state, {
          x: r.x - fx * 19 + rx * wheelSide,
          y: r.y - fy * 19 + ry * wheelSide,
          z: 4 + Math.random() * 4,
          vx: -fx * (50 + Math.random() * 65) + rx * (outDir * (45 + level * 22) + jitter),
          vy: -fy * (50 + Math.random() * 65) + ry * (outDir * (45 + level * 22) + jitter),
          vz: 36 + level * 14 + Math.random() * 24,
          life: level === 3 ? 0.38 : 0.32,
          maxLife: level === 3 ? 0.38 : 0.32,
          size: level === 3 ? 10 : level === 2 ? 8.5 : 7.5,
          color: col,
          kind: level === 3 && Math.random() < 0.3 ? 'star' : 'spark',
        });
      }
    }
  }
  if (!onRoad && Math.abs(r.speed) > 60 && Math.random() < dt * 40) {
    const dustColor =
      state.assets.def?.id === 'glacier-loop'
        ? '#e0f2fe'
        : state.assets.def?.id === 'volcano-foundry'
          ? '#fb923c'
          : state.assets.def?.id === 'desert-yard'
            ? '#eab364'
            : '#d8cba0';
    spawnParticle(state, {
      x: r.x - fx * 22 + (Math.random() - 0.5) * 16,
      y: r.y - fy * 22 + (Math.random() - 0.5) * 16,
      z: 4,
      vx: -fx * 24 + (Math.random() - 0.5) * 28,
      vy: -fy * 24 + (Math.random() - 0.5) * 28,
      vz: 32,
      life: 0.48,
      maxLife: 0.48,
      size: 8,
      color: dustColor,
      kind: 'square',
    });
  }
}

function resolveCollisions(state: RaceState): void {
  const rs = state.racers;
  for (let i = 0; i < rs.length; i++) {
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i];
      const b = rs[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.001) continue;

      // Magnet Overdrive: close contact bumps adjacent rivals sideways!
      if (d <= MAGNET_BUMP_DIST && d > KART_COLLIDE_DIST) {
        const nx = dx / d;
        const ny = dy / d;
        if (a.magnetTime > 0 && b.magnetTime <= 0) {
          b.vx += nx * 160;
          b.vy += ny * 160;
          b.x += nx * 4;
          b.y += ny * 4;
          if (a.isPlayer || b.isPlayer) state.events.push('bump');
          spawnParticle(state, {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            z: 14,
            vz: 26,
            life: 0.35,
            maxLife: 0.35,
            size: 8,
            color: '#22d3ee',
          });
        } else if (b.magnetTime > 0 && a.magnetTime <= 0) {
          a.vx -= nx * 160;
          a.vy -= ny * 160;
          a.x -= nx * 4;
          a.y -= ny * 4;
          if (a.isPlayer || b.isPlayer) state.events.push('bump');
          spawnParticle(state, {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            z: 14,
            vz: 26,
            life: 0.35,
            maxLife: 0.35,
            size: 8,
            color: '#22d3ee',
          });
        }
        continue;
      }

      if (d > KART_COLLIDE_DIST) continue;

      const nx = dx / d;
      const ny = dy / d;
      const push = (KART_COLLIDE_DIST - d) / 2;
      const ma = char(a.charId).weight;
      const mb = char(b.charId).weight;
      const total = ma + mb;

      a.x -= nx * push * ((mb / total) * 2);
      a.y -= ny * push * ((mb / total) * 2);
      b.x += nx * push * ((ma / total) * 2);
      b.y += ny * push * ((ma / total) * 2);

      const bump = 70;
      a.vx -= nx * bump * (mb / total);
      a.vy -= ny * bump * (mb / total);
      b.vx += nx * bump * (ma / total);
      b.vy += ny * bump * (ma / total);

      if (a.magnetTime > 0 && b.magnetTime <= 0) {
        b.vx += nx * 140;
        b.vy += ny * 140;
      } else if (b.magnetTime > 0 && a.magnetTime <= 0) {
        a.vx -= nx * 140;
        a.vy -= ny * 140;
      }

      if (a.shields > 0 && b.shields === 0) {
        a.shields--;
        spinOut(state, b, 1.1);
        if (a.isPlayer || b.isPlayer) state.events.push('heavy-bump');
      } else if (b.shields > 0 && a.shields === 0) {
        b.shields--;
        spinOut(state, a, 1.1);
        if (a.isPlayer || b.isPlayer) state.events.push('heavy-bump');
      } else if (a.isPlayer || b.isPlayer) {
        const relSpeed = Math.hypot(a.vx - b.vx, a.vy - b.vy);
        const isHeavy = relSpeed > 130 || Math.abs(a.speed) > 170 || Math.abs(b.speed) > 170;
        state.events.push(isHeavy ? 'heavy-bump' : 'bump');
      }
    }
  }
}

function stepProjectiles(state: RaceState, dt: number): void {
  for (let i = state.oils.length - 1; i >= 0; i--) {
    const oil = state.oils[i];
    oil.life -= dt;
    if (oil.life <= 0) {
      state.oils.splice(i, 1);
      continue;
    }
    for (const r of state.racers) {
      if (r.finished || r.invulnTime > 0 || r.slipTime > 0) continue;
      if (Math.hypot(r.x - oil.x, r.y - oil.y) > OIL_HIT_DIST) continue;
      if (r.shields > 0) {
        r.shields--;
        state.events.push(r.isPlayer ? 'shield-block' : 'shield-block-cpu');
      } else {
        r.slipTime = 1.3;
        r.invulnTime = 1.5;
        r.boostTime = 0;
        r.ultraBoostTime = 0;
        r.rocketBoostTime = 0;
        r.drifting = false;
        r.driftCharge = 0;
        r.vx *= 0.45;
        r.vy *= 0.45;
        dropCoinsOnHit(state, r, 2);
        state.events.push(r.isPlayer ? 'player-slip' : 'cpu-hit');
      }
      state.oils.splice(i, 1);
      break;
    }
  }

  for (let i = state.homings.length - 1; i >= 0; i--) {
    const h = state.homings[i];
    h.life -= dt;
    if (h.life <= 0) {
      state.homings.splice(i, 1);
      continue;
    }
    const target = h.target >= 0 ? state.racers[h.target] : null;
    if (target) {
      const desired = Math.atan2(target.y - h.y, target.x - h.x);
      const delta = wrapAngle(desired - h.angle);
      h.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, delta));

      // Lock-on warning audio chirp when homing missile approaches player
      if (target.isPlayer) {
        const dist = Math.hypot(target.x - h.x, target.y - h.y);
        h.warningCooldown = (h.warningCooldown ?? 0) - dt;
        if (dist < HOMING_WARNING_DIST && h.warningCooldown <= 0) {
          h.warningCooldown = 0.42;
          state.events.push('homing-warning');
        }
      }
    } else {
      // No one ahead: run along the track until it expires.
      const line = state.assets.centerline;
      const idx = nearestIndex(line, h.x, h.y, -1);
      const ahead = pointAt(line, idx + 12, 0);
      const delta = wrapAngle(Math.atan2(ahead.y - h.y, ahead.x - h.x) - h.angle);
      h.angle += Math.max(-3 * dt, Math.min(3 * dt, delta));
    }
    h.x += Math.cos(h.angle) * HOMING_SPEED * dt;
    h.y += Math.sin(h.angle) * HOMING_SPEED * dt;

    for (const r of state.racers) {
      if (r.index === h.owner || r.finished) continue;
      if (Math.hypot(r.x - h.x, r.y - h.y) > HOMING_HIT_DIST) continue;
      spinOut(state, r);
      state.homings.splice(i, 1);
      break;
    }
  }
}

function stepItemBricks(state: RaceState, dt: number): void {
  if (!state.itemsEnabled) return;
  const spots = state.assets.itemSpots;
  for (let i = 0; i < spots.length; i++) {
    if (state.itemRespawn[i] > 0) {
      state.itemRespawn[i] -= dt;
      continue;
    }
    const s = spots[i];
    for (const r of state.racers) {
      if (r.item || r.finished) continue;
      if (Math.hypot(r.x - s.x, r.y - s.y) > ITEM_PICKUP_DIST) continue;
      r.item = rollItem(r.place);
      r.itemCharges = r.item === 'triple-boost' ? 3 : 1;
      r.itemRoll = 0.75;
      state.itemRespawn[i] = 3.5;
      state.events.push(r.isPlayer ? 'item-get' : 'item-get-cpu');
      // Vibrant item pickup starburst & shockwave ring
      spawnParticle(state, {
        x: s.x,
        y: s.y,
        z: 14,
        vz: 6,
        life: 0.42,
        maxLife: 0.42,
        size: 48,
        color: '#fde047',
        kind: 'ring',
      });
      const starColors = ['#fef08a', '#38bdf8', '#f472b6', '#ffffff', '#facc15'];
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const spd = 65 + Math.random() * 55;
        spawnParticle(state, {
          x: s.x,
          y: s.y,
          z: 14 + Math.random() * 8,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          vz: 40 + Math.random() * 30,
          life: 0.5,
          maxLife: 0.5,
          size: 10,
          color: starColors[k % starColors.length],
          kind: 'star',
        });
      }
      break;
    }
  }
}

function stepCoins(state: RaceState, dt: number): void {
  if (!state.coins.length) return;
  const pullSpeed = 480;
  for (const coin of state.coins) {
    if (coin.respawn > 0) {
      coin.respawn = Math.max(0, coin.respawn - dt);
      if (coin.respawn === 0) {
        coin.x = coin.baseX;
        coin.y = coin.baseY;
      }
      continue;
    }

    // Magnet Overdrive pulls nearby coins smoothly toward the magnetic kart.
    for (const r of state.racers) {
      if (r.finished || r.magnetTime <= 0) continue;
      const dx = r.x - coin.x;
      const dy = r.y - coin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001 && dist <= MAGNET_COIN_RADIUS) {
        const step = Math.min(dist, pullSpeed * dt);
        coin.x += (dx / dist) * step;
        coin.y += (dy / dist) * step;
      }
    }

    for (const r of state.racers) {
      if (r.finished) continue;
      if (Math.hypot(r.x - coin.x, r.y - coin.y) > COIN_PICKUP_DIST) continue;
      r.coins = Math.min(MAX_COINS, r.coins + 1);
      coin.respawn = COIN_RESPAWN_TIME;
      coin.x = coin.baseX;
      coin.y = coin.baseY;
      state.events.push(r.isPlayer ? 'coin' : 'coin-cpu');
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        spawnParticle(state, {
          x: r.x + Math.cos(a) * 10,
          y: r.y + Math.sin(a) * 10,
          z: 14 + Math.random() * 12,
          vx: Math.cos(a) * 45,
          vy: Math.sin(a) * 45,
          vz: 42 + Math.random() * 18,
          life: 0.44,
          maxLife: 0.44,
          size: 8.5,
          color: k % 2 === 0 ? '#fde047' : '#ffffff',
          kind: 'star',
        });
      }
      break;
    }
  }
}

function updatePlaces(state: RaceState): void {
  const order = [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((r, i) => {
    r.place = i + 1;
  });
}

export function stepRace(state: RaceState, playerInput: RaceInput, dt: number): void {
  if (state.phase === 'countdown') {
    // Track Rocket Start sweet spot: throttle held starting inside [0, 0.95s] before GO,
    // without holding continuously from the start of 3.
    if (playerInput.throttle) {
      if (state.rocketHoldStart === null) {
        state.rocketHoldStart = state.countdown;
      }
      if (
        state.rocketHoldStart <= ROCKET_START_WINDOW &&
        state.countdown <= ROCKET_START_WINDOW &&
        Math.random() < dt * 35
      ) {
        const p = state.racers[state.playerIndex];
        spawnParticle(state, {
          x: p.x - Math.cos(p.angle) * 26 + (Math.random() - 0.5) * 12,
          y: p.y - Math.sin(p.angle) * 26 + (Math.random() - 0.5) * 12,
          z: 8,
          vz: 26,
          life: 0.25,
          maxLife: 0.25,
          size: 7,
          color: '#fde047',
        });
      }
    } else {
      state.rocketHoldStart = null;
    }

    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.countdown = 0;
      state.events.push('go');
      // Soft start assist on easy CPU tier only.
      if (!state.storm && state.difficulty === 'easy') state.startAssist = 1.7;

      // Rocket Start launch burst if throttle entered inside sweet-spot window.
      if (
        playerInput.throttle &&
        state.rocketHoldStart !== null &&
        state.rocketHoldStart >= 0 &&
        state.rocketHoldStart <= ROCKET_START_WINDOW
      ) {
        const player = state.racers[state.playerIndex];
        player.boostTime = Math.max(player.boostTime, ROCKET_START_BOOST);
        player.rocketBoostTime = ROCKET_START_BOOST;
        state.rocketStartTriggered = true;
        state.events.push('rocket-start');
        for (let i = 0; i < 16; i++) {
          spawnParticle(state, {
            x: player.x - Math.cos(player.angle) * 26 + (Math.random() - 0.5) * 22,
            y: player.y - Math.sin(player.angle) * 26 + (Math.random() - 0.5) * 22,
            z: 10 + Math.random() * 14,
            vz: 38 + Math.random() * 28,
            life: 0.55,
            maxLife: 0.55,
            size: 10,
            color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#fde047' : '#f59e0b',
          });
        }
      }
    }
    // Karts stay put but the item roulette and shields keep animating.
    for (const r of state.racers) r.shieldAngle += dt * 3.4;
    if (state.ghostLap) {
      state.ghostPose = poseAt(state.ghostLap, 0);
    }
    return;
  }

  state.time += dt;
  if (state.startAssist > 0) state.startAssist = Math.max(0, state.startAssist - dt);
  if (state.lightningFlash > 0) state.lightningFlash = Math.max(0, state.lightningFlash - dt);
  for (let i = state.lightningBolts.length - 1; i >= 0; i--) {
    state.lightningBolts[i].life -= dt;
    if (state.lightningBolts[i].life <= 0) state.lightningBolts.splice(i, 1);
  }

  for (const r of state.racers) {
    if (r.finished) {
      // Finished karts coast on autopilot so the scene stays alive.
      const input = driveCpu(state, r, dt);
      stepRacer(state, r, {...input, useItem: false}, dt);
      continue;
    }
    const input = r.isPlayer ? playerInput : driveCpu(state, r, dt);
    stepRacer(state, r, input, dt);
  }

  resolveCollisions(state);
  stepProjectiles(state, dt);
  stepItemBricks(state, dt);
  stepCoins(state, dt);
  updatePlaces(state);

  if (state.ghostLap) {
    state.ghostPose = poseAt(state.ghostLap, state.time - state.racers[state.playerIndex].lapStart);
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.vx) p.x += p.vx * dt;
    if (p.vy) p.y += p.vy * dt;
    p.z = Math.max(1, p.z + p.vz * dt);
    p.vz -= (p.kind === 'flame' ? 20 : 85) * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  if (state.skidMarks) {
    for (let i = state.skidMarks.length - 1; i >= 0; i--) {
      state.skidMarks[i].life -= dt;
      if (state.skidMarks[i].life <= 0) state.skidMarks.splice(i, 1);
    }
  }

  // Draft trail particles for the player when slipstreaming.
  const player = state.racers[state.playerIndex];
  if (player.slipstream > 0.35 && Math.random() < dt * 50) {
    const fx = Math.cos(player.angle);
    const fy = Math.sin(player.angle);
    spawnParticle(state, {
      x: player.x - fx * 28 + (Math.random() - 0.5) * 12,
      y: player.y - fy * 28 + (Math.random() - 0.5) * 12,
      z: 10,
      vz: 20,
      life: 0.3,
      maxLife: 0.3,
      size: 6,
      color: '#7dd3fc',
    });
  }

  if (player.finished && state.phase === 'racing') {
    state.phase = 'finished';
  }
}

export function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return "--'--\"---";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds * 1000) % 1000);
  return `${m}'${String(s).padStart(2, '0')}"${String(ms).padStart(3, '0')}`;
}
