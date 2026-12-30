import {
  BASE_MAX_ENERGY,
  BLOOD_DASH_INTERVAL,
  CURSED_ENERGY,
  DASH_COOLDOWN_MS,
  DASH_COST,
  DASH_DISTANCE,
  DASH_INVULN_MS,
  ENERGY_REGEN_PER_TICK,
  FLOOR_SPEEDUP_MS,
  FRUIT_ENERGY,
  GRID,
  HEAL_COST,
  HOURGLASS_BONUS_MS,
  HURT_SHRINK,
  INVULN_MS,
  MAX_FLOOR,
  MAX_FRUITS,
  MIN_LENGTH,
  MIN_MOVE_MS,
  BASE_MOVE_MS,
  IRONSNAKE_RELIC_CHOICE_COUNT,
  RELIC_CHOICE_COUNT,
  REROLL_COST,
  ENERGY_UPGRADE_COST,
  ENERGY_UPGRADE_AMOUNT,
  BOSS_BREAK_DURATION_MS,
  COIL_CRUSH_ENERGY,
  COIL_MAX_POCKET_TILES,
  COIL_MIN_LENGTH,
  COIL_MIN_SNAKE_BORDER,
  COMBO_MAX_BONUS_PCT,
  COMBO_STEP_PCT,
  COMBO_WINDOW_MS,
  ELITE_BONUS_COINS,
  ELITE_BONUS_ENERGY,
  GRAZE_ENERGY,
  GRAZE_SCORE,
  HEAVY_DASH_LENGTH,
  HEAVY_DASH_MAW4_LENGTH,
  LENGTH_SCORE_MAX_PCT,
  LENGTH_SCORE_STEP,
  LENGTH_SCORE_STEP_PCT,
  PACT_BLOOD_COINS,
  PACT_FEAST_GROWTH,
  PACT_FEAST_SCORE,
  PACT_GILDED_COST,
  PACT_GILDED_IRONSNAKE_ENERGY,
  SCORE_BOSS,
  SCORE_ESCAPE,
  SCORE_FLOOR,
  SCORE_FRUIT,
  SCORE_HP_BONUS,
  SCORE_KILL,
  SPIKE_ARMED,
  SPIKE_CYCLE,
  START_ENERGY,
  START_HP,
  START_LENGTH,
} from './config';
import { DEFAULT_BUILD_ID, buildById } from './builds';
import {
  CENTER,
  FLOOR,
  chebyshev,
  collectFloorCells,
  generateTerrain,
  index as tileIndex,
  isWall,
  samePos,
} from './level';
import { paths, type Path } from './eclipse';
import { FLOOR_MUTATOR_BY_ID, rollFloorMutator } from './mutators';
import { RELIC_BY_ID, rollRelicChoices } from './relics';
import type { ModKey } from './relics';
import { createRng } from './rng';
import { synergyTierFor } from './synergies';
import type {
  Boss,
  Dir,
  Enemy,
  EnemyType,
  FloorEventId,
  Fruit,
  FruitType,
  GameState,
  RelicId,
  Vec,
} from './types';

const DELTA: Record<Dir, Vec> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const OPPOSITE: Record<Dir, Dir> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

const ALL_DIRS: Dir[] = ['up', 'right', 'down', 'left'];

const BOSS_ANCHOR: Vec = { x: CENTER, y: CENTER - 6 };

/**
 * Total of one numeric lever across everything the run is carrying.
 *
 * Read once per site so a relic that only moves numbers needs no engine change
 * at all — which is what lets the pool actually grow. See `ModKey`.
 */
export function relicMod(state: GameState, key: ModKey): number {
  let total = 0;
  for (const id of state.relics) {
    const value = RELIC_BY_ID[id]?.mods?.[key];
    if (value) total += value;
  }
  return total;
}

export function hasRelic(state: GameState, id: RelicId): boolean {
  return state.relics.includes(id);
}

export function isBossFloor(floor: number): boolean {
  return floor % 5 === 0;
}

export function isSpikeArmed(state: GameState, offset: number): boolean {
  return (state.tick + offset) % SPIKE_CYCLE < SPIKE_ARMED;
}

export function bossCovers(boss: Boss, cell: Vec): boolean {
  return Math.abs(boss.pos.x - cell.x) <= 1 && Math.abs(boss.pos.y - cell.y) <= 1;
}

function key(pos: Vec): string {
  return `${pos.x},${pos.y}`;
}

function shuffledDirs(rng: () => number): Dir[] {
  const dirs = [...ALL_DIRS];
  for (let i = dirs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
  }
  return dirs;
}

function computeInterval(state: GameState): number {
  let ms = Math.max(MIN_MOVE_MS, BASE_MOVE_MS - (state.floor - 1) * FLOOR_SPEEDUP_MS);
  if (hasRelic(state, 'swift')) ms *= 0.88;
  if (hasRelic(state, 'torpor')) ms *= 1.12;
  ms *= 1 + relicMod(state, 'speedPct') / 100;
  return Math.max(MIN_MOVE_MS * 0.6, ms);
}

export function dashCostFor(state: GameState): number {
  return Math.max(20, DASH_COST - (synergyTierFor(state.relics, 'gale') >= 4 ? 10 : 0));
}

export function pulseCostFor(state: GameState): number {
  return Math.max(25, PULSE_COST - (synergyTierFor(state.relics, 'blood') >= 4 ? 10 : 0));
}

export function rerollCostFor(state: GameState): number {
  return synergyTierFor(state.relics, 'gilded') >= 4
    ? Math.max(1, Math.floor(REROLL_COST / 2))
    : REROLL_COST;
}

export function heavyDashThreshold(state: GameState): number {
  return synergyTierFor(state.relics, 'maw') >= 4 ? HEAVY_DASH_MAW4_LENGTH : HEAVY_DASH_LENGTH;
}

export function isHeavyDashReady(state: GameState): boolean {
  return state.snake.length >= heavyDashThreshold(state);
}

export function coinGainPct(state: GameState): number {
  return (
    relicMod(state, 'coinPct') +
    (synergyTierFor(state.relics, 'gilded') >= 4 ? 35 : 0) +
    (state.floorMutator === 'golden_tide' ? 30 : 0)
  );
}

export function lengthScoreBonusPct(state: GameState): number {
  const extra = Math.max(0, state.snake.length - START_LENGTH);
  const steps = Math.floor(extra / LENGTH_SCORE_STEP);
  const raw = Math.min(LENGTH_SCORE_MAX_PCT, steps * LENGTH_SCORE_STEP_PCT);
  return Math.round(raw * (synergyTierFor(state.relics, 'maw') >= 2 ? 1.5 : 1));
}

function scoreMultiplier(state: GameState): number {
  let mult = 1 + state.floor * 0.1;
  if (hasRelic(state, 'torpor')) mult *= 1.3;
  if (hasRelic(state, 'gluttony')) mult *= 1.25;
  mult *= 1 + relicMod(state, 'scorePct') / 100;
  // Length risk-reward & active eating combo
  mult *= 1 + lengthScoreBonusPct(state) / 100;
  if (state.combo > 1) {
    const comboBonus = Math.min(COMBO_MAX_BONUS_PCT, (state.combo - 1) * COMBO_STEP_PCT);
    mult *= 1 + comboBonus / 100;
  }
  // Blood synergy bonuses
  const bloodTier = synergyTierFor(state.relics, 'blood');
  if (bloodTier >= 2) mult *= 1.25;
  if (bloodTier >= 4 && (state.hp <= 2 || state.ironsnake)) mult *= 1.5;
  return Math.max(0.1, mult);
}

function addScore(state: GameState, base: number, scaled = true): void {
  state.score += Math.round(scaled ? base * scoreMultiplier(state) : base);
}

function addEffect(
  state: GameState,
  kind: 'ring' | 'burst' | 'slash' | 'coilSigil' | 'grazeSigil',
  pos: Vec,
  color: string,
  radius = 1,
  life = 420,
): void {
  state.effects.push({ kind, pos: { ...pos }, born: state.time, life, color, radius });
}

/** Cells nothing currently stands on — the spawn candidate pool. */
function freeCells(state: GameState): Vec[] {
  const taken = new Set<string>();
  for (const segment of state.snake) taken.add(key(segment));
  for (const fruit of state.fruits) taken.add(key(fruit.pos));
  for (const enemy of state.enemies) taken.add(key(enemy.pos));
  for (const spike of state.spikes) taken.add(key(spike.pos));
  if (state.exit) taken.add(key(state.exit));

  return collectFloorCells(state.tiles).filter((cell) => {
    if (taken.has(key(cell))) return false;
    if (state.boss && bossCovers(state.boss, cell)) return false;
    return true;
  });
}

function pickCell(state: GameState, cells: Vec[], minHeadDistance: number): Vec | null {
  const head = state.snake[0];
  const far = cells.filter((cell) => chebyshev(cell, head) >= minHeadDistance);
  const pool = far.length > 0 ? far : cells;
  if (pool.length === 0) return null;
  return pool[Math.floor(state.rng() * pool.length)];
}

function rollFruitType(state: GameState): FruitType {
  const golden =
    (0.1 + state.floor * 0.01) *
    (hasRelic(state, 'alchemy') ? 2 : 1) *
    (1 + (relicMod(state, 'goldenPct') + (state.floorMutator === 'golden_tide' ? 150 : 0)) / 100);
  const cursed = state.floor >= 3 ? 0.1 : 0;
  const roll = state.rng();
  if (roll < golden) return 'golden';
  if (roll < golden + cursed) return 'cursed';
  return 'normal';
}

function spawnFruit(state: GameState): boolean {
  const cell = pickCell(state, freeCells(state), 2);
  if (!cell) return false;
  state.fruits.push({ pos: cell, type: rollFruitType(state) });
  return true;
}

function refillFruits(state: GameState): void {
  let guard = MAX_FRUITS;
  while (state.fruits.length < MAX_FRUITS && guard-- > 0) {
    if (!spawnFruit(state)) break;
  }
}

function enemyPoolFor(floor: number): EnemyType[] {
  if (floor <= 1) return ['wisp'];
  if (floor <= 3) return ['wisp', 'wisp', 'stalker'];
  return ['wisp', 'stalker', 'stalker', 'spitter'];
}

function spawnEnemy(state: GameState, type: EnemyType): void {
  const cell = pickCell(state, freeCells(state), 5);
  if (!cell) return;
  state.enemies.push({
    id: state.nextId++,
    type,
    pos: cell,
    prev: { ...cell },
    offset: Math.floor(state.rng() * 12),
  });
}

function spawnSpikes(state: GameState, count: number): void {
  for (let i = 0; i < count; i++) {
    const cell = pickCell(state, freeCells(state), 4);
    if (!cell) return;
    state.spikes.push({ pos: cell, offset: Math.floor(state.rng() * SPIKE_CYCLE) });
  }
}

function bossHpFor(floor: number): number {
  return 4 + (Math.floor(floor / 5) - 1) * 2;
}

function buildStartingSnake(state: GameState, length: number): Vec[] {
  // Each floor faces right. Preserve the three legal first turns and the full opening dash.
  const runway = new Set<string>([
    key({x:CENTER, y:CENTER - 1}), key({x:CENTER, y:CENTER + 1}),
    ...Array.from({length:DASH_DISTANCE}, (_, i) => key({x:CENTER + i + 1, y:CENTER})),
  ]);
  const maxLength = Math.min(length, collectFloorCells(state.tiles).length - runway.size);
  const path: Vec[] = [{ x: CENTER, y: CENTER }];
  const visited = new Set<string>([key(path[0])]);

  const extend = (): boolean => {
    if (path.length >= maxLength) return true;

    const tail = path[path.length - 1];
    for (const dir of shuffledDirs(state.rng)) {
      const next = {
        x: tail.x + DELTA[dir].x,
        y: tail.y + DELTA[dir].y,
      };
      if (isWall(state.tiles, next.x, next.y)) continue;
      if (visited.has(key(next)) || runway.has(key(next))) continue;

      path.push(next);
      visited.add(key(next));
      if (extend()) return true;
      path.pop();
      visited.delete(key(next));
    }

    return false;
  };

  extend();
  return path;
}

export function buildFloor(state: GameState, floor: number): void {
  const hidden = state.eclipse?.seals === 2 && floor === 3;
  const boss = hidden || isBossFloor(floor);
  const terrain = generateTerrain(state.rng, floor, boss);
  const length = Math.max(START_LENGTH, state.snake.length || START_LENGTH);

  state.floor = floor;
  state.tiles = terrain.tiles;
  state.layout = hidden ? '蝕月之眼' : terrain.layout;
  state.floorMutator = rollFloorMutator(state.seed, floor, boss, Boolean(state.eclipse));

  state.snake = buildStartingSnake(state, length);
  state.prevSnake = state.snake.map((segment) => ({ ...segment }));
  state.dir = 'right';
  state.pendingDirs = [];
  state.growth = 0;

  state.fruits = [];
  state.enemies = [];
  state.projectiles = [];
  state.spikes = [];
  state.exit = null;
  state.eaten = 0;
  const baseQuota = boss ? 0 : state.eclipse ? floor + 2 : Math.min(4 + floor, 12);
  state.quota =
    !boss && state.floorMutator === 'overgrowth' ? Math.max(3, baseQuota - 1) : baseQuota;
  state.ghostUsed = false;
  state.effects = [];

  state.boss = boss
    ? {
        pos: { ...BOSS_ANCHOR },
        hp: hidden ? 3 : bossHpFor(floor),
        maxHp: hidden ? 3 : bossHpFor(floor),
        hitFlashUntil: 0,
      }
    : null;

  if (hidden) state.energy = state.maxEnergy;
  if (floor >= 3 && !hidden) spawnSpikes(state, Math.min(3 + floor, 12));
  if (!boss) {
    const pool = enemyPoolFor(floor);
    const count = Math.min(1 + floor, 7);
    for (let i = 0; i < count; i++) {
      spawnEnemy(state, pool[Math.floor(state.rng() * pool.length)]);
    }
    if (!state.eclipse && state.enemies.length > 0 && (floor >= 3 || state.floorMutator === 'blood_moon')) {
      state.enemies[0].elite = true;
      state.enemies[0].shield = 1;
    }
  }

  refillFruits(state);
  state.moveInterval = computeInterval(state);
}

export interface CreateRunOptions {
  eclipse?: Path;
  /** Locked challenge-pack id, or null for free / daily play. */
  challengeId?: string | null;
  /** Original seed string (for display and challenge matching). */
  seedInput?: string;
  /** Ironsnake hard mode (HP=1, 4-pick-1 relics). */
  ironsnake?: boolean;
  /** Daily-seed run (progress feeds daily streak / unlocks). */
  daily?: boolean;
  /** Starting build / character identity. */
  buildId?: string;
}

/** Relic offer count: Ironsnake is 4-pick-1; otherwise 3-pick-1. */
export function relicOfferCount(state: GameState): number {
  return state.ironsnake ? IRONSNAKE_RELIC_CHOICE_COUNT : RELIC_CHOICE_COUNT;
}

/** Spec: Ironsnake HP is fixed at 1 — clamp after any relic that would raise it. */
export function enforceIronsnakeHp(state: GameState): void {
  if (!state.ironsnake) return;
  state.maxHp = 1;
  state.hp = Math.min(1, Math.max(0, state.hp));
}

function applyStartingBuild(state: GameState, buildId: string): void {
  const build = buildById(buildId) ?? buildById(DEFAULT_BUILD_ID);
  if (!build) return;
  state.buildId = build.id;
  if (!state.ironsnake) {
    state.hp = build.startHp;
    state.maxHp = build.startHp;
  }
  state.energy = build.startEnergy;
  if (build.startMaxEnergy !== undefined) {
    state.maxEnergy = build.startMaxEnergy;
  }
  if (build.startCoins) state.coins = build.startCoins;
  for (const relicId of build.startingRelics) {
    if (relicId !== 'bag' && relicId !== 'mend') state.relics.push(relicId);
    applyRelic(state, relicId);
  }
  enforceIronsnakeHp(state);
  state.moveInterval = computeInterval(state);
}

export function createRun(seed: number, options: CreateRunOptions = {}): GameState {
  const ironsnake = Boolean(options.ironsnake);
  const startHp = ironsnake ? 1 : START_HP;
  const state: GameState = {
    seed,
    seedInput: options.seedInput ?? '',
    rng: createRng(seed),
    phase: 'playing',
    endless: false,
    challengeId: options.challengeId ?? null,
    ironsnake,
    daily: Boolean(options.daily),
    buildId: options.buildId ?? DEFAULT_BUILD_ID,
    bossesDefeated: [],
    floor: 1,
    layout: 'open',
    tiles: new Uint8Array(GRID * GRID),
    spikes: [],
    snake: [],
    prevSnake: [],
    dir: 'right',
    pendingDirs: [],
    growth: 0,
    fruits: [],
    eaten: 0,
    quota: 0,
    enemies: [],
    projectiles: [],
    boss: null,
    exit: null,
    hp: startHp,
    maxHp: startHp,
    energy: START_ENERGY,
    maxEnergy: BASE_MAX_ENERGY,
    coins: 0,
    score: 0,
    kills: 0,
    relics: [],
    relicChoices: [],
    pendingPicks: 0,
    moveInterval: BASE_MOVE_MS,
    time: 0,
    tick: 0,
    invulnUntil: 0,
    dashReadyAt: 0,
    dashUntil: 0,
    pulseReadyAt: 0,
    ghostUsed: false,
    echoCount: 0,
    dashCount: 0,
    combo: 0,
    comboUntil: 0,
    maxCombo: 0,
    wallBreaks: 0,
    floorMutator: null,
    grazes: 0,
    coilCrushes: 0,
    elitesSlain: 0,
    floorEvent: null,
    floorEventResolved: false,
    effects: [],
    events: [],
    nextId: 1,
  };

  if (options.eclipse && !state.ironsnake && !state.daily && !state.challengeId) {
    state.eclipse = { path:options.eclipse, seals:0, altar:false };
    for (const relic of paths[options.eclipse].relics) {
      state.relics.push(relic);
      applyRelic(state,relic);
    }
    state.maxHp = state.hp = 4;
  }
  buildFloor(state, 1);
  if (!state.eclipse) applyStartingBuild(state, options.buildId ?? DEFAULT_BUILD_ID);
  return state;
}

export function queueDir(state: GameState, dir: Dir): void {
  if (state.phase !== 'playing') return;
  const last = state.pendingDirs.length > 0 ? state.pendingDirs[state.pendingDirs.length - 1] : state.dir;
  if (dir === last || dir === OPPOSITE[last]) return;
  if (state.pendingDirs.length >= 2) return;
  state.pendingDirs.push(dir);
}

/** Where a step lands, honouring 環界符 wrap-around; null when the move is blocked. */
function resolveTarget(state: GameState, from: Vec, dir: Dir): Vec | null {
  const delta = DELTA[dir];
  const raw = { x: from.x + delta.x, y: from.y + delta.y };
  const onBorder = raw.x <= 0 || raw.y <= 0 || raw.x >= GRID - 1 || raw.y >= GRID - 1;

  if (onBorder && hasRelic(state, 'warp')) {
    const wrapped = {
      x: raw.x <= 0 ? GRID - 2 : raw.x >= GRID - 1 ? 1 : raw.x,
      y: raw.y <= 0 ? GRID - 2 : raw.y >= GRID - 1 ? 1 : raw.y,
    };
    return isWall(state.tiles, wrapped.x, wrapped.y) ? null : wrapped;
  }

  return isWall(state.tiles, raw.x, raw.y) ? null : raw;
}

function bounce(state: GameState): void {
  const head = state.snake[0];
  const options = ALL_DIRS.filter((dir) => dir !== state.dir && dir !== OPPOSITE[state.dir]);
  options.push(OPPOSITE[state.dir]);
  for (const dir of options) {
    if (resolveTarget(state, head, dir)) {
      state.dir = dir;
      state.pendingDirs = [];
      return;
    }
  }
}

function truncate(state: GameState, amount: number): void {
  for (let i = 0; i < amount && state.snake.length > MIN_LENGTH; i++) {
    state.snake.pop();
  }
}

function hurt(state: GameState, tip = '遭敵人碰撞。脈衝可以清除身旁的敵人。'): void {
  if (state.phase !== 'playing') return;
  if (state.time < state.invulnUntil) return;

  state.hp -= 1;
  state.combo = 0;
  state.comboUntil = 0;
  if (!hasRelic(state, 'shed')) truncate(state, HURT_SHRINK);
  state.invulnUntil =
    state.time +
    INVULN_MS +
    (hasRelic(state, 'hourglass') ? HOURGLASS_BONUS_MS : 0) +
    relicMod(state, 'invulnMs');
  addEffect(state, 'ring', state.snake[0], '#f87171', 2, 500);
  state.events.push({ type: 'hurt' });

  if (state.hp <= 0) {
    state.hp = 0;
    state.deathTip = tip;
    state.phase = 'dead';
    state.events.push({ type: 'die' });
  }
}

function payBloodPrice(state: GameState): void {
  if (state.phase !== 'playing') return;

  state.hp -= 1;
  if (state.hp <= 0) state.deathTip = '血祭耗盡生命。每四次衝刺會扣除一點生命。';
  addEffect(state, 'ring', state.snake[0], '#dc2626', 1.6, 360);
  state.events.push({ type: 'hurt' });

  if (state.hp <= 0) {
    state.hp = 0;
    state.phase = 'dead';
    state.events.push({ type: 'die' });
  }
}

function removeEnemy(state: GameState, index: number, reward: boolean, bountyMult = 1): void {
  const [enemy] = state.enemies.splice(index, 1);
  const elite = Boolean(enemy.elite);
  addEffect(state, 'burst', enemy.pos, elite ? '#c084fc' : '#fbbf24', elite ? 1.8 : 1, elite ? 460 : 340);
  if (!reward) return;
  const mutatorMult = state.floorMutator === 'blood_moon' ? 2 : 1;
  const totalMult = bountyMult * mutatorMult;
  state.kills += 1;
  const baseCoins = 1 + Math.round(coinGainPct(state) / 100);
  state.coins += baseCoins * totalMult + (elite ? ELITE_BONUS_COINS : 0);
  addScore(state, SCORE_KILL * (elite ? 3 : 1) * totalMult);
  if (elite) {
    state.elitesSlain += 1;
    state.energy = Math.min(state.maxEnergy, state.energy + ELITE_BONUS_ENERGY);
    state.events.push({ type: 'kill', text: `👑 擊殺菁英！+${ELITE_BONUS_COINS} 金幣 · +${ELITE_BONUS_ENERGY} 能量` });
  } else {
    state.events.push({ type: 'kill' });
  }
}

function strikeEnemy(state: GameState, index: number, pierceShield = false, bountyMult = 1): 'broken' | 'killed' {
  const enemy = state.enemies[index];
  if (enemy && enemy.shield && enemy.shield > 0 && !pierceShield) {
    enemy.shield = 0;
    enemy.hitFlashUntil = state.time + 360;
    addEffect(state, 'ring', enemy.pos, '#facc15', 2, 420);
    addEffect(state, 'burst', enemy.pos, '#38bdf8', 1.4, 340);
    state.events.push({ type: 'eliteBreak', text: '🛡️ 菁英破甲！再補一擊！' });
    return 'broken';
  }
  removeEnemy(state, index, true, bountyMult);
  return 'killed';
}

/**
 * Signature snake tactic: encircling enemies in a small closed pocket bounded by walls
 * and at least `COIL_MIN_SNAKE_BORDER` snake segments crushes them all for 2x bounty.
 */
export function checkCoilCrush(state: GameState): number {
  if (state.phase !== 'playing' || state.eclipse) return 0;
  if (state.snake.length < COIL_MIN_LENGTH || state.enemies.length === 0) return 0;

  const snakeMask = new Uint8Array(GRID * GRID);
  for (const seg of state.snake) {
    snakeMask[tileIndex(seg.x, seg.y)] = 1;
  }

  const scanned = new Uint8Array(GRID * GRID);
  const crushIds = new Set<number>();
  const pocketCells = new Set<number>();

  for (const enemy of state.enemies) {
    const startId = tileIndex(enemy.pos.x, enemy.pos.y);
    if (scanned[startId] || snakeMask[startId]) continue;

    const queue: number[] = [startId];
    const localPocket: number[] = [startId];
    const touchedSnake = new Set<number>();
    scanned[startId] = 1;
    let escaped = false;

    for (let headIdx = 0; headIdx < queue.length; headIdx++) {
      const id = queue[headIdx];
      const cx = id % GRID;
      const cy = Math.floor(id / GRID);
      for (const dir of ALL_DIRS) {
        const nx = cx + DELTA[dir].x;
        const ny = cy + DELTA[dir].y;
        if (isWall(state.tiles, nx, ny)) continue;
        const nid = tileIndex(nx, ny);
        if (snakeMask[nid]) {
          touchedSnake.add(nid);
          continue;
        }
        if (scanned[nid]) continue;
        scanned[nid] = 1;
        localPocket.push(nid);
        queue.push(nid);
        if (localPocket.length > COIL_MAX_POCKET_TILES) {
          escaped = true;
          break;
        }
      }
      if (escaped) break;
    }

    if (!escaped && touchedSnake.size >= COIL_MIN_SNAKE_BORDER) {
      const localSet = new Set(localPocket);
      for (const cellId of localPocket) pocketCells.add(cellId);
      for (const foe of state.enemies) {
        if (localSet.has(tileIndex(foe.pos.x, foe.pos.y))) {
          crushIds.add(foe.id);
        }
      }
    }
  }

  if (crushIds.size === 0) return 0;

  let crushed = 0;
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const foe = state.enemies[i];
    if (!crushIds.has(foe.id)) continue;
    addEffect(state, 'coilSigil', foe.pos, '#34d399', 2.8, 660);
    addEffect(state, 'ring', foe.pos, '#fde047', 2.4, 520);
    removeEnemy(state, i, true, 2);
    state.energy = Math.min(state.maxEnergy, state.energy + COIL_CRUSH_ENERGY);
    crushed += 1;
  }

  if (state.snake[0]) {
    addEffect(state, 'coilSigil', state.snake[0], '#facc15', 1.9, 520);
  }

  // Also purge any projectiles trapped inside the crushed coil
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    if (pocketCells.has(tileIndex(p.pos.x, p.pos.y))) {
      state.projectiles.splice(i, 1);
    }
  }

  state.coilCrushes += crushed;
  state.events.push({
    type: 'coilCrush',
    text:
      crushed > 1
        ? `🐍 蛇陣絞殺！×${crushed}（雙倍賞金 · +${crushed * COIL_CRUSH_ENERGY} 能量）`
        : `🐍 蛇陣絞殺！（雙倍賞金 · +${COIL_CRUSH_ENERGY} 能量）`,
  });
  return crushed;
}

/** Reward close-call dodging when an enemy projectile passes adjacent to the snake head. */
function checkGraze(state: GameState): void {
  if (state.phase !== 'playing' || state.projectiles.length === 0) return;
  const head = state.snake[0];
  if (!head) return;
  for (const p of state.projectiles) {
    if (p.grazed) continue;
    if (chebyshev(p.pos, head) === 1 && !samePos(p.pos, head)) {
      p.grazed = true;
      state.grazes += 1;
      state.energy = Math.min(state.maxEnergy, state.energy + GRAZE_ENERGY);
      addScore(state, GRAZE_SCORE);
      addEffect(state, 'grazeSigil', head, '#fde047', 1.65, 380);
      addEffect(state, 'ring', head, '#34d399', 1.35, 280);
      state.events.push({ type: 'graze', text: `⚡ 擦彈 +${GRAZE_ENERGY} 能量` });
    }
  }
}

function shockwave(state: GameState): void {
  const head = state.snake[0];
  addEffect(state, 'ring', head, '#a78bfa', 3.5, 600);
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    if (chebyshev(state.enemies[i].pos, head) <= 3) strikeEnemy(state, i, false);
  }
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    if (chebyshev(state.projectiles[i].pos, head) <= 3) state.projectiles.splice(i, 1);
  }
}

function eatFruit(state: GameState, fruit: Fruit): void {
  const ascetic = hasRelic(state, 'ascetic');
  const goldenBonus =
    fruit.type === 'golden' && synergyTierFor(state.relics, 'gilded') >= 2 ? 12 : 0;
  const energyGain =
    ((fruit.type === 'cursed' ? CURSED_ENERGY : FRUIT_ENERGY) + goldenBonus) * (ascetic ? 2 : 1);

  if (fruit.type === 'cursed') {
    truncate(state, 2);
    addScore(state, 5, false);
    state.events.push({ type: 'cursed' });
  } else {
    const windowMs = COMBO_WINDOW_MS * (synergyTierFor(state.relics, 'maw') >= 2 ? 1.25 : 1);
    state.combo = state.time < state.comboUntil ? state.combo + 1 : 1;
    state.comboUntil = state.time + windowMs;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    if (state.combo >= 3 && state.combo % 3 === 0) {
      state.events.push({ type: 'combo', text: `連段 ×${state.combo}！` });
    }

    if (!ascetic) {
      const mutatorGrowth = state.floorMutator === 'overgrowth' ? 1 : 0;
      state.growth += Math.max(
        0,
        1 + mutatorGrowth + (hasRelic(state, 'gluttony') ? 1 : 0) + relicMod(state, 'growth'),
      );
    }
    if (fruit.type === 'golden') {
      state.coins += 3 + Math.round((3 * coinGainPct(state)) / 100);
      addScore(state, SCORE_FRUIT * 2);
      state.events.push({ type: 'golden' });
    } else {
      addScore(state, SCORE_FRUIT);
      state.events.push({ type: 'eat' });
    }
  }

  state.energy = Math.min(
    state.maxEnergy,
    state.energy + energyGain * (1 + relicMod(state, 'energyGainPct') / 100),
  );
  state.eaten += 1;
  state.echoCount += 1;
  addEffect(state, 'burst', fruit.pos, fruit.type === 'golden' ? '#fcd34d' : '#4ade80', 1, 320);

  if (hasRelic(state, 'echo') && state.echoCount % 5 === 0) shockwave(state);
}

function consumeFruits(state: GameState): void {
  const head = state.snake[0];
  const magnet = hasRelic(state, 'magnet') ? 2 : 0;
  for (let i = state.fruits.length - 1; i >= 0; i--) {
    const fruit = state.fruits[i];
    if (samePos(fruit.pos, head) || chebyshev(fruit.pos, head) <= magnet) {
      state.fruits.splice(i, 1);
      eatFruit(state, fruit);
    }
  }
  refillFruits(state);
}

function advance(state: GameState, cell: Vec): void {
  state.prevSnake = state.snake.map((segment) => ({ ...segment }));
  state.snake.unshift(cell);
  if (state.growth > 0) state.growth -= 1;
  else state.snake.pop();
}

function openExit(state: GameState): void {
  const cell = pickCell(state, freeCells(state), 6);
  if (!cell) return;
  state.exit = cell;
  addEffect(state, 'ring', cell, '#38bdf8', 3, 700);
}

function maybeOpenExit(state: GameState): void {
  if (state.exit || state.boss) return;
  if (state.eaten < state.quota) return;
  openExit(state);
}

function enterExit(state: GameState): void {
  addScore(state, SCORE_FLOOR * state.floor, false);
  if (synergyTierFor(state.relics, 'gilded') >= 2) {
    state.coins += 2;
  }
  state.exit = null;
  state.events.push({ type: 'exit' });

  if (!state.endless && state.floor >= (state.eclipse ? 3 : MAX_FLOOR)) {
    addScore(state, SCORE_ESCAPE + state.hp * SCORE_HP_BONUS, false);
    state.phase = 'won';
    state.events.push({ type: 'win' });
    return;
  }

  if (state.eclipse) state.eclipse.altar = true;
  if (!state.eclipse && !isBossFloor(state.floor) && state.floor % 2 === 0) {
    state.floorEvent = ['blood_pact', 'feast_pact', 'gilded_pact'];
    state.floorEventResolved = false;
  } else {
    state.floorEvent = null;
    state.floorEventResolved = true;
  }
  state.pendingPicks += 1;
  state.relicChoices = rollRelicChoices(state.rng, state.relics, relicOfferCount(state), {
    ironsnake: state.ironsnake,
  });
  state.phase = 'relic';
}

function moveSnake(state: GameState): void {
  const head = state.snake[0];
  const target = resolveTarget(state, head, state.dir);

  if (!target) {
    hurt(state,'撞上牆面。提前一格轉向，第二次按鍵也會排入轉向佇列。');
    bounce(state);
    return;
  }

  const invulnerable = state.time < state.invulnUntil;

  if (state.boss && bossCovers(state.boss, target)) {
    hurt(state,'撞上首領。先靠近放脈衝破盾，再用衝刺撞擊核心。');
    bounce(state);
    return;
  }

  if (!invulnerable) {
    const bodyLimit = state.growth > 0 ? state.snake.length : state.snake.length - 1;
    const selfHit = state.snake.slice(0, bodyLimit).some((segment) => samePos(segment, target));
    if (selfHit) {
      if (hasRelic(state, 'ghost') && !state.ghostUsed) {
        state.ghostUsed = true;
        addEffect(state, 'ring', target, '#c4b5fd', 1.5, 420);
      } else {
        hurt(state,'撞到蛇身。轉彎時留一格空位給尾巴移動。');
        bounce(state);
        return;
      }
    }
  }

  const enemyIndex = state.enemies.findIndex((enemy) => samePos(enemy.pos, target));
  if (enemyIndex >= 0) {
    if (invulnerable || hasRelic(state, 'fang')) {
      const outcome = strikeEnemy(state, enemyIndex, false);
      if (outcome === 'broken') {
        state.invulnUntil = Math.max(state.invulnUntil, state.time + 350);
        bounce(state);
        return;
      }
    } else {
      hurt(state);
      bounce(state);
      return;
    }
  }

  advance(state, target);
  consumeFruits(state);
  checkCoilCrush(state);
  checkGraze(state);

  if (state.exit && samePos(state.snake[0], state.exit)) enterExit(state);
}

function stepEnemy(state: GameState, enemy: Enemy): void {
  const head = state.snake[0];
  const blocked = (cell: Vec): boolean => {
    if (isWall(state.tiles, cell.x, cell.y)) return true;
    if (state.boss && bossCovers(state.boss, cell)) return true;
    return state.enemies.some((other) => other.id !== enemy.id && samePos(other.pos, cell));
  };

  if (enemy.type === 'wisp') {
    if ((state.tick + enemy.offset) % 3 !== 0) return;
    const options = ALL_DIRS.map((dir) => ({
      x: enemy.pos.x + DELTA[dir].x,
      y: enemy.pos.y + DELTA[dir].y,
    })).filter((cell) => !blocked(cell));
    if (options.length === 0) return;
    enemy.pos = options[Math.floor(state.rng() * options.length)];
    return;
  }

  if (enemy.type === 'stalker') {
    if ((state.tick + enemy.offset) % 2 !== 0) return;
    const dx = head.x - enemy.pos.x;
    const dy = head.y - enemy.pos.y;
    const primary: Vec =
      Math.abs(dx) >= Math.abs(dy)
        ? { x: enemy.pos.x + Math.sign(dx), y: enemy.pos.y }
        : { x: enemy.pos.x, y: enemy.pos.y + Math.sign(dy) };
    const secondary: Vec =
      Math.abs(dx) >= Math.abs(dy)
        ? { x: enemy.pos.x, y: enemy.pos.y + Math.sign(dy) }
        : { x: enemy.pos.x + Math.sign(dx), y: enemy.pos.y };
    if (!samePos(primary, enemy.pos) && !blocked(primary)) enemy.pos = primary;
    else if (!samePos(secondary, enemy.pos) && !blocked(secondary)) enemy.pos = secondary;
    return;
  }

  // spitter: rooted, only fires when the head shares its row or column
  if ((state.tick + enemy.offset) % 12 !== 0) return;
  const dx = head.x - enemy.pos.x;
  const dy = head.y - enemy.pos.y;
  if (dx !== 0 && dy !== 0) return;
  const dir: Dir = dx !== 0 ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'down' : 'up';
  const muzzle = { x: enemy.pos.x + DELTA[dir].x, y: enemy.pos.y + DELTA[dir].y };
  if (isWall(state.tiles, muzzle.x, muzzle.y)) return;
  state.projectiles.push({ id: state.nextId++, pos: muzzle, prev: { ...enemy.pos }, dir });
}

function resolveEnemyContacts(state: GameState): void {
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const enemy = state.enemies[i];
    const onSnake = state.snake.some((segment) => samePos(segment, enemy.pos));
    if (!onSnake) continue;

    const onHead = samePos(state.snake[0], enemy.pos);
    if (state.time < state.invulnUntil || hasRelic(state, 'fang')) {
      strikeEnemy(state, i, false);
      continue;
    }
    if (hasRelic(state, 'thorn') && !onHead) {
      strikeEnemy(state, i, false);
      continue;
    }
    hurt(state);
  }
}

function updateEnemies(state: GameState): void {
  for (const enemy of state.enemies) {
    enemy.prev = { ...enemy.pos };
    stepEnemy(state, enemy);
  }
  resolveEnemyContacts(state);
}

function updateProjectiles(state: GameState): void {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const projectile = state.projectiles[i];
    projectile.prev = { ...projectile.pos };
    projectile.pos = {
      x: projectile.pos.x + DELTA[projectile.dir].x,
      y: projectile.pos.y + DELTA[projectile.dir].y,
    };

    if (isWall(state.tiles, projectile.pos.x, projectile.pos.y)) {
      state.projectiles.splice(i, 1);
      continue;
    }
    if (state.snake.some((segment) => samePos(segment, projectile.pos))) {
      state.projectiles.splice(i, 1);
      if (state.time >= state.invulnUntil) hurt(state,'遭投射物擊中。用脈衝清除附近的投射物。');
    }
  }
  checkGraze(state);
}

function teleportBoss(state: GameState): void {
  const boss = state.boss;
  if (!boss) return;
  const head = state.snake[0];
  const candidates: Vec[] = [];
  for (let y = 2; y < GRID - 2; y++) {
    for (let x = 2; x < GRID - 2; x++) {
      const anchor = { x, y };
      if (chebyshev(anchor, head) < 5) continue;
      let clear = true;
      for (let oy = -1; oy <= 1 && clear; oy++) {
        for (let ox = -1; ox <= 1 && clear; ox++) {
          const cell = { x: x + ox, y: y + oy };
          if (isWall(state.tiles, cell.x, cell.y)) clear = false;
          else if (state.snake.some((segment) => samePos(segment, cell))) clear = false;
        }
      }
      if (clear) candidates.push(anchor);
    }
  }
  if (candidates.length === 0) return;
  boss.pos = candidates[Math.floor(state.rng() * candidates.length)];
  addEffect(state, 'ring', boss.pos, '#f472b6', 3, 500);
}

function damageBoss(state: GameState, amount = 1): void {
  const boss = state.boss;
  if (!boss || state.time < boss.hitFlashUntil) return;

  boss.hp -= amount;
  boss.breakUntil = 0;
  boss.hitFlashUntil = state.time + 500;
  addEffect(state, 'burst', boss.pos, amount > 1 ? '#facc15' : '#f472b6', amount > 1 ? 3.2 : 2.5, 480);
  state.events.push({
    type: 'bossHit',
    text: amount > 1 ? `重鱗撞擊！造成 ${amount} 點傷害！` : undefined,
  });

  if (boss.hp <= 0) {
    state.boss = null;
    state.coins += 10;
    state.kills += 1;
    if (!state.bossesDefeated.includes(state.floor)) {
      state.bossesDefeated.push(state.floor);
    }
    addScore(state, SCORE_BOSS * state.floor, false);
    state.pendingPicks += 1;
    state.projectiles = [];
    openExit(state);
    state.events.push({ type: 'bossDown' });
    return;
  }

  const eclipsed = state.eclipse?.seals === 2;
  if (!eclipsed && !boss.phase2 && boss.hp <= Math.ceil(boss.maxHp / 2)) {
    boss.phase2 = true;
    addEffect(state, 'ring', boss.pos, '#fb7185', 4.5, 650);
    state.events.push({
      type: 'bossPhase',
      text: '首領進入狂暴階段！彈幕加速！',
    });
  }

  teleportBoss(state);
}

function updateBoss(state: GameState): void {
  const boss = state.boss;
  if (!boss) return;
  const eclipsed = state.eclipse?.seals === 2;
  const spawnRate = boss.phase2 ? 15 : 20;
  const maxAdds = boss.phase2 ? 5 : 4;
  if (!eclipsed && state.tick % spawnRate === 0 && state.enemies.length < maxAdds) {
    spawnEnemy(state, boss.phase2 && state.rng() < 0.45 ? 'wisp' : 'stalker');
  }
  if (!eclipsed && state.tick % 20 === 0 && state.spikes.length < 20) spawnSpikes(state, 1);

  // When shielded, boss periodically releases toxic projectiles
  const isVulnerable = boss.breakUntil !== undefined && state.time < boss.breakUntil;
  const fireRate = eclipsed ? 8 : boss.phase2 ? 8 : 12;
  if (!isVulnerable && state.tick % fireRate === 0) {
    const dirs: Dir[] = eclipsed && boss.hp > 1
      ? state.tick % 16 === 0 ? ['up','down'] : ['left','right']
      : ['up', 'down', 'left', 'right'];
    for (const dir of dirs) {
      const muzzle = { x: boss.pos.x + DELTA[dir].x * 2, y: boss.pos.y + DELTA[dir].y * 2 };
      if (!isWall(state.tiles, muzzle.x, muzzle.y)) {
        state.projectiles.push({ id: state.nextId++, pos: muzzle, prev: { ...boss.pos }, dir });
      }
    }
  }
}

function checkSpikes(state: GameState): void {
  const head = state.snake[0];
  const spike = state.spikes.find((entry) => samePos(entry.pos, head));
  if (spike && isSpikeArmed(state, spike.offset)) hurt(state,'踏到地刺。等尖刺縮回後再穿越。');
}

function pruneEffects(state: GameState): void {
  state.effects = state.effects.filter((effect) => state.time - effect.born < effect.life);
}

export function tick(state: GameState): void {
  if (state.phase !== 'playing') return;

  state.tick += 1;
  state.time += state.moveInterval;
  const lunarRegen = state.eclipse && state.boss ? 3 : 0;
  const regenMult = state.floorMutator === 'volatile_veins' ? 3 : 1;
  state.energy = Math.min(state.maxEnergy, state.energy + ENERGY_REGEN_PER_TICK * regenMult + lunarRegen);
  if (state.combo > 0 && state.time >= state.comboUntil) {
    state.combo = 0;
  }
  pruneEffects(state);

  const queued = state.pendingDirs.shift();
  if (queued && queued !== OPPOSITE[state.dir]) state.dir = queued;

  moveSnake(state);
  if (state.phase !== 'playing') return;

  updateEnemies(state);
  if (state.phase !== 'playing') return;

  updateProjectiles(state);
  updateBoss(state);
  checkSpikes(state);
  maybeOpenExit(state);
}

export function dash(state: GameState): void {
  if (state.phase !== 'playing') return;
  if (state.time < state.dashReadyAt) return;

  const galeTier = synergyTierFor(state.relics, 'gale');
  const mawTier = synergyTierFor(state.relics, 'maw');
  const cost = dashCostFor(state);
  const blood = hasRelic(state, 'blood');
  if (blood) {
    state.dashCount += 1;
    if (state.dashCount % BLOOD_DASH_INTERVAL === 0) payBloodPrice(state);
    if (state.phase !== 'playing') return;
  } else {
    if (state.energy < cost) return;
    state.energy -= cost;
  }

  const cooldown =
    DASH_COOLDOWN_MS *
    (galeTier >= 2 ? 0.75 : 1) *
    (state.floorMutator === 'volatile_veins' ? 0.8 : 1);
  state.dashReadyAt = state.time + cooldown;
  state.dashUntil = state.time + DASH_INVULN_MS;
  state.invulnUntil = Math.max(state.invulnUntil, state.dashUntil);
  state.events.push({ type: 'dash' });

  const heavy = isHeavyDashReady(state);
  const distance =
    DASH_DISTANCE +
    (hasRelic(state, 'core') ? 1 : 0) +
    (galeTier >= 2 ? 1 : 0) +
    relicMod(state, 'dashDistance');
  for (let step = 0; step < distance; step++) {
    const head = state.snake[0];
    let target = resolveTarget(state, head, state.dir);
    if (!target) {
      // Maw 4-set: heavy dash shatters interior walls into floor tiles!
      if (heavy && mawTier >= 4 && state.eclipse?.seals !== 2) {
        const raw = { x: head.x + DELTA[state.dir].x, y: head.y + DELTA[state.dir].y };
        const interior = raw.x > 0 && raw.y > 0 && raw.x < GRID - 1 && raw.y < GRID - 1;
        if (interior && isWall(state.tiles, raw.x, raw.y)) {
          state.tiles[raw.y * GRID + raw.x] = FLOOR;
          state.wallBreaks += 1;
          addEffect(state, 'burst', raw, '#34d399', 2, 420);
          state.events.push({ type: 'wallBreak', text: '重鱗破壁！' });
          target = raw;
        }
      }
      if (!target) break;
    }

    if (state.boss && bossCovers(state.boss, target)) {
      const isVulnerable = state.boss.breakUntil !== undefined && state.time < state.boss.breakUntil;
      if (isVulnerable) {
        const eclipsed = state.eclipse?.seals === 2;
        damageBoss(state, heavy && !eclipsed ? 2 : 1);
      } else {
        addEffect(state, 'ring', state.boss.pos, '#38bdf8', 2.5, 300);
        state.events.push({
          type: 'bossDeflect',
          text: '首領護盾防禦！請先以猛毒脈衝 (E) 擊碎投射物並破防！',
        });
      }
      break;
    }

    const enemyIndex = state.enemies.findIndex((enemy) => samePos(enemy.pos, target));
    if (enemyIndex >= 0) {
      const outcome = strikeEnemy(state, enemyIndex, heavy);
      if (outcome === 'killed' && galeTier >= 4) {
        state.energy = Math.min(state.maxEnergy, state.energy + 15);
      }
    }

    addEffect(state, 'slash', target, heavy ? '#facc15' : '#67e8f9', heavy ? 1.3 : 1, 260);
    advance(state, target);
    consumeFruits(state);

    if (state.exit && samePos(state.snake[0], state.exit)) {
      enterExit(state);
      return;
    }
  }
  checkCoilCrush(state);
  checkGraze(state);
}

export const PULSE_COST = 40;
export const PULSE_COOLDOWN_MS = 2500;
export const PULSE_RADIUS = 3;

export function venomPulse(state: GameState): boolean {
  if (state.phase !== 'playing') return false;
  if (state.time < state.pulseReadyAt) return false;
  const cost = pulseCostFor(state);
  if (state.energy < cost) return false;

  const bloodTier = synergyTierFor(state.relics, 'blood');
  state.energy -= cost;
  state.pulseReadyAt = state.time + PULSE_COOLDOWN_MS * (bloodTier >= 2 ? 0.75 : 1);

  const head = state.snake[0];
  if (!head) return false;

  addEffect(state, 'ring', head, '#10b981', PULSE_RADIUS, 380);
  addEffect(state, 'burst', head, '#06b6d4', PULSE_RADIUS, 300);

  const prevProj = state.projectiles.length;
  state.projectiles = state.projectiles.filter((p) => chebyshev(p.pos, head) > PULSE_RADIUS + 1);
  const clearedProj = prevProj - state.projectiles.length;

  let killed = 0;
  let broken = 0;
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const enemy = state.enemies[i];
    if (chebyshev(enemy.pos, head) <= PULSE_RADIUS) {
      const outcome = strikeEnemy(state, i, false);
      if (outcome === 'killed') killed += 1;
      else broken += 1;
    }
  }

  // Tactical Break Loop: venomPulse shatters Boss projectiles and breaks Boss defense,
  // opening a vulnerability window, instead of dealing direct HP damage.
  let bossBroken = false;
  if (state.boss && chebyshev(state.boss.pos, head) <= PULSE_RADIUS + 2) {
    bossBroken = true;
    state.boss.breakUntil = state.time + BOSS_BREAK_DURATION_MS;
    if (bloodTier >= 4) shockwave(state);
    addEffect(state, 'ring', state.boss.pos, '#facc15', 3, 500);
    addEffect(state, 'burst', state.boss.pos, '#38bdf8', 2.5, 400);
    state.events.push({
      type: 'bossVulnerable',
      text: '首領防禦瓦解！虛弱破防狀態，立即使用衝刺 (Space) 打擊！',
    });
  }

  state.events.push({
    type: 'pulse',
    text:
      bossBroken
        ? `猛毒脈衝！淨化破除 ${clearedProj} 毒液 · 首領破防虛弱！`
        : killed > 0 || broken > 0 || clearedProj > 0
          ? `猛毒脈衝！淨化 ${killed} 敵${broken > 0 ? ` · 破甲 ${broken} 菁英` : ''} · 破除 ${clearedProj} 毒液`
          : '猛毒脈衝！',
  });
  return true;
}

function applyRelic(state: GameState, id: RelicId): void {
  // Data-only relics land their one-shot levers here. `maxHp` and `energyMax`
  // cannot be summed on read like speed or score, because the pools they raise
  // are stateful — the value has to move when the relic is taken.
  const mods = RELIC_BY_ID[id]?.mods;
  if (mods?.maxHp) {
    state.maxHp = Math.max(1, state.maxHp + mods.maxHp);
    state.hp = Math.min(state.maxHp, Math.max(1, state.hp + Math.max(0, mods.maxHp)));
  }
  if (mods?.energyMax) {
    state.maxEnergy += mods.energyMax;
    state.energy = Math.min(state.maxEnergy, state.energy + mods.energyMax);
  }

  switch (id) {
    case 'heart':
      state.maxHp += 1;
      state.hp = state.maxHp;
      break;
    case 'core':
      state.maxEnergy += 40;
      state.energy = Math.min(state.maxEnergy, state.energy + 40);
      break;
    case 'bag':
      state.coins += 8;
      break;
    case 'mend':
      state.hp = Math.min(state.maxHp, state.hp + 1);
      break;
    default:
      break;
  }

  enforceIronsnakeHp(state);
}

export function chooseRelic(state: GameState, id: RelicId): void {
  if (state.phase !== 'relic') return;
  if (state.eclipse?.altar || !state.relicChoices.includes(id)) return;

  if (id !== 'bag' && id !== 'mend') state.relics.push(id);
  applyRelic(state, id);

  state.pendingPicks -= 1;
  state.relicChoices = [];

  if (state.pendingPicks > 0) {
    state.relicChoices = rollRelicChoices(state.rng, state.relics, relicOfferCount(state), {
    ironsnake: state.ironsnake,
  });
    return;
  }

  state.floorEvent = null;
  state.floorEventResolved = true;
  buildFloor(state, state.floor + 1);
  state.phase = 'playing';
  const mutator = state.floorMutator ? FLOOR_MUTATOR_BY_ID[state.floorMutator] : null;
  state.events.push({
    type: 'floor',
    text: mutator ? `第 ${state.floor} 層 · ${mutator.icon} ${mutator.name}` : `第 ${state.floor} 層`,
  });
}

export function rerollRelics(state: GameState): void {
  const cost = rerollCostFor(state);
  if (state.phase !== 'relic' || state.coins < cost) return;
  state.coins -= cost;
  state.relicChoices = rollRelicChoices(state.rng, state.relics, relicOfferCount(state), {
    ironsnake: state.ironsnake,
  });
}

export function applyFloorPact(state: GameState, pact: FloorEventId): boolean {
  if (state.phase !== 'relic' || !state.floorEvent || state.floorEventResolved) return false;
  if (!state.floorEvent.includes(pact)) return false;

  if (pact === 'blood_pact') {
    if (state.ironsnake || state.hp <= 1) return false;
    state.hp -= 1;
    state.coins += PACT_BLOOD_COINS;
    state.pendingPicks += 1;
    state.events.push({ type: 'pact', text: `鮮血契約！獲得 ${PACT_BLOOD_COINS} 金幣與額外 1 次挑選` });
  } else if (pact === 'feast_pact') {
    state.growth += PACT_FEAST_GROWTH;
    addScore(state, PACT_FEAST_SCORE, false);
    state.energy = state.maxEnergy;
    state.events.push({ type: 'pact', text: `貪饕試煉！能量補滿 · +${PACT_FEAST_SCORE} 分` });
  } else if (pact === 'gilded_pact') {
    if (state.coins < PACT_GILDED_COST) return false;
    state.coins -= PACT_GILDED_COST;
    if (state.ironsnake) {
      state.maxEnergy += PACT_GILDED_IRONSNAKE_ENERGY;
      state.energy = state.maxEnergy;
      state.events.push({ type: 'pact', text: `黃金稅吏！能量上限 +${PACT_GILDED_IRONSNAKE_ENERGY}` });
    } else {
      state.maxHp += 1;
      state.hp = Math.min(state.maxHp, state.hp + 1);
      state.events.push({ type: 'pact', text: '黃金稅吏！最大 HP +1 並回復 1 HP' });
    }
  }

  state.floorEventResolved = true;
  return true;
}

export function skipFloorPact(state: GameState): void {
  if (state.phase !== 'relic') return;
  state.floorEventResolved = true;
}

export function buyHeal(state: GameState): void {
  if (state.phase !== 'relic' || state.coins < HEAL_COST) return;
  if (state.hp >= state.maxHp) return;
  // Ironsnake: HP is fixed at 1 — healing cannot raise it.
  if (state.ironsnake) return;
  state.coins -= HEAL_COST;
  state.hp += 1;
}

export function buyEnergyUpgrade(state: GameState): boolean {
  if (state.phase !== 'relic' || state.coins < ENERGY_UPGRADE_COST) return false;
  state.coins -= ENERGY_UPGRADE_COST;
  state.maxEnergy += ENERGY_UPGRADE_AMOUNT;
  state.energy = Math.min(state.maxEnergy, state.energy + ENERGY_UPGRADE_AMOUNT);
  return true;
}

/** Called from the victory screen to keep diving with the same build. */
export function continueEndless(state: GameState): void {
  if (state.phase !== 'won') return;
  state.endless = true;
  state.pendingPicks += 1;
  state.floorEvent = null;
  state.floorEventResolved = true;
  state.relicChoices = rollRelicChoices(state.rng, state.relics, relicOfferCount(state), {
    ironsnake: state.ironsnake,
  });
  state.phase = 'relic';
}
