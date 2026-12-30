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
  predictLandingPoint,
  evaluateStuntGrade,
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

test('predictLandingPoint solves airborne ballistic impact, angle wrap, and levelSafe thresholds', () => {
  // Invalid / null / on-ramp / near-ground states return valid: false.
  const empty = predictLandingPoint(null);
  assert.equal(empty.valid, false);
  assert.equal(empty.x, 0);
  assert.equal(empty.timeToImpact, 0);
  assert.equal(empty.impactSpeedMs, 0);
  assert.equal(empty.impactSpeedKmh, 0);
  assert.equal(empty.tiltDeg, 0);
  assert.equal(empty.levelSafe, true);

  const onRamp = predictLandingPoint({ x: -12, y: 15, vx: -20, vy: 8, theta: 0.1, onRamp: true });
  assert.equal(onRamp.valid, false);
  assert.equal(onRamp.x, -12);
  assert.ok(Math.abs(onRamp.tiltDeg - (0.1 * 180) / Math.PI) < 1e-6);
  assert.equal(onRamp.levelSafe, true);

  const roadMode = predictLandingPoint({ x: -6, y: 12, vx: -15, vy: 5, roll: 0.5, mode: 'road' });
  assert.equal(roadMode.valid, false);
  assert.equal(roadMode.levelSafe, false);

  const lowAlt = predictLandingPoint({ x: -80, y: 0.15, vx: -10, vy: -2, theta: Math.PI / 6, onRamp: false });
  assert.equal(lowAlt.valid, false);
  assert.ok(Math.abs(lowAlt.tiltDeg - 30) < 1e-6);
  assert.equal(lowAlt.levelSafe, false);

  const nonFinite = predictLandingPoint({ x: -10, y: 10, vx: NaN, vy: 0, theta: 0 });
  assert.equal(nonFinite.valid, false);
  assert.equal(nonFinite.x, -10);

  // Apex drop (vy = 0) with flat state: y = 2m, g = 9.81 -> impactVy = sqrt(39.24) ≈ 6.264 m/s <= 7.5.
  const apexFlat = predictLandingPoint({ x: -50, y: 2, vx: -10, vy: 0, theta: (10 * Math.PI) / 180, onRamp: false }, 9.81);
  const expectedT = Math.sqrt((2 * 2) / 9.81);
  const expectedVy = Math.sqrt(2 * 9.81 * 2);
  assert.equal(apexFlat.valid, true);
  assert.ok(Math.abs(apexFlat.timeToImpact - expectedT) < 1e-6);
  assert.ok(Math.abs(apexFlat.x - (-50 + -10 * expectedT)) < 1e-6);
  assert.ok(Math.abs(apexFlat.impactSpeedMs - expectedVy) < 1e-6);
  assert.ok(Math.abs(apexFlat.impactSpeedKmh - expectedVy * 3.6) < 1e-6);
  assert.ok(Math.abs(apexFlat.tiltDeg - 10) < 1e-6);
  assert.equal(apexFlat.levelSafe, true);

  // Same safe descent speed, but tilt > 14° fails levelSafe.
  const tilted = predictLandingPoint({ x: -50, y: 2, vx: -10, vy: 0, theta: (15 * Math.PI) / 180, onRamp: false }, 9.81);
  assert.equal(tilted.valid, true);
  assert.equal(tilted.levelSafe, false);

  // High altitude drop -> impactSpeedMs > 7.5 fails levelSafe even when level.
  const fastDrop = predictLandingPoint({ x: -40, y: 10, vx: -20, vy: 5, theta: 0, onRamp: false }, 9.81);
  const tFast = (5 + Math.sqrt(25 + 2 * 9.81 * 10)) / 9.81;
  assert.equal(fastDrop.valid, true);
  assert.ok(Math.abs(fastDrop.timeToImpact - tFast) < 1e-6);
  assert.ok(fastDrop.impactSpeedMs > 7.5);
  assert.equal(fastDrop.levelSafe, false);

  // Nested pos/vel form and multi-turn theta wrapping into [0, 180].
  const nested = predictLandingPoint({
    pos: { x: -30, y: 20 },
    vel: { x: -25, y: 10 },
    theta: 2 * Math.PI - (5 * Math.PI) / 180,
    onRamp: false,
  });
  assert.equal(nested.valid, true);
  assert.ok(Math.abs(nested.tiltDeg - 5) < 1e-6);
  assert.ok(nested.x < -100);

  const upsideDown = predictLandingPoint({ x: -10, y: 5, vx: -10, vy: 0, theta: 3 * Math.PI });
  assert.ok(Math.abs(upsideDown.tiltDeg - 180) < 1e-6);
  assert.equal(upsideDown.levelSafe, false);

  const wrapNeg = predictLandingPoint({ x: -10, y: 5, vx: -10, vy: 0, theta: -Math.PI * 1.5 });
  assert.ok(Math.abs(wrapNeg.tiltDeg - 90) < 1e-6);
});

test('evaluateStuntGrade classifies all 6 podium grades S+, S, A, B, C, and D accurately', () => {
  // D: unbanked crash regardless of score or bullseye.
  assert.deepEqual(
    evaluateStuntGrade({ finalScore: 5000, ringsPassed: 5, ringsTotal: 5, bullseyeTier: 'gold', banked: false }),
    { grade: 'D', color: '#f87171', titleTc: '墜毀未入帳', titleEn: 'CRASHED' },
  );

  // S+: by raw score >= 4200 and by gold/bullseye full sweep >= 3000.
  assert.deepEqual(
    evaluateStuntGrade({ finalScore: 4200, ringsPassed: 1, ringsTotal: 5, bullseyeTier: null, banked: true }),
    { grade: 'S+', color: '#fde047', titleTc: '傳奇特技王', titleEn: 'LEGENDARY APEX' },
  );
  assert.equal(
    evaluateStuntGrade({ finalScore: 3000, ringsPassed: 3, ringsTotal: 3, bullseyeTier: 'gold', banked: true }).grade,
    'S+',
  );
  assert.equal(
    evaluateStuntGrade({ finalScore: 3100, ringsPassed: 5, ringsTotal: 5, bullseyeTier: 'bullseye', banked: true }).grade,
    'S+',
  );

  // S: by score >= 2800 or gold/bullseye + >= 2 rings.
  assert.deepEqual(
    evaluateStuntGrade({ finalScore: 2800, ringsPassed: 0, ringsTotal: 5, bullseyeTier: null, banked: true }),
    { grade: 'S', color: '#38bdf8', titleTc: '大師級演出', titleEn: 'MASTER STUNT' },
  );
  assert.equal(
    evaluateStuntGrade({ finalScore: 1500, ringsPassed: 2, ringsTotal: 5, bullseyeTier: 'gold', banked: true }).grade,
    'S',
  );

  // A: by score >= 1700 or any bullseye hit + >= 1 ring (but 'miss' does not promote).
  assert.deepEqual(
    evaluateStuntGrade({ finalScore: 1700, ringsPassed: 0, ringsTotal: 5, bullseyeTier: null, banked: true }),
    { grade: 'A', color: '#4ade80', titleTc: '精準完賽', titleEn: 'ACE PILOT' },
  );
  assert.equal(
    evaluateStuntGrade({ finalScore: 600, ringsPassed: 1, ringsTotal: 5, bullseyeTier: 'outer', banked: true }).grade,
    'A',
  );
  assert.equal(
    evaluateStuntGrade({ finalScore: 600, ringsPassed: 1, ringsTotal: 5, bullseyeTier: 'miss', banked: true }).grade,
    'C',
  );

  // B: score >= 900.
  assert.deepEqual(
    evaluateStuntGrade({ finalScore: 900, ringsPassed: 0, ringsTotal: 5, bullseyeTier: null, banked: true }),
    { grade: 'B', color: '#a78bfa', titleTc: '穩健落地', titleEn: 'CLEAN FLIGHT' },
  );

  // C: banked low score < 900.
  assert.deepEqual(
    evaluateStuntGrade({ finalScore: 300, ringsPassed: 0, ringsTotal: 5, bullseyeTier: null, banked: true }),
    { grade: 'C', color: '#94a3b8', titleTc: '安全抵達', titleEn: 'SAFE TOUCHDOWN' },
  );
});

test('createArenaRun awards perfectApex, cleanSweep, butterTouchdown, and finish().grade', () => {
  const run = createArenaRun('low-needle', { ringMargin: 0 });

  // Flip below y=22 or with |vy| > 2.8 does NOT trigger perfectApex.
  const lowFlipState = { mode: 'air', x: -10, y: 18, z: 0, roll: 0, pitch: 0, vy: 0.5, rw: 0, air: 90 };
  const rLow = run.step({ prevPos: lowFlipState, currPos: lowFlipState, state: lowFlipState, dt: 1 / 60, rolls: 1 });
  assert.equal(rLow.events.some(e => e.key === 'perfectApex'), false);
  assert.equal(run.snapshot().hasPerfectApex, false);

  const fastFlipState = { mode: 'air', x: -15, y: 26, z: 0, roll: 0, pitch: 0, vy: 5.0, rw: 0, air: 85 };
  const rFast = run.step({ prevPos: fastFlipState, currPos: fastFlipState, state: fastFlipState, dt: 1 / 60, rolls: 2 });
  assert.equal(rFast.events.some(e => e.key === 'perfectApex'), false);
  assert.equal(run.snapshot().hasPerfectApex, false);

  // Flip completing near apex (y >= 22 && |vy| <= 2.8) awards perfectApex (+350 pts, +0.2 mult) once.
  const beforeApex = run.snapshot();
  const apexState = { mode: 'air', x: -20, y: 24.5, z: 0, roll: 0, pitch: 0, vy: -2.1, rw: 0, air: 80 };
  const rApex = run.step({ prevPos: apexState, currPos: apexState, state: apexState, dt: 1 / 60, rolls: 3 });
  const apexEv = rApex.events.find(e => e.key === 'perfectApex');
  assert.ok(apexEv, 'perfectApex event emitted near apex');
  assert.equal(apexEv.label, '頂點翻滾');
  assert.equal(apexEv.en, 'PERFECT APEX');
  assert.equal(apexEv.points, 350);
  assert.equal(apexEv.trick.type, 'perfectApex');
  assert.equal(run.snapshot().hasPerfectApex, true);
  // Triple flip (+450, +0.75) + perfectApex (+350, +0.20)
  assert.equal(run.snapshot().rawScore, beforeApex.rawScore + 450 + 350);
  assert.ok(Math.abs(run.snapshot().comboMult - (beforeApex.comboMult + 0.95)) < 1e-6);

  // Subsequent apex flip does NOT double-award perfectApex.
  const rApex2 = run.step({ prevPos: apexState, currPos: apexState, state: apexState, dt: 1 / 60, rolls: 4 });
  assert.equal(rApex2.events.some(e => e.key === 'perfectApex'), false);

  // Collect all 5 rings on low-needle to trigger cleanSweep (+500 pts, +0.25 mult).
  let sweepEv = null;
  for (const ring of run.course.rings) {
    const st = { mode: 'air', x: ring.x - 5, y: ring.y, z: 0, roll: 0, pitch: 0, vy: -4, rw: 0, air: 60 };
    const res = run.step({
      prevPos: { x: ring.x + 5, y: ring.y, z: 0 },
      currPos: { x: ring.x - 5, y: ring.y, z: 0 },
      state: st,
      dt: 1 / 60,
      rolls: 4,
    });
    const found = res.events.find(e => e.key === 'cleanSweep');
    if (found) sweepEv = found;
  }
  assert.ok(sweepEv, 'cleanSweep event emitted upon collecting all course rings');
  assert.equal(sweepEv.label, '全環制霸');
  assert.equal(sweepEv.en, 'CLEAN SWEEP');
  assert.equal(sweepEv.points, 500);
  assert.equal(run.snapshot().hasCleanSweep, true);
  assert.equal(run.snapshot().ringsPassed, run.course.rings.length);

  // Positional finish(landedX, safe, opts) awards butterTouchdown (+250) and returns S+ grade.
  const beforeFinish = run.snapshot();
  const summary = run.finish(run.course.bullseye.centerX, true, { tiltDeg: -4.2, descentKmh: 9.5 });
  assert.equal(summary.banked, true);
  assert.equal(summary.bullseyeTier, 'bullseye');
  assert.equal(summary.butterTouchdown, true);
  assert.ok(summary.tricks.some(tr => tr.type === 'butterTouchdown' && tr.pts === 250));
  const expectedScore = computeComboScore(beforeFinish.rawScore + 200 + 250, beforeFinish.comboMult, 1.5);
  assert.equal(summary.finalScore, expectedScore.finalScore);
  assert.equal(summary.grade.grade, 'S+');
  assert.equal(summary.grade.titleEn, 'LEGENDARY APEX');
  assert.ok(formatTrickCallout({ type: 'perfectApex', pts: 350 }, 'en').includes('PERFECT APEX'));
  assert.ok(formatTrickCallout({ type: 'cleanSweep', pts: 500 }, 'tc').includes('全環制霸'));
  assert.ok(formatTrickCallout({ type: 'butterTouchdown', pts: 250 }, 'en').includes('BUTTER TOUCHDOWN'));

  // Reject butterTouchdown when tilt or descent exceeds thresholds or when crashed.
  const roughRun = createArenaRun('low-needle');
  const roughSummary = roughRun.finish({ win: true, x: 0, z: 0, tiltDeg: 8, descentKmh: 10 });
  assert.equal(roughSummary.butterTouchdown, false);
  assert.equal(roughSummary.grade.grade, 'C');

  const crashRun = createArenaRun('low-needle');
  const crashSummary = crashRun.finish(crashRun.course.bullseye.centerX, false, { tiltDeg: 1, descentKmh: 5 });
  assert.equal(crashSummary.butterTouchdown, false);
  assert.equal(crashSummary.banked, false);
  assert.equal(crashSummary.grade.grade, 'D');
});

