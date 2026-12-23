import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {
  MAX_AIR,
  DEFAULT_COURSE_ID,
  STUNT_COURSES,
  TRICK_LABELS,
  normalizeCourseId,
  getStuntCourse,
  segmentPassesRing,
  applyAirRefill,
  evaluateBullseye,
  computeComboScore,
  createArenaRun,
  summarizeTricks,
  formatTrickCallout,
} from '../stunt-arena.js';

test('defines 3 distinct bilingual stunt ring courses within runway apron geometry', () => {
  assert.equal(STUNT_COURSES.length, 3);
  const ids = STUNT_COURSES.map(c => c.id);
  assert.deepEqual(ids, ['low-needle', 'high-loop', 'golden-stairs']);
  for (const c of STUNT_COURSES) {
    assert.ok(c.name.length > 0 && c.nameEn.length > 0, `${c.id} has bilingual names`);
    assert.ok(c.desc.length > 0 && c.descEn.length > 0, `${c.id} has bilingual descriptions`);
    assert.ok(c.rings.length >= 5, `${c.id} has at least 5 sky hoops`);
    assert.ok(c.rings.some(r => r.kind === 'refill'), `${c.id} includes cyan air-refill hoops`);
    assert.ok(c.rings.some(r => r.kind === 'gold'), `${c.id} includes gold bonus hoops`);
    for (const r of c.rings) {
      assert.ok(r.x < -10 && r.x > -300, `${r.id} lies along achievable flight corridor`);
      assert.ok(r.y > 3.5 && r.y < 40, `${r.id} altitude stays clear of ground and reachable`);
      assert.ok(r.r >= 3.5 && r.r <= 5.0, `${r.id} radius stays fair and legible`);
      assert.ok(r.pts > 0, `${r.id} awards positive trick points`);
      if (r.kind === 'refill') assert.equal(r.airRefill, 20, `${r.id} restores 20% air`);
      else assert.equal(r.airRefill, 0, `${r.id} gold hoop does not refill air`);
    }
    const pad = c.bullseye;
    assert.ok(pad.innerRadius > 0 && pad.innerRadius < pad.outerRadius, `${c.id} concentric radii`);
    assert.ok(pad.outerRadius <= 12, `${c.id} fits cleanly within 24m tarmac apron`);
    assert.equal(pad.outerMult, 1.25);
    assert.equal(pad.innerMult, 1.5);
  }
});

test('normalizeCourseId and getStuntCourse handle unknown IDs and ramp-top shifts cleanly', () => {
  assert.equal(normalizeCourseId('high-loop'), 'high-loop');
  assert.equal(normalizeCourseId('unknown-course'), DEFAULT_COURSE_ID);
  assert.equal(normalizeCourseId(null), DEFAULT_COURSE_ID);

  const base = getStuntCourse('golden-stairs');
  const firstY = base.rings[0].y;
  const shifted = getStuntCourse('golden-stairs', { x: -15.3, y: 26.4 });
  assert.notEqual(shifted.rings[0].x, base.rings[0].x, 'Shifts X relative to taller ramp lip');
  assert.ok(shifted.rings[0].y > firstY, 'Shifts Y upward relative to taller ramp lip');
  assert.ok(shifted.bullseye.centerX < base.bullseye.centerX, 'Bullseye shifts with launch lip');
  assert.equal(base.rings[0].y, firstY, 'Canonical course remains unmutated');
});

test('segmentPassesRing detects high-speed swept crossings without tunneling', () => {
  const ring = { id: 't1', x: -50, y: 20, z: 0, r: 4.0 };

  // Fast step (40m in one substep) dead-center through the hoop.
  const hit = segmentPassesRing({ x: -30, y: 20, z: 0 }, { x: -70, y: 20, z: 0 }, ring);
  assert.ok(hit, 'High-speed pass-through must not tunnel');
  assert.equal(hit.x, -50);
  assert.ok(Math.abs(hit.t - 0.5) < 1e-6);
  assert.ok(hit.dist < 1e-6);

  // Diagonal pass intersecting inside radius at ring plane.
  const diag = segmentPassesRing({ x: -40, y: 24, z: -2 }, { x: -60, y: 16, z: 2 }, ring);
  assert.ok(diag, 'Diagonal pass intersects ring interior at x=-50');
  assert.ok(Math.abs(diag.y - 20) < 1e-6 && Math.abs(diag.z) < 1e-6);

  // Passing outside radius in Y or Z misses.
  assert.equal(segmentPassesRing({ x: -30, y: 24.5, z: 0 }, { x: -70, y: 24.5, z: 0 }, ring), null);
  assert.equal(segmentPassesRing({ x: -30, y: 20, z: 4.2 }, { x: -70, y: 20, z: 4.2 }, ring), null);

  // Margin widens effective acceptance boundary.
  assert.ok(segmentPassesRing({ x: -30, y: 24.3, z: 0 }, { x: -70, y: 24.3, z: 0 }, ring, 0.55));

  // Stopping before the plane misses.
  assert.equal(segmentPassesRing({ x: -30, y: 20, z: 0 }, { x: -45, y: 20, z: 0 }, ring), null);

  // Coplanar segment right on x = ring.x detects interior crossing.
  assert.ok(segmentPassesRing({ x: -50, y: 22, z: -1 }, { x: -50, y: 18, z: 1 }, ring));

  // Reverse direction (+X) still detects crossing.
  assert.ok(segmentPassesRing({ x: -70, y: 20, z: 0 }, { x: -30, y: 20, z: 0 }, ring));

  // Non-finite coordinates safely return null.
  assert.equal(segmentPassesRing({ x: NaN, y: 20, z: 0 }, { x: -70, y: 20, z: 0 }, ring), null);
});

test('applyAirRefill restores air reserve and strictly clamps to [0, MAX_AIR]', () => {
  assert.deepEqual(applyAirRefill(50, 20), { air: 70, gained: 20 });
  assert.deepEqual(applyAirRefill(92, 20), { air: MAX_AIR, gained: 8 });
  assert.deepEqual(applyAirRefill(100, 20), { air: MAX_AIR, gained: 0 });
  assert.deepEqual(applyAirRefill(-5, 20), { air: 20, gained: 20 });
  assert.deepEqual(applyAirRefill(40, -10), { air: 40, gained: 0 });
});

test('evaluateBullseye computes exact concentric tiers and rejects crashes', () => {
  const pad = STUNT_COURSES[0].bullseye;
  assert.equal(evaluateBullseye(pad.centerX, 0, pad, true).tier, 'bullseye');
  assert.equal(evaluateBullseye(pad.centerX, 0, pad, true).mult, 1.5);
  assert.equal(evaluateBullseye(pad.centerX + pad.innerRadius, 0, pad, true).tier, 'bullseye');
  assert.equal(evaluateBullseye(pad.centerX + pad.innerRadius + 0.5, 0, pad, true).tier, 'outer');
  assert.equal(evaluateBullseye(pad.centerX + pad.innerRadius + 0.5, 0, pad, true).mult, 1.25);
  assert.equal(evaluateBullseye(pad.centerX, pad.outerRadius, pad, true).tier, 'outer');
  // Radial distance combines X and Z offsets.
  assert.equal(evaluateBullseye(pad.centerX + 9, 9, pad, true).tier, 'miss');
  assert.equal(evaluateBullseye(pad.centerX + pad.outerRadius + 1, 0, pad, true).tier, 'miss');
  assert.equal(evaluateBullseye(pad.centerX, 0, pad, false).tier, 'miss');
  assert.equal(evaluateBullseye(pad.centerX, 0, pad, false).mult, 1);
});

test('createArenaRun chains hoops, air refills, multi-flips, inverted hang, low save, and bullseye', () => {
  const run = createArenaRun('high-loop', { ringMargin: 0 });
  const [refillRing, goldRing] = run.course.rings;

  // 1. Pass cyan air-refill ring (air 65 -> 85).
  const airState = { mode: 'air', x: refillRing.x - 10, y: refillRing.y, z: 0, roll: 0, pitch: 0, vy: 0, rw: 0, air: 65 };
  const r1 = run.step({ prevPos: { x: refillRing.x + 10, y: refillRing.y, z: 0 }, currPos: { x: airState.x, y: airState.y, z: 0 }, state: airState, dt: 1 / 240, rolls: 0 });
  assert.equal(r1.airRefill, 20);
  assert.equal(r1.airGained, 20);
  assert.equal(r1.nextAir, 85);
  assert.deepEqual(r1.events.map(e => e.kind), ['ring', 'airRefill']);

  // Passing same ring again does not double-collect.
  const r1Dup = run.step({ prevPos: { x: refillRing.x + 10, y: refillRing.y, z: 0 }, currPos: { x: refillRing.x - 10, y: refillRing.y, z: 0 }, state: airState, dt: 1 / 240, rolls: 0 });
  assert.equal(r1Dup.events.length, 0);

  // 2. Pass gold bonus ring + reach triple flip milestone.
  const gState = { mode: 'air', x: goldRing.x - 8, y: goldRing.y, z: 0, roll: 0, pitch: 0, vy: 0, rw: 0, air: 85 };
  const r2 = run.step({ prevPos: { x: goldRing.x + 8, y: goldRing.y, z: 0 }, currPos: { x: gState.x, y: gState.y, z: 0 }, state: gState, dt: 1 / 240, rolls: 3 });
  assert.ok(r2.events.some(e => e.kind === 'ring' && e.ring.id === goldRing.id));
  assert.ok(r2.events.some(e => e.kind === 'trick' && e.trick.type === 'flip'));
  assert.ok(r2.events.some(e => e.kind === 'trick' && e.trick.type === 'doubleFlip'));
  assert.ok(r2.events.some(e => e.kind === 'trick' && e.trick.type === 'tripleFlip'));

  // 3. Sustained inverted hang above 3m.
  const invState = { mode: 'air', x: -120, y: 15, z: 0, roll: Math.PI, pitch: 0, vy: 0, rw: 0, air: 70 };
  for (let i = 0; i < 12; i++) run.step({ prevPos: invState, currPos: invState, state: invState, dt: 0.05, rolls: 3 });
  assert.equal(run.snapshot().hasInvertedHang, true);

  // 4. Low-altitude recovery (<4m): steep/tilted then leveled out upright.
  const lowSteep = { mode: 'air', x: -290, y: 3.0, z: 0, roll: 0.8, pitch: 0, vy: -6.2, rw: 0.5, air: 40 };
  run.step({ prevPos: lowSteep, currPos: lowSteep, state: lowSteep, dt: 0.05, rolls: 3 });
  assert.equal(run.snapshot().hasLowSave, false, 'Low save waits until car levels out');
  const lowSaved = { mode: 'air', x: -300, y: 2.2, z: 0, roll: 0.08, pitch: 0, vy: -1.5, rw: 0.4, air: 35 };
  run.step({ prevPos: lowSteep, currPos: lowSaved, state: lowSaved, dt: 0.05, rolls: 3 });
  assert.equal(run.snapshot().hasLowSave, true, 'Low save triggers after leveling out below 4m');

  // 5. Bullseye landing multiplies final banked stunt score by 1.5.
  const snapBefore = run.snapshot();
  const finalSnap = run.finish({ win: true, x: run.course.bullseye.centerX, z: 0 });
  assert.equal(finalSnap.banked, true);
  assert.equal(finalSnap.bullseyeTier, 'bullseye');
  assert.equal(finalSnap.bullseyeMult, 1.5);
  const expected = computeComboScore(snapBefore.rawScore + 200, snapBefore.comboMult, 1.5);
  assert.equal(finalSnap.finalScore, expected.finalScore);
  assert.ok(finalSnap.finalScore > snapBefore.liveScore);

  // Bilingual formatting & summary helpers cover every recorded trick type.
  const tcSum = summarizeTricks(finalSnap.tricks, 'tc');
  const enSum = summarizeTricks(finalSnap.tricks, 'en');
  assert.ok(tcSum.length >= 6 && enSum.length === tcSum.length);
  for (const tr of finalSnap.tricks) {
    assert.ok(TRICK_LABELS[tr.type], `Known trick label for ${tr.type}`);
    assert.ok(formatTrickCallout(tr, 'tc').length > 0);
    assert.ok(formatTrickCallout(tr, 'en').length > 0);
  }
  assert.ok(formatTrickCallout({ type: 'tripleFlip', rolls: 4, pts: 650 }, 'en').includes('4×'));
});

test('crashes do not bank stunt score and gentle/high recoveries do not falsely trigger lowSave', () => {
  const run = createArenaRun('low-needle');
  // High altitude recovery (>4m) does not arm lowSave.
  const highTilt = { mode: 'air', x: -50, y: 12, z: 0, roll: 1.0, pitch: 0, vy: -8, rw: 0, air: 80 };
  run.step({ prevPos: highTilt, currPos: highTilt, state: highTilt, dt: 0.05, rolls: 0 });
  const lowCalm = { mode: 'air', x: -120, y: 2.5, z: 0, roll: 0.05, pitch: 0, vy: -1.5, rw: 0, air: 70 };
  run.step({ prevPos: highTilt, currPos: lowCalm, state: lowCalm, dt: 0.05, rolls: 1 });
  assert.equal(run.snapshot().hasLowSave, false);

  const crashSnap = run.finish({ win: false, x: run.course.bullseye.centerX, z: 0 });
  assert.equal(crashSnap.banked, false);
  assert.equal(crashSnap.bullseyeTier, 'miss');
  assert.equal(crashSnap.finalScore, 0);
  assert.ok(crashSnap.liveScore > 0, 'Unbanked liveScore remains available for crash feedback');
});

test('integrates cleanly with pure WallFlipSimulation physics and exposes debugState shape', () => {
  const garageCtx = {};
  vm.runInNewContext(fs.readFileSync(new URL('../vehicle-garage.js', import.meta.url), 'utf8'), garageCtx);
  const simApi = vm.runInNewContext(
    fs.readFileSync(new URL('../simulation.js', import.meta.url), 'utf8') + '\nWallFlipSimulation;',
    { window: garageCtx },
  );
  const sim = simApi.createSim({}, simApi.BASE);
  const run = createArenaRun('low-needle', { trackTop: simApi.track.top });
  const idle = { drive: false, suck: false, left: false, right: false };
  let target = null;

  for (let i = 0; i < 6000 && !sim.state.land && !sim.state.crash; i++) {
    const s = sim.state;
    const inp = { ...idle, drive: s.mode === 'road', suck: s.mode === 'road' && s.u > 0 };
    if (s.mode === 'air') {
      target ??= Math.ceil((s.roll - 1e-6) / (Math.PI * 2)) * Math.PI * 2;
      const err = s.roll + s.rw / simApi.BASE.ROLL_DAMP - target;
      if (Math.abs(err) > 0.015) { inp.left = err < 0 && s.air > 2; inp.right = err > 0 && s.air > 2; }
      else if (s.vy < -Math.max(0.3, Math.min(8, (s.y - 0.7) * 1.1)) && s.air > 1) inp.left = inp.right = true;
    }
    const prevPos = { x: s.x, y: s.y, z: s.z };
    sim.step(simApi.BASE.STEP, inp);
    if (s.mode === 'air') {
      const res = run.step({
        prevPos,
        currPos: { x: s.x, y: s.y, z: s.z },
        state: s,
        dt: simApi.BASE.STEP,
        rolls: Math.max(simApi.rollsCount(s.roll, s.roll0), s.rollsAccum || 0),
      });
      if (res.airGained > 0) s.air = Math.min(MAX_AIR, res.nextAir);
    }
  }
  assert.equal(sim.state.mode, 'landed');
  run.finish({ win: true, x: sim.state.land.x, z: sim.state.land.z });
  const dbg = run.debugState();
  assert.equal(dbg.courseId, 'low-needle');
  assert.equal(dbg.courses.length, 3);
  assert.equal(dbg.rings.length, 5);
  assert.ok(dbg.ringsPassed >= 1, `Real low-needle flight collected ${dbg.ringsPassed} hoop(s)`);
  assert.ok(dbg.finalScore > 0);
  assert.ok(dbg.banked === true);
});
