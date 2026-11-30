/**
 * Deterministic AI commander for Clockwork Keep's attract mode and automated demos.
 * Pure simulation logic with no DOM dependencies or randomness so it runs identically
 * in browser animation loops and headless Node check scripts.
 */
import {
  FIXED_DT,
  MAP_ROCKS,
  TOTAL_WAVES,
  TOWER_DEFS,
  type BranchId,
  type Difficulty,
  type MapId,
  type TowerType,
} from './constants.ts';
import { branchUpgradeCost, purchaseCost, sharedUpgradeCost } from './economy.ts';
import {
  buildOccupancy,
  createInitialState,
  isCellFree,
  overlapOffer,
  placeTower,
  startNextWave,
  step,
  triggerOverdrive,
  unresolvedCount,
  upgradeTower,
  windMainspring,
  withRocks,
} from './engine.ts';
import { pathLength, reconstructPath, wouldSealExit } from './pathfinding.ts';
import type { Cell, GameState, OccupancyGrid, Tower } from './types.ts';
import { getWaveThreatSummary, isBossWave } from './waves.ts';

const ATTRACT_MAPS: readonly MapId[] = ['corridor', 'fork', 'islands', 'open'];
const DIVERSE_BUILD_ORDER: readonly TowerType[] = [
  'crossbow',
  'frost',
  'coil',
  'mortar',
  'grinder',
  'hammer',
];
const TOWER_UPGRADE_WEIGHT: Record<TowerType, number> = {
  coil: 6,
  mortar: 5,
  hammer: 4,
  crossbow: 3,
  grinder: 2,
  frost: 1,
};

export interface AutoCommanderConfig {
  difficulty?: Difficulty;
  mapId?: MapId | null;
  endless?: boolean;
  maxTowers?: number;
  actionIntervalSec?: number;
  postGameDelaySec?: number;
}

export interface AutoCommander {
  config: {
    difficulty: Difficulty;
    mapId: MapId | null;
    endless: boolean;
    maxTowers: number;
    actionIntervalSec: number;
    postGameDelaySec: number;
  };
  decisionTimer: number;
  postGameTimer: number;
  restartCount: number;
  cycleIndex: number;
}

export interface AutoCommanderStepResult {
  commander: AutoCommander;
  state: GameState;
}

export function createAutoCommander(config: AutoCommanderConfig = {}): AutoCommander {
  return {
    config: {
      difficulty: config.difficulty ?? 'relaxed',
      mapId: config.mapId ?? null,
      endless: config.endless ?? true,
      maxTowers: config.maxTowers ?? 16,
      actionIntervalSec: config.actionIntervalSec ?? 0.65,
      postGameDelaySec: config.postGameDelaySec ?? 0,
    },
    decisionTimer: 0,
    postGameTimer: 0,
    restartCount: 0,
    cycleIndex: 0,
  };
}

function resolveMapId(commander: AutoCommander): MapId {
  if (commander.config.mapId) return commander.config.mapId;
  return ATTRACT_MAPS[commander.cycleIndex % ATTRACT_MAPS.length];
}

export function createAttractState(commander: AutoCommander): GameState {
  const mapId = resolveMapId(commander);
  const base = createInitialState(commander.config.difficulty, mapId, commander.config.endless);
  return withRocks(base, MAP_ROCKS[mapId]);
}

function countTowersByType(towers: readonly Tower[]): Record<TowerType, number> {
  const counts: Record<TowerType, number> = {
    crossbow: 0,
    grinder: 0,
    frost: 0,
    coil: 0,
    hammer: 0,
    mortar: 0,
  };
  for (const t of towers) {
    counts[t.type] += 1;
  }
  return counts;
}

function isTowerAllowedByState(state: GameState, type: TowerType): boolean {
  return !state.allowedTowers || state.allowedTowers.includes(type);
}

function chooseNextTowerType(state: GameState): TowerType | null {
  const counts = countTowersByType(state.towers);
  const allowed = DIVERSE_BUILD_ORDER.filter((type) => isTowerAllowedByState(state, type));
  if (allowed.length === 0) return null;

  // Early opening: ensure core tactical roles appear first (crossbow, frost, coil, mortar, grinder, hammer).
  const missing = allowed.filter((type) => counts[type] === 0);
  if (missing.length > 0) {
    // Wait for expensive air/splash towers once basic ground defense is down,
    // unless lives are getting low and we need an immediate cheap tower.
    const desired = missing[0];
    if (state.gold >= purchaseCost(desired)) return desired;
    if (state.towers.length < 2 || state.lives <= 8) {
      const affordable = missing.find((type) => state.gold >= purchaseCost(type));
      if (affordable) return affordable;
    }
    return desired;
  }

  // Subsequent towers adapt to upcoming wave threats while balancing the roster.
  const upcomingWave = Math.max(1, state.wave + 1);
  const threat = getWaveThreatSummary(upcomingWave);
  let bestType = allowed[0];
  let bestScore = -Infinity;

  for (let i = 0; i < allowed.length; i += 1) {
    const type = allowed[i];
    let score = -counts[type] * 10 - i * 0.1;
    if (threat.hasFlyers && (type === 'coil' || type === 'mortar')) {
      score += 6;
    }
    if (threat.hasHeavyArmor && (type === 'hammer' || type === 'mortar')) {
      score += 5;
    }
    if (type === 'frost' && counts.frost >= 2) {
      score -= 8;
    }
    if (score > bestScore) {
      bestScore = score;
      bestType = type;
    }
  }
  return bestType;
}

function collectActivePathCells(state: GameState, occupancy: OccupancyGrid): {
  uniqueCells: Cell[];
  cellKeySet: Set<string>;
  totalPathLen: number;
} {
  const uniqueCells: Cell[] = [];
  const cellKeySet = new Set<string>();
  let totalPathLen = 0;

  for (const portal of state.entrances) {
    const len = pathLength(occupancy, state.gridW, state.gridH, portal, state.exit);
    if (len !== Infinity) totalPathLen += len;
    const path = reconstructPath(occupancy, state.gridW, state.gridH, portal, state.exit);
    if (!path) continue;
    for (const cell of path) {
      const key = `${cell.x},${cell.y}`;
      if (!cellKeySet.has(key)) {
        cellKeySet.add(key);
        uniqueCells.push(cell);
      }
    }
  }

  return { uniqueCells, cellKeySet, totalPathLen };
}

function countAdjacentTowers(state: GameState, x: number, y: number): number {
  let count = 0;
  for (const t of state.towers) {
    if (Math.abs(t.x - x) + Math.abs(t.y - y) === 1) {
      count += 1;
    }
  }
  return count;
}

function isNearPortal(state: GameState, x: number, y: number): boolean {
  if (Math.abs(x - state.exit.x) + Math.abs(y - state.exit.y) <= 1) return true;
  return state.entrances.some((e) => Math.abs(x - e.x) + Math.abs(y - e.y) <= 1);
}

function findBestPlacementCell(state: GameState, type: TowerType): Cell | null {
  const occupancy = buildOccupancy(state);
  const { uniqueCells, cellKeySet, totalPathLen } = collectActivePathCells(state, occupancy);
  const range = TOWER_DEFS[type].levels[0].range;
  const isShortRange = range <= 1.8;
  const centerX = (state.gridW - 1) / 2;

  let bestCell: Cell | null = null;
  let bestScore = -Infinity;

  for (let y = 0; y < state.gridH; y += 1) {
    for (let x = 0; x < state.gridW; x += 1) {
      if (!isCellFree(state, x, y)) continue;
      if (wouldSealExit(occupancy, x, y, state.gridW, state.gridH, state.entrances, state.exit)) {
        continue;
      }

      const cx = x + 0.5;
      const cy = y + 0.5;
      let pathCoverage = 0;
      let minDistToPath = Infinity;
      for (const p of uniqueCells) {
        const dist = Math.hypot(cx - (p.x + 0.5), cy - (p.y + 0.5));
        if (dist <= range) pathCoverage += 1;
        if (dist < minDistToPath) minDistToPath = dist;
      }

      let pathGain = 0;
      if (cellKeySet.has(`${x},${y}`)) {
        const trial = occupancy.map((row) => row.slice());
        trial[y][x] = true;
        let nextTotalLen = 0;
        for (const portal of state.entrances) {
          const len = pathLength(trial, state.gridW, state.gridH, portal, state.exit);
          if (len !== Infinity) nextTotalLen += len;
        }
        pathGain = Math.max(0, nextTotalLen - totalPathLen);
      }

      const adjTowers = countAdjacentTowers(state, x, y);
      // Clustering 1-2 neighbors builds coherent gear-mesh torque nodes and maze walls.
      const torqueBonus = adjTowers === 1 ? 2.5 : adjTowers === 2 ? 3.0 : adjTowers > 2 ? 1.0 : 0;
      const portalPenalty = isNearPortal(state, x, y) ? -4.5 : 0;
      const centerBonus = -Math.abs(x - centerX) * 0.25;

      let score = pathCoverage * (isShortRange ? 2.8 : 2.1) + pathGain * 5.5 + torqueBonus + portalPenalty + centerBonus;
      if (isShortRange && minDistToPath <= 1.5) {
        score += 3.0;
      }
      if (!isShortRange && minDistToPath > 1.2 && pathCoverage > 0) {
        score += 1.2;
      }
      if (pathCoverage === 0 && pathGain === 0) {
        score -= 12;
      }

      if (score > bestScore) {
        bestScore = score;
        bestCell = { x, y };
      }
    }
  }

  return bestCell;
}

function selectUpgradeBranch(tower: Tower, state: GameState): BranchId {
  if (tower.type === 'crossbow') {
    return state.wave >= 6 || tower.id % 2 === 1 ? 'a' : 'b';
  }
  if (tower.type === 'coil') {
    return isBossWave(state.wave + 1) || tower.id % 3 === 0 ? 'b' : 'a';
  }
  if (tower.type === 'mortar') {
    return state.wave >= 9 && tower.id % 2 === 0 ? 'b' : 'a';
  }
  return tower.id % 2 === 0 ? 'a' : 'b';
}

function tryUpgradeBestTower(state: GameState): { state: GameState; acted: boolean } {
  let bestCandidate: { towerId: number; branch: BranchId | null; score: number } | null = null;

  for (const t of state.towers) {
    if (t.level >= 2) continue;
    const branch = t.level === 1 ? selectUpgradeBranch(t, state) : null;
    const cost =
      t.level === 0
        ? sharedUpgradeCost(t.type, 0)
        : branch
          ? branchUpgradeCost(t.type, branch)
          : null;
    if (cost === null || state.gold < cost) continue;

    const score = TOWER_UPGRADE_WEIGHT[t.type] * 10 + (1 - t.level) * 5 - t.id * 0.01;
    if (!bestCandidate || score > bestCandidate.score) {
      bestCandidate = { towerId: t.id, branch, score };
    }
  }

  if (!bestCandidate) return { state, acted: false };
  const result = upgradeTower(state, bestCandidate.towerId, bestCandidate.branch);
  return { state: result.state, acted: result.ok };
}

function tryBuildTower(state: GameState, type: TowerType): { state: GameState; acted: boolean } {
  if (state.gold < purchaseCost(type)) return { state, acted: false };
  const cell = findBestPlacementCell(state, type);
  if (!cell) return { state, acted: false };
  const result = placeTower(state, cell.x, cell.y, type);
  return { state: result.state, acted: result.ok };
}

function runTacticalBuildAndUpgrade(
  commander: AutoCommander,
  initialState: GameState,
  maxActions: number,
): GameState {
  let state = initialState;

  for (let i = 0; i < maxActions; i += 1) {
    const counts = countTowersByType(state.towers);
    const missingAnyCore = DIVERSE_BUILD_ORDER.some(
      (type) => isTowerAllowedByState(state, type) && counts[type] === 0,
    );
    const canPlaceMore = state.towers.length < commander.config.maxTowers;

    const shouldPreferUpgrade =
      !canPlaceMore ||
      (!missingAnyCore &&
        state.towers.length >= 6 &&
        state.towers.some((t) => t.level < 2) &&
        (state.towers.length % 2 === 0 || state.gold >= 95));

    if (shouldPreferUpgrade) {
      const upgraded = tryUpgradeBestTower(state);
      if (upgraded.acted) {
        state = upgraded.state;
        continue;
      }
    }

    if (canPlaceMore) {
      const nextType = chooseNextTowerType(state);
      if (nextType) {
        const built = tryBuildTower(state, nextType);
        if (built.acted) {
          state = built.state;
          continue;
        }
      }
    }

    const fallbackUpgrade = tryUpgradeBestTower(state);
    if (fallbackUpgrade.acted) {
      state = fallbackUpgrade.state;
      continue;
    }

    break;
  }

  return state;
}

function manageClockworkSystems(state: GameState): GameState {
  if (state.phase !== 'wave') return state;
  let next = state;

  if (next.steamPressure >= 100 && next.overdriveRemaining <= 0 && next.enemies.length >= 3) {
    const overdriveRes = triggerOverdrive(next);
    if (overdriveRes.ok) {
      next = overdriveRes.state;
    }
  } else if (
    next.overdriveRemaining <= 0 &&
    next.mainspringCooldown <= 0 &&
    next.steamPressure < 100 &&
    next.enemies.length > 0
  ) {
    const windRes = windMainspring(next);
    if (windRes.ok) {
      next = windRes.state;
    }
  }

  return next;
}

function manageWaveProgression(commander: AutoCommander, state: GameState): GameState {
  if (state.phase === 'prep') {
    const isInitialPrep = state.wave === 0;
    const minAffordable = Math.min(
      ...DIVERSE_BUILD_ORDER.filter((t) => isTowerAllowedByState(state, t)).map((t) => purchaseCost(t)),
    );
    const readyToCall = isInitialPrep || state.prepTimer <= 12.5 || state.gold < minAffordable;
    if (readyToCall) {
      const waveRes = startNextWave(state);
      if (waveRes.ok) return waveRes.state;
    }
    return state;
  }

  if (state.phase === 'wave') {
    const offer = overlapOffer(state);
    const canAdvanceWave = commander.config.endless || state.wave < TOTAL_WAVES;
    if (offer.available && canAdvanceWave && unresolvedCount(state) <= 3 && state.lives >= 6) {
      const waveRes = startNextWave(state);
      if (waveRes.ok) return waveRes.state;
    }
  }

  return state;
}

/**
 * Advances the AI demo battle by `dt` seconds: runs tactical placements/upgrades,
 * clockwork overdrive/mainspring actions, wave calls, engine step, and seamless restart.
 */
export function stepAutoCommander(
  commander: AutoCommander,
  state: GameState,
  dt: number = FIXED_DT,
): AutoCommanderStepResult {
  const nextCommander: AutoCommander = { ...commander };

  if (state.phase === 'won' || state.phase === 'lost') {
    nextCommander.postGameTimer += dt;
    if (nextCommander.postGameTimer >= nextCommander.config.postGameDelaySec) {
      nextCommander.postGameTimer = 0;
      nextCommander.decisionTimer = 0;
      nextCommander.restartCount += 1;
      nextCommander.cycleIndex += 1;
      const fresh = createAttractState(nextCommander);
      const prepared = runTacticalBuildAndUpgrade(nextCommander, fresh, 6);
      const started = manageWaveProgression(nextCommander, prepared);
      return { commander: nextCommander, state: started };
    }
    return { commander: nextCommander, state };
  }

  let nextState = state;
  const isInitialSetup = nextState.wave === 0 && nextState.phase === 'prep';
  nextCommander.decisionTimer -= dt;

  if (isInitialSetup || nextCommander.decisionTimer <= 0) {
    nextCommander.decisionTimer = nextCommander.config.actionIntervalSec;
    nextState = runTacticalBuildAndUpgrade(nextCommander, nextState, isInitialSetup ? 6 : 1);
    nextState = manageClockworkSystems(nextState);
    nextState = manageWaveProgression(nextCommander, nextState);
  }

  nextState = step(nextState, dt);
  return { commander: nextCommander, state: nextState };
}
