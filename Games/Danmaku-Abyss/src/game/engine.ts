/**
 * The whole simulation: a fixed-timestep pure reducer `step(state, input, dt)`.
 * Nothing here touches the DOM, and every function returns a new RunState
 * rather than mutating its input, so the renderer, the self-check and the
 * balance harness can all treat RunState as an immutable snapshot.
 *
 * Determinism is the point. A run is a pure function of (seed, input
 * sequence): no Math.random is called during play, patterns advance off
 * accumulated clocks rather than rolls, and every random draw that does happen
 * (upgrade offers, midway placement) comes from its own labelled stream.
 */
import {
  BASE_GRAZE_R,
  BASE_HITBOX_R,
  BOMB_CLEARS_GRAZE,
  BOMB_INVULN_SEC,
  CAPTURE_BONUS,
  DAMAGE_FALLOFF_RANGE,
  DAMAGE_FAR_MULT,
  DAMAGE_NEAR_MULT,
  FAST_SPEED,
  FIELD_H,
  FIELD_W,
  FRAGMENT_ARM_SEC,
  FOCUS_SPEED,
  GRAZE_DECAY_PER_SEC,
  GRAZE_MAX_MULT,
  GRAZE_STEP,
  KILL_SCORE,
  MAX_POWER_TIER,
  MIDWAY_SEC,
  OVERDRIVE_BASE_SEC,
  OVERDRIVE_CAPTURE_GAIN,
  OVERDRIVE_DMG_MULT,
  OVERDRIVE_FIRE_MULT,
  OVERDRIVE_GRAZE_GAIN,
  OVERDRIVE_MAX_GAUGE,
  OVERDRIVE_PARRY_GAIN,
  OVERDRIVE_POINTBLANK_GAIN,
  OVERDRIVE_SHOCKWAVE_R,
  OVERDRIVE_TIME_SCALE,
  PARRY_BASE_RADIUS,
  PARRY_SCORE_PER_BULLET,
  PERFECT_CAPTURE_STAGE_BONUS,
  RESPAWN_INVULN_SEC,
  SCORE_PER_BOMB,
  SCORE_PER_LIFE,
  STAGE_COUNT,
  STAR_CRYSTAL_SCORE,
  START_BOMBS,
  START_LIVES,
  type Emitter,
  type SpellCard,
  FIXED_HOMING_AT_MAX,
  FIXED_HOMING_FULL_K,
} from './constants';
import { bossFor, midwayCardFor } from './cards';
import { DEFAULT_CRAFT_ID, craftById } from './crafts';
import { hashString, shuffle, streamRng } from './rng';
import {
  UPGRADES,
  UPGRADE_BY_ID,
  conditionalEffect,
  effect,
  hasSynergy,
  type Condition,
} from './upgrades';
import type { Bullet, Enemy, PlayerInput, PowerFragment, RunConfig, RunState } from './types';

export interface CreateRunOptions {
  startStage?: number;
  endStage?: number;
  intensityBonus?: number;
  lives?: number;
  bombs?: number;
  skipMidway?: boolean;
  startCardIndex?: number;
  singleCard?: boolean;
  modeId?: string | null;
  craftId?: string;
}

export function defaultRunConfig(partial?: Partial<RunConfig>): RunConfig {
  return {
    endStage: partial?.endStage ?? STAGE_COUNT,
    intensityBonus: partial?.intensityBonus ?? 0,
    skipMidway: partial?.skipMidway ?? false,
    startCardIndex: partial?.startCardIndex ?? 0,
    singleCard: partial?.singleCard ?? false,
  };
}

function runIntensity(stage: number, boss: boolean, bonus: number): number {
  return intensityFor(stage, boss) + bonus;
}

// ── Conditions ───────────────────────────────────────────────────────────────

/**
 * Which conditional states hold right now. Every Condition an upgrade can key
 * off is decided here and nowhere else, so there is exactly one place to check
 * when asking whether a condition is real — the self-check asserts each
 * declared condition appears in this function.
 *
 * A condition that is declared but never evaluated is the same silent failure
 * as an unwired effect key: the upgrade reads as a bonus, does nothing, and
 * produces no error anywhere.
 */
export function activeConditions(s: RunState): Set<Condition> {
  const active = new Set<Condition>();
  if (s.grazeMult >= 2) active.add('grazeHigh');
  if (s.lives <= 1) active.add('lastLife');
  if (s.focus) active.add('focused');
  if (s.bombs <= 0) active.add('bombless');
  if (s.powerTier >= MAX_POWER_TIER) active.add('fullPower');
  if (s.overdrive >= OVERDRIVE_MAX_GAUGE && s.overdriveLeft <= 0) active.add('overdriveReady');

  for (const e of s.enemies) {
    if (e.entryTo) continue;
    if (Math.hypot(e.x - s.px, e.y - s.py) < 120) {
      active.add('pointBlank');
      break;
    }
  }
  return active;
}

/**
 * The value of one effect key for this state: the flat contribution plus
 * whatever the currently-true conditions add. Everything downstream reads
 * through here rather than `effect` directly, so a conditional upgrade cannot
 * be silently ignored by one call site.
 */
export function effectNow(s: RunState, key: Parameters<typeof effect>[1]): number {
  const taken = s.upgrades;
  if (taken.length === 0) return 0;
  let total = 0;
  let hasCond = false;
  for (let i = 0; i < taken.length; i++) {
    const def = UPGRADE_BY_ID[taken[i]];
    if (!def) continue;
    const v = def.effects[key];
    if (typeof v === 'number') total += v;
    if (!hasCond && def.conditional && typeof def.conditional.effects[key] === 'number') {
      hasCond = true;
    }
  }
  return hasCond ? total + conditionalEffect(taken, key, activeConditions(s)) : total;
}

// ── Derived player stats ─────────────────────────────────────────────────────
//
// Every EffectKey an upgrade can declare is read in this section or in step().
// The self-check greps this file for each declared key, because a key nothing
// reads makes the upgrade's text a silent lie.

function craftOf(s: RunState) {
  return craftById(s.craftId || DEFAULT_CRAFT_ID);
}

export function hitboxRadius(s: RunState): number {
  return Math.max(1, BASE_HITBOX_R * (1 + effectNow(s, 'hitboxPct')) * craftOf(s).hitboxMult);
}

export function grazeRadius(s: RunState): number {
  const craft = craftOf(s);
  let r = BASE_GRAZE_R * (1 + effectNow(s, 'grazeRangePct')) * craft.grazeRangeMult;
  if (s.specialLeft > 0 && craft.special.kind === 'rift') r *= 1.45;
  return r;
}

export function parryRadius(s: RunState): number {
  return PARRY_BASE_RADIUS * (1 + Math.max(0, effectNow(s, 'grazeRangePct')) * 0.25);
}

export function specialCooldown(s: RunState): number {
  const base = craftOf(s).special.cooldown;
  const mult = Math.max(0.4, 1 + effectNow(s, 'specialCdPct'));
  return Math.max(1.5, base * mult);
}

export function overdriveDuration(s: RunState): number {
  const synBonus = hasSynergy(s.upgrades, 'chrono_alchemy') ? 1.2 : 0;
  return Math.max(1.5, OVERDRIVE_BASE_SEC + effectNow(s, 'overdriveDurationSec') + synBonus);
}

export function overdriveChargeMult(s: RunState): number {
  return Math.max(0.25, 1 + effectNow(s, 'overdriveChargePct'));
}

export function parryCounterDamage(s: RunState): number {
  const base = 28 + s.powerTier * 7;
  let dmg = base * (1 + effectNow(s, 'damagePct'));
  if (s.overdriveLeft > 0) dmg *= OVERDRIVE_DMG_MULT + effectNow(s, 'overdriveDamagePct');
  return Math.max(1, Math.round(dmg));
}

function arcLightningDamage(s: RunState): number {
  const base = 46 + s.powerTier * 14;
  let dmg = base * (1 + effectNow(s, 'damagePct'));
  if (s.overdriveLeft > 0) dmg *= OVERDRIVE_DMG_MULT + effectNow(s, 'overdriveDamagePct');
  return Math.max(1, Math.round(dmg));
}

export function computeSteering(shipX: number, shipY: number, targetX: number, targetY: number) {
  const dx = targetX - shipX;
  const dy = targetY - shipY;
  const targetDistance = Math.hypot(dx, dy);
  if (targetDistance <= 1.5) return { dx: 0, dy: 0, targetDistance };
  return { dx: dx / targetDistance, dy: dy / targetDistance, targetDistance };
}

export function moveSpeed(s: RunState): number {
  const craft = craftOf(s);
  let speed = s.focus
    ? FOCUS_SPEED * (1 + effectNow(s, 'focusSpeedPct')) * craft.focusSpeedMult
    : FAST_SPEED * (1 + effectNow(s, 'fastSpeedPct')) * craft.fastSpeedMult;
  // Active specials rewrite mobility for their window only.
  if (s.specialLeft > 0) {
    if (craft.special.kind === 'dash') speed *= 3.4;
    if (craft.special.kind === 'overdrive') speed *= 0.62;
  }
  return speed;
}

/** Volleys per second, rising with power tier, fireRatePct, Overdrive, and Bullet Deluge synergy. */
export function fireRate(s: RunState): number {
  const base = 5.5 + s.powerTier * 1.1;
  let rate = base * (1 + effectNow(s, 'fireRatePct')) * craftOf(s).fireRateMult;
  if (s.overdriveLeft > 0) rate *= OVERDRIVE_FIRE_MULT;
  if (hasSynergy(s.upgrades, 'bullet_deluge')) rate *= 1.18;
  return Math.max(1, rate);
}

export function shotsPerVolley(s: RunState): number {
  const delugeBonus =
    hasSynergy(s.upgrades, 'bullet_deluge') && (s.focus || s.overdriveLeft > 0) ? 1 : 0;
  return Math.max(
    1,
    1 +
      Math.floor(s.powerTier / 2) +
      effectNow(s, 'shotWidth') +
      craftOf(s).shotWidthBonus +
      delugeBonus,
  );
}

export function invulnAfterDeath(s: RunState): number {
  return Math.max(0.4, RESPAWN_INVULN_SEC + effectNow(s, 'invulnSec'));
}

export function cardTimeBonus(s: RunState): number {
  return effectNow(s, 'cardTimeSec');
}

/**
 * Damage multiplier by range. Close is worth far more, and `nearBonusPct`
 * steepens the reward rather than shifting the whole curve up — an upgrade
 * that made distance irrelevant would delete the game's only real decision.
 */
export function rangeDamageMult(s: RunState, dist: number): number {
  const t = Math.min(1, Math.max(0, dist / DAMAGE_FALLOFF_RANGE));
  const near = DAMAGE_NEAR_MULT * (1 + effectNow(s, 'nearBonusPct'));
  return near + (DAMAGE_FAR_MULT - near) * t;
}

export function shotDamage(s: RunState, dist: number): number {
  const craft = craftOf(s);
  const base = 8 + s.powerTier * 3;
  let dmg =
    base * (1 + effectNow(s, 'damagePct')) * rangeDamageMult(s, dist) * craft.damageMult;
  if (s.specialLeft > 0 && craft.special.kind === 'overdrive') dmg *= 1.7;
  if (s.overdriveLeft > 0) dmg *= OVERDRIVE_DMG_MULT + effectNow(s, 'overdriveDamagePct');
  if (dist < 135 && hasSynergy(s.upgrades, 'point_blank_fury')) dmg *= 1.3;
  return dmg;
}

export function grazeGain(s: RunState): number {
  return GRAZE_STEP * (1 + effectNow(s, 'grazeGainPct'));
}

export function fragmentPull(s: RunState): number {
  return effectNow(s, 'fragmentPullPct');
}

// ── Difficulty ───────────────────────────────────────────────────────────────

/**
 * A single continuous scalar drives every emitter parameter, so "the attacks
 * get crazier" is a curve that can be measured rather than a table of hand-cut
 * tiers. Boss fights sit a step above their stage's midway.
 */
export function intensityFor(stage: number, boss: boolean): number {
  // Raised from 0.55 after a controlled measurement. Holding everything else
  // fixed and varying only this slope, over eight seeds:
  //
  //            no upgrades        normal upgrades
  //   +0.55    100% / 3.0 lives   100% / 2.9   <- shipped, no failure state
  //   +0.85     63% / 1.1          88% / 1.6
  //   +1.15      0% / 0.0          13% / 0.1
  //
  // Perfectly monotonic in clear rate. An earlier note in this repo claimed the
  // lever had "saturated" and that adding danger cancelled itself through a
  // graze-to-combat feedback loop. That was wrong: it was built on the LIVES
  // figure wobbling (2.6 -> 2.9 -> 2.0 across three slopes), which is the
  // noisier of the two measures over eight seeds, while the clear rate was
  // monotone the whole time. The control that settled it was running with the
  // upgrade list stripped entirely — with nothing for the supposed loop to run
  // through, raising the slope still took clear rate from 100% to 63% to 0%.
  return 1 + (stage - 1) * 0.85 + (boss ? 0.35 : 0);
}

/** Tightens an authored emitter by the run's current intensity. */
export function scaleEmitter(e: Emitter, intensity: number): Emitter {
  const k = intensity;
  if (e.pattern === 'wall') {
    // A wall escalates by closing its gap, never by adding slots: more slots on
    // a fixed field width just puts smaller bullets in the same places, while a
    // narrower gap is what actually raises the demand.
    return {
      ...e,
      gap: Math.max(1, Math.round((e.gap ?? 3) - (k - 1) * 0.45)),
      interval: Math.max(0.4, e.interval / (0.9 + 0.1 * k)),
      speed: e.speed * (0.85 + 0.15 * k),
    };
  }
  return {
    ...e,
    count: Math.max(1, Math.round(e.count * (0.75 + 0.32 * k))),
    // Bullets-per-second is count divided by interval, so scaling both
    // aggressively makes the pressure grow quadratically and the last stage
    // lands as a wall. Measured at 0.72 + 0.24k: survival ran 100/100/100/88/0%
    // across the five stages. Letting count carry the escalation and easing the
    // cadence gives 100/100/88/88/38% — still clearly the hardest stage, but a
    // slope instead of a cliff.
    interval: Math.max(0.05, e.interval / (0.90 + 0.10 * k)),
    speed: e.speed * (0.8 + 0.2 * k),
    // A fixed spray you can stand still against leans toward the ship as the
    // run escalates. This used to be a hard swap to 'aimed' above k = 2.4, for
    // odd-count emitters only; see FIXED_HOMING_AT_MAX for why both halves of
    // that were wrong. The lean is continuous in k and applies to every fixed
    // emitter, so the escalation is a slope with no stage boundary in it and no
    // dependence on how many bullets the pattern happens to be authored with.
    homing:
      e.aim === 'fixed'
        ? FIXED_HOMING_AT_MAX *
          Math.max(0, Math.min(1, (k - 1) / (FIXED_HOMING_FULL_K - 1)))
        : 0,
  };
}

// ── Construction ─────────────────────────────────────────────────────────────

/**
 * `startStage` exists for measurement and for title modes that open mid-pack.
 * The difficulty curve must be knowable without the harness pilot first
 * surviving everything before it — otherwise every late-stage number is
 * conditional on early-stage luck, and a run that dies at stage 2 reports
 * "peak bullet count: stage 1" as though that were a property of the game
 * rather than of the pilot.
 *
 * The second argument accepts either a stage number (legacy harness call site)
 * or a full options object for mode-pack runs.
 */
export function createRun(
  seedCode: string,
  startStageOrOptions: number | CreateRunOptions = 1,
): RunState {
  const options: CreateRunOptions =
    typeof startStageOrOptions === 'number'
      ? { startStage: startStageOrOptions }
      : startStageOrOptions;
  const startStage = options.startStage ?? 1;
  const config = defaultRunConfig({
    endStage: options.endStage,
    intensityBonus: options.intensityBonus,
    skipMidway: options.skipMidway,
    startCardIndex: options.startCardIndex,
    singleCard: options.singleCard,
  });
  const seed = hashString(seedCode);
  const s: RunState = {
    seed,
    seedCode,
    tick: 0,
    phase: 'playing',
    stage: startStage,
    intensity: runIntensity(startStage, false, config.intensityBonus),
    px: FIELD_W / 2,
    py: FIELD_H - 90,
    lives: options.lives ?? START_LIVES,
    bombs: options.bombs ?? START_BOMBS,
    powerTier: 1,
    invuln: RESPAWN_INVULN_SEC,
    focus: false,
    bullets: [],
    enemies: [],
    fragments: [],
    nextId: 1,
    grazeCount: 0,
    grazeMult: 1,
    peakGrazeMult: 1,
    score: 0,
    captures: 0,
    spellsCaptured: 0,
    upgrades: [],
    offered: [],
    midwayLeft: config.skipMidway ? 0 : MIDWAY_SEC,
    bossSpawned: false,
    elapsed: 0,
    lastCardResult: null,
    config,
    modeId: options.modeId ?? null,
    craftId: options.craftId ?? DEFAULT_CRAFT_ID,
    capturedCardIds: [],
    specialCd: 0,
    specialLeft: 0,
    facingX: 0,
    facingY: -1,
    overdrive: 0,
    overdriveLeft: 0,
    overdriveMax: OVERDRIVE_BASE_SEC,
    parryCount: 0,
    arcCount: 0,
    fxBeams: [],
    captureBanner: null,
  };

  if (config.skipMidway) {
    spawnStageBoss(s, config.startCardIndex);
  }
  return s;
}

/** Places the stage boss, optionally opening mid-card list for spell challenges. */
function spawnStageBoss(s: RunState, startCardIndex: number): void {
  s.bossSpawned = true;
  s.midwayLeft = 0;
  s.enemies = s.enemies.filter((e) => e.isBoss);
  s.intensity = runIntensity(s.stage, true, s.config.intensityBonus);
  const boss = bossFor(s.stage);
  const cardIndex = Math.max(0, Math.min(boss.cards.length - 1, startCardIndex));
  const card = boss.cards[cardIndex];
  const enemy = makeEnemy(s, FIELD_W / 2, -40, card, true, { x: FIELD_W / 2, y: 120 });
  enemy.cardIndex = cardIndex;
  s.enemies.push(enemy);
}

function clone(s: RunState): RunState {
  return {
    ...s,
    bullets: s.bullets.map((b) => ({ ...b })),
    enemies: s.enemies.map((e) => ({
      ...e,
      emitterClocks: e.emitterClocks.slice(),
      emitterAngles: e.emitterAngles.slice(),
      entryTo: e.entryTo ? { ...e.entryTo } : null,
      entryFrom: e.entryFrom ? { ...e.entryFrom } : null,
    })),
    fragments: s.fragments.map((f) => ({ ...f })),
    upgrades: s.upgrades.slice(),
    offered: s.offered.slice(),
    config: { ...s.config },
    capturedCardIds: s.capturedCardIds.slice(),
    fxBeams: s.fxBeams.map((b) => ({ ...b })),
    captureBanner: s.captureBanner ? { ...s.captureBanner } : null,
  };
}

function makeEnemy(
  s: RunState,
  x: number,
  y: number,
  card: SpellCard | null,
  isBoss: boolean,
  entryTo: { x: number; y: number } | null,
): Enemy {
  return {
    id: s.nextId++,
    x,
    y,
    hp: card ? card.hp : 40,
    maxHp: card ? card.hp : 40,
    r: isBoss ? 26 : 12,
    isBoss,
    card,
    cardIndex: 0,
    cardElapsed: 0,
    cardDamaged: false,
    cardBombed: false,
    emitterClocks: card ? allEmitters(card).map(() => 0) : [],
    emitterAngles: card ? allEmitters(card).map(() => 0) : [],
    entryTo,
    entryFrom: entryTo ? { x, y } : null,
    entryT: 0,
    score: isBoss ? KILL_SCORE * 20 : KILL_SCORE,
  };
}

/**
 * A card's emitters as one flat list: the base set first, then each phase's in
 * order. Indices are stable for the card's whole life, so an emitter's volley
 * clock and rotation survive a phase switching on — rebuilding the array per
 * phase would reset every rotating pattern mid-fight.
 */
export function allEmitters(card: SpellCard): Emitter[] {
  return [...card.emitters, ...(card.phases ?? []).flatMap((p) => p.emitters)];
}

/** Whether the emitter at `index` is firing right now, given how hurt the boss is. */
export function emitterActive(card: SpellCard, index: number, hpFrac: number): boolean {
  if (index < card.emitters.length) return true;
  let cursor = card.emitters.length;
  for (const phase of card.phases ?? []) {
    if (index < cursor + phase.emitters.length) return hpFrac <= phase.belowHpFrac;
    cursor += phase.emitters.length;
  }
  return false;
}

// ── Targeting, Bullet Alchemy & Graze Arc Helpers ────────────────────────────

function nearestEnemy(s: RunState, fromX: number, fromY: number): Enemy | null {
  let best: Enemy | null = null;
  let bestDist = Infinity;
  for (const e of s.enemies) {
    if (e.hp <= 0 || e.entryTo) continue;
    const d = Math.hypot(e.x - fromX, e.y - fromY);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  if (!best) {
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - fromX, e.y - fromY);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
  }
  return best;
}

function addOverdrive(s: RunState, rawAmount: number, allowWhileActive = false): void {
  if (!allowWhileActive && s.overdriveLeft > 0) return;
  s.overdrive = Math.min(OVERDRIVE_MAX_GAUGE, s.overdrive + rawAmount);
}

function spawnStarCrystals(s: RunState, bullets: readonly Bullet[], cap: number): void {
  if (bullets.length === 0 || cap <= 0) return;
  const maxTotal = 54;
  const room = Math.max(0, maxTotal - s.fragments.length);
  const count = Math.min(cap, bullets.length, room);
  if (count <= 0) return;
  const stride = Math.max(1, Math.floor(bullets.length / count));
  for (let i = 0; i < count; i++) {
    const b = bullets[(i * stride) % bullets.length];
    s.fragments.push({
      id: s.nextId++,
      x: b.x,
      y: b.y,
      vy: -24,
      age: 0,
      kind: 'star',
      autoPull: true,
    });
  }
}

function collectFragment(s: RunState, f: PowerFragment): void {
  if (f.kind === 'star') {
    s.score += Math.round(STAR_CRYSTAL_SCORE * s.grazeMult);
    if (s.powerTier < MAX_POWER_TIER && f.id % 4 === 0) {
      s.powerTier = Math.min(MAX_POWER_TIER, s.powerTier + 1);
    }
  } else {
    s.powerTier = Math.min(MAX_POWER_TIER, s.powerTier + 1);
  }
  const cdRefund = effectNow(s, 'fragmentCdRefundSec');
  if (cdRefund > 0) {
    s.specialCd = Math.max(0, s.specialCd - cdRefund);
  }
}

function emitGrazeLightning(s: RunState, bolts: number): void {
  const target = nearestEnemy(s, s.px, s.py);
  if (!target) return;
  target.hp -= arcLightningDamage(s) * bolts;
  s.arcCount += bolts;
  s.fxBeams.push({
    id: s.nextId++,
    x1: s.px,
    y1: s.py - 8,
    x2: target.x,
    y2: target.y,
    kind: 'arc',
    life: 0.24,
    maxLife: 0.24,
  });
}

function handleGrazeTriggered(s: RunState, isParry: boolean): void {
  s.grazeCount += 1;
  s.grazeMult = Math.min(GRAZE_MAX_MULT, s.grazeMult + grazeGain(s));
  const baseGain = isParry ? OVERDRIVE_PARRY_GAIN : OVERDRIVE_GRAZE_GAIN;
  addOverdrive(s, baseGain * overdriveChargeMult(s));

  const arcBolts = effectNow(s, 'grazeArcBolts');
  if (arcBolts > 0 && s.grazeCount % 6 === 0) {
    emitGrazeLightning(s, arcBolts);
  }
  if (hasSynergy(s.upgrades, 'graze_storm') && s.grazeCount % 5 === 0) {
    emitGrazeLightning(s, 1);
  }
}

function applyEmergencyPulse(s: RunState, pulseGain: number): void {
  addOverdrive(s, pulseGain, true);
  for (const e of s.enemies) {
    if (e.entryTo) continue;
    if (Math.hypot(e.x - s.px, e.y - s.py) <= 220) {
      e.hp -= 120;
    }
  }
}

// ── Player shots ─────────────────────────────────────────────────────────────
//
// Player fire is modelled as instantaneous hitscan volleys rather than travelling
// projectiles. That keeps the damage a clean function of the distance at the
// moment of firing, which is exactly the quantity the whole design is built on;
// travelling shots would smear it across the flight time and make the falloff
// curve unmeasurable.

/**
 * Hitscan volley shaped by craft shotStyle:
 *   balanced — even fan across reach
 *   wide     — broader reach, outer lanes deal less (spray)
 *   needle   — narrow corridor, full damage only when aligned
 *   twin     — twin-lance balanced corridor with gentle center focus
 */
function fireVolley(s: RunState): void {
  const craft = craftOf(s);
  const shots = shotsPerVolley(s);
  const reachBonus = craft.reachBonus;
  const style = craft.shotStyle;
  const baseReach = 26 + shots * 9 + reachBonus;
  const reach =
    style === 'wide'
      ? baseReach * 1.35
      : style === 'needle'
        ? baseReach * 0.55
        : style === 'twin'
          ? baseReach * 1.05
          : baseReach;
  // Needle punches a little farther ahead; wide is more forgiving below the ship.
  const aheadSlack =
    style === 'needle' ? 55 : style === 'wide' ? 28 : style === 'twin' ? 44 : 40;
  const hasFury = hasSynergy(s.upgrades, 'point_blank_fury');

  for (const e of s.enemies) {
    if (e.entryTo) continue; // still gliding in, not yet a target
    const dx = e.x - s.px;
    const dy = e.y - s.py;
    // Shots go up: only enemies roughly ahead of the ship can be hit.
    if (dy > aheadSlack) continue;
    const dist = Math.hypot(dx, dy);
    const lateral = Math.abs(dx);
    if (lateral > reach) continue;

    let weight = shots;
    if (style === 'wide') {
      // Outer lanes of the spray deal less — wide coverage, soft edges.
      const edge = Math.min(1, lateral / Math.max(1, reach));
      weight = shots * (1.15 - edge * 0.55);
    } else if (style === 'needle') {
      // Damage concentrates on the centre line.
      const edge = Math.min(1, lateral / Math.max(1, reach));
      weight = shots * (1.55 - edge * 1.05);
    } else if (style === 'twin') {
      // Twin-lance: dependable balanced profile with mild focus across inner twin lanes.
      const edge = Math.min(1, lateral / Math.max(1, reach));
      weight = shots * (1.1 - edge * 0.22);
    }
    e.hp -= shotDamage(s, dist) * weight;

    // Close-range ("point-blank") weapon hits trickle Overdrive energy.
    if (dist < 135) {
      addOverdrive(
        s,
        OVERDRIVE_POINTBLANK_GAIN * overdriveChargeMult(s) * (hasFury ? 1.5 : 1),
      );
    }
  }
}

// ── Bullets ──────────────────────────────────────────────────────────────────

/**
 * Lays a wall of bullets across the field with one gap, travelling down.
 *
 * The gap walks from volley to volley rather than tracking the player: a gap
 * that follows you is just an aimed shot, and a gap that stays put is free
 * after the first one. Walking it forces repositioning on a schedule you can
 * read but cannot ignore.
 */
function emitWall(s: RunState, e: Enemy, scaled: Emitter, volley: number): void {
  const slots = Math.max(6, scaled.count);
  const gap = Math.max(1, scaled.gap ?? 2);
  const span = Math.max(1, slots - gap);
  const gapStart = ((volley * 3) % span) | 0;
  const stepX = FIELD_W / (slots - 1);

  for (let i = 0; i < slots; i++) {
    if (i >= gapStart && i < gapStart + gap) continue;
    s.bullets.push({
      id: s.nextId++,
      x: i * stepX,
      y: e.y,
      angle: Math.PI / 2,
      speed: scaled.speed,
      r: scaled.bulletR,
      hue: scaled.hue,
      age: 0,
      lifetime: scaled.lifetime,
      waveform: scaled.waveform,
      curl: 0,
      grazed: false,
      isWall: true,
    });
  }
}

function emitFrom(s: RunState, e: Enemy, emitter: Emitter, index: number, volley: number): void {
  const scaled = scaleEmitter(emitter, s.intensity);
  if (scaled.pattern === 'wall') {
    emitWall(s, e, scaled, volley);
    return;
  }
  let base: number;
  if (scaled.aim === 'aimed') {
    base = Math.atan2(s.py - e.y, s.px - e.x);
  } else if (scaled.aim === 'rotating') {
    base = e.emitterAngles[index];
  } else {
    // Straight down the field as authored, rotated toward the ship by the
    // intensity-derived lean. Taken along the shortest arc so a player standing
    // to the emitter's left and one standing to its right are treated the same.
    const down = Math.PI / 2;
    const toward = Math.atan2(s.py - e.y, s.px - e.x);
    let delta = toward - down;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    base = down + delta * (scaled.homing ?? 0);
  }

  const n = scaled.count;
  const start = base - scaled.spread / 2;
  const stepAngle = n > 1 ? scaled.spread / (n - 1) : 0;
  for (let i = 0; i < n; i++) {
    const angle = start + stepAngle * i;
    s.bullets.push({
      id: s.nextId++,
      x: e.x,
      y: e.y,
      angle,
      speed: scaled.waveform === 'accel' ? scaled.speed * 0.45 : scaled.speed,
      r: scaled.bulletR,
      hue: scaled.hue,
      age: 0,
      lifetime: scaled.lifetime,
      waveform: scaled.waveform,
      curl: scaled.waveform === 'spiral' ? scaled.angularVel : 0,
      grazed: false,
    });
  }
}

function advanceBullet(b: Bullet, dt: number, motionDt: number): void {
  b.age += dt;
  if (b.waveform === 'spiral') {
    b.angle += b.curl * motionDt;
  } else if (b.waveform === 'accel') {
    b.speed += 150 * motionDt;
  } else if (b.waveform === 'reverse') {
    // Slows to a stop, then comes back the way it came. Punishes anyone who
    // dodges once and stops paying attention.
    b.speed -= 130 * motionDt;
  }
  b.x += Math.cos(b.angle) * b.speed * motionDt;
  b.y += Math.sin(b.angle) * b.speed * motionDt;
}

function offField(b: Bullet): boolean {
  const m = 40;
  return b.x < -m || b.x > FIELD_W + m || b.y < -m || b.y > FIELD_H + m;
}

// ── Death ────────────────────────────────────────────────────────────────────

/**
 * Death costs a life, drops a power tier, and scatters part of that power back
 * onto the field at the spot you died. Going back for it is the immediate,
 * dangerous decision that keeps a stock of lives from making death cheap.
 */
function killPlayer(s: RunState): void {
  for (const e of s.enemies) {
    if (e.isBoss) e.cardDamaged = true;
  }
  const pulse = effectNow(s, 'emergencyPulse');
  if (pulse > 0) {
    applyEmergencyPulse(s, pulse);
  }

  s.lives -= 1;
  s.grazeMult = 1;
  const droppedTier = s.powerTier > 1 ? 1 : 0;
  s.powerTier = Math.max(1, s.powerTier - droppedTier);
  s.invuln = invulnAfterDeath(s);
  s.bullets = [];

  if (droppedTier > 0) {
    for (let i = 0; i < 3; i++) {
      s.fragments.push({
        id: s.nextId++,
        x: s.px + (i - 1) * 26,
        y: s.py - 10,
        vy: -34 - i * 8,
        age: 0,
      });
    }
  }
  s.px = FIELD_W / 2;
  s.py = FIELD_H - 90;

  if (s.lives <= 0) {
    s.phase = 'lost';
    s.score += s.bombs * SCORE_PER_BOMB;
  }
}

// ── Stage flow ───────────────────────────────────────────────────────────────

function offerUpgrades(s: RunState): void {
  const r = streamRng(s.seed, `offer:${s.stage}:${s.upgrades.length}`);
  const eligible = UPGRADES.filter(
    (u) => u.repeatable || !s.upgrades.includes(u.id),
  ).map((u) => u.id);
  s.offered = shuffle(eligible, r).slice(0, 3);
  s.phase = 'upgrade';
}

/** Applies an offered upgrade and resumes play. Immediate grants land here. */
export function takeUpgrade(state: RunState, id: string): RunState {
  if (state.phase !== 'upgrade' || !state.offered.includes(id)) return state;
  const s = clone(state);
  s.upgrades.push(id);
  const def = UPGRADE_BY_ID[id];
  if (def) {
    const lives = def.effects.lifeCount ?? 0;
    const bombs = def.effects.bombCount ?? 0;
    if (lives) s.lives += lives;
    if (bombs) s.bombs += bombs;
  }
  s.offered = [];
  s.stage += 1;
  if (s.stage > s.config.endStage) {
    s.phase = 'won';
    s.score += s.lives * SCORE_PER_LIFE + s.bombs * SCORE_PER_BOMB;
    return s;
  }
  s.phase = 'playing';
  s.intensity = runIntensity(s.stage, false, s.config.intensityBonus);
  s.midwayLeft = s.config.skipMidway ? 0 : MIDWAY_SEC;
  s.bossSpawned = false;
  s.bullets = [];
  s.enemies = [];
  if (s.config.skipMidway) {
    spawnStageBoss(s, 0);
  }
  return s;
}

/** Fire the craft's cooldown special. Mutates the cloned run state. */
function activateSpecial(s: RunState): void {
  const craft = craftOf(s);
  const spec = craft.special;
  s.specialCd = specialCooldown(s);
  s.specialLeft = spec.duration;

  const odGain = effectNow(s, 'specialOverdriveGain');
  if (odGain > 0) {
    addOverdrive(s, odGain, true);
  }

  if (spec.kind === 'dash') {
    // Brief mercy so the dash is a real escape, not a suicide button.
    s.invuln = Math.max(s.invuln, spec.duration + 0.08);
  } else if (spec.kind === 'rift') {
    // Cancel bullets inside the (boosted) graze ring on cast.
    const r = grazeRadius(s) * 1.15;
    s.bullets = s.bullets.filter((b) => Math.hypot(b.x - s.px, b.y - s.py) > r);
  }
}

/** Trigger Abyss Overdrive: 5s time-dilation + shockwave bullet alchemy + fire/dmg boost. */
function activateOverdrive(s: RunState): void {
  const dur = overdriveDuration(s);
  s.overdrive = 0;
  s.overdriveLeft = dur;
  s.overdriveMax = dur;

  // Activation shockwave clears nearby bullets and alchemizes them into golden Star Crystals.
  const cancelled: Bullet[] = [];
  const surviving: Bullet[] = [];
  for (const b of s.bullets) {
    if (Math.hypot(b.x - s.px, b.y - s.py) <= OVERDRIVE_SHOCKWAVE_R) {
      cancelled.push(b);
    } else {
      surviving.push(b);
    }
  }
  s.bullets = surviving;
  spawnStarCrystals(s, cancelled, 24);

  // Chrono Alchemy synergy immediately collects every fragment & Star Crystal on screen.
  if (hasSynergy(s.upgrades, 'chrono_alchemy')) {
    for (const f of s.fragments) {
      collectFragment(s, f);
    }
    s.fragments = [];
  }
}

// ── The step ─────────────────────────────────────────────────────────────────

export function step(state: RunState, input: PlayerInput, dt: number): RunState {
  if (state.phase !== 'playing') return state;

  const s = clone(state);
  s.tick += 1;
  s.elapsed += dt;
  s.focus = input.focus;
  s.invuln = Math.max(0, s.invuln - dt);

  // Decay visual beams & capture banner timers deterministically.
  if (s.fxBeams.length > 0) {
    const aliveBeams = [];
    for (const beam of s.fxBeams) {
      beam.life -= dt;
      if (beam.life > 0) aliveBeams.push(beam);
    }
    s.fxBeams = aliveBeams;
  }
  if (s.captureBanner) {
    s.captureBanner.timer -= dt;
    if (s.captureBanner.timer <= 0) s.captureBanner = null;
  }

  // 1) Craft special & Abyss Overdrive timers + activation.
  s.specialCd = Math.max(0, s.specialCd - dt);
  if (s.specialLeft > 0) s.specialLeft = Math.max(0, s.specialLeft - dt);
  if (s.overdriveLeft > 0) s.overdriveLeft = Math.max(0, s.overdriveLeft - dt);

  if (input.special && s.specialCd <= 0 && s.specialLeft <= 0) {
    activateSpecial(s);
  }
  if (input.overdrive && s.overdrive >= OVERDRIVE_MAX_GAUGE && s.overdriveLeft <= 0) {
    activateOverdrive(s);
  }

  // 2) Move + facing.
  const len = Math.hypot(input.dx, input.dy) || 1;
  if (input.dx || input.dy) {
    s.facingX = input.dx / len;
    s.facingY = input.dy / len;
  }
  const sp = moveSpeed(s);
  const moving = Boolean(input.dx || input.dy);
  // Dash special always slides along facing, even without held input.
  const craft = craftOf(s);
  const dashSlide = s.specialLeft > 0 && craft.special.kind === 'dash';
  const mx = dashSlide ? s.facingX : moving ? input.dx / len : 0;
  const my = dashSlide ? s.facingY : moving ? input.dy / len : 0;
  // A final short pointer step must land on the target, not oscillate across it.
  const distance = dashSlide ? sp * dt : Math.min(sp * dt, input.targetDistance ?? Infinity);
  s.px = Math.min(FIELD_W - 8, Math.max(8, s.px + mx * distance));
  s.py = Math.min(FIELD_H - 8, Math.max(8, s.py + my * distance));

  // 3) Bomb.
  if (input.bomb && s.bombs > 0 && s.invuln <= 0) {
    s.bombs -= 1;
    for (const e of s.enemies) {
      if (e.isBoss) e.cardBombed = true;
    }
    const pulse = effectNow(s, 'emergencyPulse');
    if (pulse > 0) {
      spawnStarCrystals(s, s.bullets, 8);
      applyEmergencyPulse(s, pulse);
    }
    s.bullets = [];
    s.invuln = BOMB_INVULN_SEC + effectNow(s, 'invulnSec');
    // Bailing out costs the multiplier you built by staying close.
    if (BOMB_CLEARS_GRAZE) s.grazeMult = 1;
  }

  // 3b) Spawn: midway pressure until the timer runs out, then the stage boss.
  if (!s.bossSpawned) {
    s.midwayLeft -= dt;
    const wave = Math.floor((MIDWAY_SEC - s.midwayLeft) / 8);
    const expected = Math.max(0, Math.min(7, wave));
    const midwayAlive = s.enemies.filter((e) => !e.isBoss).length;
    if (midwayAlive < expected && s.midwayLeft > 4) {
      const r = streamRng(s.seed, `midway:${s.stage}:${s.enemies.length}:${wave}`);
      const x = 40 + r() * (FIELD_W - 80);
      s.enemies.push(
        makeEnemy(s, x, -20, midwayCardFor(s.stage, Math.floor(r() * 1000)), false, { x, y: 90 + r() * 90 }),
      );
    }
    if (s.midwayLeft <= 0) {
      // Midway always opens on card 0; spell challenges that need a mid-list
      // card use skipMidway at createRun time instead.
      spawnStageBoss(s, 0);
    }
  }

  // 4) Enemies: glide in, then run their card's emitters.
  for (const e of s.enemies) {
    if (e.entryTo && e.entryFrom) {
      e.entryT = Math.min(1, e.entryT + dt / 1.1);
      const t = e.entryT * e.entryT * (3 - 2 * e.entryT); // smoothstep
      e.x = e.entryFrom.x + (e.entryTo.x - e.entryFrom.x) * t;
      e.y = e.entryFrom.y + (e.entryTo.y - e.entryFrom.y) * t;
      if (e.entryT >= 1) {
        e.entryTo = null;
        e.entryFrom = null;
      }
      continue;
    }
    if (!e.card) continue;
    e.cardElapsed += dt;
    const emitters = allEmitters(e.card);
    const hpFrac = e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 0;
    for (let i = 0; i < emitters.length; i++) {
      const em = emitters[i];
      if (e.cardElapsed < em.delay) continue;
      if (!emitterActive(e.card, i, hpFrac)) continue;
      const scaled = scaleEmitter(em, s.intensity);
      e.emitterAngles[i] += scaled.angularVel * dt;
      e.emitterClocks[i] += dt;
      while (e.emitterClocks[i] >= scaled.interval) {
        e.emitterClocks[i] -= scaled.interval;
        // Volley index drives the wall's gap walk, derived from elapsed time
        // so it stays a pure function of the run.
        emitFrom(s, e, em, i, Math.floor(e.cardElapsed / scaled.interval));
      }
    }
  }

  // 5) Player fire.
  const interval = 1 / fireRate(s);
  // Volleys are driven off elapsed time so the cadence is frame-rate independent.
  const volleysBefore = Math.floor((s.elapsed - dt) / interval);
  const volleysNow = Math.floor(s.elapsed / interval);
  for (let i = volleysBefore; i < volleysNow; i++) fireVolley(s);

  // 6) Resolve dead enemies and finished spell cards.
  const survivors: Enemy[] = [];
  for (const e of s.enemies) {
    if (!e.isBoss) {
      if (e.hp <= 0) {
        s.score += Math.round(e.score * s.grazeMult);
        if (s.powerTier < MAX_POWER_TIER && (s.tick + e.id) % 3 === 0) {
          s.fragments.push({ id: s.nextId++, x: e.x, y: e.y, vy: 30, age: 0 });
        }
      } else if (e.y < FIELD_H + 40) {
        survivors.push(e);
      }
      continue;
    }

    // Boss: a card ends either by being broken (capture) or by timing out.
    const limit = (e.card?.timeLimit ?? 30) + cardTimeBonus(s);
    const broken = e.hp <= 0;
    const timedOut = e.cardElapsed >= limit;
    if (!broken && !timedOut) {
      survivors.push(e);
      continue;
    }

    if (broken) {
      s.captures += 1;
      s.score += Math.round((CAPTURE_BONUS + e.score) * s.grazeMult);
      s.lastCardResult = 'captured';
      if (e.card && !s.capturedCardIds.includes(e.card.id)) {
        s.capturedCardIds.push(e.card.id);
      }
      // Bullet Alchemy: cleared spell-card bullets crystallize into golden Star Crystals.
      spawnStarCrystals(s, s.bullets, 20);

      // Perfect Spell Card Capture Bonus: defeated without taking a hit AND without bombing.
      const perfectCapture = !e.cardDamaged && !e.cardBombed;
      if (perfectCapture) {
        s.spellsCaptured += 1;
        const perfectBonus = PERFECT_CAPTURE_STAGE_BONUS * s.stage;
        s.score += perfectBonus;
        addOverdrive(s, OVERDRIVE_CAPTURE_GAIN, true);
        s.captureBanner = {
          text: `★ 完封收卡 +${perfectBonus.toLocaleString('en-US')}`,
          subtext: e.card?.name ?? '',
          timer: 2.6,
          maxTimer: 2.6,
        };
        // Burst extra power fragments & golden Star Crystals from the boss.
        for (let i = 0; i < 3; i++) {
          s.fragments.push({
            id: s.nextId++,
            x: e.x + (i - 1) * 28,
            y: e.y + 10,
            vy: -42 - i * 6,
            age: 0,
            kind: 'power',
          });
        }
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI * 2 * i) / 6;
          s.fragments.push({
            id: s.nextId++,
            x: e.x + Math.cos(angle) * 22,
            y: e.y + Math.sin(angle) * 22,
            vy: -30,
            age: 0,
            kind: 'star',
            autoPull: true,
          });
        }
      }
    } else {
      s.lastCardResult = 'timeout';
    }
    s.bullets = [];

    const boss = bossFor(s.stage);
    const nextIndex = e.cardIndex + 1;
    if (!s.config.singleCard && nextIndex < boss.cards.length) {
      const card = boss.cards[nextIndex];
      const next: Enemy = {
        ...e,
        card,
        cardIndex: nextIndex,
        cardElapsed: 0,
        cardDamaged: false,
        cardBombed: false,
        hp: card.hp,
        maxHp: card.hp,
        emitterClocks: allEmitters(card).map(() => 0),
        emitterAngles: allEmitters(card).map(() => 0),
      };
      survivors.push(next);
    }
    // else: the stage is over; the boss simply leaves.
  }
  s.enemies = survivors;

  // 7) Bullets: time-dilated advance, Mirror Parry counter-beams, graze, hit.
  const hitR = hitboxRadius(s);
  const grazeR = grazeRadius(s);
  const parryActive = s.specialLeft > 0 && craft.special.kind === 'parry';
  const parryR = parryActive ? parryRadius(s) : 0;
  const bulletDt = s.overdriveLeft > 0 ? dt * OVERDRIVE_TIME_SCALE : dt;
  const kept: Bullet[] = [];
  let died = false;
  for (const b of s.bullets) {
    advanceBullet(b, dt, bulletDt);
    if (b.age > b.lifetime || offField(b)) continue;
    const d = Math.hypot(b.x - s.px, b.y - s.py);

    // Mirror Parry intercepts incoming enemy bullets before they can harm the craft.
    if (parryActive && d <= b.r + parryR) {
      s.parryCount += 1;
      handleGrazeTriggered(s, true);
      s.score += Math.round(PARRY_SCORE_PER_BULLET * s.grazeMult);

      const target = nearestEnemy(s, b.x, b.y);
      if (target) {
        target.hp -= parryCounterDamage(s);
      }
      if (s.fxBeams.length < 36) {
        s.fxBeams.push({
          id: s.nextId++,
          x1: b.x,
          y1: b.y,
          x2: target ? target.x : b.x,
          y2: target ? target.y : 12,
          kind: 'parry',
          life: 0.22,
          maxLife: 0.22,
        });
      }
      if (s.fragments.length < 48) {
        s.fragments.push({
          id: s.nextId++,
          x: b.x,
          y: b.y,
          vy: -20,
          age: 0,
          kind: 'star',
          autoPull: true,
        });
      }
      continue;
    }

    if (d <= b.r + hitR) {
      if (s.invuln <= 0 && !died) {
        died = true;
        continue;
      }
    } else if (!b.grazed && d <= b.r + grazeR) {
      b.grazed = true;
      handleGrazeTriggered(s, false);
    }
    kept.push(b);
  }
  s.bullets = kept;
  s.grazeMult = Math.max(1, s.grazeMult - GRAZE_DECAY_PER_SEC * dt);
  s.peakGrazeMult = Math.max(s.peakGrazeMult, state.grazeMult, s.grazeMult);
  if (died) killPlayer(s);
  if (s.phase !== 'playing') return s;

  // 8) Fragments & Star Crystals.
  const pull = fragmentPull(s);
  const keptFrags: PowerFragment[] = [];
  for (const f of s.fragments) {
    f.age += dt;
    const isStar = f.kind === 'star';
    const strongPull = Boolean(f.autoPull || isStar);
    if (strongPull) {
      const dx = s.px - f.x;
      const dy = s.py - f.y;
      const dd = Math.hypot(dx, dy) || 1;
      const pullSpeed = 340 + pull * 65;
      f.x += (dx / dd) * pullSpeed * dt;
      f.y += (dy / dd) * pullSpeed * dt;
    } else {
      f.vy = Math.min(70, f.vy + 60 * dt);
      f.y += f.vy * dt;
      if (pull > 0) {
        const dx = s.px - f.x;
        const dy = s.py - f.y;
        const dd = Math.hypot(dx, dy) || 1;
        f.x += (dx / dd) * 70 * pull * dt;
        f.y += (dy / dd) * 70 * pull * dt;
      }
    }
    const armSec = isStar ? 0.12 : FRAGMENT_ARM_SEC;
    const pickR = isStar ? 26 : 22;
    if (f.age >= armSec && Math.hypot(f.x - s.px, f.y - s.py) < pickR) {
      collectFragment(s, f);
      continue;
    }
    if (f.y < FIELD_H + 30 && f.age < 12) keptFrags.push(f);
  }
  s.fragments = keptFrags;

  // 9) Stage clear?
  if (s.bossSpawned && s.enemies.length === 0) {
    // Practice / single-card modes end on the mode's last stage without the
    // unused final upgrade pick. Full five-stage clears keep the classic
    // "offer then win on pick" flow after stage 5.
    if (s.stage >= s.config.endStage && (s.config.singleCard || s.config.endStage < STAGE_COUNT)) {
      s.phase = 'won';
      s.score += s.lives * SCORE_PER_LIFE + s.bombs * SCORE_PER_BOMB;
    } else {
      offerUpgrades(s);
    }
  }

  return s;
}
