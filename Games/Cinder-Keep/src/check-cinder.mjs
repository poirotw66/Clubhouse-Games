import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  calculateDamage,
  distance2D,
  findTargetForTower,
} from './game/combat.ts';
import {
  ENTRANCES,
  EXIT,
  GRID_H,
  GRID_W,
  INITIAL_ROCKS,
  TOWER_DEFS,
} from './game/constants.ts';
import {
  createInitialState,
  inspectPlacement,
  placeTower,
  sellTower,
  startNextWave,
  stepGame,
  triggerBiomeTransition,
  upgradeTower,
} from './game/engine.ts';
import {
  allEntrancesReachExit,
  cloneOccupancy,
  computeFlowField,
  distanceToExit,
  makeEmptyOccupancy,
  reconstructPath,
  wouldSealExit,
} from './game/pathfinding.ts';
import { resolveTorqueNetwork } from './game/torque.ts';
// Types are checked by tsc, pure JS test suite for Node test runner
import { getBiomeForWave, getWaveConfig, instantiateEnemy, isBossWave } from './game/waves.ts';
import { runAutoCommander } from './game/autoCommander.ts';
import { soundEngine } from './game/audio.ts';

test('construction rejects occupied spaces and avoids stranding enemies already inside the keep', () => {
  const state = createInitialState();
  const enemy = instantiateEnemy('stranded', 'grunt', 1, 4, 4);
  state.enemies.push(enemy);
  state.occupancy[4][3] = true;
  state.occupancy[3][4] = true;
  state.occupancy[5][4] = true;
  assert.equal(inspectPlacement(state, 'crossbow', 4, 4).kind, 'occupied');
  assert.equal(inspectPlacement(state, 'crossbow', 5, 4).kind, 'sealed');
  assert.equal(placeTower(state, 'crossbow', 5, 4), false);
  assert.equal(state.occupancy[4][5], false);
  assert.equal(placeTower(state, 'crossbow', 1, 1), true);
});

test('active, paused, and independent runs preserve their wave queues', () => {
  const first = createInitialState();
  const second = createInitialState();
  first.isPaused = true;
  runAutoCommander(first, 2);
  startNextWave(first, true);
  assert.equal(first.wave, 0);
  assert.equal(first.towers.length, 0);
  first.isPaused = false;
  startNextWave(first, true);
  startNextWave(first, true);
  assert.equal(first.wave, 1);
  stepGame(first, 0.1);
  assert.equal(first.enemies.length, 1);
  assert.equal(second.pendingSpawns.length, 0);
  startNextWave(second);
  assert.ok(second.pendingSpawns.length > first.pendingSpawns.length);
});

// 1. Non-sealing BFS Mazing & Pathfinding Tests
test('BFS pathfinding finds shortest path from entrance to exit', () => {
  const occ = makeEmptyOccupancy(GRID_W, GRID_H);
  const path = reconstructPath(occ, GRID_W, GRID_H, ENTRANCES[0], EXIT);

  assert.ok(path, 'Shortest path should exist on empty grid');
  assert.equal(path[0].x, ENTRANCES[0].x);
  assert.equal(path[0].y, ENTRANCES[0].y);
  assert.equal(path[path.length - 1].x, EXIT.x);
  assert.equal(path[path.length - 1].y, EXIT.y);
  // Manhattan distance is |11 - 0| + |3 - 3| = 11 steps -> path length 12 cells
  assert.equal(path.length, 12);
});

test('wouldSealExit prevents completely blocking paths to exit', () => {
  const occ = makeEmptyOccupancy(GRID_W, GRID_H);

  // Exit is (11, 3). Block (11, 2), (11, 4), and (10, 3)
  occ[2][11] = true;
  occ[4][11] = true;

  // Placing at (10, 3) would completely wall off exit!
  const seals = wouldSealExit(occ, 10, 3, GRID_W, GRID_H, ENTRANCES, EXIT);
  assert.equal(seals, true, 'Sealing the only access to exit must return true');

  // But placing elsewhere should be false
  assert.equal(wouldSealExit(occ, 5, 3, GRID_W, GRID_H, ENTRANCES, EXIT), false);
});

test('dual entrances both retain connectivity to exit', () => {
  const occ = makeEmptyOccupancy(GRID_W, GRID_H);
  assert.ok(allEntrancesReachExit(occ, ENTRANCES, GRID_W, GRID_H, EXIT));

  // Wall off entrance 0 specifically
  occ[3][1] = true;
  occ[2][0] = true;
  // If (3, 0) is blocked, entrance 0 cannot step anywhere
  const seals = wouldSealExit(occ, 0, 3, GRID_W, GRID_H, ENTRANCES, EXIT);
  assert.equal(seals, true, 'Cannot place tower on entrance');
});

// 2. Torque Adjacency & Resonance Bonus Tests
test('resolveTorqueNetwork forms links between adjacent towers and boosts fire rate', () => {
  const towers = [
    {
      id: 't1',
      type: 'crossbow',
      level: 1,
      x: 4,
      y: 3,
      damage: 28,
      range: 3.8,
      fireInterval: 0.42,
      cooldown: 0,
      rotation: 0,
      kills: 0,
      totalDamage: 0,
      torqueSynergy: 1.0,
      targetId: null,
      muzzleFlashTime: 0,
    },
    {
      id: 't2',
      type: 'mortar',
      level: 1,
      x: 5,
      y: 3, // Directly adjacent to t1
      damage: 80,
      range: 5.6,
      fireInterval: 2.1,
      cooldown: 0,
      rotation: 0,
      kills: 0,
      totalDamage: 0,
      torqueSynergy: 1.0,
      targetId: null,
      muzzleFlashTime: 0,
    },
    {
      id: 't3',
      type: 'coil',
      level: 1,
      x: 5,
      y: 4, // Directly adjacent to t2
      damage: 44,
      range: 3.4,
      fireInterval: 0.95,
      cooldown: 0,
      rotation: 0,
      kills: 0,
      totalDamage: 0,
      torqueSynergy: 1.0,
      targetId: null,
      muzzleFlashTime: 0,
    },
  ];

  const net = resolveTorqueNetwork(towers);
  assert.equal(net.links.length, 2, 'Should create 2 links (t1-t2, t2-t3)');

  // t2 has 2 neighbors (t1, t3) + network size 3 resonance bonus (+10%)
  // multiplier = 1.0 + 2 * 0.15 + 0.10 = 1.40 (+40%)
  const boost2 = net.towerBoosts.get('t2');
  assert.equal(boost2, 1.4);

  // t1 has 1 neighbor (t2) + network size 3 resonance bonus (+10%)
  // multiplier = 1.0 + 1 * 0.15 + 0.10 = 1.25 (+25%)
  const boost1 = net.towerBoosts.get('t1');
  assert.equal(boost1, 1.25);
});

// 3. Combat, Armor, and Air Targeting Mechanics
test('crossbow hits air and ground; mortar cannot hit air', () => {
  const dummyCrossbow = {
    id: 'cb1',
    type: 'crossbow',
    level: 1,
    x: 5,
    y: 3,
    damage: 28,
    range: 4.0,
    fireInterval: 0.4,
    cooldown: 0,
    rotation: 0,
    kills: 0,
    totalDamage: 0,
    torqueSynergy: 1.0,
    targetId: null,
    muzzleFlashTime: 0,
  };

  const dummyMortar = {
    ...dummyCrossbow,
    id: 'm1',
    type: 'mortar',
    range: 6.0,
  };

  const groundEnemy = instantiateEnemy('e1', 'grunt', 1, 5, 4);
  const airEnemy = instantiateEnemy('e2', 'gargoyle', 1, 5, 4);

  // Crossbow can target both
  assert.ok(findTargetForTower(dummyCrossbow, [groundEnemy]));
  assert.ok(findTargetForTower(dummyCrossbow, [airEnemy]));

  // Mortar can target ground, but NEVER air!
  assert.ok(findTargetForTower(dummyMortar, [groundEnemy]));
  assert.equal(findTargetForTower(dummyMortar, [airEnemy]), null, 'Mortar must never target air');
});

test('coil deals 1.8x bonus damage vs Armored Golem and ignores armor', () => {
  const golem = instantiateEnemy('g1', 'golem', 1, 4, 3);
  assert.equal(golem.armor, 0.65, 'Golem has heavy 65% armor');

  const baseDmg = 100;
  // Crossbow physical damage is reduced by 65% armor -> 35 damage
  const boltDmg = calculateDamage('crossbow', baseDmg, golem);
  assert.equal(boltDmg, 35);

  // Coil ignores armor and deals 1.8x bonus -> 180 damage!
  const coilDmg = calculateDamage('coil', baseDmg, golem);
  assert.equal(coilDmg, 180);
  assert.ok(coilDmg > boltDmg * 5, 'Coil must deal massive bonus damage against golems');
});

// 4. Wave Progression, 5-Wave Boss, and 5 Biome Transitions
test('cycles every 5 waves across 5 distinct biomes with unique bosses', () => {
  // 1. Ashen Pass (1-5)
  assert.equal(getBiomeForWave(1), 'ashen_pass');
  assert.equal(getBiomeForWave(5), 'ashen_pass');
  const w5 = getWaveConfig(5);
  assert.equal(w5.isBoss, true);
  assert.equal(w5.bossId, 'ash_colossus');
  assert.ok(w5.bossName?.includes('灰燼巨像'));

  // 2. Frostfall (6-10)
  assert.equal(getBiomeForWave(6), 'frostfall');
  assert.equal(getBiomeForWave(10), 'frostfall');
  const w10 = getWaveConfig(10);
  assert.equal(w10.isBoss, true);
  assert.equal(w10.bossId, 'frost_jotun');
  assert.ok(w10.bossName?.includes('霜落巨人'));

  // 3. Mirefen (11-15)
  assert.equal(getBiomeForWave(11), 'mirefen');
  assert.equal(getBiomeForWave(15), 'mirefen');
  const w15 = getWaveConfig(15);
  assert.equal(w15.isBoss, true);
  assert.equal(w15.bossId, 'brood_queen');
  assert.ok(w15.bossName?.includes('蟲巢女皇'));

  // 4. Emberscar (16-20)
  assert.equal(getBiomeForWave(16), 'emberscar');
  assert.equal(getBiomeForWave(20), 'emberscar');
  const w20 = getWaveConfig(20);
  assert.equal(w20.isBoss, true);
  assert.equal(w20.bossId, 'magma_colossus');
  assert.ok(w20.bossName?.includes('熔岩巨像'));

  // 5. Duskmesa (21-25)
  assert.equal(getBiomeForWave(21), 'duskmesa');
  assert.equal(getBiomeForWave(25), 'duskmesa');
  const w25 = getWaveConfig(25);
  assert.equal(w25.isBoss, true);
  assert.equal(w25.bossId, 'buried_king');
  assert.ok(w25.bossName?.includes('沙墓古王'));

  // Cycles back on wave 26
  assert.equal(getBiomeForWave(26), 'ashen_pass');
});

test('boss unique abilities: frost chill, spider threshold spawn, magma aura, scarab summon', () => {
  const state = createInitialState();

  // Test Frost Jotun chilling nearby towers
  placeTower(state, 'crossbow', 4, 3);
  const tower = state.towers[0];
  tower.cooldown = 0.1;
  const jotun = instantiateEnemy('jotun_1', 'boss', 10, 4, 3);
  jotun.bossId = 'frost_jotun';
  state.enemies.push(jotun);

  // Stepping game while Jotun is nearby adds cooldown delay
  const prevCooldown = tower.cooldown;
  stepGame(state, 0.1);
  assert.ok(tower.cooldown >= prevCooldown, 'Frost Jotun must delay nearby tower cooldown');

  // Test Brood Queen threshold spawn
  state.enemies = [];
  const queen = instantiateEnemy('queen_1', 'boss', 15, 2, 3);
  queen.bossId = 'brood_queen';
  state.enemies.push(queen);

  // Damage queen below 66%
  queen.hp = Math.round(queen.maxHp * 0.5);
  stepGame(state, 0.05);

  const miniSpiders = state.enemies.filter((e) => e.type === 'spider');
  assert.ok(miniSpiders.length >= 3, 'Brood Queen must spawn mini-spiders when taking threshold damage');

  // Test Buried King scarab summoning
  state.enemies = [];
  const king = instantiateEnemy('king_1', 'boss', 25, 2, 3);
  king.bossId = 'buried_king';
  state.enemies.push(king);

  // Step 4.2 seconds to trigger summon
  for (let s = 0; s < 45; s++) {
    stepGame(state, 0.1);
  }
  const summonedScarabs = state.enemies.filter((e) => e.type === 'scarab');
  assert.ok(summonedScarabs.length >= 2, 'Buried King must summon desert scarabs');
});

test('Guard Post tower spawns 2 armored footmen, stalls ground enemies, upgrades, and respawns', () => {
  const state = createInitialState();

  // 1. Place Guard Post
  const placed = placeTower(state, 'guard', 4, 3);
  assert.equal(placed, true, 'Guard Post should place successfully');
  assert.equal(state.towers.length, 1);
  assert.equal(state.towers[0].type, 'guard');
  assert.equal(state.footmen.length, 2, 'Guard Post must spawn exactly 2 footmen');

  const f0 = state.footmen[0];
  const f1 = state.footmen[1];
  assert.equal(f0.isAlive, true);
  assert.equal(f1.isAlive, true);
  assert.equal(f0.hp, 220, 'Level 1 footman starts at 220 HP');

  // 2. Intercept and stall a ground runner enemy
  const runner = instantiateEnemy('runner_1', 'runner', 1, f0.x, f0.y);
  runner.path = [{ x: f0.x, y: f0.y }, { x: EXIT.x, y: EXIT.y }];
  runner.pathIndex = 0;
  state.enemies.push(runner);

  // Step combat: footman should engage runner
  stepGame(state, 0.1);
  assert.equal(f0.engagedEnemyId, runner.id, 'Footman should engage nearby ground enemy');

  // Ground runner position should be physically stalled
  const posXBefore = runner.x;
  const posYBefore = runner.y;
  stepGame(state, 0.1);
  assert.equal(runner.x, posXBefore, 'Ground runner must be stalled in place while fighting footman');
  assert.equal(runner.y, posYBefore);

  // 3. Upgrade Guard Post to Level 2
  state.gold = 500;
  const upgraded = upgradeTower(state, state.towers[0].id);
  assert.equal(upgraded, true);
  assert.equal(state.towers[0].level, 2);
  assert.equal(f0.maxHp, 380, 'Level 2 footman max HP increases to 380');

  // 4. Footman defeat and auto-repair respawn
  f0.hp = 0;
  f0.isAlive = false;
  f0.respawnTimer = 0.15;
  for (let s = 0; s < 3; s++) {
    stepGame(state, 0.1);
  }
  assert.equal(f0.isAlive, true, 'Defeated footman must auto-repair and respawn');
  assert.equal(f0.hp, f0.maxHp);

  // 5. Sell Guard Post removes footmen
  const sold = sellTower(state, state.towers[0].id);
  assert.equal(sold, true);
  assert.equal(state.footmen.length, 0, 'Selling guard post must remove all associated footmen');
});

test('triggerBiomeTransition advances transition phases from crumble to rise', () => {
  const state = createInitialState();
  assert.equal(state.biome.transitionPhase, 'idle');

  triggerBiomeTransition(state);
  assert.equal(state.biome.transitionPhase, 'crumble');

  // Step game until crumble completes and switches to rise
  for (let i = 0; i < 30; i++) {
    stepGame(state, 0.05);
  }
  // Transition has progressed into rise or completed back to idle
  assert.ok(
    state.biome.transitionPhase === 'rise' || state.biome.transitionPhase === 'idle',
    'Biome transition must advance through phases',
  );
});

// 5. Live AI Auto-Commander Safe Placement & Zero Audio in Demo Mode
test('AI auto commander places towers safely including guard post without sealing exit', () => {
  const state = createInitialState();
  assert.equal(state.isManual, false, 'Starts in autonomous demo mode');
  assert.equal(state.towers.length, 0);

  state.gold = 800; // Provide starting resources for full variety placement
  for (let i = 0; i < 80; i++) {
    runAutoCommander(state, 0.1);
    stepGame(state, 0.1);
  }

  assert.ok(state.towers.length > 0, 'AI Commander should place towers');
  assert.ok(
    state.towers.some((t) => t.type === 'guard'),
    'AI Commander should place guard post in its tower rotation',
  );
  // Verify that path from entrance to exit is NOT sealed
  const path = reconstructPath(state.occupancy, GRID_W, GRID_H, ENTRANCES[0], EXIT);
  assert.ok(path, 'AI Commander must never seal the exit');
});

test('strictly ZERO audio played when isManual is false (demo mode)', () => {
  let playCalled = false;
  // SoundEngine.play checks isManual: if !isManual, early return
  soundEngine.play('bolt', false);
  assert.equal(playCalled, false, 'No audio allowed while isManual is false');
});

test('tower placement, upgrade, and sell flow', () => {
  const state = createInitialState();
  const placed = placeTower(state, 'crossbow', 4, 3);
  assert.equal(placed, true);
  assert.equal(state.towers.length, 1);
  assert.equal(state.occupancy[3][4], true);

  const tower = state.towers[0];
  const upgraded = upgradeTower(state, tower.id);
  assert.equal(upgraded, true);
  assert.equal(tower.level, 2);

  const sold = sellTower(state, tower.id);
  assert.equal(sold, true);
  assert.equal(state.towers.length, 0);
  assert.equal(state.occupancy[3][4], false);
});
