import assert from 'node:assert/strict';
import { buildOccupancy, step } from './game/engine.ts';
import { allEntrancesReachExit } from './game/pathfinding.ts';
import {
  advancePractice, cellCenter, practiceScenario, practiceTotals, predictionTotals, SEGMENTS, startPractice,
} from './game/routePractice.ts';

const a = practiceScenario({ kind: 'comparison', site: 'A' });
const b = practiceScenario({ kind: 'comparison', site: 'B' });
const prediction = practiceScenario({ kind: 'prediction', choice: null });
for (const { state, route, tower } of [a, b, prediction]) {
  assert.equal(state.towers.length, 1);
  assert.equal(tower.type, 'crossbow');
  assert.ok(allEntrancesReachExit(buildOccupancy(state), state.entrances, state.gridW, state.gridH, state.exit));
  assert.deepEqual(route[0], state.entrances[0]);
  assert.deepEqual(route[route.length - 1], state.exit);
}

const firstA = startPractice(a);
const firstB = startPractice(b);
assert.deepEqual(firstA.state.pendingSpawns, firstB.state.pendingSpawns);
assert.equal(firstA.state.pendingSpawns.length, 5);
assert.equal(firstA.state.waveElapsed, 0);

const completedA = advancePractice(firstA, 60 * 20);
const completedB = advancePractice(firstB, 60 * 20);
const completedPrediction = advancePractice(startPractice(prediction), 60 * 20);
const results = [completedA, completedB, completedPrediction].map(practiceTotals);
assert.deepEqual(results[0], { steps: 15, covered: a.coveredLength, shots: 9, kills: 0, leaks: 5 });
assert.deepEqual(results[1], { steps: 11, covered: 6, shots: 14, kills: 2, leaks: 3 });
assert.equal(a.coveredLength.toFixed(1), '2.3');
assert.ok(a.coveredLength < b.coveredLength);

for (const run of [completedA, completedB, completedPrediction]) {
  assert.equal(run.state.phase, 'won');
  const { x, y } = cellCenter(run.state.exit);
  assert.ok(run.events.filter((event) => event.kind === 'leak').every((event) => event.x === x && event.y === y));
  assert.equal(run.state.lives + practiceTotals(run).leaks, run.scenario.state.lives);
  assert.deepEqual(step(run.state, 1 / 60), run.state);
}

assert.ok(SEGMENTS.every(({ start, end }) => end - start === 4));
assert.notDeepEqual(prediction.state.rocks, a.state.rocks);
assert.deepEqual(predictionTotals(completedPrediction), { entry: 3, bottom: 8 });
assert.deepEqual(
  advancePractice(startPractice(practiceScenario({ kind: 'prediction', choice: 'entry' })), 60 * 20).events,
  advancePractice(startPractice(practiceScenario({ kind: 'prediction', choice: 'bottom' })), 60 * 20).events,
);

console.log('check-route-practice: A/B same wave, geometry, shots, leaks and 3/8 transfer prediction confirmed');
