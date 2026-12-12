// ponytail: assert-based self-check for the easy-mode navigation assist.
// Ceiling: checks what the guidance recommends and that it is sailable, not
// how it is drawn.

import { createBoatState, createWind, stepSailing } from './sailing.js';
import { createAssist, BEAT_TWA, wrap } from './assist.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const D = (r) => (r * 180) / Math.PI;

const wind = createWind(0);
wind.baseFrom = Math.PI;
wind.from = Math.PI;
wind.speed = 7;
wind.update = () => {};

const at = (x, z, heading = 0) => {
  const b = createBoatState(heading);
  b.x = x;
  b.z = z;
  return b;
};

// Wind blows from heading PI, i.e. from -Z, so -Z is upwind.
const assist = createAssist();

// A mark straight downwind is sailed straight at.
{
  const boat = at(0, 0, 0);
  assist.reset(boat, wind);
  const rec = assist.recommend(boat, wind, { x: 0, z: 200 });
  assert(!rec.beating, 'downwind mark should not be a beat');
  assert(Math.abs(wrap(rec.heading - 0)) < 0.01,
    `expected to steer straight downwind, got ${D(rec.heading).toFixed(0)}°`);
}

// A mark straight upwind cannot be sailed at: the guidance must offer a
// layline, never the bearing itself.
{
  const boat = at(0, 0, Math.PI);
  assist.reset(boat, wind);
  const rec = assist.recommend(boat, wind, { x: 0, z: -200 });
  assert(rec.beating, 'upwind mark should be flagged as a beat');
  const twa = Math.abs(wrap(rec.heading - wind.from));
  assert(Math.abs(twa - BEAT_TWA) < 0.01,
    `expected the beating angle, got TWA ${D(twa).toFixed(0)}°`);
}

// Every recommended heading must actually drive the boat — a guidance arrow
// pointing into the no-go zone would be worse than none at all.
{
  const boat = at(0, 0, 0);
  assist.reset(boat, wind);
  for (const [x, z] of [[0, -200], [-150, -150], [150, -150], [200, 0], [0, 200], [-80, -10]]) {
    const rec = assist.recommend(boat, wind, { x, z });
    const test = createBoatState(rec.heading);
    test.surge = 1;
    for (let i = 0; i < 1200; i++) {
      test.heading = rec.heading;
      test.yawRate = 0;
      stepSailing(test, wind, { rudder: 0, trimDelta: 0, autoTrim: true }, 1 / 60, i / 60, 0);
    }
    assert(test.speed > 1.5,
      `guidance toward (${x},${z}) gives only ${test.speed.toFixed(2)} m/s`);
  }
}

// Following the arrow must always *close on the mark*. Steering somewhere
// sailable is not enough — the chosen tack has to be the one that gains
// ground, or the guidance sends you the long way round a beat.
{
  const boat = at(0, 0, 0);
  const marks = [];
  for (let a = 0; a < 360; a += 15) {
    const r = (a * Math.PI) / 180;
    marks.push([Math.sin(r) * 180, Math.cos(r) * 180]);
  }
  for (const [mx, mz] of marks) {
    for (const startHeading of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const b = at(0, 0, startHeading);
      assist.reset(b, wind);
      const rec = assist.recommend(b, wind, { x: mx, z: mz });

      const test = createBoatState(rec.heading);
      test.surge = 1;
      for (let i = 0; i < 1200; i++) {
        test.heading = rec.heading;
        test.yawRate = 0;
        stepSailing(test, wind, { rudder: 0, trimDelta: 0, autoTrim: true }, 1 / 60, i / 60, 0);
      }
      // Velocity made good along the bearing to the mark.
      const len = Math.hypot(mx, mz);
      const vmg = test.speed * (Math.sin(rec.heading) * (mx / len)
        + Math.cos(rec.heading) * (mz / len));
      assert(vmg > 0.3,
        `guidance toward (${mx.toFixed(0)},${mz.toFixed(0)}) from heading `
        + `${D(startHeading).toFixed(0)}° makes VMG ${vmg.toFixed(2)} m/s`);
    }
  }
}

// The recommendation must not chatter when the mark sits dead upwind, or the
// arrow becomes unfollowable.
{
  const boat = at(0, 0, wrap(Math.PI + BEAT_TWA));
  assist.reset(boat, wind);
  const first = assist.recommend(boat, wind, { x: 0, z: -200 }).tack;
  let flips = 0;
  for (let i = 0; i < 200; i++) {
    boat.x = Math.sin(i * 0.7) * 1.5; // jitter across the rhumb line
    const t = assist.recommend(boat, wind, { x: 0, z: -200 }).tack;
    if (t !== first) flips++;
  }
  assert(flips === 0, `tack recommendation chattered ${flips}/200 frames`);
}

// One-key tack must land on the other side of the wind, and clear of the no-go
// zone even when starting head to wind.
{
  for (const startTwa of [BEAT_TWA, -BEAT_TWA, 0.15, -0.15]) {
    const boat = at(0, 0, wrap(wind.from + startTwa));
    assist.reset(boat, wind);
    const target = assist.otherTack(boat, wind);
    const twa = wrap(target - wind.from);
    assert(Math.abs(twa) >= BEAT_TWA - 0.01,
      `tack from TWA ${D(startTwa).toFixed(0)}° lands at ${D(twa).toFixed(0)}°, inside the no-go zone`);
    if (Math.abs(startTwa) > 0.01) {
      assert(Math.sign(twa) === -Math.sign(startTwa),
        `tack from TWA ${D(startTwa).toFixed(0)}° stayed on the same side`);
    }
  }
}

// Wind-driven Easy Mode physics:
// - Beam reach accelerates with authentic wind propulsion and beats irons.
// - Gentle steerage floor (~2.5 m/s) when out of irons or actively tacking.
// - Pointing into irons slows the boat down naturally (no motor override).
{
  const idle = createBoatState(Math.PI / 2);
  idle.surge = 0;
  for (let i = 0; i < 600; i++) {
    stepSailing(idle, wind, { rudder: 0, trimDelta: 0, autoTrim: true, holdCourse: false }, 1 / 60, i / 60, 0, true);
  }
  assert(idle.surge > 7.0, `wind-driven beam reach should develop solid speed: ${idle.surge.toFixed(2)}`);
  assert(idle.surge < 12, `beam reach without boost should stay under 12 m/s: ${idle.surge.toFixed(2)}`);

  const boost = createBoatState(Math.PI / 2);
  boost.surge = 0;
  for (let i = 0; i < 600; i++) {
    stepSailing(boost, wind, { rudder: 0, trimDelta: 0, autoTrim: true, holdCourse: true }, 1 / 60, i / 60, 0, true);
  }
  assert(boost.surge > idle.surge + 0.8,
    `boost should beat cruise: ${boost.surge.toFixed(2)} vs ${idle.surge.toFixed(2)}`);
  assert(boost.surge < 20, `boost too fast: ${boost.surge.toFixed(2)}`);

  // Easy mode in irons: must decelerate without a motor override holding 9 m/s!
  const easyIrons = createBoatState(Math.PI);
  easyIrons.surge = 8.0;
  for (let i = 0; i < 600; i++) {
    stepSailing(easyIrons, wind, { rudder: 0, trimDelta: 0, autoTrim: true }, 1 / 60, i / 60, 0, true);
  }
  assert(easyIrons.surge < 0.6, `easy mode must bleed speed in irons, got ${easyIrons.surge.toFixed(2)}`);
  assert(idle.surge > easyIrons.surge + 6.0,
    `beam reach must clearly beat irons in easy mode: ${idle.surge.toFixed(2)} vs ${easyIrons.surge.toFixed(2)}`);

  // Minimum steerage floor (~2.5 m/s) when out of irons or actively tacking
  const floorTest = createBoatState(Math.PI / 2);
  floorTest.surge = 0;
  for (let i = 0; i < 90; i++) {
    stepSailing(floorTest, wind, { rudder: 0, trimDelta: 0, autoTrim: true }, 1 / 60, i / 60, 0, true);
  }
  assert(floorTest.surge >= 2.0, `steerage floor should raise low surge when out of irons, got ${floorTest.surge.toFixed(2)}`);

  // Actively tacking in irons maintains steerage floor to carry through the turn
  const tackingIrons = createBoatState(Math.PI);
  tackingIrons.surge = 0;
  for (let i = 0; i < 90; i++) {
    stepSailing(tackingIrons, wind, { rudder: 1, trimDelta: 0, autoTrim: true }, 1 / 60, i / 60, 0, true);
  }
  assert(tackingIrons.surge >= 1.8 && tackingIrons.surge <= 2.8,
    `tacking in irons should keep steerage floor, got ${tackingIrons.surge.toFixed(2)}`);

  // Pro mode: goes dead in irons
  const hard = createBoatState(Math.PI);
  hard.surge = 0;
  for (let i = 0; i < 600; i++) {
    stepSailing(hard, wind, { rudder: 0, trimDelta: 0, autoTrim: true }, 1 / 60, i / 60, 0, false);
  }
  assert(hard.surge < 0.6, `normal mode should still go dead in irons, got ${hard.surge.toFixed(2)}`);
}

// Arcade guidance: when close to an upwind mark, aim straight at it.
{
  const boat = at(0, -150, Math.PI);
  assist.reset(boat, wind);
  const beat = assist.recommend(boat, wind, { x: 0, z: -200 }, true);
  assert(beat.beating && Math.abs(wrap(beat.heading - wind.from)) > Math.PI / 5,
    'guide must not point into irons 50 metres short of an upwind gate');
  boat.z = -195;
  const rec = assist.recommend(boat, wind, { x: 0, z: -200 }, true);
  assert(rec.approach, 'arcade should enter final approach near the mark');
  assert(Math.abs(wrap(rec.heading - Math.atan2(0, -50))) < 0.05,
    'arcade approach should point at the mark');
}

console.log('check-assist: ok');
