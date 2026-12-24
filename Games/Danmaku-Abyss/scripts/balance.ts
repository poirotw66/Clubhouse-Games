/**
 * Balance measurement. Not pass/fail — it prints numbers.
 *
 * The four things the spec commits to measuring, all of them lessons paid for
 * in earlier games in this repo:
 *   1. survival against the intensity scalar — the curve must be continuous,
 *      not a cliff at one stage;
 *   2. how much of the upgrade pool a single run actually sees, and how much
 *      two runs overlap;
 *   3. whether bombs have become free insurance (a button that is always
 *      correct is not a decision);
 *   4. whether any single upgrade dominates.
 *
 * The pilot below is deliberately crude and identical across every row. A
 * smarter pilot would make comparisons better but it must be the SAME pilot on
 * both sides of any before/after, or the comparison measures the pilot.
 */
import { FAST_SPEED, FIELD_H, FIELD_W, FIXED_DT, FOCUS_SPEED, STAGE_COUNT } from '../src/game/constants.js';
import { createRun, hitboxRadius, step, takeUpgrade } from '../src/game/engine.js';
import { craftById, CRAFTS } from '../src/game/crafts.js';
import { streamRng } from '../src/game/rng.js';
import { UPGRADES, effect } from '../src/game/upgrades.js';
import type { PlayerInput, RunState } from '../src/game/types.js';

type BombPolicy = 'never' | 'panic';

/**
 * Candidate-sampling dodger. For each of a fan of directions (plus standing
 * still), it projects both the ship and every nearby bullet forward and scores
 * the option by how close the worst approach gets. It then takes the best one.
 *
 * The first version of this pilot only pushed away from bullets already near
 * it, weighted by inverse-square distance. That is not how danmaku is played —
 * dodging requires looking at where bullets are *going* — and it died at stage
 * 2 on every seed. Reporting that as "the game is too hard" would have been
 * reporting the harness. This one is still well below a competent human: it
 * has no route planning and no idea what a pattern will do next. Treat its
 * numbers as a floor on playability, not a description of one.
 */
const DIRS: Array<[number, number]> = (() => {
  const out: Array<[number, number]> = [[0, 0]];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    out.push([Math.cos(a), Math.sin(a)]);
  }
  return out;
})();

const LOOKAHEAD = 0.35;
const SAMPLES = 5;

/**
 * Where on the field a pilot wants to sit when nothing is threatening it.
 * `keepBack` is the ordinary careful player; `hug` pushes up into the boss,
 * taking the damage and graze bonuses the distance spine pays for and eating
 * far more danger for them.
 *
 * A single pilot cannot answer "does the build matter": it plays the same way
 * whatever you give it, so an upgrade that rewards a different STANCE looks
 * worthless. Ranking the pool under both stances is what shows whether the
 * picks create playstyles or just bigger numbers.
 */
type Stance = 'keepBack' | 'hug';

function homeY(stance: Stance): number {
  return stance === 'hug' ? 210 : FIELD_H - 140;
}

function pilot(s: RunState, bombPolicy: BombPolicy, stance: Stance = 'keepBack'): PlayerInput {
  const hit = hitboxRadius(s);
  const px = s.px;
  const py = s.py;
  const nearX: number[] = [];
  const nearY: number[] = [];
  const nearVx: number[] = [];
  const nearVy: number[] = [];
  const nearR: number[] = [];
  let closestNow = Infinity;
  let parryNear = 0;

  const bullets = s.bullets;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    const dx = b.x - px;
    const dy = b.y - py;
    const d2 = dx * dx + dy * dy;
    if (d2 >= 22500) continue; // 150^2
    const d = Math.sqrt(d2);
    if (d < 72) parryNear += 1;
    const margin = d - b.r - hit;
    if (margin < closestNow) closestNow = margin;
    nearX.push(b.x);
    nearY.push(b.y);
    nearVx.push(Math.cos(b.angle) * b.speed);
    nearVy.push(Math.sin(b.angle) * b.speed);
    nearR.push(b.r);
  }

  const nearLen = nearX.length;
  // Present danger decides focus mode and the bomb, before any movement choice.
  const focus = closestNow < 34;
  const speed = focus
    ? FOCUS_SPEED * (1 + effect(s.upgrades, 'focusSpeedPct'))
    : FAST_SPEED * (1 + effect(s.upgrades, 'fastSpeedPct'));

  let bestDir: [number, number] = [0, 0];
  let bestScore = -Infinity;
  const targetHomeY = homeY(stance);

  for (let di = 0; di < DIRS.length; di++) {
    const dir = DIRS[di];
    const dx = dir[0];
    const dy = dir[1];
    let worst = Infinity;
    let blocked = false;
    for (let k = 1; k <= SAMPLES; k++) {
      const t = (LOOKAHEAD * k) / SAMPLES;
      const nx = px + dx * speed * t;
      const ny = py + dy * speed * t;
      if (nx < 10 || nx > FIELD_W - 10 || ny < 10 || ny > FIELD_H - 10) {
        blocked = true;
        break;
      }
      for (let bi = 0; bi < nearLen; bi++) {
        const rx = nearX[bi] + nearVx[bi] * t - nx;
        const ry = nearY[bi] + nearVy[bi] * t - ny;
        const m = Math.sqrt(rx * rx + ry * ry) - nearR[bi] - hit;
        if (m < worst) worst = m;
      }
    }
    if (blocked) continue;

    const endX = px + dx * speed * LOOKAHEAD;
    const endY = py + dy * speed * LOOKAHEAD;
    // Safety dominates; the rest is a mild pull toward a normal standing spot,
    // and toward the middle horizontally so it does not paint itself into a
    // corner during a quiet moment.
    const safety = worst === Infinity || worst > 200 ? 200 : worst;
    const home = -Math.abs(endX - FIELD_W / 2) * 0.02 - Math.abs(endY - targetHomeY) * 0.02;
    const score = safety + home;
    if (score > bestScore) {
      bestScore = score;
      bestDir = dir;
    }
  }

  let special = false;
  if (s.specialCd <= 0 && s.specialLeft <= 0) {
    const craft = craftById(s.craftId);
    if (craft.special.kind === 'dash') {
      // Dash: trigger evasive dash when bullets are closing fast and vulnerable
      special = closestNow < 22 && s.invuln <= 0;
    } else if (craft.special.kind === 'rift') {
      // Rift: erase cluster of bullets within expanding graze zone
      special = (closestNow < 26 || nearLen >= 4) && s.invuln <= 0;
    } else if (craft.special.kind === 'overdrive') {
      // Overdrive: trigger burst damage on boss when safe or invulnerable
      const boss = s.enemies.find((e) => e.isBoss);
      special = Boolean(boss) && (closestNow > 26 || s.invuln > 0);
    } else if (craft.special.kind === 'parry') {
      // Mirror Parry: reflect nearby bullets into golden counter-beams
      special = (closestNow < 30 || parryNear >= 3) && s.invuln <= 0;
    }
  }

  const overdrive =
    s.overdrive >= 100 &&
    s.overdriveLeft <= 0 &&
    (closestNow < 36 || nearLen >= 10 || s.enemies.some((e) => e.isBoss));

  return {
    dx: bestDir[0],
    dy: bestDir[1],
    focus,
    bomb: bombPolicy === 'panic' && closestNow < 8 && s.invuln <= 0,
    special,
    overdrive,
  };
}

interface RunResult {
  stage: number;
  startStage: number;
  peakGraze: number;
  won: boolean;
  score: number;
  lives: number;
  bombsUsed: number;
  captures: number;
  grazeCount: number;
  seconds: number;
  taken: string[];
  offered: string[];
}

function playRun(
  seedCode: string,
  bombPolicy: BombPolicy,
  pickIndex = 0,
  startStage = 1,
  stance: Stance = 'keepBack',
  craftId = 'swift',
): RunResult {
  let s = createRun(seedCode, { startStage, craftId });
  const startBombs = s.bombs;
  const offered: string[] = [];
  let guard = 0;

  while (s.phase === 'playing' || s.phase === 'upgrade') {
    if (s.phase === 'upgrade') {
      for (const id of s.offered) if (!offered.includes(id)) offered.push(id);
      s = takeUpgrade(s, s.offered[pickIndex % s.offered.length]);
      continue;
    }
    s = step(s, pilot(s, bombPolicy, stance), FIXED_DT);
    guard += 1;
    if (guard > 200_000) break;
  }

  return {
    stage: s.stage,
    startStage,
    won: s.phase === 'won',
    score: s.score,
    lives: s.lives,
    bombsUsed: Math.max(0, startBombs - s.bombs),
    captures: s.captures,
    grazeCount: s.grazeCount,
    peakGraze: s.grazeMult,
    seconds: s.elapsed,
    taken: s.upgrades,
    offered,
  };
}

/**
 * Eight seeds is not enough to compare survival rates, and this harness spent a
 * long time pretending otherwise.
 *
 * At p around 0.5, eight samples carry a 95% interval of roughly +/-34
 * percentage points. Every per-stage number this file printed was therefore a
 * wide interval wearing a precise-looking label, and stage-to-stage comparisons
 * off those numbers were mostly reading noise. Re-measuring stages 3-5 at 24
 * seeds moved them from 63/38/50 to 25/71/54 — the 8-seed run had the hardest
 * stage marked as the easiest of the three.
 *
 * Twenty-four is still not many, which is exactly why survivalCI() prints the
 * interval alongside every rate. A measurement shown without its error bar
 * invites someone to explain its wobble, and doing that produced a conclusion
 * this repo had to publicly retract.
 */
const SEEDS: string[] = (() => {
  const named = ['ALPHA1', 'BRAVO2', 'CHARL3', 'DELTA4', 'ECHO55', 'FOXTR6', 'GOLF77', 'HOTEL8'];
  const out = [...named];
  for (let i = 0; out.length < 24; i++) out.push(`SEED${String(i).padStart(3, '0')}`);
  return out;
})();

/** A rate plus its rough 95% interval, in percentage points. */
function survivalCI(successes: number, n: number): string {
  const p = n > 0 ? successes / n : 0;
  const halfWidth = 1.96 * Math.sqrt((p * (1 - p)) / Math.max(1, n)) * 100;
  return `${(p * 100).toFixed(0).padStart(3)}% ±${halfWidth.toFixed(0)}pp`;
}

/**
 * Equips a run the way a player who actually reached that stage would be:
 * upgrades picked along the way and a grown power tier.
 *
 * Without this, starting a measurement at stage 5 puts a stage-1 ship — no
 * upgrades, power tier 1 — into the hardest danmaku in the game, and the 0%
 * survival it reports is a fact about the harness, not about the stage.
 */
function equip(s: RunState, stage: number): RunState {
  const r = streamRng(s.seed, `equip:${stage}`);
  const picks: string[] = [];
  const pool = UPGRADES.map((u) => u.id);
  for (let i = 0; i < stage - 1; i++) {
    picks.push(pool[Math.floor(r() * pool.length)]);
  }
  return {
    ...s,
    upgrades: picks,
    // Power tier taken from what real runs actually carry, not from a linear
    // ramp. Measured over full runs: 1.35 / 3.11 / 3.79 / 3.89 / 3.88 by stage.
    // Players reach nearly the cap by stage 3 and sit there; the old model
    // (1 + floor((stage-1)*0.8), i.e. 1/1/2/3/4) under-powered stages 2 and 3
    // by roughly two whole tiers and only matched reality at stage 5.
    //
    // That distortion invented a defect: with the ramp, stage 3 measured 38%
    // survival against stage 2's 96%, which reads as a cliff in the difficulty
    // curve. It was a cliff in the harness's model of the player.
    powerTier: [1, 3, 4, 4, 4][Math.min(4, Math.max(0, stage - 1))],
  };
}

/**
 * Walks a run through every stage regardless of whether the pilot could
 * survive it, by refilling lives between stages. Used only for questions about
 * the *content* — pool reach, overlap — which must not be conditional on
 * skill.
 */
function fullRun(seedCode: string): RunResult {
  let s = createRun(seedCode);
  const offered: string[] = [];
  let guard = 0;
  while (s.phase === 'playing' || s.phase === 'upgrade') {
    if (s.phase === 'upgrade') {
      for (const id of s.offered) if (!offered.includes(id)) offered.push(id);
      s = takeUpgrade(s, s.offered[0]);
      continue;
    }
    if (s.lives < 3) s = { ...s, lives: 3 };
    s = step(s, pilot(s, 'never'), FIXED_DT);
    if (++guard > 400_000) break;
  }
  return {
    stage: s.stage,
    startStage: 1,
    peakGraze: s.grazeMult,
    won: s.phase === 'won',
    score: s.score,
    lives: s.lives,
    bombsUsed: 0,
    captures: s.captures,
    grazeCount: s.grazeCount,
    seconds: s.elapsed,
    taken: s.upgrades,
    offered,
  };
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
}

// ── 1) How far a run gets, and how long it takes ─────────────────────────────
console.log(`=== 一趟能走多遠（相同駕駛、${SEEDS.length} 個種子）===\n`);
console.log('靈擊策略 | 平均到達  通關率  平均分數   平均時長  平均擦彈  倍率  Capture');
const policyRuns: Record<BombPolicy, RunResult[]> = { never: [], panic: [] };
for (const policy of ['never', 'panic'] as BombPolicy[]) {
  const rs = SEEDS.map((s) => playRun(s, policy));
  policyRuns[policy] = rs;
  const label = policy === 'never' ? '從不使用' : '危險就按';
  console.log(
    `${label} | ${mean(rs.map((r) => r.stage)).toFixed(2)} / ${STAGE_COUNT}   ` +
      `${((rs.filter((r) => r.won).length / rs.length) * 100).toFixed(0)}%   ` +
      `${Math.round(mean(rs.map((r) => r.score))).toString().padStart(8)}   ` +
      `${mean(rs.map((r) => r.seconds)).toFixed(0).padStart(5)}s   ` +
      `${Math.round(mean(rs.map((r) => r.grazeCount))).toString().padStart(6)}  ` +
      `×${mean(rs.map((r) => r.peakGraze)).toFixed(2)}  ` +
      `${mean(rs.map((r) => r.captures)).toFixed(1)}`,
  );
}

// ── 2) Is the bomb free insurance? ───────────────────────────────────────────
//
// If panicking is better on every axis at no cost, the button is not a
// decision. The bomb should buy survival and give up score.
console.log('\n=== 靈擊是不是免費保險 ===\n');
{
  const never = policyRuns.never;
  const panic = policyRuns.panic;
  const dStage = mean(panic.map((r) => r.stage)) - mean(never.map((r) => r.stage));
  // Raw score is the wrong yardstick: surviving longer scores more no matter
  // what, so a bomb that only bought survival would still look like it paid.
  // Score per stage reached is the honest comparison — it asks whether the
  // bomb costs anything at the moment it is pressed.
  const perStage = (rs: RunResult[]) => mean(rs.map((r) => r.score / Math.max(1, r.stage)));
  const dPer = perStage(panic) - perStage(never);
  console.log(`  按靈擊換到的階段：  ${dStage >= 0 ? '+' : ''}${dStage.toFixed(2)}`);
  console.log(`  每階段分數的變化：  ${dPer >= 0 ? '+' : ''}${Math.round(dPer)}`);
  console.log(`  平均使用次數：      ${mean(panic.map((r) => r.bombsUsed)).toFixed(1)}`);
  // Three outcomes, not two. The first version only named "free insurance" and
  // then printed "it's a trade" for everything else — including the case where
  // panicking was worse on BOTH axes, which is a different problem (a button
  // nobody would ever press) wearing the same label.
  if (dStage > 0.15 && dPer > 0) {
    console.log('  ⚠ 兩邊都變好 —— 靈擊是免費保險，不是決策');
  } else if (dStage < -0.15 && dPer < 0) {
    console.log('  ⚠ 兩邊都變差 —— 對這個水準的駕駛而言按了純虧，等於沒有這個按鈕');
    console.log('     （合理：好的閃避者不需要恐慌按彈；弱一點的玩家才靠它救場）');
  } else {
    console.log('  ✓ 是取捨：一邊得到、另一邊付出');
  }
}

// ── 3) Upgrade pool reach and run-to-run overlap ─────────────────────────────
//
// Measured on runs that actually reach the end. Reading these off runs that
// die at stage 2 would report a wonderfully low overlap that only means the
// pilot never lived long enough to pick anything.
console.log('\n=== 強化池：一趟看到多少、兩趟重複多少（走完全程）===\n');
{
  const runs = SEEDS.map((s) => fullRun(s));
  const offeredPct = mean(runs.map((r) => (r.offered.length / UPGRADES.length) * 100));
  let overlapSum = 0;
  let pairs = 0;
  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      const a = new Set(runs[i].taken);
      const b = new Set(runs[j].taken);
      const shared = [...a].filter((x) => b.has(x)).length;
      const union = new Set([...a, ...b]).size;
      overlapSum += union === 0 ? 0 : (shared / union) * 100;
      pairs += 1;
    }
  }
  console.log(`  池子大小        ${UPGRADES.length}`);
  console.log(`  一趟拿到        ${mean(runs.map((r) => r.taken.length)).toFixed(1)} 個`);
  console.log(`  一趟被提供到    ${offeredPct.toFixed(0)}% 的池子`);
  console.log(`  兩趟之間重疊    ${(overlapSum / pairs).toFixed(0)}%`);
  console.log(
    offeredPct > 80 || overlapSum / pairs > 45
      ? '  ⚠ 每一趟都太像同一趟 —— 池子相對於選擇次數太小'
      : '  ✓ 留了夠多沒被看到的東西',
  );
}

// ── 4) Does the build matter, and does it matter DIFFERENTLY per playstyle? ──
//
// Forced single-upgrade runs: take this upgrade whenever offered, otherwise the
// first option. Run under both stances.
//
// Two questions, and the second is the one that measures depth:
//   - is any single pick running away with it?
//   - does the ranking CHANGE between a careful pilot and one that hugs the
//     boss? If the same picks win under both, the pool is just numbers; if the
//     order moves, the picks are creating playstyles.
//
// The first pass had no conditional upgrades at all and the strongest and
// weakest picks were 0.50 stages apart — the choice barely registered.
console.log('\n=== 強化是不是真的有差，以及對不同打法是不是不同的差 ===\n');
{
  // The upgrade under test is INJECTED into the first offer rather than waited
  // for. Hoping it turns up does not work: 32 upgrades against at most 15
  // offers means most runs never see the one being measured, so every such row
  // falls through to the same offered[0] path and scores identically. The first
  // version of this measurement produced four different upgrades tied at
  // exactly 84255 points, which was not a coincidence — it was four rows that
  // had never taken the upgrade they were named after. Ranking that is ranking
  // noise about which picks happened to appear.
  //
  // Taking it on the first screen and offered[0] thereafter isolates one
  // upgrade while keeping every other choice identical across all rows.
  const rank = (stance: Stance): Array<{ id: string; score: number }> => {
    const rows = UPGRADES.map((u) => {
      const scores = SEEDS.slice(0, 3).map((seedCode) => {
        let s = createRun(seedCode);
        let taken = false;
        let guard = 0;
        while (s.phase === 'playing' || s.phase === 'upgrade') {
          if (s.phase === 'upgrade') {
            if (!taken) {
              taken = true;
              s = takeUpgrade({ ...s, offered: [u.id, ...s.offered.filter((x) => x !== u.id)].slice(0, 3) }, u.id);
            } else {
              s = takeUpgrade(s, s.offered[0]);
            }
            continue;
          }
          s = step(s, pilot(s, 'never', stance), FIXED_DT);
          if (++guard > 40_000) break;
        }
        return s.score;
      });
      return { id: u.id, score: mean(scores) };
    });
    rows.sort((a, b) => b.score - a.score);
    return rows;
  };

  // Guard the guard: if rows tie in bulk the measurement has gone degenerate
  // again and nothing below it means anything.
  const tieCheck = (rows: Array<{ score: number }>): number =>
    rows.length - new Set(rows.map((r) => Math.round(r.score))).size;

  const back = rank('keepBack');
  const hug = rank('hug');
  const ties = tieCheck(back);
  if (ties > UPGRADES.length * 0.25) {
    console.log(`  ⚠ ${ties}/${UPGRADES.length} 列分數重複 —— 量測退化了，下面的排名沒有意義`);
  }
  const posBack = new Map(back.map((r, i) => [r.id, i]));
  const posHug = new Map(hug.map((r, i) => [r.id, i]));

  console.log('  保守打法前五        貼身打法前五');
  for (let i = 0; i < 5; i++) {
    console.log(`    ${back[i].id.padEnd(14)}${Math.round(back[i].score).toString().padStart(7)}   ${hug[i].id.padEnd(14)}${Math.round(hug[i].score).toString().padStart(7)}`);
  }

  const spread = back[0].score / Math.max(1, back[back.length - 1].score);
  console.log(`\n  最強 / 最弱的分數比：${spread.toFixed(2)}x`);

  // How much the ranking moves between stances, as mean absolute rank shift.
  let shift = 0;
  for (const u of UPGRADES) shift += Math.abs((posBack.get(u.id) ?? 0) - (posHug.get(u.id) ?? 0));
  const meanShift = shift / UPGRADES.length;
  console.log(`  兩種打法之間的平均排名位移：${meanShift.toFixed(1)} 名（共 ${UPGRADES.length} 個）`);

  const movers = UPGRADES.map((u) => ({
    id: u.id,
    d: (posBack.get(u.id) ?? 0) - (posHug.get(u.id) ?? 0),
  }))
    .sort((a, b) => b.d - a.d)
    .slice(0, 4);
  console.log('  貼身打法下提升最多的：' + movers.map((m) => `${m.id}(+${m.d})`).join('、'));
  console.log(
    meanShift < 3
      ? '  ⚠ 兩種打法的排名幾乎一樣 —— 強化只是數字，不構成流派'
      : '  ✓ 不同打法偏好不同強化 —— 選擇有方向性',
  );
}

// ── 5) The difficulty curve, per stage, measured independently ───────────────
//
// Each stage is started directly so its difficulty is not conditional on
// surviving the ones before it. This is the curve the spec promises: it must
// climb, and it must not cliff.
console.log('\n=== 每個階段單獨量測（直接從該階段開始，同一個駕駛）===\n');
console.log(`階段 | 存活率（${SEEDS.length} 種子）  平均秒數  子彈均值  瞄準彈佔比  Capture`);
// Where deaths actually happen, keyed by the spell card that was running.
const killsByCard = new Map<number, Map<string, number>>();
for (let stage = 1; stage <= STAGE_COUNT; stage++) {
  let survived = 0;
  const secs: number[] = [];
  const meanCounts: number[] = [];
  const aimedShares: number[] = [];
  const killers = new Map<string, number>();
  let captures = 0;
  for (const seedCode of SEEDS) {
    let s = equip(createRun(seedCode, stage), stage);
    const startLives = s.lives;
    let guard = 0;
    const counts: number[] = [];
    const aimed: number[] = [];
    while (s.phase === 'playing' && guard < 200_000) {
      const before = s.lives;
      // The card that is on screen when the hit lands, read before the step.
      const cardId = s.enemies.find((e) => e.isBoss)?.card?.id ?? 'midway';
      s = step(s, pilot(s, 'never'), FIXED_DT);
      if (s.lives < before) killers.set(cardId, (killers.get(cardId) ?? 0) + 1);
      // Sampled rather than every tick: the question is what the screen looks
      // like on average, and 2Hz is plenty for that over a 30s+ card.
      if (guard % 30 === 0) {
        counts.push(s.bullets.length);
        // A bullet counts as "closing" if it is heading at the ship rather than
        // merely present. Total bullet count treats a ring drifting away and a
        // needle on your face as the same number, which is the whole reason the
        // peak column could not explain the survival gap.
        const closing = s.bullets.filter((b) => {
          const dx = s.px - b.x;
          const dy = s.py - b.y;
          const d = Math.hypot(dx, dy) || 1;
          const vx = Math.cos(b.angle) * b.speed;
          const vy = Math.sin(b.angle) * b.speed;
          return (dx / d) * vx + (dy / d) * vy > b.speed * 0.75 && d < 260;
        }).length;
        aimed.push(s.bullets.length > 0 ? closing / s.bullets.length : 0);
      }
      guard += 1;
    }
    if (s.lives === startLives) survived += 1;
    secs.push(s.elapsed);
    meanCounts.push(mean(counts));
    aimedShares.push(mean(aimed));
    captures += s.captures;
  }
  killsByCard.set(stage, killers);
  console.log(
    `  ${stage}  | ${survivalCI(survived, SEEDS.length)}  ` +
      `${mean(secs).toFixed(0).padStart(7)}s  ${Math.round(mean(meanCounts)).toString().padStart(7)}  ` +
      `${(mean(aimedShares) * 100).toFixed(1).padStart(9)}%  ` +
      `${(captures / SEEDS.length).toFixed(1)}`,
  );
}

// Where each stage's deaths land.
//
// The survival column alone once produced a false anomaly: stage 3's bullet
// peak read 334 against stage 2's 335 while it killed twice as often, and that
// got written up as "density is not what kills". Two things were wrong with
// the question. The peak column was Math.max across seeds — a single extreme
// sample, not a distribution — and total bullet count treats a ring drifting
// away and a needle on your face as the same number.
//
// This says which card the hit was taken on, which turns the question from
// "why is this stage hard" into "which twenty seconds of it are hard".
console.log('\n=== 死在哪一張符卡 ===\n');
for (let stage = 1; stage <= STAGE_COUNT; stage++) {
  const killers = killsByCard.get(stage) ?? new Map<string, number>();
  const total = [...killers.values()].reduce((a, b) => a + b, 0);
  const top = [...killers.entries()].sort((a, b) => b[1] - a[1]);
  const shown = top.slice(0, 3).map(([id, n]) => `${id} ${((n / Math.max(1, total)) * 100).toFixed(0)}%`);
  console.log(`  ${stage}  | 共 ${String(total).padStart(3)} 次  ${shown.join('   ')}`);
}


// ── 6) Craft balance: verify all 4 crafts clear balanced runs with specials ──
console.log('\n=== 四種機體特技實戰與通關驗證（含特技規則觸發）===\n');
console.log('機體   | 特技  平均到達  通關率  平均分數   平均時長  Capture');
for (const craft of CRAFTS) {
  const rs = SEEDS.slice(0, 8).map((seedCode) =>
    playRun(seedCode, 'panic', 0, 1, 'keepBack', craft.id),
  );
  const clears = rs.filter((r) => r.won).length;
  console.log(
    `${craft.name.padEnd(6)} | ${craft.special.name.padEnd(4)}  ` +
      `${mean(rs.map((r) => r.stage)).toFixed(2)} / ${STAGE_COUNT}   ` +
      `${((clears / rs.length) * 100).toFixed(0)}%   ` +
      `${Math.round(mean(rs.map((r) => r.score))).toString().padStart(8)}   ` +
      `${mean(rs.map((r) => r.seconds)).toFixed(0).padStart(5)}s   ` +
      `${mean(rs.map((r) => r.captures)).toFixed(1)}`,
  );
}

// Keep the unused-import checker honest about streamRng: it is the engine's
// source of run-to-run variety and this file asserts nothing about it directly.
void streamRng;
