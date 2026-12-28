import {
  BEST_DISTANCE_KEY,
  BEST_SCORE_KEY,
  BESTS_KEY,
  BOOST_SCORE,
  COMBO_DECAY_SEC,
  DISTANCE_SCORE_PER_M,
  FEVER_COMBO,
  NEAR_MISS_SCORE,
  OVERDRIVE_DURATION,
  PERFECT_MISS_SCORE,
  POWERUP_SCORE,
  RAMP_SCORE,
  RUSH_DIFFICULTIES,
  SLAM_SCORE,
  SMASH_SCORE,
  ZONE_BONUS_SCORE,
  type PowerupKind,
  type RushDifficulty,
} from './constants.ts';
import { nearMissScoreMul, type ChassisStats, type UpgradeLevels } from './progress.ts';
import { ZONES, type ZoneId } from './zones.ts';

export type ToastKind =
  | 'near'
  | 'perfect'
  | 'boost'
  | 'fever'
  | 'shield'
  | 'magnet'
  | 'multiplier'
  | 'slowmo'
  | 'dash'
  | 'jump'
  | 'emp'
  | 'overdrive'
  | 'slam'
  | 'slipstream'
  | 'ramp'
  | 'zone'
  | 'airstrike'
  | null;

export type ActivePowerHud = {
  shield: boolean;
  magnet: number;
  multiplier: number;
  slowmo: number;
};

export interface HudSnapshot {
  pursuit?: import('./pursuit.ts').PursuitHud;
  score: number;
  distance: number;
  combo: number;
  multiplier: number;
  speed: number;
  nearMissFlash: number;
  bestScore: number;
  bestDistance: number;
  fever: boolean;
  boostT: number;
  toast: ToastKind;
  pickups: number;
  powerups: number;
  dashCd: number;
  dashReady: boolean;
  jumpAir: boolean;
  shake: number;
  powers: ActivePowerHud;
  scoreMulActive: number;
  overclock: number;
  empReady: boolean;
  overdriveReady: boolean;
  overdriveT: number;
  overdriveMax: number;
  slipstreaming: boolean;
  zoneId: ZoneId;
  zoneName: string;
  zoneLoop: number;
  smashes: number;
  airstrikeWarn: { lane: number; progress: number } | null;
}

export interface RunResult {
  escape?: { stars: number; grazes: number; hits: number; gap: number };
  score: number;
  distance: number;
  avoids: number;
  perfects: number;
  maxCombo: number;
  pickups: number;
  powerups: number;
  dashes: number;
  reachedFever: boolean;
  creditsEarned: number;
  isNewBest: boolean;
  emps: number;
  overdrives: number;
  smashes: number;
  zoneReached: string;
  contractId?: string;
}

export type ModeBest = { score: number; distance: number };

export type BestsMap = Record<RushDifficulty, ModeBest>;

export type ScoreState = {
  score: number;
  distance: number;
  combo: number;
  maxCombo: number;
  avoids: number;
  perfects: number;
  pickups: number;
  powerups: number;
  dashes: number;
  emps: number;
  overdrives: number;
  smashes: number;
  zoneName: string;
  reachedFever: boolean;
  nearMissFlash: number;
  comboTimer: number;
  toast: ToastKind;
  toastTimer: number;
  feverLatched: boolean;
  bestScore: number;
  bestDistance: number;
  difficulty: RushDifficulty;
  nearMissMul: number;
  scorePowerMul: number;
  comboDecayMul: number;
  overdriveScoreMul: number;
};

function emptyBests(): BestsMap {
  return {
    chill: { score: 0, distance: 0 },
    normal: { score: 0, distance: 0 },
    rush: { score: 0, distance: 0 },
  };
}

function getLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    /* private mode */
  }
  return null;
}

function readLegacy(key: string): number {
  try {
    const storage = getLocalStorage();
    if (!storage) return 0;
    const raw = storage.getItem(key);
    const n = raw == null ? 0 : Number(raw);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function loadBests(): BestsMap {
  const bests = emptyBests();
  try {
    const storage = getLocalStorage();
    if (!storage) return bests;
    const raw = storage.getItem(BESTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<RushDifficulty, Partial<ModeBest>>>;
      for (const d of RUSH_DIFFICULTIES) {
        const row = parsed[d];
        if (!row) continue;
        bests[d] = {
          score: Number(row.score) || 0,
          distance: Number(row.distance) || 0,
        };
      }
      return bests;
    }
  } catch {
    /* fall through to legacy */
  }
  bests.normal = {
    score: readLegacy(BEST_SCORE_KEY),
    distance: readLegacy(BEST_DISTANCE_KEY),
  };
  return bests;
}

export function createScoreState(
  difficulty: RushDifficulty = 'normal',
  upgrades?: UpgradeLevels,
  chassis?: ChassisStats,
): ScoreState {
  const bests = loadBests();
  return {
    score: 0,
    distance: 0,
    combo: 0,
    maxCombo: 0,
    avoids: 0,
    perfects: 0,
    pickups: 0,
    powerups: 0,
    dashes: 0,
    emps: 0,
    overdrives: 0,
    smashes: 0,
    zoneName: ZONES[0].name,
    reachedFever: false,
    nearMissFlash: 0,
    comboTimer: COMBO_DECAY_SEC,
    toast: null,
    toastTimer: 0,
    feverLatched: false,
    bestScore: bests[difficulty].score,
    bestDistance: bests[difficulty].distance,
    difficulty,
    nearMissMul: nearMissScoreMul(upgrades?.nearMissBonus ?? 0),
    scorePowerMul: 1,
    comboDecayMul: chassis?.comboDecayMul ?? 1,
    overdriveScoreMul: chassis?.overdriveScoreMul ?? 1,
  };
}

export function persistBests(
  score: number,
  distance: number,
  difficulty: RushDifficulty,
): boolean {
  let isNewBest = false;
  try {
    const storage = getLocalStorage();
    if (!storage) return false;
    const bests = loadBests();
    const prev = bests[difficulty];
    // Compare the whole points displayed and saved, including on tied runs.
    const points = Math.floor(score);
    const meters = Math.floor(distance);
    if (points > prev.score) {
      bests[difficulty] = {
        score: points,
        distance: Math.max(prev.distance, meters),
      };
      isNewBest = true;
    } else if (meters > prev.distance) {
      bests[difficulty] = { ...prev, distance: meters };
    }
    storage.setItem(BESTS_KEY, JSON.stringify(bests));
  } catch {
    /* private mode */
  }
  return isNewBest;
}

export function isFever(combo: number): boolean {
  return combo >= FEVER_COMBO;
}

export function comboMultiplier(combo: number): number {
  const base = 1 + Math.min(combo, 12) * 0.18;
  return isFever(combo) ? base + 0.5 : base;
}

function bumpCombo(state: ScoreState): void {
  state.combo += 1;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  state.comboTimer = COMBO_DECAY_SEC;
  if (isFever(state.combo)) {
    state.reachedFever = true;
    if (!state.feverLatched) {
      state.feverLatched = true;
      setToast(state, 'fever');
    }
  }
}

function setToast(state: ScoreState, toast: ToastKind): void {
  state.toast = toast;
  state.toastTimer =
    toast === 'fever' || toast === 'overdrive' || toast === 'zone'
      ? 1.25
      : toast === 'perfect' || toast === 'emp' || toast === 'airstrike'
        ? 1.05
        : toast === 'dash'
          ? 0.7
          : 0.9;
}

export function addDistanceScore(
  state: ScoreState,
  deltaMeters: number,
  zoneScoreMul = 1,
): void {
  state.distance += deltaMeters;
  state.score +=
    deltaMeters *
    DISTANCE_SCORE_PER_M *
    comboMultiplier(state.combo) *
    state.scorePowerMul *
    zoneScoreMul;
}

export function registerNearMiss(state: ScoreState, perfect: boolean): void {
  bumpCombo(state);
  state.avoids += 1;
  if (perfect) state.perfects += 1;
  state.nearMissFlash = 1;
  const payout = (perfect ? PERFECT_MISS_SCORE : NEAR_MISS_SCORE) * state.nearMissMul;
  state.score += payout * comboMultiplier(state.combo) * state.scorePowerMul;
  setToast(state, perfect ? 'perfect' : 'near');
}

export function registerBoostPickup(state: ScoreState): void {
  bumpCombo(state);
  state.pickups += 1;
  state.nearMissFlash = 1;
  state.score += BOOST_SCORE * comboMultiplier(state.combo) * state.scorePowerMul;
  setToast(state, 'boost');
}

export function registerPowerupPickup(state: ScoreState, kind: PowerupKind): void {
  bumpCombo(state);
  state.powerups += 1;
  state.nearMissFlash = 1;
  state.score += POWERUP_SCORE * comboMultiplier(state.combo) * state.scorePowerMul;
  setToast(state, kind);
}

export function registerDash(state: ScoreState): void {
  state.dashes += 1;
  setToast(state, 'dash');
}

export function registerEmp(state: ScoreState): void {
  state.emps += 1;
  state.nearMissFlash = 1;
  setToast(state, 'emp');
}

export function registerOverdrive(state: ScoreState): void {
  state.overdrives += 1;
  bumpCombo(state);
  state.nearMissFlash = 1;
  setToast(state, 'overdrive');
}

export function registerSmash(
  state: ScoreState,
  inOverdrive: boolean,
  isSlam = false,
): void {
  bumpCombo(state);
  state.smashes += 1;
  state.nearMissFlash = 1;
  const base = isSlam ? SLAM_SCORE : SMASH_SCORE;
  const odMul = inOverdrive ? state.overdriveScoreMul : 1;
  state.score += base * odMul * comboMultiplier(state.combo) * state.scorePowerMul;
  if (isSlam) {
    setToast(state, 'slam');
  } else if (inOverdrive && state.toast !== 'emp') {
    setToast(state, 'overdrive');
  }
}

export function registerRamp(state: ScoreState): void {
  bumpCombo(state);
  state.nearMissFlash = 0.85;
  state.score += RAMP_SCORE * comboMultiplier(state.combo) * state.scorePowerMul;
  setToast(state, 'ramp');
}

export function registerZoneShift(state: ScoreState, zoneName: string): void {
  state.zoneName = zoneName;
  state.nearMissFlash = 1;
  state.score += ZONE_BONUS_SCORE * comboMultiplier(state.combo) * state.scorePowerMul;
  setToast(state, 'zone');
}

export function registerSlipstreamToast(state: ScoreState): void {
  setToast(state, 'slipstream');
}

export function registerAirstrikeDodge(state: ScoreState): void {
  bumpCombo(state);
  state.nearMissFlash = 0.9;
  state.score += PERFECT_MISS_SCORE * comboMultiplier(state.combo) * state.scorePowerMul;
  setToast(state, 'airstrike');
}

export function breakCombo(state: ScoreState): void {
  state.combo = 0;
  state.feverLatched = false;
  state.comboTimer = COMBO_DECAY_SEC;
}

/** Tick combo decay + toast timers. */
export function tickScoreTimers(state: ScoreState, dt: number): void {
  if (state.toastTimer > 0) {
    state.toastTimer = Math.max(0, state.toastTimer - dt);
    if (state.toastTimer <= 0) state.toast = null;
  }
  if (state.nearMissFlash > 0) {
    state.nearMissFlash = Math.max(0, state.nearMissFlash - dt * 1.15);
  }
  if (state.combo <= 0) return;
  state.comboTimer -= dt * state.comboDecayMul;
  if (state.comboTimer <= 0) {
    state.combo = Math.max(0, state.combo - 1);
    // Slower decay cadence, especially while sustaining fever
    state.comboTimer = isFever(state.combo) ? COMBO_DECAY_SEC * 0.7 : COMBO_DECAY_SEC * 0.6;
    if (!isFever(state.combo)) state.feverLatched = false;
  }
}

export function toHud(
  state: ScoreState,
  speed: number,
  boostT: number,
  extras: {
    dashCd: number;
    dashReady: boolean;
    jumpAir: boolean;
    shake: number;
    powers: ActivePowerHud;
    overclock?: number;
    empReady?: boolean;
    overdriveReady?: boolean;
    overdriveT?: number;
    overdriveMax?: number;
    slipstreaming?: boolean;
    zoneId?: ZoneId;
    zoneName?: string;
    zoneLoop?: number;
    airstrikeWarn?: { lane: number; progress: number } | null;
  },
): HudSnapshot {
  return {
    score: Math.floor(state.score),
    distance: Math.floor(state.distance),
    combo: state.combo,
    multiplier: comboMultiplier(state.combo) * state.scorePowerMul,
    speed,
    nearMissFlash: state.nearMissFlash,
    bestScore: state.bestScore,
    bestDistance: state.bestDistance,
    fever: isFever(state.combo),
    boostT,
    toast: state.toast,
    pickups: state.pickups,
    powerups: state.powerups,
    dashCd: extras.dashCd,
    dashReady: extras.dashReady,
    jumpAir: extras.jumpAir,
    shake: extras.shake,
    powers: extras.powers,
    scoreMulActive: state.scorePowerMul,
    overclock: extras.overclock ?? 0,
    empReady: extras.empReady ?? false,
    overdriveReady: extras.overdriveReady ?? false,
    overdriveT: extras.overdriveT ?? 0,
    overdriveMax: extras.overdriveMax ?? OVERDRIVE_DURATION,
    slipstreaming: extras.slipstreaming ?? false,
    zoneId: extras.zoneId ?? 'highway',
    zoneName: extras.zoneName ?? state.zoneName,
    zoneLoop: extras.zoneLoop ?? 1,
    smashes: state.smashes,
    airstrikeWarn: extras.airstrikeWarn ?? null,
  };
}

export function finalizeRun(
  state: ScoreState,
  creditsEarned: number,
  classic = true,
  contractId?: string,
): RunResult {
  const isNewBest = classic && persistBests(state.score, state.distance, state.difficulty);
  const res: RunResult = {
    score: Math.floor(state.score),
    distance: Math.floor(state.distance),
    avoids: state.avoids,
    perfects: state.perfects,
    maxCombo: state.maxCombo,
    pickups: state.pickups,
    powerups: state.powerups,
    dashes: state.dashes,
    reachedFever: state.reachedFever,
    creditsEarned,
    isNewBest,
    emps: state.emps,
    overdrives: state.overdrives,
    smashes: state.smashes,
    zoneReached: state.zoneName,
  };
  if (contractId !== undefined) res.contractId = contractId;
  return res;
}
