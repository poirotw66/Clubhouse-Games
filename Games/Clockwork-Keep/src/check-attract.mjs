/**
 * Headless checks for the AI Auto-Commander and attract-mode simulation:
 *  - Deterministic execution across identical runs
 *  - Valid non-sealing tower placements on single- and dual-entrance maps
 *  - Diverse tactical tower types and tower upgrades (including capstones)
 *  - Smooth wave advancement and clockwork overdrive/mainspring activation
 *  - Seamless restart after battle completion and zero state leakage into player runs
 *
 * Run: node --experimental-strip-types src/check-attract.mjs
 */
import assert from 'node:assert/strict';
import {
  createAttractState,
  createAutoCommander,
  stepAutoCommander,
} from './game/autoCommander.ts';
import { DIFFICULTIES, FIXED_DT, MAP_ROCKS } from './game/constants.ts';
import { buildOccupancy, createInitialState, withRocks } from './game/engine.ts';
import { allEntrancesReachExit } from './game/pathfinding.ts';

function assertBoardValid(state) {
  const occupancy = buildOccupancy(state);
  assert.ok(
    allEntrancesReachExit(occupancy, state.entrances, state.gridW, state.gridH, state.exit),
    `map ${state.mapId} wave ${state.wave}: all entrances must stay connected to exit`,
  );

  const occupiedKeys = new Set();
  for (const r of state.rocks) occupiedKeys.add(`${r.x},${r.y}`);
  for (const e of state.entrances) occupiedKeys.add(`${e.x},${e.y}`);
  occupiedKeys.add(`${state.exit.x},${state.exit.y}`);

  for (const t of state.towers) {
    assert.ok(t.x >= 0 && t.x < state.gridW && t.y >= 0 && t.y < state.gridH, 'tower in bounds');
    const key = `${t.x},${t.y}`;
    assert.ok(!occupiedKeys.has(key), `tower at (${t.x},${t.y}) overlaps rock, portal, or another tower`);
    occupiedKeys.add(key);
  }
}

// ── 1) Determinism across identical simulations ─────────────────────────────
{
  let cmdA = createAutoCommander({ mapId: 'corridor', difficulty: 'relaxed', endless: true });
  let stateA = createAttractState(cmdA);

  let cmdB = createAutoCommander({ mapId: 'corridor', difficulty: 'relaxed', endless: true });
  let stateB = createAttractState(cmdB);

  for (let i = 0; i < 600; i += 1) {
    const resA = stepAutoCommander(cmdA, stateA, FIXED_DT);
    cmdA = resA.commander;
    stateA = resA.state;

    const resB = stepAutoCommander(cmdB, stateB, FIXED_DT);
    cmdB = resB.commander;
    stateB = resB.state;
  }

  assert.deepEqual(stateA.towers, stateB.towers, 'towers must match deterministically');
  assert.equal(stateA.wave, stateB.wave, 'wave number must match deterministically');
  assert.equal(stateA.gold, stateB.gold, 'gold must match deterministically');
  assert.equal(stateA.score, stateB.score, 'score must match deterministically');
}

// ── 2) Diverse towers, upgrades, overdrive, and wave progression ────────────
{
  let commander = createAutoCommander({
    mapId: 'corridor',
    difficulty: 'relaxed',
    endless: true,
    actionIntervalSec: 0.5,
  });
  let state = createAttractState(commander);
  let maxWaveSeen = 0;
  let sawOverdrive = false;
  let sawUpgradedL1 = false;
  let sawUpgradedL2 = false;
  const seenTypes = new Set();

  // Simulate 150 seconds of attract combat.
  const totalTicks = 150 * 60;
  for (let i = 0; i < totalTicks; i += 1) {
    const res = stepAutoCommander(commander, state, FIXED_DT);
    commander = res.commander;
    state = res.state;

    if (i % 60 === 0) {
      assertBoardValid(state);
    }
    if (state.wave > maxWaveSeen) maxWaveSeen = state.wave;
    if (state.overdriveRemaining > 0 || state.overdriveCount > 0) sawOverdrive = true;
    for (const t of state.towers) {
      seenTypes.add(t.type);
      if (t.level >= 1) sawUpgradedL1 = true;
      if (t.level === 2) {
        sawUpgradedL2 = true;
        assert.ok(t.branch === 'a' || t.branch === 'b', 'L2 tower must have valid branch');
      }
    }
  }

  assertBoardValid(state);
  assert.ok(maxWaveSeen >= 4, `expected AI to advance multiple waves, reached wave ${maxWaveSeen}`);
  assert.ok(seenTypes.size >= 5, `expected diverse tower types (>=5), built ${[...seenTypes].join(',')}`);
  assert.ok(sawUpgradedL1, 'expected AI to perform shared L0->L1 tower upgrades');
  assert.ok(sawUpgradedL2, 'expected AI to perform capstone L1->L2 branch upgrades');
  assert.ok(sawOverdrive || state.totalWindings > 0, 'expected AI to wind mainspring or trigger overdrive');
}

// ── 3) Dual-entrance map connectivity check ─────────────────────────────────
{
  let commander = createAutoCommander({ mapId: 'dual', difficulty: 'relaxed', endless: true });
  let state = createAttractState(commander);

  for (let i = 0; i < 1800; i += 1) {
    const res = stepAutoCommander(commander, state, FIXED_DT);
    commander = res.commander;
    state = res.state;
    if (i % 60 === 0) {
      assertBoardValid(state);
    }
  }
  assert.ok(state.towers.length >= 4, 'AI should build multiple towers on dual-entrance map');
}

// ── 4) Seamless restart after demo completion ───────────────────────────────
{
  let commander = createAutoCommander({ difficulty: 'relaxed', endless: false, postGameDelaySec: 0 });
  let state = createAttractState(commander);
  for (let i = 0; i < 60; i += 1) {
    const res = stepAutoCommander(commander, state, FIXED_DT);
    commander = res.commander;
    state = res.state;
  }

  const finishedState = { ...state, phase: 'lost', lives: 0 };
  const restarted = stepAutoCommander(commander, finishedState, FIXED_DT);
  assert.equal(restarted.commander.restartCount, 1, 'restartCount should increment after finished battle');
  assert.notEqual(restarted.state.phase, 'lost', 'battle must restart out of lost phase');
  assert.equal(
    restarted.state.lives,
    DIFFICULTIES.relaxed.startingLives,
    'restarted demo must restore full lives',
  );
  assert.ok(restarted.state.towers.length >= 1, 'restarted demo should immediately place starter towers');
  assertBoardValid(restarted.state);
}

// ── 5) Clean switch from attract demo to player session (zero leakage) ──────
{
  let commander = createAutoCommander({ mapId: 'fork', difficulty: 'relaxed', endless: true });
  let attract = createAttractState(commander);
  for (let i = 0; i < 1200; i += 1) {
    const res = stepAutoCommander(commander, attract, FIXED_DT);
    commander = res.commander;
    attract = res.state;
  }
  assert.ok(attract.towers.length > 0 && attract.wave >= 1, 'attract demo should have active state');

  // Switching to a fresh player run creates an isolated state without inheriting attract mutations.
  let playerState = createInitialState('standard', 'open', false);
  playerState = withRocks(playerState, MAP_ROCKS.open);

  assert.equal(playerState.towers.length, 0, 'player session must start with zero towers');
  assert.equal(playerState.wave, 0, 'player session must start at wave 0');
  assert.equal(playerState.phase, 'prep', 'player session must start in prep phase');
  assert.equal(playerState.gold, DIFFICULTIES.standard.startingGold, 'player gold must match difficulty');
  assert.equal(playerState.lives, DIFFICULTIES.standard.startingLives, 'player lives must match difficulty');
  assert.equal(playerState.kills, 0, 'player kills must start at 0');
  assert.equal(playerState.score, 0, 'player score must start at 0');
  assert.equal(playerState.steamPressure, 0, 'player steamPressure must start at 0');
}

console.log('check-attract: ok');
