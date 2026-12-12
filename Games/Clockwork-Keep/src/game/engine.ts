/**
 * The whole simulation lives here: a fixed-timestep reducer `step(state, dt)`
 * plus a handful of discrete player commands (place/sell/upgrade/undo/start
 * wave). Nothing in this file touches the DOM, and every function returns a
 * new GameState rather than mutating its input — the renderer (and the
 * check-*.mjs scripts) can treat GameState as an immutable snapshot.
 */
import {
  CHAIN_RADIUS,
  DIFFICULTIES,
  ENEMY_DEFS,
  EXIT,
  MAP_ENTRANCES,
  OVERLAP_CALL_SCORE_MULT_BONUS,
  PREP_TIME_SEC,
  TOTAL_WAVES,
  TOWER_DEFS,
  type BranchId,
  type Difficulty,
  type EnemyType,
  type MapId,
  type TowerType,
} from './constants.ts';
import {
  applyDamage,
  applySlow,
  chainTargets,
  currentSpeedFactor,
  enemiesInRange,
  selectPrimaryTarget,
  splashTargets,
  tickSlowEffects,
} from './combat.ts';
import {
  branchUpgradeCost,
  calculateScore,
  overlapCallBonus,
  purchaseCost,
  resolveTowerStats,
  sellRefund,
  sharedUpgradeCost,
  waveClearBonus,
} from './economy.ts';
import {
  computeFlowField,
  distanceToExit,
  makeEmptyOccupancy,
  wouldSealExit,
  type FlowField,
} from './pathfinding.ts';
import { MAP_ROCKS } from './constants.ts';
import { campaignWave, chapters, coupling, type Campaign } from './campaign.ts';
import { getWaveSpawns } from './waves.ts';
import type { Enemy, GameState, OccupancyGrid, Tower } from './types.ts';

export interface CommandResult {
  state: GameState;
  ok: boolean;
  reason?: string;
}

export type CombatEvent =
  | { kind: 'shot'; towerId: number; x: number; y: number }
  | { kind: 'leak'; x: number; y: number };

// ── State construction & cloning ────────────────────────────────────────────

export interface MissionStateOptions {
  missionId: string;
  allowedTowers: TowerType[] | null;
  allowSell: boolean;
  winAtWave: number;
}

/** Optional overlays used by daily challenges (and tests). */
export interface RunModifiers {
  allowedTowers?: TowerType[] | null;
  allowSell?: boolean;
  /** Multiplier applied to difficulty starting gold (floored). */
  goldMult?: number;
  /** Extra lives lost / gained relative to difficulty baseline. */
  livesDelta?: number;
  /** Extra enemy HP multiplier stacked on difficulty. */
  enemyHpBonusMult?: number;
  dailyDate?: string | null;
  dailyAffixes?: string[];
}

export function createInitialState(
  difficulty: Difficulty,
  mapId: MapId,
  endless: boolean,
  mission?: MissionStateOptions | null,
  modifiers?: RunModifiers | null,
): GameState {
  const cfg = DIFFICULTIES[difficulty];
  const goldMult = modifiers?.goldMult ?? 1;
  const livesDelta = modifiers?.livesDelta ?? 0;
  const entrances = MAP_ENTRANCES[mapId].map((e) => ({ x: e.x, y: e.y }));
  return {
    difficulty,
    mapId,
    endless,
    missionId: mission?.missionId ?? null,
    allowedTowers: mission?.allowedTowers ?? modifiers?.allowedTowers ?? null,
    allowSell: mission?.allowSell ?? modifiers?.allowSell ?? true,
    winAtWave: mission?.winAtWave ?? null,
    dailyDate: modifiers?.dailyDate ?? null,
    dailyAffixes: modifiers?.dailyAffixes ? [...modifiers.dailyAffixes] : [],
    enemyHpBonusMult: modifiers?.enemyHpBonusMult ?? 1,
    gridW: 12,
    gridH: 8,
    rocks: [],
    entrances,
    exit: { x: EXIT.x, y: EXIT.y },
    towers: [],
    nextTowerId: 1,
    enemies: [],
    nextEnemyId: 1,
    nextSpawnOrder: 0,
    gold: Math.max(0, Math.floor(cfg.startingGold * goldMult)),
    lives: Math.max(1, cfg.startingLives + livesDelta),
    killScore: 0,
    score: 0,
    wave: 0,
    phase: 'prep',
    prepTimer: PREP_TIME_SEC,
    pendingSpawns: [],
    waveElapsed: 0,
    waveScoreMult: 1,
    lastReversible: null,
    elapsedTime: 0,
    kills: 0,
    steamPressure: 0,
    overdriveRemaining: 0,
    overdriveCount: 0,
    totalWindings: 0,
    mainspringCooldown: 0,
    currentCombo: 0,
    comboTimer: 0,
    maxCombo: 0,
  };
}

/** Rocks come from constants.MAP_ROCKS but are only wired in by the caller (App), so this stays test-friendly. */
export function withRocks(state: GameState, rocks: Array<{ x: number; y: number }>): GameState {
  return { ...state, rocks: rocks.map((r) => ({ ...r })) };
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    rocks: state.rocks.map((r) => ({ ...r })),
    entrances: state.entrances.map((e) => ({ ...e })),
    exit: { ...state.exit },
    dailyAffixes: [...state.dailyAffixes],
    towers: state.towers.map((t) => ({ ...t })),
    enemies: state.enemies.map((e) => ({ ...e, slowEffects: e.slowEffects.map((s) => ({ ...s })) })),
    pendingSpawns: state.pendingSpawns.map((s) => ({ ...s })),
    lastReversible: state.lastReversible ? { ...state.lastReversible } : null,
  };
}

// ── Grid helpers ─────────────────────────────────────────────────────────────

export function buildOccupancy(state: GameState): OccupancyGrid {
  const grid = makeEmptyOccupancy(state.gridW, state.gridH);
  for (const r of state.rocks) grid[r.y][r.x] = true;
  for (const t of state.towers) grid[t.y][t.x] = true;
  return grid;
}

export function isCellFree(state: GameState, x: number, y: number): boolean {
  if (x < 0 || x >= state.gridW || y < 0 || y >= state.gridH) return false;
  if (state.entrances.some((e) => e.x === x && e.y === y)) return false;
  if (x === state.exit.x && y === state.exit.y) return false;
  if (state.rocks.some((r) => r.x === x && r.y === y)) return false;
  if (state.towers.some((t) => t.x === x && t.y === y)) return false;
  return true;
}

// ── Commands ─────────────────────────────────────────────────────────────────

export function placeTower(state: GameState, x: number, y: number, type: TowerType): CommandResult {
  if (state.phase !== 'prep' && state.phase !== 'wave') {
    return { state, ok: false, reason: '遊戲已結束' };
  }
  if (state.allowedTowers && !state.allowedTowers.includes(type)) {
    return { state, ok: false, reason: '此任務不開放該塔種' };
  }
  if (!isCellFree(state, x, y)) {
    return { state, ok: false, reason: '此格無法放置' };
  }
  const cost = purchaseCost(type);
  if (state.gold < cost) {
    return { state, ok: false, reason: '金幣不足' };
  }
  const occupancy = buildOccupancy(state);
  if (wouldSealExit(occupancy, x, y, state.gridW, state.gridH, state.entrances, state.exit)) {
    return { state, ok: false, reason: '此放置會封死出口' };
  }

  const next = cloneState(state);
  const tower: Tower = {
    id: next.nextTowerId++,
    type,
    x,
    y,
    level: 0,
    branch: null,
    investedGold: cost,
    cooldown: 0,
  };
  next.towers.push(tower);
  next.gold -= cost;
  next.lastReversible =
    state.phase === 'prep'
      ? {
          kind: 'place',
          towerId: tower.id,
          cost,
          priorLevel: null,
          priorBranch: null,
          x,
          y,
          type,
        }
      : null;
  return { state: next, ok: true };
}

export function sellTower(state: GameState, towerId: number): CommandResult {
  if (!state.allowSell) {
    return { state, ok: false, reason: '此任務禁止售出塔' };
  }
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower) return { state, ok: false, reason: '找不到該塔' };

  const refund = sellRefund(tower.investedGold);
  const next = cloneState(state);
  next.towers = next.towers.filter((t) => t.id !== towerId);
  next.gold += refund;
  if (next.lastReversible?.towerId === towerId) next.lastReversible = null;
  return { state: next, ok: true };
}

/**
 * Upgrade a tower. Shared L0→L1 needs no branch. Capstone L1→L2 requires an
 * exclusive `branch` (`a` | `b`).
 */
export function upgradeTower(
  state: GameState,
  towerId: number,
  branch?: BranchId | null,
): CommandResult {
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower) return { state, ok: false, reason: '找不到該塔' };
  if (tower.level >= 2) return { state, ok: false, reason: '已達最高等級' };

  let cost: number | null = null;
  let nextLevel: 0 | 1 | 2;
  let nextBranch: BranchId | null = tower.branch;

  if (tower.level === 0) {
    cost = sharedUpgradeCost(tower.type, 0);
    nextLevel = 1;
  } else {
    if (branch !== 'a' && branch !== 'b') {
      return { state, ok: false, reason: '請選擇升級分支' };
    }
    cost = branchUpgradeCost(tower.type, branch);
    nextLevel = 2;
    nextBranch = branch;
  }

  if (cost === null) return { state, ok: false, reason: '已達最高等級' };
  if (state.gold < cost) return { state, ok: false, reason: '金幣不足' };

  const next = cloneState(state);
  const nextTower = next.towers.find((t) => t.id === towerId)!;
  const priorLevel = nextTower.level;
  const priorBranch = nextTower.branch;
  nextTower.level = nextLevel;
  nextTower.branch = nextBranch;
  nextTower.investedGold += cost;
  next.gold -= cost;
  next.lastReversible =
    state.phase === 'prep'
      ? {
          kind: 'upgrade',
          towerId,
          cost,
          priorLevel,
          priorBranch,
          x: nextTower.x,
          y: nextTower.y,
          type: nextTower.type,
        }
      : null;
  return { state: next, ok: true };
}

export function undoLast(state: GameState): CommandResult {
  if (state.phase !== 'prep' || !state.lastReversible) {
    return { state, ok: false, reason: '目前沒有可撤銷的操作' };
  }
  const action = state.lastReversible;
  const next = cloneState(state);
  next.gold += action.cost;

  if (action.kind === 'place') {
    next.towers = next.towers.filter((t) => t.id !== action.towerId);
  } else {
    const tower = next.towers.find((t) => t.id === action.towerId);
    if (tower && action.priorLevel !== null) {
      tower.level = action.priorLevel;
      tower.branch = action.priorBranch;
      tower.investedGold -= action.cost;
    }
  }
  next.lastReversible = null;
  return { state: next, ok: true };
}

/** Enemies of the current wave that are neither dead nor already through the exit, plus those not yet spawned. */
export function unresolvedCount(state: GameState): number {
  const onBoard = state.enemies.filter((e) => !e.dead && !e.reachedExit).length;
  return onBoard + state.pendingSpawns.length;
}

export interface OverlapOffer {
  /** Whether 強行加壓 would be accepted right now. */
  available: boolean;
  /** Gold the call would pay. 0 when unavailable. */
  bonus: number;
  /** Why it is unavailable, for the button's tooltip. */
  reason?: string;
}

/**
 * The single source of truth for whether 強行加壓 can be called and what it
 * pays. Both the command and the button read this.
 *
 * It exists because they did not: the button enabled itself whenever anything
 * was unresolved (which includes enemies that have not spawned yet) while the
 * command additionally required the wave to have finished spawning. The button
 * was therefore live during every wave's opening seconds, advertising a bonus,
 * and clicking it did nothing at all — no error, no feedback, the wave counter
 * simply did not move.
 */
export function overlapOffer(state: GameState): OverlapOffer {
  if (state.campaign) return { available: false, bonus: 0, reason: '戰役逐波迎戰' };
  if (state.phase !== 'wave') return { available: false, bonus: 0, reason: '戰鬥中才能加壓' };
  if (state.pendingSpawns.length > 0) {
    return { available: false, bonus: 0, reason: '這一波還沒完全湧出' };
  }
  const unresolved = unresolvedCount(state);
  if (unresolved === 0) return { available: false, bonus: 0, reason: '這一波已經清完了' };
  return { available: true, bonus: overlapCallBonus(unresolved) };
}

/**
 * Starts the next wave. Two very different things go through here:
 *
 * - From `prep`: the ordinary start, whether the countdown ran out or the player
 *   skipped it. This pays nothing. Skipping an empty countdown is a convenience,
 *   not a decision, and it used to pay 6 gold per remaining second — 56% of a
 *   run's whole income for no cost at all.
 * - From `wave`: 強行加壓, allowed only once the current wave has finished
 *   spawning. The next wave is stacked on top of the survivors and pays out per
 *   enemy still on the board. This is the version with teeth:
 *   the leftovers keep coming while the new wave starts arriving immediately,
 *   and the two waves collapse into one clear bonus instead of two.
 */
export function startNextWave(state: GameState): CommandResult {
  if (state.phase !== 'prep' && state.phase !== 'wave') {
    return { state, ok: false, reason: '遊戲已結束' };
  }

  const next = cloneState(state);

  if (state.phase === 'wave') {
    // The gate lives in overlapOffer so the button cannot disagree with it.
    // Without it the call can be spammed every frame: each press stacks another
    // wave and pays another bonus, so a player could hold the button and arrive
    // at wave 20 in twenty frames, before a single enemy had spawned — measured
    // at 32,828 points off 19 kills. Requiring the current wave to have fully
    // spawned caps the stack at one wave deep and makes chaining impossible,
    // because calling immediately refills the pending queue.
    const offer = overlapOffer(state);
    if (!offer.available) {
      return { state, ok: false, reason: offer.reason };
    }
    next.gold += offer.bonus;
    next.waveScoreMult = 1 + OVERLAP_CALL_SCORE_MULT_BONUS;
    next.wave += 1;
    // Leftover entries keep their original absolute delays (waveElapsed keeps
    // running, so they fire on their original schedule); the incoming wave is
    // offset to "now".
    next.pendingSpawns = [
      ...next.pendingSpawns,
      ...getWaveSpawns(next.wave).map((s) => ({ ...s, delaySec: next.waveElapsed + s.delaySec })),
    ];
    next.lastReversible = null;
    return { state: next, ok: true };
  }

  next.waveScoreMult = 1;
  next.wave += 1;
  next.pendingSpawns = next.campaign
    ? campaignWave(next.campaign.chapter, next.wave)
    : getWaveSpawns(next.wave).map((s) => ({ ...s }));
  next.waveElapsed = 0;
  next.prepTimer = 0;
  next.phase = 'wave';
  next.lastReversible = null;
  return { state: next, ok: true };
}

// ── Enemy factory ────────────────────────────────────────────────────────────

function pickEntrance(state: GameState, spawnOrder: number): { x: number; y: number } {
  const portals = state.entrances;
  if (portals.length === 0) return { x: 0, y: 4 };
  return portals[spawnOrder % portals.length];
}

function spawnEnemy(state: GameState, type: EnemyType, waveHpMult: number, field: FlowField): Enemy {
  const def = ENEMY_DEFS[type];
  const hpMult =
    DIFFICULTIES[state.difficulty].enemyHpMult * state.enemyHpBonusMult * waveHpMult;
  const hp = Math.round(def.hp * hpMult);
  const spawnOrder = state.nextSpawnOrder;
  const portal = pickEntrance(state, spawnOrder);

  const base: Enemy = {
    id: state.nextEnemyId,
    type,
    hp,
    maxHp: hp,
    armor: def.armor,
    baseSpeed: def.speed,
    flying: def.flying,
    killReward: def.killReward,
    lifeCost: state.campaign && type === 'boss' ? 6 : def.lifeCost,
    cellX: portal.x,
    cellY: portal.y,
    dirX: 0,
    dirY: 0,
    progress: 0,
    flightProgress: 0,
    entranceX: portal.x,
    entranceY: portal.y,
    slowEffects: [],
    distanceToExit: 0,
    worldX: portal.x + 0.5,
    worldY: portal.y + 0.5,
    reachedExit: false,
    dead: false,
    spawnOrder,
  };

  if (def.flying) {
    const totalDist = Math.hypot(state.exit.x - portal.x, state.exit.y - portal.y);
    base.distanceToExit = totalDist;
  } else {
    const dir = field.step[portal.y]?.[portal.x];
    if (dir) {
      base.dirX = dir.dx;
      base.dirY = dir.dy;
    }
    base.distanceToExit = distanceToExit(field, portal.x, portal.y);
  }
  return base;
}

// ── Movement ─────────────────────────────────────────────────────────────────

function moveGroundEnemy(enemy: Enemy, field: FlowField, dt: number, exit: { x: number; y: number }): void {
  const speed = enemy.baseSpeed * currentSpeedFactor(enemy);
  let progress = enemy.progress + speed * dt;

  while (progress >= 1 && !enemy.reachedExit) {
    progress -= 1;
    enemy.cellX += enemy.dirX;
    enemy.cellY += enemy.dirY;
    if (enemy.cellX === exit.x && enemy.cellY === exit.y) {
      enemy.reachedExit = true;
      enemy.dirX = 0;
      enemy.dirY = 0;
      break;
    }
    const dir = field.step[enemy.cellY][enemy.cellX];
    if (!dir) {
      // Should be unreachable: placement legality guarantees connectivity.
      // Stop in place rather than throwing, so a modeling gap fails loudly
      // via check-pathing instead of crashing a live game.
      enemy.dirX = 0;
      enemy.dirY = 0;
      progress = 0;
      break;
    }
    enemy.dirX = dir.dx;
    enemy.dirY = dir.dy;
  }
  enemy.progress = enemy.reachedExit ? 0 : progress;

  if (enemy.reachedExit) {
    enemy.worldX = exit.x + 0.5;
    enemy.worldY = exit.y + 0.5;
    enemy.distanceToExit = 0;
  } else {
    enemy.worldX = enemy.cellX + 0.5 + enemy.dirX * enemy.progress;
    enemy.worldY = enemy.cellY + 0.5 + enemy.dirY * enemy.progress;
    const cellDist = distanceToExit(field, enemy.cellX, enemy.cellY);
    enemy.distanceToExit = cellDist === Infinity ? Infinity : cellDist - enemy.progress;
  }
}

function moveFlyingEnemy(enemy: Enemy, dt: number, exit: { x: number; y: number }): void {
  const speed = enemy.baseSpeed * currentSpeedFactor(enemy);
  const totalDist = Math.hypot(exit.x - enemy.entranceX, exit.y - enemy.entranceY);
  const delta = totalDist > 0 ? (speed * dt) / totalDist : 1;
  enemy.flightProgress = Math.min(1, enemy.flightProgress + delta);
  if (enemy.flightProgress >= 1) enemy.reachedExit = true;
  enemy.worldX = enemy.entranceX + 0.5 + (exit.x - enemy.entranceX) * enemy.flightProgress;
  enemy.worldY = enemy.entranceY + 0.5 + (exit.y - enemy.entranceY) * enemy.flightProgress;
  enemy.distanceToExit = totalDist * (1 - enemy.flightProgress);
}

// ── Tower firing ─────────────────────────────────────────────────────────────

function fireTower(tower: Tower, enemies: Enemy[], dt: number, extraPierce: number, onCombatEvent?: (event: CombatEvent) => void): void {
  const def = TOWER_DEFS[tower.type];
  const stats = resolveTowerStats(tower);
  const splashRadius = stats.splashRadius ?? def.splashRadius;
  const chainCount = stats.chainTargets ?? def.chainTargets;
  const slowPercent = stats.slowPercent ?? def.slowPercent;
  const slowDuration = stats.slowDurationSec ?? def.slowDurationSec;
  const targetsAir = stats.targetsAir ?? def.targetsAir;
  const pierce = (stats.armorPierce ?? 0) + extraPierce;

  tower.cooldown -= dt;
  if (tower.cooldown > 0) return;

  const cx = tower.x + 0.5;
  const cy = tower.y + 0.5;
  const inRange = enemiesInRange(enemies, cx, cy, stats.range, targetsAir);
  if (inRange.length === 0) return; // keep retrying next tick rather than resetting cooldown on a miss

  if (slowPercent > 0) {
    for (const e of inRange) applySlow(e, slowPercent, slowDuration);
    tower.cooldown = 1 / stats.fireRate;
    return;
  }

  const primary = selectPrimaryTarget(inRange);
  if (!primary) return;

  onCombatEvent?.({ kind: 'shot', towerId: tower.id, x: primary.worldX, y: primary.worldY });

  if (splashRadius > 0) {
    for (const e of splashTargets(inRange, primary.worldX, primary.worldY, splashRadius)) {
      applyDamage(e, stats.damage, pierce);
    }
  } else if (chainCount > 1) {
    for (const e of chainTargets(primary, inRange, chainCount, CHAIN_RADIUS)) {
      applyDamage(e, stats.damage, pierce);
    }
  } else {
    applyDamage(primary, stats.damage, pierce);
  }
  tower.cooldown = 1 / stats.fireRate;
}

// ── Fixed-timestep step ──────────────────────────────────────────────────────

export function step(state: GameState, dt: number, onCombatEvent?: (event: CombatEvent) => void): GameState {
  if (state.phase === 'won' || state.phase === 'lost') return state;

  if (state.campaign && state.phase === 'prep') return state;
  const next = cloneState(state);
  next.elapsedTime += dt;
  if (next.mainspringCooldown > 0) {
    next.mainspringCooldown = Math.max(0, next.mainspringCooldown - dt);
    if (next.mainspringCooldown < 1e-9) next.mainspringCooldown = 0;
  }

  if (next.phase === 'prep') {
    next.prepTimer -= dt;
    if (next.prepTimer <= 0) {
      return startNextWave(next).state;
    }
    return next;
  }

  // phase === 'wave'
  next.waveElapsed += dt;

  // 1) Spawn anything due.
  const stillPending = [];
  const occupancy = buildOccupancy(next);
  const field = computeFlowField(occupancy, next.gridW, next.gridH, next.exit);
  for (const spawn of next.pendingSpawns) {
    if (spawn.delaySec <= next.waveElapsed) {
      const enemy = spawnEnemy(next, spawn.type, spawn.hpMult, field);
      next.enemies.push(enemy);
      next.nextEnemyId += 1;
      next.nextSpawnOrder += 1;
    } else {
      stillPending.push(spawn);
    }
  }
  next.pendingSpawns = stillPending;

  // 2) Age slow effects, then move.
  for (const e of next.enemies) {
    if (next.campaign) {
      const chapter = chapters[next.campaign.chapter];
      if (e.type === chapter.elite && e.hp < e.maxHp) {
        if (chapter.effect === 'repair') e.hp = Math.min(e.maxHp, e.hp + e.maxHp * .04 * dt);
        else if (e.hp <= e.maxHp * .5) e.baseSpeed = ENEMY_DEFS[e.type].speed * 1.55;
      }
    }
    tickSlowEffects(e, dt);
    if (e.flying) moveFlyingEnemy(e, dt, next.exit);
    else moveGroundEnemy(e, field, dt, next.exit);
  }

  // 3) Resolve enemies that reached the exit this tick.
  for (const e of next.enemies) {
    if (e.reachedExit && !e.dead) {
      next.lives -= e.lifeCost;
      e.dead = true;
      onCombatEvent?.({ kind: 'leak', x: e.worldX, y: e.worldY });
    }
  }
  if (next.lives <= 0) {
    next.lives = 0;
    next.phase = 'lost';
    next.score = calculateScore({ killScore: next.killScore, lives: next.lives, unspentGold: next.gold });
    return next;
  }

  // Overdrive and combo countdowns
  if (next.overdriveRemaining > 0) {
    next.overdriveRemaining = Math.max(0, next.overdriveRemaining - dt);
  }
  if (next.comboTimer > 0) {
    next.comboTimer = Math.max(0, next.comboTimer - dt);
    if (next.comboTimer <= 0) {
      next.currentCombo = 0;
    }
  }

  // 4) Towers fire using the freshly-updated positions/targets.
  // Overdrive accelerates mechanical gear rotation and fire rate by 1.6x.
  const towerDt = next.overdriveRemaining > 0 ? dt * 1.6 : dt;
  for (const t of next.towers) {
    const drive = next.campaign?.drive;
    const bonus = drive ? coupling(t, next.towers, drive) : 0;
    fireTower(t, next.enemies, towerDt * (drive === 'haste' ? 1 + bonus : 1), drive === 'pierce' ? bonus : 0, onCombatEvent);
  }

  // 5) Cleanup: remove dead enemies, crediting kill reward only for damage kills.
  const survivors: Enemy[] = [];
  for (const e of next.enemies) {
    if (!e.dead) {
      survivors.push(e);
      continue;
    }
    if (!e.reachedExit) {
      // Kill gold is the spec's first listed gold source (擊殺獎勵) and was
      // simply never wired up: killReward only ever reached killScore, so
      // killing things paid points and no money. The score multiplier is
      // deliberately *not* applied here — it multiplies score, not income.
      next.gold += e.killReward;
      const overdriveScoreBonus = next.overdriveRemaining > 0 ? 1.5 : 1;
      next.killScore += e.killReward * next.waveScoreMult * overdriveScoreBonus;
      next.kills += 1;

      // Combo streak tracking
      next.currentCombo += 1;
      if (next.currentCombo > next.maxCombo) {
        next.maxCombo = next.currentCombo;
      }
      next.comboTimer = 2.5;

      // Steam pressure builds from crushed clockwork enemies (capped at 100%)
      if (next.overdriveRemaining <= 0) {
        next.steamPressure = Math.min(100, next.steamPressure + 3.5);
      }
    }
  }
  next.enemies = survivors;

  // 6) Wave clear?
  if (next.pendingSpawns.length === 0 && next.enemies.length === 0) {
    next.gold += waveClearBonus(next.wave);
    // Mission cards set winAtWave explicitly (e.g. endless survive-30). Free-play
    // challenge still wins at TOTAL_WAVES; free-play endless never auto-wins.
    const winWave = next.winAtWave ?? (next.endless ? null : TOTAL_WAVES);
    if (winWave != null && next.wave >= winWave) {
      next.phase = 'won';
    } else {
      next.phase = 'prep';
      next.prepTimer = PREP_TIME_SEC;
      next.waveScoreMult = 1;
      next.lastReversible = null;
    }
  }

  next.score = calculateScore({ killScore: next.killScore, lives: next.lives, unspentGold: next.gold });
  return next;
}

/**
 * Triggers Clockwork Steam Overdrive. Requires full steam pressure (100%).
 * Boosts tower attack speed by 60% and awards +50% score bonus for 8 seconds.
 */
export function triggerOverdrive(state: GameState): CommandResult {
  if (state.phase !== 'prep' && state.phase !== 'wave') {
    return { state, ok: false, reason: '遊戲已結束' };
  }
  if (state.overdriveRemaining > 0) {
    return { state, ok: false, reason: '發條超頻已在運轉中' };
  }
  if (state.steamPressure < 100) {
    return {
      state,
      ok: false,
      reason: `發條蒸氣壓力尚未蓄滿（目前 ${Math.floor(state.steamPressure)}%，需 100%）`,
    };
  }
  const next = cloneState(state);
  next.steamPressure = 0;
  next.overdriveRemaining = 8.0;
  next.overdriveCount = (next.overdriveCount || 0) + 1;
  return { state: next, ok: true };
}

export const MAINSPRING_COOLDOWN_SEC = 8;

/**
 * Manually winds the clockwork mainspring to build steam pressure (+15% tension per wind).
 * Restricted to active wave combat with an 8-second cooldown so enemy-kill steam stays meaningful.
 */
export function windMainspring(state: GameState): CommandResult {
  if (state.phase === 'won' || state.phase === 'lost') {
    return { state, ok: false, reason: '遊戲已結束' };
  }
  if (state.phase !== 'wave') {
    return { state, ok: false, reason: '戰鬥波次進行中才能手動上發條！' };
  }
  if (state.overdriveRemaining > 0) {
    return { state, ok: false, reason: '發條超頻高速運轉中！' };
  }
  if ((state.mainspringCooldown || 0) > 0) {
    return {
      state,
      ok: false,
      reason: `發條冷卻中（剩餘 ${state.mainspringCooldown.toFixed(1)} 秒）`,
    };
  }
  if (state.steamPressure >= 100) {
    return { state, ok: false, reason: '發條壓力已達極限，隨時可啟動超頻（按 F 鍵）！' };
  }
  const next = cloneState(state);
  next.steamPressure = Math.min(100, (next.steamPressure || 0) + 15);
  next.totalWindings = (next.totalWindings || 0) + 1;
  next.mainspringCooldown = MAINSPRING_COOLDOWN_SEC;
  return { state: next, ok: true };
}


export function campaignState(run: Campaign): GameState {
  const stage = chapters[run.chapter];
  const s = withRocks(createInitialState('relaxed',stage.map,false), MAP_ROCKS[stage.map]);
  return { ...s, campaign: run, gold:stage.gold, lives:6, winAtWave:3 };
}
