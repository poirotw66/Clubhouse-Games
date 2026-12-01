import assert from 'node:assert/strict';
import { createBoatState, createWind, stepSailing } from './sailing.js';
import { createMarkTracker, gateLocal } from './marks.js';
import { createBeatPractice, createPracticeTrack, speedTowardGate } from './beat-practice.js';

function sail(windId, pulses) {
  const course = createBeatPractice(windId);
  const [gate] = course.gates;
  const boat = createBoatState(course.start.heading);
  boat.surge = boat.speed = boat.vz = course.start.surge;
  const wind = createWind(1, course.wind);
  const tracker = createMarkTracker(course.gates);
  const track = createPracticeTrack(boat);
  tracker.reset(boat);
  const dt = 1 / 60;
  let minVmg = Infinity;
  let maxZ = boat.z;

  for (let frame = 1; frame <= 25 * 60; frame++) {
    const time = frame * dt;
    wind.update(time);
    assert.equal(wind.from, course.wind.baseFrom);
    assert.equal(wind.speed, course.wind.baseSpeed);
    const rudder = pulses.find(([start, end]) => frame >= start && frame < end)?.[2] ?? 0;
    stepSailing(boat, wind, { rudder, autoTrim: true }, dt, time, 1);
    track.record(boat, time, dt);
    minVmg = Math.min(minVmg, speedTowardGate(boat, gate));
    maxZ = Math.max(maxZ, boat.z);
    if (tracker.tryClear(boat)) {
      assert.ok(Math.abs(gateLocal(boat, gate).across) < gate.halfWidth, 'cross between the buoys');
      return { finished: true, run: track.finish(boat, time) };
    }
  }

  return { finished: false, maxZ, minVmg };
}

const east = createBeatPractice('east');
const west = createBeatPractice('west');
assert.deepEqual(east.start, west.start);
assert.deepEqual(east.gates, west.gates);
assert.equal(east.wind.baseFrom, -west.wind.baseFrom);

for (const [wind, side] of [['east', 1], ['west', -1]]) {
  const straight = sail(wind, []);
  assert.equal(straight.finished, false);
  assert.ok(straight.maxZ < 8 && straight.minVmg < -0.5, 'straight into wind should stall and fall away');

  for (const pulses of [
    [[0, 34, -side], [400, 472, side]],
    [[60, 104, side], [310, 378, -side]],
  ]) {
    const { finished, run } = sail(wind, pulses);
    assert.ok(finished, `${wind} should be sailable starting on either tack`);
    assert.ok(run.points.some(({ inIrons }) => inIrons));
    assert.ok(run.speedLoss > 1);
    console.log(`${wind}: ${run.time.toFixed(2)} s, ${run.timeInIrons.toFixed(2)} s in irons, ${run.speedLoss.toFixed(2)} m/s lost`);
  }
}

{
  const boat = createBoatState();
  const track = createPracticeTrack(boat);
  for (let i = 1; i <= 15000; i++) {
    boat.x = i;
    track.record(boat, i, 1);
  }
  const { points } = track.finish(boat, 15000);
  assert.ok(points.length <= 2048);
  assert.equal(points[0].x, 0);
  assert.equal(points.at(-1).x, 15000);
}
