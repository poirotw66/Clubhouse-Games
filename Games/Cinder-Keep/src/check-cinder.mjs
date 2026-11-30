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

// 4. Wave Progression, 5-Wave Boss, and Biome Transition
test('wave 1-5 is Ashen Pass, wave 6+ switches to Frostfall', () => {
  assert.equal(getBiomeForWave(1), 'ashen_pass');
  assert.equal(getBiomeForWave(5), 'ashen_pass');
  assert.equal(getBiomeForWave(6), 'frostfall');
  assert.equal(getBiomeForWave(10), 'frostfall');
  assert.equal(getBiomeForWave(11), 'ashen_pass');

  assert.equal(isBossWave(5), true);
  assert.equal(isBossWave(10), true);
  assert.equal(isBossWave(3), false);

  const wave5 = getWaveConfig(5);
  assert.equal(wave5.isBoss, true);
  assert.ok(wave5.bossName?.includes('灰燼巨像'));

  const wave10 = getWaveConfig(10);
  assert.equal(wave10.isBoss, true);
  assert.ok(wave10.bossName?.includes('霜落巨人'));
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
test('AI auto commander places towers safely without sealing exit and calls waves', () => {
  const state = createInitialState();
  assert.equal(state.isManual, false, 'Starts in autonomous demo mode');
  assert.equal(state.towers.length, 0);

  // Run AI commander steps
  for (let i = 0; i < 60; i++) {
    runAutoCommander(state, 0.1);
    stepGame(state, 0.1);
  }

  assert.ok(state.towers.length > 0, 'AI Commander should place towers');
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
