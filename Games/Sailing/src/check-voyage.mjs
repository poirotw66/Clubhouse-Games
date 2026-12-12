import assert from 'node:assert/strict';
import {createBoatState, createWind, stepSailing} from './sailing.js';
import {createMarkTracker} from './marks.js';
import {createAssist, steerTo} from './assist.js';
import {VOYAGES, makeVoyage, ISLANDS, tideAt, carryBoat, readLog, logVoyage} from './archipelago.js';

const blocked = {...ISLANDS[0], surge:8};
assert(carryBoat(blocked, {east:0}, 1/60));
assert(blocked.x > ISLANDS[0].x + ISLANDS[0].radius && blocked.surge < 8);
assert.deepEqual(readLog('not-an-object'), {});
assert.deepEqual(logVoyage({time:44,stars:2},50,false,3), {stars:3,record:{time:44,stars:3}});
assert.deepEqual(logVoyage({time:55,stars:3},38,true,0), {stars:1,record:{time:38,stars:3}});

for (const route of VOYAGES) {
  const course = makeVoyage(route);
  const boat = Object.assign(createBoatState(Math.PI), course.start, {surge:9});
  const wind = createWind(1, course.wind);
  for (const g of course.gates) g.halfWidth *= 1.25;
  const tracker = createMarkTracker(course.gates);
  const helm = createAssist();
  helm.reset(boat,wind);
  tracker.reset(boat);
  const dt = 1/60;
  let grounded = false, perfect = 0, time = 0;
  for (let n=1;n<=120*60 && tracker.nextGate;n++) {
    const t = n*dt;
    wind.update(t);
    wind.speed = wind.baseSpeed*.92+(wind.speed-wind.baseSpeed)*.15;
    wind.from = wind.baseFrom+(wind.from-wind.baseFrom)*.25;
    const sea = tideAt(route,time);
    const rudder = n <= 180 ? 0 : steerTo(boat, helm.recommend(boat,wind,tracker.nextGate,true).heading);
    stepSailing(boat, wind, {rudder, autoTrim:true, holdCourse:n>180}, dt,t,.45*sea.swell,true);
    if (n<=180) continue;
    time+=dt;
    if (carryBoat(boat,sea,dt)) grounded=true;
    const crossing=tracker.tryClear(boat);
    if (crossing?.perfect) {
      boat.surge=Math.min(20.5,boat.surge+4);
      perfect++;
    }
  }
  console.log(`Voyage ${route.id}: ${tracker.nextIndex} gates in ${time.toFixed(2)} s, ${perfect} perfect`);
  assert.equal(grounded, false, 'Guidance must take a safe route around islands');
  assert(perfect >= 2, 'Three stars must be achievable on every course');
  assert.equal(tracker.nextGate,null, 'A helmsman following the guidance must be able to finish');
}
