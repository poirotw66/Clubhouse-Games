// Assert pitching arsenal, fielding gaps, seeded RNG, difficulty order, stats,
// season standings, named pitcher tendencies, park fence, and hit-feel grades.
import {beginSeries, family, nextRound, readSeries, saveSeries, tieBreak, timingCorrection, trackCall} from './postseason.ts';
import {
  DIFFICULTY,
  DIFFICULTY_BLURBS,
  INNINGS_OPTIONS,
  PLAY_MODE_LABELS,
  cpuSwingTargetY,
  gradeContact,
} from './difficulty.ts';
import {
  EMPTY_BESTS,
  STORAGE_KEY,
  STORAGE_KEY_V2,
  loadBests,
  loadBestsMap,
  saveBests,
  updateDerbyBests,
  updateMatchBests,
} from './stats.ts';
import {
  MIN_STRIKE_Z,
  PITCH_DEFS,
  PITCH_TYPES,
  PLATE_Y,
  swingCue,
  STEER_WINDOW_SEC,
  STRIKE_HALF_WIDTH,
  applyPitchFlight,
  chooseCpuPitch,
  cpuReadsPitch,
  evaluatePitchMeter,
  initialPitchVelocity,
  isPlateStrike,
  staminaModifier,
} from './pitching.ts';
import {
  PRACTICE_TIMELINE_MS,
  WINDUP_MS,
  practiceBallAt,
  practiceDelivery,
  practiceImprovement,
  practiceResult,
} from './battingPractice.ts';
import {
  FENCE_DIST,
  gapScore,
  getFielders,
  isFoulTerritory,
  resolveFairBall,
} from './fielding.ts';
import { computeHitLaunch, contactRadiusForMode } from './hitting.ts';
import { createRng } from './rng.ts';
import {
  PLAYER_TEAM_ID,
  TEAMS,
  fenceDistanceForPark,
  getTeam,
  opponentTeams,
  teamCount,
} from './teams.ts';
import {
  SEASON_KEY,
  applyPlayerResult,
  computeStandings,
  createSeason,
  loadSeason,
  mergeSeason,
  nextUnplayedPlayerGame,
  saveSeason,
} from './season.ts';
import {
  SLOW_MO_PERFECT_SEC,
  createHitFeelBurst,
  createHomeRunFireworks,
  slowMoTimeScale,
  updateHitParticles,
} from './hitFeel.ts';
import {
  MAX_MOJO,
  applyMojoEvent,
  computeLiveFielders,
  computeLiveRunners,
  createMojoState,
  formatAnnouncerCall,
} from './arcadeDepth.ts';
import {
  calculateHitTelemetry,
  calculatePitchTelemetry,
  getStrikeZoneCoords,
} from './telemetry.ts';
import {
  computeBuntLaunch,
  resolveHitAndRun,
  resolveStealAttempt,
  sacrificeRunners,
  walkRunners,
} from './tactics.ts';

assert(swingCue(PLATE_Y - 30, 600) === '早', 'swing before the plate');
assert(swingCue(PLATE_Y, 600) === '準', 'swing at the plate');
assert(swingCue(PLATE_Y + 20, 600) === '準', 'frame tolerance boundary');
assert(swingCue(PLATE_Y + 30, 600) === '晚', 'swing after the plate');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

{
  const fast = practiceDelivery('fastball');
  const change = practiceDelivery('changeup');
  assert(practiceBallAt(fast, WINDUP_MS - 1) === null && practiceBallAt(change, WINDUP_MS - 1) === null, 'both pitches hold the ball for the full windup');
  assert(JSON.stringify(practiceBallAt(fast, WINDUP_MS)) === JSON.stringify(practiceBallAt(change, WINDUP_MS)), 'release position is identical');
  assert(change.plateMs > fast.plateMs + 500, 'changeup takes over half a second longer');
  assert(practiceBallAt(change, fast.plateMs).y < PLATE_Y, 'visible changeup stays short while the fastball crosses');
  for (const delivery of [fast, change]) {
    assert(Math.abs(practiceBallAt(delivery, delivery.plateMs).y - PLATE_Y) < 1e-8, 'plate timestamp is interpolated from ball motion');
    assert(delivery.endMs <= PRACTICE_TIMELINE_MS, 'every attempt uses the same timeline');
    assert(practiceResult(delivery, delivery.plateMs).contact, 'plate swing makes contact');
    const first = practiceResult(delivery, delivery.plateMs - 490);
    const retry = practiceResult(delivery, delivery.plateMs - 310);
    assert(!first.contact && !retry.contact && practiceImprovement(first, retry) === 180, 'timing improvement is independent of contact');
    assert(practiceResult(delivery, delivery.plateMs + 150).deltaMs === 150, 'swing after crossing has a positive error');
    assert(practiceResult(delivery, null).kind === 'take', 'taking a pitch has no swing error');
  }
  // Same five offsets for each speed. Compare practice timestamps with match cues.
  for (const delivery of [fast, change]) {
    for (const [offset, expected] of [[-150, '早'], [-60, '早'], [0, '準'], [60, '晚'], [150, '晚']]) {
      const time = delivery.plateMs + offset;
      const y = practiceBallAt(delivery, time).y;
      const speed = (practiceBallAt(delivery, time + 1).y - y) * 1000;
      assert(swingCue(y, speed) === expected, `${delivery.pitch} cue at ${offset}ms`);
    }
  }
  assert(practiceDelivery('mixed', () => 0.05) === fast && practiceDelivery('mixed', () => 0.95) === change, 'blind mode draws from the same deliveries');
  assert(practiceImprovement(practiceResult(fast, 0), practiceResult(change, 0)) === null, 'different deliveries cannot be compared as retries');
}

// --- Six distinct pitch types ---
assert(PITCH_TYPES.length === 6, 'expected 6 pitch types');
{
  const speeds = new Set(PITCH_TYPES.map((t) => PITCH_DEFS[t].speed));
  assert(speeds.size >= 5, 'pitch speeds should mostly differ');
  assert(PITCH_DEFS.fastball.speed > PITCH_DEFS.changeup.speed, 'fastball faster than changeup');
  assert(PITCH_DEFS.curve.steerScale > PITCH_DEFS.fastball.steerScale, 'curve steers more');
  assert(PITCH_DEFS.forkball.breakZ > PITCH_DEFS.fastball.breakZ, 'fork drops more');
  assert(STEER_WINDOW_SEC > 0.15 && STEER_WINDOW_SEC < 0.5, 'steer window in classic toy range');
}

// After-release steering bends velocity inside the window.
{
  const vel = initialPitchVelocity('curve', 'center');
  const before = vel.x;
  applyPitchFlight(vel, 'curve', 0.1, 0.05, 1);
  assert(vel.x > before, 'right steer should increase x velocity on curve');
  const vel2 = initialPitchVelocity('fastball', 'center');
  const x0 = vel2.x;
  applyPitchFlight(vel2, 'fastball', 0.1, 0.05, 1);
  const fastDelta = vel2.x - x0;
  const vel3 = initialPitchVelocity('curve', 'center');
  const x1 = vel3.x;
  applyPitchFlight(vel3, 'curve', 0.1, 0.05, 1);
  const curveDelta = vel3.x - x1;
  assert(curveDelta > fastDelta, 'curve should respond more to steer than fastball');
}

// CPU sequencing: two-strike favors put-away; 3-0 favors heat (seeded).
{
  const putAway = { fastball: 0, changeup: 0, forkball: 0, slider: 0, curve: 0, sinker: 0 };
  const challenge = { fastball: 0, changeup: 0, forkball: 0, slider: 0, curve: 0, sinker: 0 };
  for (let i = 0; i < 400; i++) {
    const a = chooseCpuPitch({ balls: 0, strikes: 2 }, 'normal', createRng(1000 + i));
    putAway[a.type] += 1;
    const b = chooseCpuPitch({ balls: 3, strikes: 0 }, 'normal', createRng(2000 + i));
    challenge[b.type] += 1;
  }
  const putAwayJunk = putAway.changeup + putAway.forkball + putAway.slider + putAway.curve;
  const challengeHeat = challenge.fastball + challenge.sinker;
  assert(putAwayJunk > putAway.fastball, 'two-strike should favor offspeed/breaking');
  assert(challengeHeat > challenge.changeup + challenge.forkball, '3-0 should favor heat');
}

// Seeded chooseCpuPitch is deterministic.
{
  const a = chooseCpuPitch({ balls: 1, strikes: 1 }, 'hard', createRng(42));
  const b = chooseCpuPitch({ balls: 1, strikes: 1 }, 'hard', createRng(42));
  assert(a.type === b.type && a.loc === b.loc, 'same seed → same CPU pitch');
}

// CPU pitch read rate rises with difficulty.
{
  let easy = 0;
  let hard = 0;
  for (let i = 0; i < 200; i++) {
    if (cpuReadsPitch('easy', 'changeup', createRng(i))) easy += 1;
    if (cpuReadsPitch('hard', 'changeup', createRng(i))) hard += 1;
  }
  assert(hard > easy, 'hard should read pitches more often than easy');
}

// --- Nine fielders + gap outcomes ---
{
  const fielders = getFielders('normal');
  assert(fielders.length === 9, 'expected 9 fielders');
  const ids = new Set(fielders.map((f) => f.id));
  for (const id of ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) {
    assert(ids.has(id), `missing fielder ${id}`);
  }
}

// At a fielder: catch. In a deep gap: hit.
{
  const cfg = DIFFICULTY.normal;
  const cf = getFielders('normal').find((f) => f.id === 'CF');
  const atCf = resolveFairBall({
    landingX: cf.x,
    landingY: cf.y,
    peakZ: 160,
    quality: 0.7,
    flightTime: 1.4,
    cfg,
  });
  assert(atCf.bases === 0, `ball at CF should be out, got ${atCf.result}`);
  assert(atCf.play === 'catch', 'expected catch play');

  // Gap between LF and CF — low liner that beats the outfield.
  const gapX = (195 + 400) / 2;
  const gapY = 70;
  const gap = gapScore(getFielders('normal'), gapX, gapY);
  assert(gap > 0.2, `expected measurable gap score, got ${gap}`);
  const throughGap = resolveFairBall({
    landingX: gapX,
    landingY: gapY,
    peakZ: 35,
    quality: 0.82,
    flightTime: 0.4,
    cfg,
  });
  assert(throughGap.bases >= 1, `gap ball should be a hit, got ${throughGap.result}`);
}

// Home run over the fence with authority.
{
  assert(FENCE_DIST >= 480 && FENCE_DIST <= 560, `fence dist out of polish band: ${FENCE_DIST}`);
  const hr = resolveFairBall({
    landingX: 400,
    landingY: 450 - FENCE_DIST,
    peakZ: 180,
    quality: 0.9,
    flightTime: 1.8,
    cfg: DIFFICULTY.normal,
  });
  assert(hr.bases === 4 && hr.play === 'homerun', `expected HR, got ${hr.result}`);

  // Weak deep fly dies on the track — not an automatic triple.
  const warning = resolveFairBall({
    landingX: 400,
    landingY: 450 - FENCE_DIST,
    peakZ: 120,
    quality: 0.35,
    flightTime: 1.4,
    cfg: DIFFICULTY.normal,
  });
  assert(warning.bases === 0, `weak fence ball should be out, got ${warning.result}`);
}

// Gap hits should prefer singles over free doubles/triples.
{
  const cfg = DIFFICULTY.normal;
  const gapX = (195 + 400) / 2;
  const gapY = 90;
  let singles = 0;
  let extras = 0;
  let outs = 0;
  for (let i = 0; i < 40; i++) {
    const q = 0.45 + (i % 5) * 0.05;
    const r = resolveFairBall({
      landingX: gapX + (i % 3) * 4,
      landingY: gapY,
      peakZ: 40 + (i % 4) * 8,
      quality: q,
      flightTime: 0.45,
      cfg,
    });
    if (r.bases === 1) singles += 1;
    else if (r.bases >= 2) extras += 1;
    else outs += 1;
  }
  assert(singles + extras > outs, `gap should mostly be hits, got 1B=${singles} XBH=${extras} out=${outs}`);
  assert(singles >= extras, `gap polish: singles should dominate extras (1B=${singles} XBH=${extras})`);
}

// Perfect plate timing launches farther than late weak timing.
{
  const sweet = computeHitLaunch({
    swingTime: 0,
    swingDir: 'center',
    pitchLoc: 'center',
    rng: createRng(3),
  });
  const late = computeHitLaunch({
    swingTime: 0.22,
    swingDir: 'center',
    pitchLoc: 'center',
    rng: createRng(3),
  });
  assert(sweet.contactQuality > late.contactQuality, 'sweet timing should beat late');
  const sweetSpeed = Math.hypot(sweet.vel.x, sweet.vel.y);
  const lateSpeed = Math.hypot(late.vel.x, late.vel.y);
  assert(sweetSpeed > lateSpeed * 1.15, 'sweet contact should carry more');
}

// Foul territory helper.
assert(isFoulTerritory(100, 400), 'wide left near plate should be foul-ish');
assert(!isFoulTerritory(400, 200), 'center field should be fair');

// Hitting: same seed → same launch; matching loc boosts quality.
{
  const matched = computeHitLaunch({
    swingTime: 0.05,
    swingDir: 'left',
    pitchLoc: 'left',
    rng: createRng(7),
  });
  const missed = computeHitLaunch({
    swingTime: 0.05,
    swingDir: 'left',
    pitchLoc: 'right',
    rng: createRng(7),
  });
  assert(matched.contactQuality > missed.contactQuality, 'loc match should raise quality');
  const a = computeHitLaunch({
    swingTime: 0.02,
    swingDir: 'center',
    pitchLoc: 'center',
    rng: createRng(99),
  });
  const b = computeHitLaunch({
    swingTime: 0.02,
    swingDir: 'center',
    pitchLoc: 'center',
    rng: createRng(99),
  });
  assert(a.contactQuality === b.contactQuality, 'seeded hit launch must match');
  assert(gradeContact(0.9) === 'perfect', 'high quality → perfect');
  assert(gradeContact(0.2) === 'weak', 'low quality → weak');
}

// Hard is stricter on the player and sharper for the CPU (ordered tiers).
assert(
  DIFFICULTY.hard.hitRadius < DIFFICULTY.normal.hitRadius
    && DIFFICULTY.normal.hitRadius < DIFFICULTY.easy.hitRadius,
  'hitRadius should shrink with difficulty',
);
assert(
  DIFFICULTY.hard.cpuAimSkill > DIFFICULTY.normal.cpuAimSkill
    && DIFFICULTY.normal.cpuAimSkill > DIFFICULTY.easy.cpuAimSkill,
  'cpuAimSkill should rise with difficulty',
);
assert(
  DIFFICULTY.hard.cpuSwingRate > DIFFICULTY.normal.cpuSwingRate
    && DIFFICULTY.normal.cpuSwingRate > DIFFICULTY.easy.cpuSwingRate,
  'cpuSwingRate should rise with difficulty',
);
assert(
  DIFFICULTY.hard.cpuTakeBall > DIFFICULTY.normal.cpuTakeBall
    && DIFFICULTY.normal.cpuTakeBall > DIFFICULTY.easy.cpuTakeBall,
  'cpuTakeBall should rise with difficulty',
);
assert(
  DIFFICULTY.hard.cpuAimDir > DIFFICULTY.normal.cpuAimDir
    && DIFFICULTY.normal.cpuAimDir > DIFFICULTY.easy.cpuAimDir,
  'cpuAimDir should rise with difficulty',
);
assert(DIFFICULTY.hard.cpuPitchDelayMax < DIFFICULTY.easy.cpuPitchDelayMin, 'hard pitches sooner');
assert(
  DIFFICULTY.hard.weakQuality > DIFFICULTY.easy.weakQuality,
  'hard should grade weak contact more harshly',
);
assert(
  DIFFICULTY.easy.fielderSpeedMul < DIFFICULTY.normal.fielderSpeedMul
    && DIFFICULTY.normal.fielderSpeedMul < DIFFICULTY.hard.fielderSpeedMul,
  'fielder chase speed should rise with difficulty',
);
assert(
  DIFFICULTY.hard.tripleMin > DIFFICULTY.easy.tripleMin,
  'hard should require more carry for triples',
);
assert(
  DIFFICULTY.easy.hitRadius - DIFFICULTY.hard.hitRadius >= 30,
  `easy vs hard hitRadius gap too small`,
);
assert(
  DIFFICULTY.hard.cpuAimSkill - DIFFICULTY.easy.cpuAimSkill >= 0.5,
  `easy vs hard aim skill gap too small`,
);

// Innings options for full-game modes.
assert(
  INNINGS_OPTIONS.includes(3) && INNINGS_OPTIONS.includes(6) && INNINGS_OPTIONS.includes(9),
  'innings options must include 3/6/9',
);

{
  const blurbs = Object.values(DIFFICULTY_BLURBS);
  assert(blurbs.length === 3, 'expected three difficulty blurbs');
  assert(new Set(blurbs).size === 3, 'difficulty blurbs must be unique');
}

{
  const y = cpuSwingTargetY(1, () => 0.5);
  assert(Math.abs(y - 448) < 1, `perfect skill should aim ~448, got ${y}`);
}

// Match / derby stats + innings tracking.
{
  const afterWin = updateMatchBests(EMPTY_BESTS, 5, 2, 9);
  assert(afterWin.matchWins === 1, 'win should count');
  assert(afterWin.matchBestInnings === 9, 'win should record innings length');
  const afterLoss = updateMatchBests(afterWin, 1, 3, 3);
  assert(afterLoss.matchWinStreak === 0, 'loss should clear streak');
  assert(afterLoss.matchBestInnings === 9, 'loss should keep best innings');
}

{
  const a = updateDerbyBests(EMPTY_BESTS, 2, 400);
  const b = updateDerbyBests(a, 1, 500);
  assert(b.derbyBestHrs === 2, 'derby should keep max HRs');
  assert(b.derbyBestDist === 500, 'derby should keep max distance');
}

{
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };
  assert(loadBests('normal', storage).matchWins === 0, 'empty storage should yield empty bests');
  const written = updateMatchBests(EMPTY_BESTS, 4, 0, 6);
  saveBests('hard', written, storage);
  assert(mem.has(STORAGE_KEY_V2), 'save should write v2 key');
  assert(loadBests('hard', storage).matchWins === 1, 'hard slot restored');
  assert(loadBests('hard', storage).matchBestInnings === 6, 'innings restored');

  mem.clear();
  mem.set(STORAGE_KEY, JSON.stringify({ matchWins: 2, matchWinStreak: 2, matchBestRuns: 7 }));
  const migrated = loadBestsMap(storage);
  assert(migrated.normal.matchWins === 2, 'legacy → normal');
  assert(mem.has(STORAGE_KEY_V2), 'migration writes v2');
}

// Play modes include season.
assert(PLAY_MODE_LABELS.season, 'season play mode label');
assert(PLAY_MODE_LABELS.match && PLAY_MODE_LABELS.derby, 'match/derby labels');

// --- Teams / parks / named pitchers ---
assert(teamCount() === 4, 'expected 4 league teams');
assert(opponentTeams().length === 3, 'three CPU opponents');
assert(getTeam(PLAYER_TEAM_ID).id === 'tigers', 'player team is tigers');
{
  const styles = new Set(TEAMS.map((t) => t.pitcher.style));
  assert(styles.has('power') && styles.has('finesse') && styles.has('trickster'), 'pitcher styles');
  const fences = TEAMS.map((t) => fenceDistanceForPark(t.park, FENCE_DIST));
  assert(new Set(fences).size >= 3, 'parks should differ in fence depth');
  assert(Math.min(...fences) < FENCE_DIST && Math.max(...fences) > FENCE_DIST, 'bandbox + deep park');
}

// Named power pitcher throws more heat than finesse pitcher (seeded batch).
{
  const power = getTeam('bears').pitcher;
  const finesse = getTeam('lizards').pitcher;
  let powerHeat = 0;
  let finesseHeat = 0;
  let powerSoft = 0;
  let finesseSoft = 0;
  for (let i = 0; i < 300; i++) {
    const a = chooseCpuPitch({ balls: 0, strikes: 0 }, 'normal', createRng(3000 + i), power);
    const b = chooseCpuPitch({ balls: 0, strikes: 0 }, 'normal', createRng(3000 + i), finesse);
    if (a.type === 'fastball' || a.type === 'sinker') powerHeat += 1;
    if (b.type === 'fastball' || b.type === 'sinker') finesseHeat += 1;
    if (a.type === 'changeup' || a.type === 'curve' || a.type === 'forkball') powerSoft += 1;
    if (b.type === 'changeup' || b.type === 'curve' || b.type === 'forkball') finesseSoft += 1;
  }
  assert(powerHeat > finesseHeat, `power should throw more heat (${powerHeat} vs ${finesseHeat})`);
  assert(finesseSoft > powerSoft, `finesse should throw more soft (${finesseSoft} vs ${powerSoft})`);
}

// Trickster paints corners more often than balanced first pitch.
{
  const trick = getTeam('hares').pitcher;
  let trickCorners = 0;
  let baseCorners = 0;
  for (let i = 0; i < 250; i++) {
    const a = chooseCpuPitch({ balls: 0, strikes: 1 }, 'normal', createRng(5000 + i), trick);
    const b = chooseCpuPitch({ balls: 0, strikes: 1 }, 'normal', createRng(5000 + i), null);
    if (a.loc !== 'center') trickCorners += 1;
    if (b.loc !== 'center') baseCorners += 1;
  }
  assert(trickCorners > baseCorners, `trickster corners ${trickCorners} vs ${baseCorners}`);
}

// Shallow park: same landing clears fence where standard does not.
{
  const landingY = 450 - Math.round(FENCE_DIST * 0.96);
  const deep = resolveFairBall({
    landingX: 400,
    landingY,
    peakZ: 160,
    quality: 0.7,
    flightTime: 1.5,
    cfg: DIFFICULTY.normal,
    fenceDist: Math.round(FENCE_DIST * 1.08),
  });
  const short = resolveFairBall({
    landingX: 400,
    landingY,
    peakZ: 160,
    quality: 0.7,
    flightTime: 1.5,
    cfg: DIFFICULTY.normal,
    fenceDist: Math.round(FENCE_DIST * 0.94),
  });
  assert(short.bases === 4, `bandbox should be HR, got ${short.result}`);
  assert(deep.bases < 4, `deep park should not be auto-HR, got ${deep.result}`);
}

// Season: schedule, standings, save, finals.
{
  const s0 = createSeason({ seed: 42, difficulty: 'normal', inningsLength: 3 });
  assert(s0.schedule.length === 6, `round-robin should be 6 games, got ${s0.schedule.length}`);
  const playerGames = s0.schedule.filter(
    (g) => g.homeId === PLAYER_TEAM_ID || g.awayId === PLAYER_TEAM_ID,
  );
  assert(playerGames.length === 3, 'player plays 3 regular games');
  assert(nextUnplayedPlayerGame(s0)?.id === playerGames[0].id, 'first unplayed is first player game');

  let s = s0;
  for (const g of playerGames) {
    s = applyPlayerResult(s, g.id, 4, 2);
  }
  // CPU games should auto-sim as we advance.
  assert(s.schedule.every((g) => g.played), 'all regular games played after player slate');
  assert(s.phase === 'finals' || s.phase === 'complete', `expected finals/complete, got ${s.phase}`);
  const standings = computeStandings(s.schedule);
  assert(standings.length === 4, 'four standing rows');
  assert(standings[0].wins + standings[0].losses + standings[0].ties > 0, 'leader has games');

  if (s.phase === 'finals' && s.finals) {
    const finals = nextUnplayedPlayerGame(s);
    assert(finals?.slot === 'finals', 'next game is finals');
    s = applyPlayerResult(s, s.finals.id, 3, 1);
    assert(s.phase === 'complete', 'finals result completes season');
    assert(s.championId === PLAYER_TEAM_ID, 'player champion on win');
  }

  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  };
  saveSeason(s, storage);
  assert(mem.has(SEASON_KEY), 'season key written');
  const loaded = loadSeason(storage);
  assert(loaded?.phase === 'complete', 'season round-trip');
  assert(mergeSeason({ version: 1, schedule: [] }) === null, 'empty schedule rejected');
  assert(mergeSeason('nope') === null, 'junk season → null');
}

// Hit feel: grade intensity + reduced motion clears FX; particles decay.
{
  const perfect = createHitFeelBurst('perfect', 400, 400, createRng(1), false);
  const weak = createHitFeelBurst('weak', 400, 400, createRng(1), false);
  assert(perfect.screenShake > weak.screenShake, 'perfect shakes more');
  assert(perfect.hitStop > weak.hitStop, 'perfect hit-stop longer');
  assert(perfect.particles.length > weak.particles.length, 'perfect more particles');
  const quiet = createHitFeelBurst('perfect', 400, 400, createRng(1), true);
  assert(quiet.screenShake === 0 && quiet.particles.length === 0, 'reduced motion silences FX');
  const stepped = updateHitParticles(perfect.particles, 0.05);
  assert(stepped.length <= perfect.particles.length, 'particles only shrink');
  const drained = updateHitParticles(perfect.particles, 10);
  assert(drained.length === 0, 'long dt clears particles');
}

// --- StatCast Telemetry & Strike Zone Grid ---
{
  const fastTel = calculatePitchTelemetry('fastball', 'center', 0.5);
  const curveTel = calculatePitchTelemetry('curve', 'left', 0.5);
  assert(fastTel.speedKmh > curveTel.speedKmh, 'fastball velo > curve velo');
  assert(curveTel.spinRpm > fastTel.spinRpm, 'curve spin > fastball spin');
  assert(typeof fastTel.breakCmX === 'number' && typeof fastTel.breakCmZ === 'number', 'movement metrics');

  const barrel = calculateHitTelemetry(0.95, { x: 0, y: -400, z: 200 }, false);
  assert(barrel.barrelGrade === 'barrel', `expected barrel grade, got ${barrel.barrelGrade}`);
  assert(barrel.exitVeloKmh >= 150, `expected high exit velo, got ${barrel.exitVeloKmh}`);
  assert(barrel.launchAngleDeg > 20 && barrel.launchAngleDeg < 38, 'barrel launch angle window');

  const weakHit = calculateHitTelemetry(0.2, { x: 0, y: -200, z: 50 }, false);
  assert(weakHit.barrelGrade === 'weak', 'low quality → weak');

  const buntHit = calculateHitTelemetry(0.7, { x: 0, y: -190, z: 20 }, true);
  assert(buntHit.launchAngleDeg <= 0, 'bunt should produce ground angle');
  assert(buntHit.barrelLabel === '觸擊滾地', 'bunt label');

  const leftCoord = getStrikeZoneCoords('left', true, 0.5);
  const rightCoord = getStrikeZoneCoords('right', true, 0.5);
  assert(leftCoord.xPercent < rightCoord.xPercent, 'left zone x < right zone x');
  assert(leftCoord.xPercent >= 0 && leftCoord.xPercent <= 100, 'x bounds');
  assert(leftCoord.yPercent >= 0 && leftCoord.yPercent <= 100, 'y bounds');
}

// --- Tactical Bunt & Steal Systems ---
{
  const bunt = computeBuntLaunch({
    swingDir: 'left',
    pitchLoc: 'center',
    rng: createRng(10),
  });
  assert(bunt.vel.y < -150, 'bunt should roll toward infield');
  assert(bunt.vel.x < 0, 'left swingDir should steer bunt toward 3B line');
  assert(bunt.peakZ <= 25, 'bunt stays low to the ground');

  // Stealing: 1st base runner stealing 2nd
  let curveSteals = 0;
  let fastSteals = 0;
  for (let i = 0; i < 200; i++) {
    const sCurve = resolveStealAttempt({
      bases: [true, false, false],
      pitchType: 'curve',
      pitchLoc: 'left',
      difficulty: 'normal',
      rng: createRng(100 + i),
    });
    if (sCurve?.success) curveSteals += 1;

    const sFast = resolveStealAttempt({
      bases: [true, false, false],
      pitchType: 'fastball',
      pitchLoc: 'center',
      difficulty: 'normal',
      rng: createRng(100 + i),
    });
    if (sFast?.success) fastSteals += 1;
  }
  assert(curveSteals > fastSteals, `slow curve should be easier to steal than heat (curve=${curveSteals}, fast=${fastSteals})`);

  // Steal resolution with no runners
  const emptyBases = resolveStealAttempt({
    bases: [false, false, false],
    pitchType: 'curve',
    pitchLoc: 'center',
    difficulty: 'normal',
    rng: createRng(1),
  });
  assert(emptyBases === null, 'cannot steal with empty bases');
}

// Deterministic plate-crossing geometry checks (replaces corner coin flip).
{
  assert(STRIKE_HALF_WIDTH === 35, 'expected STRIKE_HALF_WIDTH 35');
  assert(MIN_STRIKE_Z === 2.0, 'expected MIN_STRIKE_Z 2.0');

  // Down the middle
  assert(isPlateStrike({ x: 400, y: 520, z: 10 }, 'center') === true, 'center strike');
  // Right on the corner inside margin
  assert(isPlateStrike({ x: 435, y: 520, z: 5 }, 'right') === true, 'painted corner strike');
  assert(isPlateStrike({ x: 365, y: 520, z: 5 }, 'left') === true, 'painted inside corner strike');
  // Late-breaking slider misses outside
  assert(isPlateStrike({ x: 436, y: 520, z: 5 }, 'right') === false, 'misses outside border');
  // Sinker/forkball diving into the dirt
  assert(isPlateStrike({ x: 400, y: 520, z: 1.5 }, 'center') === false, 'pitch in dirt below min z is a ball');
}

// Hit-and-Run steal resolution checks.
{
  // Fair hit with active stealAttempt grants runners +1 base bonus and resets steal
  const fairHit = resolveHitAndRun({
    stealAttempt: true,
    hitType: 'fair',
    bases: 1,
  });
  assert(fairHit.runnerBonus === 1, 'fair contact gives runners +1 base bonus');
  assert(fairHit.clearedSteal === true, 'stealAttempt is cleared');
  assert(fairHit.blurb && fairHit.blurb.includes('打跑'), 'blurb mentions hit-and-run');

  // Foul ball cleanly resets steal without bonus
  const foulHit = resolveHitAndRun({
    stealAttempt: true,
    hitType: 'foul',
    bases: 0,
  });
  assert(foulHit.runnerBonus === 0, 'foul ball gives no runner advance bonus');
  assert(foulHit.clearedSteal === true, 'foul ball cleans up stealAttempt');

  // Flyout / groundout cleanly resets steal
  const outHit = resolveHitAndRun({
    stealAttempt: true,
    hitType: 'fair',
    bases: 0,
  });
  assert(outHit.runnerBonus === 0, 'out gives no advance bonus');
  assert(outHit.clearedSteal === true, 'out cleans up stealAttempt');

  // Inactive steal attempt
  const noSteal = resolveHitAndRun({
    stealAttempt: false,
    hitType: 'fair',
    bases: 2,
  });
  assert(noSteal.runnerBonus === 0 && noSteal.clearedSteal === false, 'inactive steal does nothing');
}

for (let mask = 0; mask < 8; mask++) {
  const bases = [1, 2, 4].map(bit => Boolean(mask & bit));
  const walk = walkRunners(bases);
  const expected = [...bases];
  const empty = expected.indexOf(false);
  if (empty >= 0) expected[empty] = true;
  assert(expected.join() === walk.bases.join(), 'walk moves only forced runners, mask ' + mask);
  assert(walk.runs === Number(mask === 7), 'only a bases-loaded walk scores, mask ' + mask);
  const sacrifice = sacrificeRunners(bases, 2);
  assert(sacrifice.bases.join() === [false, bases[0], bases[1]].join(), 'sacrifice advances runners');
  assert(sacrifice.runs === Number(bases[2]), 'sacrifice scores third before final out');
  const thirdOut = sacrificeRunners(bases, 3);
  assert(!thirdOut.bases.some(Boolean) && thirdOut.runs === 0, 'third out ends the inning without scoring');
}

{
  const run = beginSeries(0);
  assert(run.calls === 0 && !run.read, 'The opening pitch must wait for a call');
  run.read = 'heat';
  trackCall(run, 'fastball');
  assert(!run.counter, 'One correct call does not change the mix');
  trackCall(run, 'sinker');
  assert(run.counter === 'heat', 'Opponent adjusts after two successful reads of the same family');
  trackCall(run, 'slider');
  assert(!run.counter, 'A missed read clears the adjustment');
  assert(family('sinker') === family('fastball') && family('slider') !== family('sinker'), 'Pitch families');
  assert(timingCorrection('heat','fastball',.4) < .4, 'Correct anticipation broadens the sweet spot');
  assert(timingCorrection('heat','curve',.4) > .4, 'A mistaken call has a cost');
  assert(timingCorrection('watch','slider',.4) === .4, 'Neutral approach preserves timing');
  assert(tieBreak(2,0,1,0) === 'play' && tieBreak(3,0,1,0) === 'defend', 'The defense must hold the lead');
  assert(tieBreak(3,1,1,1) === 'extra' && tieBreak(3,1,2,1) === 'end', 'Tied games continue');
  assert(nextRound(1,false) === 1 && nextRound(1,true) === 2 && nextRound(2,true) === 0, 'Bracket progression');
  const store = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(key,value) => store.set(key,value), getItem:key => store.get(key),
  }});
  try {
    saveSeries('easy',0,true);
    assert(readSeries('easy') === 1 && readSeries('normal') === 0, 'Separate playoff records');
    saveSeries('easy',2,true);
    assert(readSeries('easy') === 3,'Record a title');
  } finally {
    if (previous) Object.defineProperty(globalThis,'localStorage', previous);
    else delete globalThis.localStorage;
  }
}

// --- Swing modes (power / contact / onFire) & contact radius ---
{
  assert(Math.abs(contactRadiusForMode(100) - 100) < 1e-9, 'normal contact radius unchanged');
  assert(Math.abs(contactRadiusForMode(100, 'power') - 86) < 1e-9, 'power shrinks radius by 0.86');
  assert(Math.abs(contactRadiusForMode(100, 'contact') - 124) < 1e-9, 'contact expands radius by 1.24');
  assert(
    Math.abs(contactRadiusForMode(100, 'normal', true) - 112) < 1e-9,
    'onFire expands radius by 1.12',
  );
  assert(
    Math.abs(contactRadiusForMode(100, 'power', true) - 86 * 1.12) < 1e-9,
    'power + onFire multiplies cleanly',
  );

  // Normal + !onFire must match legacy default bit-for-bit.
  const base = computeHitLaunch({
    swingTime: 0.04,
    swingDir: 'center',
    pitchLoc: 'center',
    rng: createRng(123),
  });
  const explicitNormal = computeHitLaunch({
    swingTime: 0.04,
    swingDir: 'center',
    pitchLoc: 'center',
    rng: createRng(123),
    swingMode: 'normal',
    onFire: false,
  });
  assert(
    base.contactQuality === explicitNormal.contactQuality
      && base.vel.x === explicitNormal.vel.x
      && base.vel.y === explicitNormal.vel.y
      && base.vel.z === explicitNormal.vel.z,
    'explicit normal must match legacy computeHitLaunch',
  );

  // Power on sweet spot beats normal in exit velocity & loft; contact is softer.
  const powerSweet = computeHitLaunch({
    swingTime: 0,
    swingDir: 'center',
    pitchLoc: 'center',
    rng: createRng(123),
    swingMode: 'power',
  });
  const contactSweet = computeHitLaunch({
    swingTime: 0,
    swingDir: 'center',
    pitchLoc: 'center',
    rng: createRng(123),
    swingMode: 'contact',
  });
  const normalSweet = computeHitLaunch({
    swingTime: 0,
    swingDir: 'center',
    pitchLoc: 'center',
    rng: createRng(123),
    swingMode: 'normal',
  });
  const speedOf = (h) => Math.hypot(h.vel.x, h.vel.y);
  assert(speedOf(powerSweet) > speedOf(normalSweet), 'power sweet spot launches faster than normal');
  assert(powerSweet.vel.z > normalSweet.vel.z, 'power sweet spot lifts higher than normal');
  assert(speedOf(contactSweet) < speedOf(normalSweet), 'contact swing trades peak exit speed');
  assert(contactSweet.vel.z < normalSweet.vel.z, 'contact swing has lower launch vz');

  // Off-timing: contact preserves higher contactQuality than power.
  const powerLate = computeHitLaunch({
    swingTime: 0.24,
    swingDir: 'center',
    pitchLoc: 'right',
    rng: createRng(55),
    swingMode: 'power',
  });
  const contactLate = computeHitLaunch({
    swingTime: 0.24,
    swingDir: 'center',
    pitchLoc: 'right',
    rng: createRng(55),
    swingMode: 'contact',
  });
  assert(contactLate.contactQuality > powerLate.contactQuality, 'contact forgives late timing');

  // onFire lifts contactQuality, speed, and vz.
  const fired = computeHitLaunch({
    swingTime: 0.08,
    swingDir: 'center',
    pitchLoc: 'left',
    rng: createRng(77),
    swingMode: 'normal',
    onFire: true,
  });
  const calm = computeHitLaunch({
    swingTime: 0.08,
    swingDir: 'center',
    pitchLoc: 'left',
    rng: createRng(77),
    swingMode: 'normal',
    onFire: false,
  });
  assert(fired.contactQuality > calm.contactQuality, 'onFire raises hitScore');
  assert(speedOf(fired) > speedOf(calm) && fired.vel.z > calm.vel.z, 'onFire boosts speed & vz');
}

// --- Pitch release meter & pitcher stamina ---
{
  const perf = evaluatePitchMeter(0.5);
  assert(
    perf.grade === 'perfect' && perf.speedMul === 1.08 && perf.breakMul === 1.2 && perf.xDrift === 0,
    'center meter is perfect',
  );
  assert(perf.label === '極限壓角！', 'perfect pitch label');

  const good = evaluatePitchMeter(0.68);
  assert(
    good.grade === 'good' && good.speedMul === 1.0 && good.breakMul === 1.0 && good.xDrift === 0,
    'mid-err meter is good',
  );
  assert(good.label === '精準投球', 'good pitch label');

  const missLeft = evaluatePitchMeter(0.1);
  assert(
    missLeft.grade === 'miss' && missLeft.speedMul === 0.93 && missLeft.breakMul === 0.78,
    'far-err meter is miss',
  );
  assert(missLeft.xDrift < 0 && missLeft.label === '失投偏中！', 'left miss drifts negative');

  const missRightClamped = evaluatePitchMeter(1.5);
  assert(missRightClamped.grade === 'miss' && missRightClamped.xDrift === 21, 'meter clamps >1');

  const fresh = staminaModifier(0);
  assert(fresh.staminaPct === 100 && !fresh.tired && fresh.speedMul === 1 && fresh.breakMul === 1, 'fresh stamina');

  const tired = staminaModifier(30);
  assert(tired.tired && tired.staminaPct <= 45 && tired.speedMul < 1 && tired.breakMul < 1, 'tired pitcher drops stuff');

  const floored = staminaModifier(90);
  assert(floored.staminaPct === 25 && floored.speedMul >= 0.86 && floored.breakMul >= 0.8, 'stamina floors cleanly');

  const hot = staminaModifier(5, true);
  assert(Math.abs(hot.speedMul - 1.06) < 1e-9 && Math.abs(hot.breakMul - 1.12) < 1e-9, 'onFire boosts pitcher stuff');
}

// --- Slow-mo & home run fireworks ---
{
  assert(SLOW_MO_PERFECT_SEC === 0.26, 'SLOW_MO_PERFECT_SEC is 0.26');
  assert(slowMoTimeScale(0.2, false) === 0.28, 'active slow-mo scales to 0.28');
  assert(slowMoTimeScale(0, false) === 1, 'expired slow-mo returns 1');
  assert(slowMoTimeScale(0.2, true) === 1, 'reduced motion disables slow-mo');

  const quietFw = createHomeRunFireworks(createRng(9), true);
  assert(quietFw.length === 0, 'reduced motion disables HR fireworks');

  const fw = createHomeRunFireworks(createRng(9), false);
  assert(fw.length >= 54 && fw.length <= 66, `expected 3x(18..22) firework sparks, got ${fw.length}`);
  assert(
    fw.every((p) => p.kind === 'spark' && p.life >= 0.75 && p.life <= 1.35 && p.size >= 2.5 && p.size <= 5.2),
    'firework particles stay within spec life/size/kind',
  );
}

// --- Arcade depth: Mojo / On-Fire ---
{
  let mojo = createMojoState();
  assert(mojo.value === 0 && !mojo.onFire && mojo.streak === 0, 'initial mojo state');

  mojo = applyMojoEvent(mojo, 'homerun');
  assert(mojo.value === 45 && mojo.streak === 1 && !mojo.onFire, 'homerun adds +45 & streak');

  mojo = applyMojoEvent(mojo, 'perfect');
  assert(mojo.value === 73 && mojo.streak === 2 && !mojo.onFire, 'perfect adds +28 & streak');

  mojo = applyMojoEvent(mojo, 'run_scored');
  assert(mojo.value === 91 && mojo.streak === 2 && !mojo.onFire, 'run_scored adds +18 and keeps streak');

  mojo = applyMojoEvent(mojo, 'hit');
  assert(mojo.value === MAX_MOJO && mojo.onFire && mojo.streak === 3, 'hitting MAX_MOJO ignites onFire');

  mojo = applyMojoEvent(mojo, 'out');
  assert(mojo.value === 90 && !mojo.onFire && mojo.streak === 0, 'out extinguishes onFire & resets streak');

  mojo = applyMojoEvent(mojo, 'strikeout_pitched');
  assert(mojo.value === 100 && mojo.onFire && mojo.streak === 1, 'strikeout_pitched adds +24 & reignites');

  mojo = applyMojoEvent(mojo, 'strikeout_batted');
  assert(mojo.value === 78 && !mojo.onFire && mojo.streak === 0, 'strikeout_batted drops -22 & clears onFire');

  let zeroed = createMojoState();
  zeroed = applyMojoEvent(zeroed, 'strikeout_batted');
  assert(zeroed.value === 0 && !zeroed.onFire, 'mojo clamps at 0');
}

// --- Arcade depth: Traditional Chinese announcer commentary ---
{
  const events = [
    'homerun',
    'perfect_hit',
    'triple',
    'double',
    'single',
    'catch',
    'groundout',
    'strikeout',
    'walk',
    'steal_ok',
    'steal_out',
    'bunt',
    'on_fire',
    'pitch_perfect',
    'pitch_miss',
  ];
  for (const ev of events) {
    const call = formatAnnouncerCall(ev, {
      teamName: '猛虎隊',
      exitVeloKmh: 168,
      distanceM: 132,
      runs: 2,
      pitchLabel: '滑球',
    });
    assert(typeof call === 'string' && call.length >= 6, `announcer call missing for ${ev}`);
  }
  const hrCall = formatAnnouncerCall('homerun', {
    teamName: '猛虎隊',
    exitVeloKmh: 168,
    distanceM: 132,
    runs: 3,
  });
  assert(
    hrCall.includes('猛虎隊') && hrCall.includes('132') && hrCall.includes('168') && hrCall.includes('3'),
    `HR call should include context: ${hrCall}`,
  );
}

// --- Arcade depth: Live chasing fielders ---
{
  const idle = computeLiveFielders('normal', null, 'idle', null, null, 0);
  const base = getFielders('normal');
  assert(idle.length === 9, '9 live fielders');
  assert(
    idle.every((f, idx) => f.x === base[idx].x && f.y === base[idx].y && !f.isChasing && !f.isDiving),
    'idle fielders hold base alignment',
  );

  // During hit in left-center, LF chases and adjacent CF backs up.
  const chasing = computeLiveFielders(
    'normal',
    { x: 250, y: 100, z: 40 },
    'hit',
    null,
    null,
    0.5,
  );
  const lfBase = base.find((f) => f.id === 'LF');
  const cfBase = base.find((f) => f.id === 'CF');
  const lfChase = chasing.find((f) => f.id === 'LF');
  const cfChase = chasing.find((f) => f.id === 'CF');
  assert(lfChase.isChasing && lfChase.x > lfBase.x, 'LF moves toward left-center ball');
  assert(cfChase.isChasing && cfChase.x < cfBase.x, 'adjacent CF drifts to back up LF');

  // During result with highlight fielder arriving within 34px -> isDiving true.
  const diving = computeLiveFielders(
    'normal',
    null,
    'result',
    { x: 350, y: 205 },
    'SS',
    1,
  );
  const ss = diving.find((f) => f.id === 'SS');
  assert(ss.isChasing && ss.isDiving, 'highlight fielder dives upon reaching catch/groundout spot');
  assert(Math.hypot(ss.x - 350, ss.y - 205) <= 34, 'highlight fielder arrives within 34px');
}

// --- Arcade depth: Live diamond base-running ---
{
  // Single with runner on 1B: batter 0->1, runner 1->2.
  const midSingle = computeLiveRunners([true, false, false], 1, 0.5);
  assert(midSingle.length === 2, 'batter + 1B runner');
  const batter = midSingle.find((r) => r.fromBase === 0);
  const r1 = midSingle.find((r) => r.fromBase === 1);
  assert(batter.toBase === 1 && Math.abs(batter.x - 475) < 1e-6 && Math.abs(batter.y - 375) < 1e-6, 'batter halfway Home->1B');
  assert(r1.toBase === 2 && Math.abs(r1.x - 475) < 1e-6 && Math.abs(r1.y - 225) < 1e-6, '1B runner halfway 1B->2B');

  // Double follows basepath through 1B (550, 300) at progress 0.5, reaches 2B (400, 150) at 1.0.
  const midDouble = computeLiveRunners([false, false, false], 2, 0.5);
  assert(
    midDouble.length === 1 && Math.abs(midDouble[0].x - 550) < 1e-6 && Math.abs(midDouble[0].y - 300) < 1e-6,
    'double rounds 1B at 0.5 progress',
  );
  const endDouble = computeLiveRunners([false, false, false], 2, 1);
  assert(
    Math.abs(endDouble[0].x - 400) < 1e-6 && Math.abs(endDouble[0].y - 150) < 1e-6,
    'double finishes at 2B',
  );

  // Home run touches 1B -> 2B -> 3B -> Home along diamond.
  const hr3B = computeLiveRunners([false, false, false], 4, 0.75);
  assert(
    Math.abs(hr3B[0].x - 250) < 1e-6 && Math.abs(hr3B[0].y - 300) < 1e-6,
    'HR touches 3B at 0.75 progress',
  );
  const hrHome = computeLiveRunners([false, false, false], 4, 1);
  assert(
    Math.abs(hrHome[0].x - 400) < 1e-6 && Math.abs(hrHome[0].y - 450) < 1e-6,
    'HR crosses Home at 1.0 progress',
  );
}
console.log('check-baseball: ok');
