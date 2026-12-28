/**
 * Direct production verification for Cyber Neon Rush depth systems:
 * obstacle collision profiles, procedural obstacle generation distributions,
 * jump/dash clearance mechanics, progression economy, upgrade curves,
 * deterministic daily mission rotation, and meta save validation.
 *
 * Imports directly from production TypeScript modules.
 */
import assert from 'node:assert/strict';
import {
  canClearObstacle,
  collisionProfile,
  dashCanBypassObstacle,
  hitsObstacle,
  isSmashableBySlam,
  pickObstacleKind,
} from './obstacleProfile.ts';
import {
  COMBO_DECAY_SEC,
  EMP_COST,
  LANE_WIDTH,
  NEAR_MISS_WINDOW,
  OVERDRIVE_DURATION,
  PERFECT_MISS_WINDOW,
  PURSUIT_EMP_PUSH,
  SLAM_SHATTER_CHARGE,
} from './constants.ts';
import {
  PURSUIT_CONTRACTS,
  applyPursuitEmp,
  getPursuitContract,
  pursuitContractRecord,
  pursuitRecord,
  startPursuit,
  tickPursuitAirstrike,
} from './pursuit.ts';
import { createGameWorld } from './GameWorld.ts';
import {
  createScoreState,
  loadBests,
  persistBests,
  registerNearMiss,
  registerSmash,
  tickScoreTimers,
} from './scoreSystem.ts';
import {
  COSMETIC_CATALOG,
  MISSION_POOL,
  UPGRADE_COST,
  UPGRADE_MAX,
  applyRunToMissions,
  clampInt,
  creditsFromRun,
  dashCooldownSec,
  defaultMeta,
  getChassisStats,
  hashDay,
  magnetRange,
  nearMissScoreMul,
  pickMissionsForDate,
  powerDurationMul,
  recordRunEnd,
} from './progress.ts';
import { ZONES, ZONE_LENGTH, getZoneAt } from './zones.ts';

// ── 1) Real Obstacle Collision Profiles ──────────────────────────────────────
assert.equal(collisionProfile('cone'), 'jumpable');
assert.equal(collisionProfile('lowBarrier'), 'jumpable');
assert.equal(collisionProfile('slideBar'), 'slideable');
assert.equal(collisionProfile('barrier'), 'solid');
assert.equal(collisionProfile('highGate'), 'solid');
assert.equal(collisionProfile('drone'), 'solid');

// ── 2) Procedural Obstacle Progression & Distributions ───────────────────────
{
  // Early stretch (progress < 0.2): only cone, barrier, drone
  const earlyKinds = new Set();
  for (let i = 0; i < 100; i++) {
    earlyKinds.add(pickObstacleKind(() => (i % 100) / 100, 0.1));
  }
  assert.ok(earlyKinds.has('cone'), 'early run should spawn cones');
  assert.ok(earlyKinds.has('barrier'), 'early run should spawn barriers');
  assert.ok(earlyKinds.has('drone'), 'early run should spawn drones');
  assert.ok(!earlyKinds.has('slideBar'), 'early run should not spawn slide bars');
  assert.ok(!earlyKinds.has('highGate'), 'early run should not spawn high gates');

  // Mid stretch (progress 0.2 - 0.45): introduces lowBarrier, slideBar
  const midKinds = new Set();
  for (let i = 0; i < 100; i++) {
    midKinds.add(pickObstacleKind(() => (i % 100) / 100, 0.35));
  }
  assert.ok(midKinds.has('lowBarrier'), 'mid run should introduce low barriers');
  assert.ok(midKinds.has('slideBar'), 'mid run should introduce slide bars');
  assert.ok(!midKinds.has('highGate'), 'mid run should not yet spawn high gates');

  // Late stretch (progress >= 0.45): all profiles including highGate
  const lateKinds = new Set();
  for (let i = 0; i < 200; i++) {
    lateKinds.add(pickObstacleKind(() => (i % 100) / 100, 0.8));
  }
  assert.ok(lateKinds.has('slideBar'), 'late patterns should include slide bars');
  assert.ok(lateKinds.has('highGate'), 'late patterns should include high gates');
  assert.ok(lateKinds.has('lowBarrier'), 'late patterns should include low barriers');
  assert.ok(lateKinds.has('barrier'), 'late patterns should include barriers');
  assert.ok(lateKinds.has('drone'), 'late patterns should include drones');
}

// ── 3) Action Clearance & Collision Logic ────────────────────────────────────
{
  // Jumping clears jumpable obstacles only
  assert.equal(hitsObstacle('cone', { jumping: true, dashing: false }), false);
  assert.equal(hitsObstacle('lowBarrier', { jumping: true, dashing: false }), false);
  assert.equal(hitsObstacle('slideBar', { jumping: true, dashing: false }), true);
  assert.equal(hitsObstacle('barrier', { jumping: true, dashing: false }), true);
  assert.equal(hitsObstacle('highGate', { jumping: true, dashing: false }), true);
  assert.equal(hitsObstacle('drone', { jumping: true, dashing: false }), true);

  // Dashing clears slideable obstacles only
  assert.equal(hitsObstacle('slideBar', { jumping: false, dashing: true }), false);
  assert.equal(hitsObstacle('cone', { jumping: false, dashing: true }), true);
  assert.equal(hitsObstacle('barrier', { jumping: false, dashing: true }), true);
  assert.equal(hitsObstacle('highGate', { jumping: false, dashing: true }), true);
  assert.equal(hitsObstacle('drone', { jumping: false, dashing: true }), true);

  // Standing still hits all obstacles
  assert.equal(hitsObstacle('cone', { jumping: false, dashing: false }), true);
  assert.equal(hitsObstacle('slideBar', { jumping: false, dashing: false }), true);
  assert.equal(hitsObstacle('barrier', { jumping: false, dashing: false }), true);

  // Solid obstacles cannot be cleared by jump or dash
  assert.equal(canClearObstacle('barrier', { jumping: true, dashing: true }), false);
  assert.equal(canClearObstacle('highGate', { jumping: true, dashing: true }), false);
  assert.equal(canClearObstacle('drone', { jumping: true, dashing: true }), false);

  // Dash i-frame boundaries: dash cannot bypass solid barriers/highGates/drones
  assert.equal(dashCanBypassObstacle('barrier'), false, 'dash iframe cannot bypass solid barrier');
  assert.equal(dashCanBypassObstacle('highGate'), false, 'dash iframe cannot bypass solid high gate');
  assert.equal(dashCanBypassObstacle('drone'), false, 'dash iframe cannot bypass solid drone');
  assert.equal(dashCanBypassObstacle('slideBar'), true, 'slideBar is bypassed cleanly by dash');
  assert.equal(dashCanBypassObstacle('cone'), true, 'cone is non-solid');
  assert.equal(dashCanBypassObstacle('lowBarrier'), true, 'lowBarrier is non-solid');
}

// ── 4) Progression Economy & Upgrade Curves ──────────────────────────────────
{
  // Credit calculation formula
  assert.equal(creditsFromRun({ score: 0, avoids: 0, pickups: 0, powerups: 0 }), 0);
  const payout = creditsFromRun({ score: 450, avoids: 5, pickups: 2, powerups: 1 });
  // 450 / 45 = 10 + 5*2(10) + 2*3(6) + 1*8(8) = 34
  assert.equal(payout, 34);

  // Dash cooldown upgrade curve
  assert.equal(dashCooldownSec(0), 2.6);
  assert.ok(dashCooldownSec(1) < dashCooldownSec(0));
  assert.ok(dashCooldownSec(3) <= 1.4);
  assert.ok(dashCooldownSec(3) >= 1.1, 'dash cooldown must respect minimum clamp');

  // Power duration curve
  assert.equal(powerDurationMul(0), 1.0);
  assert.ok(powerDurationMul(1) > powerDurationMul(0));
  assert.ok(powerDurationMul(3) > 1.8);

  // Near miss score bonus curve
  assert.equal(nearMissScoreMul(0), 1.0);
  assert.ok(nearMissScoreMul(2) > 1.4);

  // Magnet range curve
  assert.equal(magnetRange(0, false), 0);
  assert.ok(magnetRange(0, true) > 3.0);
  assert.ok(magnetRange(2, true) > magnetRange(0, true));

  // Upgrade catalog definitions & cost consistency
  for (const [id, maxLevel] of Object.entries(UPGRADE_MAX)) {
    const costs = UPGRADE_COST[id];
    assert.equal(costs.length, maxLevel, `cost array length for ${id} must match max level ${maxLevel}`);
    for (const cost of costs) {
      assert.ok(cost > 0, `upgrade cost must be positive for ${id}`);
    }
  }

  // Cosmetics catalog
  assert.ok('cyan' in COSMETIC_CATALOG, 'cyan must exist');
  assert.equal(COSMETIC_CATALOG.cyan.cost, 0, 'starter cyan skin must be free');
  for (const [id, cosmetic] of Object.entries(COSMETIC_CATALOG)) {
    assert.ok(typeof cosmetic.name === 'string' && cosmetic.name.length > 0, `cosmetic ${id} must have name`);
    assert.ok(cosmetic.cost >= 0, `cosmetic ${id} must have non-negative cost`);
  }
}

// ── 5) Daily Mission Pool & Deterministic Rotation ───────────────────────────
{
  assert.ok(MISSION_POOL.length >= 8, 'mission pool must contain at least 8 mission definitions');
  const poolIds = new Set(MISSION_POOL.map((m) => m.id));
  assert.equal(poolIds.size, MISSION_POOL.length, 'all mission IDs in pool must be distinct');

  // Hash determinism
  assert.equal(hashDay('2026-10-19'), hashDay('2026-10-19'));
  assert.notEqual(hashDay('2026-10-19'), hashDay('2026-10-20'));

  // Stable day missions
  const dayA1 = pickMissionsForDate('2026-10-19');
  const dayA2 = pickMissionsForDate('2026-10-19');
  assert.equal(dayA1.length, 3);
  assert.deepEqual(
    dayA1.map((m) => m.id),
    dayA2.map((m) => m.id),
    'same day missions must be stable and deterministic',
  );

  // Verify missions rotate across different calendar dates
  const sets = new Set();
  for (let m = 1; m <= 12; m++) {
    for (const day of [1, 10, 20, 28]) {
      const key = `2026-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      sets.add(pickMissionsForDate(key).map((x) => x.id).join(','));
    }
  }
  assert.ok(sets.size >= 5, `missions should rotate across dates, got ${sets.size} unique sets`);
}

// ── 6) Meta Save Parsing, Clamping & Progress Application ────────────────────
{
  // clampInt robustness
  assert.equal(clampInt('invalid', 0, 10, 3), 3);
  assert.equal(clampInt(null, 0, 10, 5), 5);
  assert.equal(clampInt(99, 0, 3, 0), 3);
  assert.equal(clampInt(-5, 0, 3, 0), 0);
  assert.equal(clampInt(2.7, 0, 10, 0), 2);

  // defaultMeta integrity
  const meta = defaultMeta();
  assert.equal(meta.credits, 0);
  assert.equal(meta.equippedCosmetic, 'cyan');
  assert.deepEqual(meta.unlockedCosmetics, ['cyan']);
  assert.equal(meta.missions.length, 3);

  // applyRunToMissions progress tracking
  const updated = applyRunToMissions(meta, {
    nearMiss: 5,
    perfect: 2,
    distance: 350,
    credits: 40,
    powerups: 2,
    fever: 1,
    dash: 3,
    score: 1500,
  });
  assert.ok(updated.missions.length === 3);
  for (const m of updated.missions) {
    if (m.kind === 'nearMiss') assert.equal(m.progress, 5);
    if (m.kind === 'fever') assert.equal(m.progress, 1);
  }
}

// ── 7) Near-Miss Precision, Mid-Jump Fast-Fall & Input Buffering ─────────────
{
  // Near-miss window tightening verification:
  // Cruising down an adjacent lane gives lateral distance = LANE_WIDTH = 2.4.
  // Since NEAR_MISS_WINDOW is tightened to 2.0, adjacent-lane cruising never auto-procs near-miss.
  assert.ok(NEAR_MISS_WINDOW < LANE_WIDTH, 'NEAR_MISS_WINDOW must be smaller than LANE_WIDTH');
  assert.ok(LANE_WIDTH - NEAR_MISS_WINDOW >= 0.35, 'comfortable margin preventing passive adjacent lane farming');

  // Verify that a cruising adjacent lane pass does not satisfy near-miss window
  const cruisingAdjacentLateral = LANE_WIDTH; // 2.4
  assert.equal(cruisingAdjacentLateral < NEAR_MISS_WINDOW, false, 'cruising down adjacent lane must not satisfy near-miss window');

  // Verify that an active swerve or same-lane clearance within window satisfies it
  const activeSwerveLateral = 1.8;
  assert.equal(activeSwerveLateral < NEAR_MISS_WINDOW, true, 'tight swerve within 2.0m qualifies for near-miss');

  // Dash vs Solid obstacle collision verification
  assert.equal(hitsObstacle('barrier', { dashing: true }), true, 'dashing into solid barrier still hits');
  assert.equal(hitsObstacle('highGate', { dashing: true }), true, 'dashing into high gate still hits');
  assert.equal(hitsObstacle('drone', { dashing: true }), true, 'dashing into drone still hits');
  assert.equal(hitsObstacle('slideBar', { dashing: true }), false, 'dashing under slideBar clears cleanly');
  assert.equal(dashCanBypassObstacle('barrier'), false, 'dash iframe cannot bypass solid barrier');
  assert.equal(dashCanBypassObstacle('slideBar'), true, 'dash iframe bypasses slideBar');

  const world = createGameWorld({
    difficulty: 'normal',
    upgrades: defaultMeta().upgrades,
    cosmeticId: 'cyan',
  });
  world.start();

  // Test jump action sets jumpAir
  assert.equal(world.getHud().jumpAir, false);
  world.jump();
  assert.equal(world.getHud().jumpAir, true, 'jumping must set jumpAir to true');

  // Test pressing dash mid-jump cancels float into fast-fall slam
  world.dash();
  assert.equal(world.getHud().jumpAir, false, 'pressing dash mid-jump must cancel float into fast-fall');
  assert.equal(world.getHud().dashReady, false, 'dash must enter cooldown');

  world.jump();
  world.step(0.4);
  assert.equal(world.getHud().jumpAir, false, 'an early jump expires before the dash ends');

  world.start();
  world.dash();
  world.step(0.32);
  world.jump();
  world.step(0.08);
  assert.equal(world.getHud().jumpAir, true, 'a late jump is buffered until dash ends');
  world.dash();
  assert.equal(world.getHud().jumpAir, true, 'a cooling dash cannot cancel the jump');
  world.unmount();
}

// A dash from 70.4m used to skip the entire right-hand barrier at 72m at 20fps.
{
  const random = Math.random;
  try {
    Math.random = () => 0.61;
    const world = createGameWorld({ difficulty: 'rush', upgrades: defaultMeta().upgrades, cosmeticId: 'cyan' });
    const results = [];
    world.onGameOver(result => results.push(result));
    for (const fps of [60, 20]) {
      world.start();
      world.nudgeLane(1);
      world.step(1.972);
      assert.equal(world.getHud().distance, 70);
      world.dash();
      world.step(1 / fps);
      assert.equal(world.getPhase(), 'over', `solid barrier at ${fps}fps`);
      world.step(0.5);
      assert.equal(world.getResult().score, world.getHud().score);
      assert.equal(world.getResult().dashes, 1);
    }
    assert.equal(results.length, 2, 'one result per crash');
    assert.deepEqual(results[0], results[1], 'the same impact gives the same result');
    world.start();
    assert.equal(world.getResult(), null);
    assert.equal(world.getHud().score, 0);
    assert.equal(world.getHud().dashReady, true);
    world.step(2.25);
    assert.equal(world.getPhase(), 'running', 'restart returns to the safe middle lane');

    // A left lane cone can be jumped, but cannot be farmed once behind the car.
    Math.random = () => 0.2;
    world.start();
    world.nudgeLane(-1);
    world.step(1.8);
    world.jump();
    world.step(0.5);
    assert.equal(world.getPhase(), 'running');
    assert.equal(world.getHud().combo, 1);
    assert.equal(world.getHud().toast, 'perfect');
    world.unmount();
  } finally {
    Math.random = random;
  }
}

{
  const store = new Map();
  globalThis.window = { localStorage: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) } };
  try {
    assert.equal(pursuitRecord('rush',3),3);
    assert.equal(pursuitRecord('rush',1),3,'a weaker escape cannot overwrite a three-star run');
    assert.equal(pursuitRecord('normal'),0,'difficulty records must be isolated');
    assert.equal(persistBests(177.82, 70.4, 'rush'), true);
    assert.equal(persistBests(177.82, 70.4, 'rush'), false, 'fractional remainder must not break a tie');
    assert.equal(persistBests(177.94, 71.3, 'rush'), false);
    assert.deepEqual(loadBests().rush, { score: 177, distance: 71 });
    assert.deepEqual(loadBests().normal, { score: 0, distance: 0 });
  } finally {
    delete globalThis.window;
  }
}



for (const difficulty of ['chill','normal','rush']) {
  const world = createGameWorld({ difficulty, upgrades: defaultMeta().upgrades, cosmeticId: 'cyan', pursuit:true });
  world.start();
  world.step(60);
  assert.equal(world.getResult().escape.stars,0,'idling loses the chase');
  world.start();
  let done = -1;
  for (let i=0; i<3000 && world.getPhase()==='running'; i++) {
    const {mark, seconds, lane} = world.getHud().pursuit;
    if (mark && mark.z !== done && seconds < (mark.lane >= 0 ? .43 : .23)) {
      done = mark.z;
      if (mark.action === 'jump') world.jump();
      if (mark.action === 'dash') world.dash();
      if (mark.lane >= 0 && mark.lane !== lane) world.nudgeLane(Math.sign(mark.lane - lane));
    }
    world.step(.05);
  }
  const result = world.getResult();
  assert.equal(result.distance,960);
  assert.equal(result.escape.stars,3,difficulty);
  assert.equal(result.escape.hits,0);
  assert.equal(result.isNewBest,false);
  world.unmount();
}

// ── 8) Dynamic Obstacles & Air-Slam Eligibility ──────────────────────────────
{
  assert.equal(collisionProfile('sweepDrone'), 'solid');
  assert.equal(collisionProfile('traffic'), 'solid');
  assert.equal(dashCanBypassObstacle('sweepDrone'), false, 'dash iframe cannot bypass sweepDrone');
  assert.equal(dashCanBypassObstacle('traffic'), false, 'dash iframe cannot bypass traffic');
  assert.equal(hitsObstacle('sweepDrone', { jumping: true, dashing: true }), true);
  assert.equal(hitsObstacle('traffic', { jumping: true, dashing: true }), true);

  assert.equal(isSmashableBySlam('cone'), true);
  assert.equal(isSmashableBySlam('lowBarrier'), true);
  assert.equal(isSmashableBySlam('slideBar'), false);
  assert.equal(isSmashableBySlam('barrier'), false);
  assert.equal(isSmashableBySlam('highGate'), false);
  assert.equal(isSmashableBySlam('drone'), false);
  assert.equal(isSmashableBySlam('sweepDrone'), false);
  assert.equal(isSmashableBySlam('traffic'), false);
}

// ── 9) Endless 500m Zone Escalation Cycle ────────────────────────────────────
{
  assert.equal(ZONE_LENGTH, 500);
  assert.equal(ZONES.length, 3);

  const z0 = getZoneAt(0);
  assert.equal(z0.zone.id, 'highway');
  assert.equal(z0.loop, 1);
  assert.equal(z0.zoneNumber, 0);
  assert.equal(z0.zone.scoreMul, 1.0);
  assert.equal(z0.zone.overclockMul, 1.0);

  const z500 = getZoneAt(500);
  assert.equal(z500.zone.id, 'empStorm');
  assert.equal(z500.loop, 1);
  assert.equal(z500.zoneNumber, 1);
  assert.equal(z500.zone.scoreMul, 1.15);
  assert.equal(z500.zone.overclockMul, 1.5);

  const z1000 = getZoneAt(1000);
  assert.equal(z1000.zone.id, 'aurora');
  assert.equal(z1000.loop, 1);
  assert.equal(z1000.zoneNumber, 2);
  assert.equal(z1000.zone.scoreMul, 1.5);
  assert.equal(z1000.zone.overclockMul, 1.2);

  const z1500 = getZoneAt(1500);
  assert.equal(z1500.zone.id, 'highway');
  assert.equal(z1500.loop, 2);
  assert.equal(z1500.zoneNumber, 3);
  assert.equal(z1500.zone.scoreMul, 1.0);
  assert.equal(z1500.zone.overclockMul, 1.0);

  assert.equal(getZoneAt(-25).zone.id, 'highway', 'negative z clamps to first zone');
  assert.equal(getZoneAt(250).localProgress, 0.5);
}

// ── 10) 5 Chassis Builds & Behavioral Perks/Tradeoffs ────────────────────────
{
  const cyan = getChassisStats('cyan');
  assert.equal(cyan.overclockGainMul, 1);
  assert.equal(cyan.nearMissWindowBonus, 0);
  assert.equal(cyan.disableStartShield, false);
  assert.equal(cyan.jumpHeightMul, 1);
  assert.equal(cyan.slamAdjacent, false);
  assert.equal(cyan.dashCooldownMul, 1);
  assert.equal(cyan.empSlowmoSec, 0);
  assert.equal(cyan.laneDampingBonus, 0);
  assert.equal(cyan.maxSpeedMul, 1);
  assert.equal(cyan.overdriveScoreMul, 1);
  assert.equal(cyan.overdriveCreditBonus, 0);
  assert.equal(cyan.comboDecayMul, 1);

  const magenta = getChassisStats('magenta');
  assert.equal(magenta.disableStartShield, true);
  assert.ok(magenta.overclockGainMul > 1, 'magenta gains more overclock per near-miss');
  assert.ok(magenta.nearMissWindowBonus > 0);

  const lime = getChassisStats('lime');
  assert.ok(lime.dashCooldownMul > 1, 'lime has longer dash cooldown');
  assert.equal(lime.slamAdjacent, true, 'lime air-slam shatters adjacent lanes');
  assert.ok(lime.jumpHeightMul > 1);

  const ice = getChassisStats('ice');
  assert.ok(ice.empSlowmoSec > 0, 'ice EMP triggers slowmo');
  assert.ok(ice.laneDampingBonus > 0);
  assert.ok(ice.maxSpeedMul < 1);

  const gold = getChassisStats('gold');
  assert.equal(gold.overdriveScoreMul, 2);
  assert.ok(gold.overdriveCreditBonus > 0);
  assert.ok(gold.comboDecayMul > 1, 'gold combo decays faster');

  // Verify startShield behavior in GameWorld: cyan receives shield, magenta suppresses it
  const shieldedUpgrades = { ...defaultMeta().upgrades, startShield: 1 };
  const cyanShielded = createGameWorld({ difficulty: 'normal', upgrades: shieldedUpgrades, cosmeticId: 'cyan' });
  cyanShielded.start();
  assert.equal(cyanShielded.getHud().powers.shield, true, 'cyan gets start shield');
  cyanShielded.unmount();

  const magentaShielded = createGameWorld({ difficulty: 'normal', upgrades: shieldedUpgrades, cosmeticId: 'magenta' });
  magentaShielded.start();
  assert.equal(magentaShielded.getHud().powers.shield, false, 'magenta disables start shield even with upgrade');
  magentaShielded.unmount();

  // Verify lime dash cooldown is longer than cyan in GameWorld
  const cyanDash = createGameWorld({ difficulty: 'normal', upgrades: defaultMeta().upgrades, cosmeticId: 'cyan' });
  cyanDash.start();
  cyanDash.dash();
  const cyanCd = cyanDash.getHud().dashCd;
  cyanDash.unmount();

  const limeDash = createGameWorld({ difficulty: 'normal', upgrades: defaultMeta().upgrades, cosmeticId: 'lime' });
  limeDash.start();
  limeDash.dash();
  const limeCd = limeDash.getHud().dashCd;
  limeDash.unmount();
  assert.ok(limeCd > cyanCd, `lime dash cooldown (${limeCd}) must exceed cyan (${cyanCd})`);

  // Verify gold faster combo decay & 2x overdrive smash score in scoreSystem
  const cyanScore = createScoreState('normal', defaultMeta().upgrades, cyan);
  const goldScore = createScoreState('normal', defaultMeta().upgrades, gold);
  registerNearMiss(cyanScore, false);
  registerNearMiss(goldScore, false);
  tickScoreTimers(cyanScore, COMBO_DECAY_SEC / gold.comboDecayMul + 0.05);
  tickScoreTimers(goldScore, COMBO_DECAY_SEC / gold.comboDecayMul + 0.05);
  assert.equal(cyanScore.combo, 1, 'cyan combo should still be active');
  assert.equal(goldScore.combo, 0, 'gold combo must decay faster');

  const cyanOd = createScoreState('normal', defaultMeta().upgrades, cyan);
  const goldOd = createScoreState('normal', defaultMeta().upgrades, gold);
  registerSmash(cyanOd, true);
  registerSmash(goldOd, true);
  assert.equal(goldOd.score, cyanOd.score * 2, 'gold overdrive smash awards 2x score');

  // Verify magenta gains more overclock per near-miss than cyan in headless GameWorld
  const random = Math.random;
  try {
    const runOneJump = (cosmeticId) => {
      Math.random = () => 0.2;
      const w = createGameWorld({ difficulty: 'rush', upgrades: defaultMeta().upgrades, cosmeticId });
      w.start();
      w.nudgeLane(-1);
      w.step(1.8);
      w.jump();
      w.step(0.5);
      const oc = w.getHud().overclock;
      w.unmount();
      return oc;
    };
    const cyanOc = runOneJump('cyan');
    const magentaOc = runOneJump('magenta');
    assert.ok(cyanOc > 0, 'near-miss should charge overclock');
    assert.ok(
      magentaOc > cyanOc,
      `magenta overclock (${magentaOc}) must exceed cyan (${cyanOc}) on identical near-miss`,
    );
  } finally {
    Math.random = random;
  }
}

// ── 11) Air-Slam Shockwave & Lime Adjacent-Lane Shatter ──────────────────────
{
  const random = Math.random;
  try {
    // Lane 0 cone at 72m: cyan in lane 0 jumps then dashes at ~66m to air-slam shatter it
    Math.random = () => 0.2;
    const world = createGameWorld({ difficulty: 'normal', upgrades: defaultMeta().upgrades, cosmeticId: 'cyan' });
    world.start();
    world.nudgeLane(-1);
    while (world.getHud().distance < 65 && world.getPhase() === 'running') {
      world.step(0.05);
    }
    world.jump();
    assert.equal(world.getHud().jumpAir, true);
    world.dash();
    const afterSlam = world.getHud();
    assert.equal(afterSlam.jumpAir, false, 'air-slam cancels airborne state');
    assert.equal(afterSlam.smashes, 1, 'air-slam shatters jumpable cone ahead');
    assert.equal(afterSlam.toast, 'slam');
    assert.ok(afterSlam.overclock >= SLAM_SHATTER_CHARGE, 'air-slam shatter grants overclock charge');
    world.step(0.25);
    assert.ok(world.getHud().distance > 74, 'should have driven past the 72m shattered cone position');
    assert.equal(world.getPhase(), 'running', 'driving through shattered cone must not crash');
    world.unmount();

    // Adjacent lane test: cone is in lane 0 at 72m while player stays in lane 1 (middle)
    const testAdjacentSlam = (cosmeticId) => {
      Math.random = () => 0.2;
      const w = createGameWorld({ difficulty: 'normal', upgrades: defaultMeta().upgrades, cosmeticId });
      w.start();
      while (w.getHud().distance < 65 && w.getPhase() === 'running') {
        w.step(0.05);
      }
      w.jump();
      w.dash();
      const smashes = w.getHud().smashes;
      w.unmount();
      return smashes;
    };
    assert.equal(testAdjacentSlam('cyan'), 0, 'cyan air-slam should not shatter adjacent lane obstacle');
    assert.equal(testAdjacentSlam('lime'), 1, 'lime air-slam must shatter adjacent lane jumpable obstacle');
  } finally {
    Math.random = random;
  }
}

// ── 12) Overclock Gauge, 50% EMP Pulse & 100% Overdrive ──────────────────────
{
  const random = Math.random;
  try {
    // Helper: jump over deterministic lane-0 cones in chill mode (at ~72, 96.0, 119.7, 143.1m)
    const chargeViaCones = (world, targetOverclock) => {
      const coneZs = [72, 96.02, 119.73, 143.13];
      let nextIdx = 0;
      world.nudgeLane(-1);
      for (let i = 0; i < 600 && world.getPhase() === 'running'; i++) {
        const hud = world.getHud();
        if (hud.overclock >= targetOverclock) break;
        if (nextIdx < coneZs.length && hud.distance >= coneZs[nextIdx] - 5 && !hud.jumpAir) {
          world.jump();
          nextIdx += 1;
        }
        world.step(0.05);
      }
    };

    // 12a) Under 50% overclock -> triggerOverclock returns false
    Math.random = () => 0.2;
    const empWorld = createGameWorld({ difficulty: 'chill', upgrades: defaultMeta().upgrades, cosmeticId: 'cyan' });
    empWorld.start();
    assert.equal(empWorld.getHud().overclock, 0);
    assert.equal(empWorld.getHud().empReady, false);
    assert.equal(empWorld.triggerOverclock(), false, 'EMP must not fire below 50% overclock');

    // Charge to >= 50% (< 100%) and fire EMP while 4th cone at ~143m is ahead within EMP_RANGE_Z
    chargeViaCones(empWorld, EMP_COST);
    const beforeEmp = empWorld.getHud();
    assert.ok(beforeEmp.overclock >= EMP_COST && beforeEmp.overclock < 100, `expected EMP window, got ${beforeEmp.overclock}`);
    assert.equal(beforeEmp.empReady, true);
    assert.equal(beforeEmp.overdriveReady, false);

    assert.equal(empWorld.triggerOverclock(), true, 'EMP should fire at >= 50% overclock');
    const afterEmp = empWorld.getHud();
    assert.ok(
      Math.abs(afterEmp.overclock - (beforeEmp.overclock - EMP_COST)) < 1e-6,
      'EMP must deduct 50 overclock',
    );
    assert.ok(afterEmp.smashes >= 1, 'EMP must shatter obstacles ahead');
    assert.equal(afterEmp.powers.slowmo, 0, 'cyan EMP does not trigger slowmo');
    // Drive until crash to inspect RunResult.emps counter
    for (let i = 0; i < 600 && empWorld.getPhase() === 'running'; i++) empWorld.step(0.05);
    assert.equal(empWorld.getPhase(), 'over');
    assert.equal(empWorld.getResult().emps, 1, 'RunResult.emps must record EMP activation');
    assert.ok(empWorld.getResult().smashes >= 1, 'RunResult.smashes must record EMP shatters');
    empWorld.unmount();

    // 12b) Ice chassis triggers slowmo when EMP fires
    Math.random = () => 0.2;
    const iceWorld = createGameWorld({ difficulty: 'chill', upgrades: defaultMeta().upgrades, cosmeticId: 'ice' });
    iceWorld.start();
    chargeViaCones(iceWorld, EMP_COST);
    assert.equal(iceWorld.triggerOverclock(), true);
    assert.ok(iceWorld.getHud().powers.slowmo > 0, 'ice chassis EMP must activate slowmo');
    iceWorld.unmount();

    // 12c) Overdrive at 100% (using magenta 1.35x charge to hit 100% on the 4th cone at ~143m)
    Math.random = () => 0.2;
    const odWorld = createGameWorld({ difficulty: 'chill', upgrades: defaultMeta().upgrades, cosmeticId: 'magenta' });
    odWorld.start();
    chargeViaCones(odWorld, 100);
    const beforeOd = odWorld.getHud();
    assert.equal(beforeOd.overclock, 100, 'should reach full 100% overclock');
    assert.equal(beforeOd.overdriveReady, true);

    assert.equal(odWorld.triggerOverclock(), true, 'Overdrive should activate at 100%');
    const afterOd = odWorld.getHud();
    assert.equal(afterOd.overclock, 0, 'Overdrive consumes full overclock gauge');
    assert.equal(afterOd.overdriveT, OVERDRIVE_DURATION, 'Overdrive sets overdriveT > 0');
    assert.equal(afterOd.toast, 'overdrive');

    // Drive straight through upcoming obstacles without jumping/dodging while Overdrive is active
    const smashesBefore = afterOd.smashes;
    let smashedDuringOd = false;
    for (let i = 0; i < 160 && odWorld.getPhase() === 'running'; i++) {
      odWorld.step(0.05);
      const h = odWorld.getHud();
      if (h.overdriveT > 0 && h.smashes > smashesBefore) {
        smashedDuringOd = true;
        break;
      }
      if (h.overdriveT <= 0) break;
    }
    assert.equal(odWorld.getPhase(), 'running', 'colliding during Overdrive must shatter instead of crashing');
    assert.equal(smashedDuringOd, true, 'Overdrive must shatter collided obstacles');

    // Let Overdrive expire and crash to verify RunResult.overdrives increments
    odWorld.nudgeLane(1);
    for (let i = 0; i < 600 && odWorld.getPhase() === 'running'; i++) odWorld.step(0.05);
    assert.equal(odWorld.getPhase(), 'over');
    assert.equal(odWorld.getResult().overdrives, 1, 'RunResult.overdrives must record Overdrive activation');
    assert.ok(odWorld.getResult().smashes >= 1);
    odWorld.unmount();
  } finally {
    Math.random = random;
  }
}

// ── 13) Multi-Contract Pursuit, Airstrike Lock & EMP Pushback ────────────────
{
  assert.deepEqual(
    PURSUIT_CONTRACTS.map((c) => c.id),
    ['sunset', 'empLine', 'auroraHunt', 'zeroWanted'],
  );

  // Strictly increasing finish distances and airstrike enablement
  for (let i = 1; i < PURSUIT_CONTRACTS.length; i++) {
    assert.ok(
      PURSUIT_CONTRACTS[i].finish > PURSUIT_CONTRACTS[i - 1].finish,
      `contract ${PURSUIT_CONTRACTS[i].id} finish must exceed ${PURSUIT_CONTRACTS[i - 1].id}`,
    );
  }
  assert.equal(getPursuitContract('sunset').airstrikeEnabled, false);
  assert.equal(getPursuitContract('empLine').airstrikeEnabled, true);
  assert.equal(getPursuitContract('auroraHunt').airstrikeEnabled, true);
  assert.equal(getPursuitContract('zeroWanted').airstrikeEnabled, true);

  // applyPursuitEmp: +12 gap clamped at 100 and cancels active airstrike lock
  const empRun = startPursuit('empLine');
  empRun.gap = 50;
  empRun.airstrikeLane = 1;
  empRun.airstrikeTimer = 0.8;
  applyPursuitEmp(empRun, 200, 35);
  assert.equal(empRun.gap, 50 + PURSUIT_EMP_PUSH);
  assert.equal(empRun.airstrikeLane, null, 'EMP must cancel active airstrike lock');
  assert.equal(empRun.airstrikeTimer, 0);

  empRun.gap = 95;
  applyPursuitEmp(empRun, 250, 35);
  assert.equal(empRun.gap, 100, 'EMP gap push must clamp at 100');

  // tickPursuitAirstrike: sunset stays 'none'
  const sunsetRun = startPursuit('sunset');
  assert.equal(tickPursuitAirstrike(sunsetRun, 10, 1, 100, 30), 'none');

  // tickPursuitAirstrike: warn -> dodged (+5 gap, airstrikeDodges++)
  const dodgeRun = startPursuit('empLine');
  dodgeRun.gap = 60;
  dodgeRun.airstrikeCooldown = 0.1;
  assert.equal(tickPursuitAirstrike(dodgeRun, 0.2, 1, 150, 32), 'warn');
  assert.equal(dodgeRun.airstrikeLane, 1);
  assert.equal(dodgeRun.airstrikeTimer, dodgeRun.airstrikeWarnSec);
  // Switch to lane 2 before warning expires
  assert.equal(tickPursuitAirstrike(dodgeRun, dodgeRun.airstrikeWarnSec + 0.05, 2, 190, 32), 'dodged');
  assert.equal(dodgeRun.gap, 65, 'dodging airstrike grants +5m gap');
  assert.equal(dodgeRun.airstrikeDodges, 1);
  assert.equal(dodgeRun.airstrikeLane, null);

  // tickPursuitAirstrike: warn -> hit (-14 gap, hits++)
  const hitRun = startPursuit('auroraHunt');
  hitRun.gap = 50;
  hitRun.airstrikeCooldown = 0.05;
  assert.equal(tickPursuitAirstrike(hitRun, 0.1, 0, 200, 34), 'warn');
  assert.equal(hitRun.airstrikeLane, 0);
  // Stay in locked lane 0 until impact
  assert.equal(tickPursuitAirstrike(hitRun, hitRun.airstrikeWarnSec + 0.05, 0, 240, 34), 'hit');
  assert.equal(hitRun.gap, 36, 'airstrike hit deducts 14m gap');
  assert.equal(hitRun.hits, 1);
  assert.equal(hitRun.airstrikeLane, null);

  // pursuitContractRecord isolation & sunset delegation
  const store = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => store.get(key),
      setItem: (key, value) => store.set(key, value),
    },
  };
  try {
    assert.equal(pursuitContractRecord('sunset', 'normal', 2), 2);
    assert.equal(pursuitRecord('normal'), 2, 'sunset must delegate to pursuitRecord');
    assert.equal(pursuitRecord('normal', 3), 3);
    assert.equal(pursuitContractRecord('sunset', 'normal'), 3, 'sunset must read back pursuitRecord');

    assert.equal(pursuitContractRecord('empLine', 'normal', 2), 2);
    assert.equal(pursuitContractRecord('empLine', 'normal', 1), 2, 'weaker stars must not overwrite');
    assert.equal(pursuitContractRecord('empLine', 'rush'), 0, 'difficulties must be isolated per contract');
    assert.equal(pursuitContractRecord('auroraHunt', 'normal'), 0, 'contracts must be isolated from each other');
    assert.equal(pursuitContractRecord('zeroWanted', 'rush', 3), 3);
    assert.equal(pursuitContractRecord('zeroWanted', 'rush'), 3);
  } finally {
    delete globalThis.window;
  }

  // Headless GameWorld integration for non-sunset contract ('empLine') + airstrike HUD warning
  const contractWorld = createGameWorld({
    difficulty: 'normal',
    upgrades: defaultMeta().upgrades,
    cosmeticId: 'cyan',
    pursuit: true,
    contractId: 'empLine',
  });
  contractWorld.start();
  assert.equal(contractWorld.getHud().pursuit.contractId, 'empLine');
  assert.equal(contractWorld.getHud().pursuit.finish, 1180);
  let sawAirstrikeWarn = false;
  for (let i = 0; i < 120 && contractWorld.getPhase() === 'running'; i++) {
    contractWorld.step(0.05);
    if (contractWorld.getHud().airstrikeWarn !== null) {
      sawAirstrikeWarn = true;
      break;
    }
  }
  assert.equal(sawAirstrikeWarn, true, 'empLine pursuit should emit airstrikeWarn telemetry');
  contractWorld.unmount();
}

// ── 14) New Daily Missions (emp, overdrive, smash) ───────────────────────────
{
  const poolKinds = new Set(MISSION_POOL.map((m) => m.kind));
  assert.ok(poolKinds.has('emp'), 'MISSION_POOL must include emp mission');
  assert.ok(poolKinds.has('overdrive'), 'MISSION_POOL must include overdrive mission');
  assert.ok(poolKinds.has('smash'), 'MISSION_POOL must include smash mission');

  const empDef = MISSION_POOL.find((m) => m.kind === 'emp');
  const odDef = MISSION_POOL.find((m) => m.kind === 'overdrive');
  const smashDef = MISSION_POOL.find((m) => m.kind === 'smash');

  const baseMeta = defaultMeta();
  const seededMeta = {
    ...baseMeta,
    missions: [empDef, odDef, smashDef].map((def) => ({
      id: `${baseMeta.missionsDate}:${def.id}`,
      kind: def.kind,
      label: def.label,
      target: def.target,
      reward: def.reward,
      progress: 0,
      claimed: false,
    })),
  };

  const afterPartial = applyRunToMissions(seededMeta, {
    nearMiss: 0,
    perfect: 0,
    distance: 200,
    credits: 30,
    powerups: 0,
    fever: 0,
    dash: 1,
    score: 800,
    emps: 2,
    overdrives: 1,
    smashes: 5,
  });
  assert.equal(afterPartial.missions.find((m) => m.kind === 'emp').progress, 2);
  assert.equal(afterPartial.missions.find((m) => m.kind === 'overdrive').progress, 1);
  assert.equal(afterPartial.missions.find((m) => m.kind === 'smash').progress, 5);

  const afterRecord = recordRunEnd(afterPartial, {
    score: 2000,
    distance: 500,
    avoids: 6,
    perfects: 2,
    pickups: 1,
    powerups: 1,
    dashes: 3,
    reachedFever: true,
    creditsEarned: 60,
    emps: 99,
    overdrives: 99,
    smashes: 99,
  });
  assert.equal(afterRecord.missions.find((m) => m.kind === 'emp').progress, empDef.target);
  assert.equal(afterRecord.missions.find((m) => m.kind === 'overdrive').progress, odDef.target);
  assert.equal(afterRecord.missions.find((m) => m.kind === 'smash').progress, smashDef.target);
}

console.log('check-depth: ok');
