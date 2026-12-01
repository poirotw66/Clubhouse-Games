// Sailing model.
//
// The sail is treated as an aerofoil in the *apparent* wind (true wind minus
// boat velocity). With the apparent wind β degrees off the bow, lift L and
// drag D resolve into the classic pair:
//
//   drive = L·sin β − D·cos β        side = L·cos β + D·sin β
//
// which is what makes the boat behave like a real one: no drive in the no-go
// zone, best speed on a reach, and a big heeling force when close-hauled that
// you pay for in leeway.

import { clamp, damp, angleDelta } from './math.js';
import { sampleWater } from './shaderChunks.js';

export const NO_GO = (32 * Math.PI) / 180;      // can't point closer than this
const NO_GO_SOFT = (48 * Math.PI) / 180;        // full power by here
const STALL = (24 * Math.PI) / 180;             // angle of attack at peak lift
const MAX_TRIM = (88 * Math.PI) / 180;
const MIN_TRIM = (6 * Math.PI) / 180;

const TURN_RATE = 1.7;
const TURN_RATE_ARCADE = 2.85;
const MAX_HEEL = (28 * Math.PI) / 180;
// Gentle minimum steerage floor (m/s) in Easy Mode when out of irons or tacking.
export const STEERAGE_FLOOR = 2.5;
const POWER = 0.038;          // sail force scale (hard mode a bit quicker too)
const DRAG_FWD = 0.034;       // hull resistance (quadratic)
const DRAG_LAT = 0.9;         // keel resistance to leeway

/**
 * Lift coefficient: rises to a peak at STALL, then bleeds away post-stall.
 * The decay runs out to broadside rather than to 2·STALL, because cutting lift
 * to exactly zero at 48° left a dead band on the deeper angles — the sail
 * stopped working before drag took over, so bearing away could *gain* speed.
 */
function liftCoef(alpha) {
  const a = Math.abs(alpha);
  if (a <= 0) return 0;
  if (a <= STALL) return 1.55 * Math.sin((Math.PI / 2) * (a / STALL));
  const t = clamp((a - STALL) / (Math.PI / 2 - STALL), 0, 1);
  return 1.55 * Math.pow(1 - t, 1.3);
}

/** Drag coefficient: small when attached, flat-plate when broadside. */
function dragCoef(alpha) {
  const s = Math.sin(clamp(Math.abs(alpha), 0, Math.PI / 2));
  return 0.09 + 1.45 * s * s;
}

export function pointOfSail(awa) {
  const a = Math.abs(awa);
  if (a < NO_GO) return { key: 'irons', label: '頂風（無法前進）' };
  if (a < (60 * Math.PI) / 180) return { key: 'close', label: '搶風航行' };
  if (a < (100 * Math.PI) / 180) return { key: 'beam', label: '橫風航行' };
  if (a < (150 * Math.PI) / 180) return { key: 'broad', label: '斜順風' };
  return { key: 'run', label: '順風航行' };
}

export function createBoatState(startHeading = 0) {
  return {
    x: 0,
    z: 0,
    heading: startHeading,
    surge: 0,            // forward speed, m/s
    sway: 0,             // sideways slip (leeway), m/s
    vx: 0,
    vz: 0,
    yawRate: 0,
    heel: 0,
    pitch: 0,
    trim: (45 * Math.PI) / 180,
    rudder: 0,
    side: 1,             // which side the sail is set on (+1 / -1)
    awa: Math.PI,
    apparentSpeed: 0,
    drive: 0,
    heelForce: 0,
    luffing: 0,
    autoTrim: true,
    waterY: 0,
  };
}

/**
 * @param {number} seed
 * @param {Partial<import('./courses.js').WindProfile>} [profile]
 */
export function createWind(seed = 1, profile = {}) {
  // Default matches harbor: start heading (−100°) opens as a run.
  const DOWNWIND_FROM = (80 * Math.PI) / 180;

  let stepBias = 0;
  let nextStepAt = 8 + seed * 2.5;
  let gustBoost = 0;
  let gustUntil = 0;
  let wasGusting = false;

  const wind = {
    baseFrom: profile.baseFrom ?? DOWNWIND_FROM,
    baseSpeed: profile.baseSpeed ?? 7.0,
    shiftAmp: profile.shiftAmp ?? 0.16,
    shiftRate: profile.shiftRate ?? 0.055,
    gustAmp: profile.gustAmp ?? 0.9,
    gustRate: profile.gustRate ?? 0.13,
    stepPeriod: profile.stepPeriod ?? 0,
    stepAmp: profile.stepAmp ?? 0.3,
    from: profile.baseFrom ?? DOWNWIND_FROM,
    speed: profile.baseSpeed ?? 7.0,
    seed,
    /** True while a gust spike is active — HUD / SFX hook. */
    gusting: false,
    /** Rising edge this frame (cleared by consumer via consumeGustEdge). */
    gustEdge: false,

    applyProfile(next) {
      this.baseFrom = next.baseFrom ?? this.baseFrom;
      this.baseSpeed = next.baseSpeed ?? this.baseSpeed;
      this.shiftAmp = next.shiftAmp ?? this.shiftAmp;
      this.shiftRate = next.shiftRate ?? this.shiftRate;
      this.gustAmp = next.gustAmp ?? this.gustAmp;
      this.gustRate = next.gustRate ?? this.gustRate;
      this.stepPeriod = next.stepPeriod ?? this.stepPeriod;
      this.stepAmp = next.stepAmp ?? this.stepAmp;
      this.from = this.baseFrom;
      this.speed = this.baseSpeed;
      stepBias = 0;
      nextStepAt = 8 + this.seed * 2.5;
      gustBoost = 0;
      gustUntil = 0;
      this.gusting = false;
      this.gustEdge = false;
      wasGusting = false;
    },

    consumeGustEdge() {
      const edge = this.gustEdge;
      this.gustEdge = false;
      return edge;
    },

    update(time) {
      const shiftAmp = this.shiftAmp;
      const shiftRate = this.shiftRate;
      const gustAmp = this.gustAmp;
      const gustRate = this.gustRate;
      const stepPeriod = this.stepPeriod;
      const stepAmp = this.stepAmp;

      // Continuous oscillation — line choice on a beat changes as the breeze shifts.
      const shift =
        Math.sin(time * shiftRate + this.seed) * shiftAmp +
        Math.sin(time * shiftRate * 0.38 + this.seed * 2.1) * shiftAmp * 0.55;

      // Discrete wind shifts: step the mean so a layline suddenly goes soft.
      if (stepPeriod > 0 && time >= nextStepAt) {
        const dir = Math.sin(time * 17.3 + this.seed * 4.1) >= 0 ? 1 : -1;
        stepBias = clamp(stepBias + dir * stepAmp, -stepAmp * 2.2, stepAmp * 2.2);
        nextStepAt = time + stepPeriod * (0.65 + 0.7 * (0.5 + 0.5 * Math.sin(time * 3.7 + seed)));
      }

      // Background flutter plus occasional hard gusts.
      const flutter =
        Math.sin(time * gustRate + this.seed * 1.7) * gustAmp * 0.55 +
        Math.sin(time * gustRate * 0.32 + this.seed * 3.3) * gustAmp * 0.35;
      if (time > gustUntil && Math.sin(time * 0.37 + this.seed) > 0.92) {
        gustBoost = gustAmp * (0.85 + 0.4 * Math.abs(Math.sin(time * 5.1 + seed)));
        gustUntil = time + 2.4 + (seed % 3) * 0.4;
      }
      if (time > gustUntil) gustBoost *= Math.exp(-1.8 * (1 / 60));
      const gust = flutter + gustBoost;

      this.from = this.baseFrom + shift + stepBias;
      this.speed = Math.max(1.5, this.baseSpeed + gust);
      this.gusting = gustBoost > gustAmp * 0.35 || gust > gustAmp * 0.75;
      if (this.gusting && !wasGusting) this.gustEdge = true;
      wasGusting = this.gusting;
    },

    /** Velocity vector of the air (where it is going), in world XZ. */
    vector() {
      return {
        x: -Math.sin(this.from) * this.speed,
        z: -Math.cos(this.from) * this.speed,
      };
    },
  };

  return wind;
}

/**
 * Advance the boat one step.
 * input: { rudder: -1..1, trimDelta: -1..1, autoTrim: bool }
 * assist: truthy in easy mode — keeps a little steerage way on (see below).
 */
export function stepSailing(boat, wind, input, dt, time, waveAmp, assist = false) {
  const forwardX = Math.sin(boat.heading);
  const forwardZ = Math.cos(boat.heading);
  // Starboard (right of the bow) in a +Y-up right-handed frame.
  const rightX = forwardZ;
  const rightZ = -forwardX;

  // World velocity from body-frame surge/sway.
  const velX = forwardX * boat.surge + rightX * boat.sway;
  const velZ = forwardZ * boat.surge + rightZ * boat.sway;

  // Apparent wind = true wind - boat velocity.
  const w = wind.vector();
  const appX = w.x - velX;
  const appZ = w.z - velZ;
  const apparentSpeed = Math.hypot(appX, appZ);

  // Angle of the apparent wind measured from the bow (0 = dead ahead).
  const fromX = -appX;
  const fromZ = -appZ;
  const dot = forwardX * fromX + forwardZ * fromZ;
  const cross = rightX * fromX + rightZ * fromZ;
  const awa = Math.atan2(cross, dot);
  const beta = Math.abs(awa);

  // The sail sets to leeward; hold the old side through head-to-wind so it
  // doesn't flip-flop while tacking.
  if (beta > (12 * Math.PI) / 180) {
    boat.side = Math.sign(cross) || boat.side;
  }

  // --- trim -----------------------------------------------------------------
  // Ease the sheet as the wind moves aft, holding the sail near its peak-lift
  // angle of attack. A fixed fraction of beta can't do this: it only hits the
  // peak at one point of sail and stalls the sail everywhere else, which
  // hollows out the reach where the boat should be quickest.
  const ideal = clamp(beta - STALL, MIN_TRIM, MAX_TRIM);
  // Easy / arcade: always lock the sail to the ideal angle — player never
  // manages the sheet.
  if (assist || input.autoTrim) {
    const rate = assist ? 18 : 5.5;
    boat.trim += (ideal - boat.trim) * damp(rate, dt);
    if (assist) boat.trim = ideal; // snap — no lagging sheet in easy mode
  } else if (input.trimDelta) {
    boat.trim = clamp(boat.trim + input.trimDelta * 1.35 * dt, MIN_TRIM, MAX_TRIM);
  }

  // --- sail forces ----------------------------------------------------------
  const alpha = beta - boat.trim;         // angle of attack on the sail
  // Wind-driven propulsion: entering no-go zone slows the boat down naturally.
  const noGoLo = NO_GO;
  const noGoHi = NO_GO_SOFT;
  const noGo = smoothstep(noGoLo, noGoHi, beta);

  let cl = 0;
  let cd = dragCoef(alpha);
  let luff = 0;

  if (alpha < 0) {
    // Sheeted out too far: the luff collapses and the sail shakes.
    luff = clamp(-alpha / 0.5, 0, 1);
    cd *= 0.35;
  } else {
    cl = liftCoef(alpha) * noGo;
    luff = (1 - noGo) * 0.85;
    if (alpha > STALL * 2) luff = Math.max(luff, clamp((alpha - STALL * 2) / 0.7, 0, 0.8));
  }

  const heelFactor = Math.cos(boat.heel);
  // Easy mode boost when holding course / accelerating with wind
  const boosting = Boolean(assist && input.holdCourse);
  const boostMult = boosting ? 1.5 : 1.0;
  const q = POWER * (assist ? 1.35 : 1.15) * boostMult * apparentSpeed * apparentSpeed;
  let drive = q * (cl * Math.sin(beta) - cd * Math.cos(beta)) * heelFactor;
  const side = q * (cl * Math.cos(beta) + cd * Math.sin(beta)) * heelFactor * Math.sign(cross || 1);

  // --- hull -----------------------------------------------------------------
  const dragScale = assist ? (boosting ? 0.62 : 0.78) : 1;
  const resist = (DRAG_FWD * boat.surge * Math.abs(boat.surge)
    + 0.18 * boat.surge
    + 0.022 * Math.pow(Math.max(0, Math.abs(boat.surge) - (assist ? 14.5 : 6.8)), 3)
      * Math.sign(boat.surge || 1)) * dragScale;

  const lateralResist = DRAG_LAT * boat.sway * Math.abs(boat.sway) + 2.6 * boat.sway;

  boat.surge += (drive - resist + boat.sway * boat.yawRate) * dt;
  boat.sway += (side - lateralResist - boat.surge * boat.yawRate) * dt;
  boat.surge = Math.max(boat.surge, -1.2);

  // Easy mode: authentic wind-driven propulsion with a gentle steerage floor (~2.5 m/s)
  // when out of irons or actively tacking, so beginners maintain steerage way
  // without a flat motor override. In irons, the boat decelerates naturally.
  if (assist) {
    const inIrons = beta < NO_GO;
    const isTacking = Math.abs(boat.yawRate) > 0.12 || Math.abs(input.rudder || 0) > 0.25;
    if (!inIrons || isTacking) {
      if (boat.surge < STEERAGE_FLOOR) {
        boat.surge += (STEERAGE_FLOOR - boat.surge) * damp(6.0, dt);
      }
    }
    boat.sway *= Math.exp(-2.2 * dt);
  }

  // --- steering -------------------------------------------------------------
  const turnRate = assist ? TURN_RATE_ARCADE : TURN_RATE;
  boat.rudder += (input.rudder * (assist ? 1.0 : 0.75) - boat.rudder) * damp(assist ? 14 : 9, dt);
  // Rudder needs flow, but keep a floor so you can still turn out of irons.
  const authority = clamp(0.55 + Math.abs(boat.surge) / 1.6, 0, 1.45);
  // Weather helm: mild so beginners aren't constantly fighting the boat.
  const weatherHelm = assist ? 0 : Math.sin(awa) * Math.abs(boat.heel) * 0.08;
  const targetYaw = (boat.rudder * turnRate * authority + weatherHelm) * Math.sign(boat.surge >= 0 ? 1 : -1);
  boat.yawRate += (targetYaw - boat.yawRate) * damp(assist ? 10 : 6, dt);
  boat.heading += boat.yawRate * dt;

  // --- attitude -------------------------------------------------------------
  const targetHeel = clamp(-side * 1.35, -MAX_HEEL, MAX_HEEL);
  boat.heel += (targetHeel - boat.heel) * damp(2.6, dt);

  // --- position, riding the wave surface ------------------------------------
  const nvX = forwardX * boat.surge + rightX * boat.sway;
  const nvZ = forwardZ * boat.surge + rightZ * boat.sway;
  boat.x += nvX * dt;
  boat.z += nvZ * dt;
  boat.vx = nvX;
  boat.vz = nvZ;

  const surface = sampleWater(boat.x, boat.z, time, waveAmp);
  boat.waterY = surface.y;

  // Pitch/roll follow the local wave slope, blended with sail-driven heel.
  const slopeFwd = -(surface.nx * forwardX + surface.nz * forwardZ);
  const slopeSide = -(surface.nx * rightX + surface.nz * rightZ);
  boat.pitch += (Math.atan(slopeFwd * 1.15) - boat.pitch) * damp(3.4, dt);
  boat.waveRoll = Math.atan(slopeSide * 0.9);

  boat.awa = awa;
  boat.apparentSpeed = apparentSpeed;
  boat.drive = drive;
  boat.heelForce = Math.abs(side);
  boat.luffing = luff;
  boat.speed = Math.hypot(nvX, nvZ);
  boat.trimIdeal = ideal;

  return boat;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export { smoothstep };
