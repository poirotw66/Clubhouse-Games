import assert from 'node:assert/strict';
import {
  COURSE_IDS,
  COURSE_CONSTANTS,
  DEFAULT_COURSE_ID,
  COURSES,
  getCourse,
  getCourseWeather,
  buildCourseState,
  getWaterApproachInfo,
  stepCourseFeatures,
  triggerPerfectSurge,
} from './course-features.js';
import { CFG, makeHorseState } from './physics.js';

// 1. Featured course layouts & weather selection
{
  assert.deepEqual(COURSE_IDS, ['royal-meadow', 'rainy-fen', 'grand-derby']);
  assert.equal(getCourse('nonexistent').id, DEFAULT_COURSE_ID);
  assert.equal(getCourse('royal-meadow').nameEn, 'Royal Meadow');
  assert.equal(getCourse('rainy-fen').nameZh, '雨夜泥沼');
  assert.equal(getCourse('grand-derby').nameZh, '黃金大障礙');

  for (const id of COURSE_IDS) {
    const c = COURSES[id];
    assert.ok(c.hurdles.length >= 2 && c.hurdles.length <= 5, `${id} hurdle count within pool`);
    assert.ok(c.speedArches.length >= 1, `${id} should include speed arches`);
    assert.ok(c.carrots.length >= 3, `${id} should include carrots`);
    for (const x of [...c.hurdles, ...c.speedArches, ...c.carrots.map(k => k.x)]) {
      assert.ok(x > 4 && x < 49, `${id} position ${x} safely inside track`);
    }
    for (const w of c.waterJumps) {
      assert.ok(w.width >= 1.2 && w.width <= 1.8, `${id} water width clearable by jump arc`);
      assert.ok(c.hurdles.every(hx => Math.abs(hx - w.x) >= 2.5), `${id} water jump clear of hurdles`);
    }
    for (const m of c.mudPatches) {
      assert.ok(c.hurdles.every(hx => Math.abs(hx - m.x) >= m.width * 0.5 + 1.5), `${id} mud patch clear of hurdles`);
    }
  }

  assert.ok(COURSES['rainy-fen'].waterJumps.length === 2);
  assert.ok(COURSES['rainy-fen'].mudPatches.length === 2);
  assert.ok(COURSES['grand-derby'].hurdles.length > COURSES['royal-meadow'].hurdles.length);
  assert.equal(getCourseWeather('royal-meadow'), 'day');
  assert.equal(getCourseWeather('rainy-fen'), 'fen');
  assert.equal(getCourseWeather('grand-derby'), 'dusk');
  assert.equal(getCourseWeather('rainy-fen', true, 'day', false), 'day', 'Daily overrides course weather');
  assert.equal(getCourseWeather('rainy-fen', false, 'day', true), 'dusk', 'Sunset Cup uses dusk');
}

// 2. Water jump: clean airborne clear awards bonus & surge
{
  const state = buildCourseState('rainy-fen');
  const w = state.waterJumps[0];
  const horse = makeHorseState();
  horse.x = w.hedgeX - 1.5;
  assert.equal(getWaterApproachInfo(state, horse.x).inPerfectZone, true);

  horse.vx = 2.5;
  horse.y = COURSE_CONSTANTS.WATER_CLEAR_Y + 0.18;
  const events = [];
  for (horse.x = w.start - 0.1; horse.x <= w.end + 0.35; horse.x += 0.25) {
    events.push(...stepCourseFeatures(state, horse, 1 / 60).events);
  }
  assert.equal(events.some(e => e.type === 'water_splash'), false);
  assert.equal(events.filter(e => e.type === 'water_clear').length, 1);
  assert.equal(state.stats.waterCleared, 1);
  assert.equal(state.stats.waterSplashed, 0);
  assert.ok(state.surgeTimer > 0 && state.fovPunch > 0 && horse.vx > 2.5);
}

// 3. Water jump: grounded entry splashes & applies recoverable drag
{
  const state = buildCourseState('rainy-fen');
  const w = state.waterJumps[0];
  const horse = makeHorseState();
  horse.x = w.start + 0.1;
  horse.y = CFG.bodyY;
  horse.vx = 2.6;
  const beforeVx = horse.vx;
  const first = stepCourseFeatures(state, horse, 1 / 60);
  assert.equal(first.inWater, true);
  assert.ok(first.events.some(e => e.type === 'water_splash' && e.first));
  assert.ok(horse.vx < beforeVx, 'Water splash should apply immediate drag slowdown');

  for (let i = 0; i < 60; i++) {
    stepCourseFeatures(state, horse, 1 / 60);
  }
  assert.ok(horse.vx >= COURSE_CONSTANTS.WATER_MIN_SPEED, 'Water drag must remain recoverable');
  assert.equal(horse.fallPose, null, 'Water splash must not cause an instant crash');

  horse.x = w.end + 0.2;
  const exit = stepCourseFeatures(state, horse, 1 / 60);
  assert.equal(exit.inWater, false);
  assert.ok(exit.events.some(e => e.type === 'water_exit'));
  assert.equal(state.stats.waterCleared, 0);
  assert.equal(state.stats.waterSplashed, 1);
}

// 4. Mud patch: grounded drag + bounded forward pitch nudge vs clean aerial clear
{
  const state = buildCourseState('rainy-fen');
  const m = state.mudPatches[0];
  const horse = makeHorseState();
  horse.x = m.x;
  horse.y = CFG.bodyY;
  horse.vx = 2.5;
  const res = stepCourseFeatures(state, horse, 0.1);
  assert.equal(res.inMud, true);
  assert.ok(res.events.some(e => e.type === 'mud_enter'));
  assert.ok(horse.vx < 2.5, 'Mud should slow grounded horse');
  assert.ok(horse.pitchV < 0, 'Mud should gently nudge pitch forward (negative pitchV)');
  assert.equal(state.stats.mudHits, 1);

  // Respect pitch floor so mud cannot unfairly flip an already nose-down horse
  horse.pitch = COURSE_CONSTANTS.MUD_PITCH_FLOOR - 0.05;
  horse.pitchV = 0;
  stepCourseFeatures(state, horse, 0.1);
  assert.equal(horse.pitchV, 0, 'Mud pitch nudge stops beyond MUD_PITCH_FLOOR');

  // Jumping over the second mud patch earns clean mud_clear
  const m2 = state.mudPatches[1];
  horse.y = COURSE_CONSTANTS.MUD_CLEAR_Y + 0.15;
  horse.x = m2.x;
  assert.equal(stepCourseFeatures(state, horse, 0.05).inMud, false);
  horse.x = m2.end + 0.2;
  const clearEv = stepCourseFeatures(state, horse, 0.05).events;
  assert.ok(clearEv.some(e => e.type === 'mud_clear'));
  assert.equal(state.stats.mudCleared, 1);
}

// 5. Speed arch & carrot collection (ground vs aerial over water)
{
  const state = buildCourseState('royal-meadow');
  const horse = makeHorseState();
  horse.vx = 2.0;
  horse.y = CFG.bodyY;
  const archX = state.speedArches[0].x;
  horse.x = archX;
  const r1 = stepCourseFeatures(state, horse, 1 / 60);
  assert.ok(r1.events.some(e => e.type === 'arch_boost' && e.fever > 0));
  assert.equal(state.stats.archesHit, 1);
  assert.ok(horse.vx > 2.4 && state.fovPunch > 3);
  // Single trigger only
  const r2 = stepCourseFeatures(state, horse, 1 / 60);
  assert.equal(r2.events.some(e => e.type === 'arch_boost'), false);

  // Ground carrot pickup
  const groundCarrot = state.carrots[0];
  horse.x = groundCarrot.x;
  horse.y = CFG.bodyY;
  const rc = stepCourseFeatures(state, horse, 1 / 60);
  assert.ok(rc.events.some(e => e.type === 'carrot_collect' && e.fever > 0));
  assert.equal(state.stats.carrotsCollected, 1);

  // Aerial carrot above water jump requires jumping height
  const fen = buildCourseState('rainy-fen');
  const aerial = fen.carrots.find(c => c.y > 1.45);
  assert.ok(aerial, 'rainy-fen has an aerial carrot over a water jump');
  const runner = makeHorseState();
  runner.x = aerial.x;
  runner.y = CFG.bodyY;
  stepCourseFeatures(fen, runner, 1 / 60);
  assert.equal(aerial.collected, false, 'Grounded horse skips aerial carrot');
  runner.y = 1.48;
  stepCourseFeatures(fen, runner, 1 / 60);
  assert.equal(aerial.collected, true, 'Jumping horse collects aerial carrot');
  assert.equal(fen.stats.carrotsCollected, 1);
}

// 6. Rival slipstream drafting window
{
  const state = buildCourseState('royal-meadow');
  const horse = makeHorseState();
  horse.x = 10;
  horse.vx = 1.8;

  // Outside window (too far behind)
  assert.equal(stepCourseFeatures(state, horse, 0.1, { rival: { active: true, x: 19, fallen: false } }).drafting, false);
  // Outside window (well ahead)
  assert.equal(stepCourseFeatures(state, horse, 0.1, { rival: { active: true, x: 8, fallen: false } }).drafting, false);
  // Rival fallen
  assert.equal(stepCourseFeatures(state, horse, 0.1, { rival: { active: true, x: 13, fallen: true } }).drafting, false);
  // Inside slipstream window
  const beforeVx = horse.vx;
  const d1 = stepCourseFeatures(state, horse, 0.25, { rival: { active: true, x: 13.5, fallen: false } });
  assert.equal(d1.drafting, true);
  assert.ok(d1.events.some(e => e.type === 'draft_start'));
  assert.ok(horse.vx > beforeVx, 'Drafting grants speed lift');
  assert.ok(state.stats.draftSeconds > 0);
  assert.ok(state.draftMeter > 0);
  // Exiting slipstream
  const d2 = stepCourseFeatures(state, horse, 0.1, { rival: { active: true, x: 20, fallen: false } });
  assert.equal(d2.drafting, false);
  assert.ok(d2.events.some(e => e.type === 'draft_end'));
}

// 7. Perfect hurdle surge & framerate-independent decay
{
  const state = buildCourseState('grand-derby');
  const horse = makeHorseState();
  horse.vx = 2.0;
  const triggered = triggerPerfectSurge(state);
  assert.equal(triggered.type, 'perfect_surge');
  assert.equal(state.stats.perfectSurges, 1);
  assert.ok(state.stats.maxSurgeKmh > 0);
  const startPeak = state.currentSurgeKmh;
  for (let i = 0; i < 120; i++) {
    stepCourseFeatures(state, horse, CFG.STEP);
  }
  assert.ok(state.currentSurgeKmh > 0 && state.currentSurgeKmh < startPeak, 'Surge decays smoothly at 240 Hz');
  assert.ok(horse.vx > 2.35, 'Active surge accelerates the horse');
}

// 8. Disabled mode (Practice / Sunset Cup) keeps course inert
{
  const state = buildCourseState('rainy-fen', { enabled: false });
  assert.equal(state.waterJumps.length, 0);
  assert.equal(state.mudPatches.length, 0);
  assert.equal(state.speedArches.length, 0);
  assert.equal(state.carrots.length, 0);
  const horse = makeHorseState();
  horse.x = 25;
  horse.vx = 2.2;
  const res = stepCourseFeatures(state, horse, 0.1, { rival: { active: true, x: 27, fallen: false } });
  assert.equal(res.events.length, 0);
  assert.equal(res.drafting, false);
  assert.equal(res.inWater, false);
  assert.equal(res.inMud, false);
  assert.equal(horse.vx, 2.2);
}

console.log('check-course-features: ok (3 featured courses, water clear/splash drag, mud drag/pitch nudge, speed arches, ground/aerial carrots, rival drafting, perfect surge, disabled mode)');
