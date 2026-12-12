/**
 * Timing + positioning windows for block quality.
 * Impact is when the shuttle crosses the racket plane (impactZ).
 */

/** @typedef {'perfect' | 'good' | 'block' | 'miss'} ContactGrade */

export const IMPACT_Z = 4;
export const DIVE_COST = 30;

/** Pick one incoming shuttle per swing. A ball past the racket must not steal the next swing. */
export function swingTarget(shuttles) {
  let target = null;
  let eta = Infinity;
  for (const shuttle of shuttles) {
    if (shuttle.userData.returning || shuttle.userData.scored) continue;
    const time = etaToImpact(shuttle.position, shuttle.userData.velocity);
    if (time === null || time >= eta) continue;
    if (time === 0 && target) continue;
    if (time > 0 || !target) {
      target = shuttle;
      eta = time === 0 ? Infinity : time;
    }
  }
  return target;
}

// Positive means the racket peaks before the shuttle reaches the impact plane.
export function estimatedOffsetMs(eta, duration) {
  return Number.isFinite(eta) ? Math.round((eta - duration * 0.45) * 1000) : null;
}

export function timingLabel(offset) {
  if (offset === null) return '未揮拍';
  if (offset === 0) return '正好';
  return `${offset > 0 ? '早' : '晚'} ${Math.abs(offset)}ms`;
}

export function missCue(offset, duration) {
  if (offset === null) return '對準落點後揮拍';
  const peakMs = Math.round(duration * 0.45 * 1000);
  if (offset > duration * 1000 - peakMs) return '早了，等球靠近再揮';
  if (offset <= estimatedOffsetMs(0, duration)) return '晚了，提早揮拍';
  return '讓拍面對準落點';
}
export const WINDOW_PERFECT_MS = 100;
export const WINDOW_GOOD_MS = 260;
export const DEFENSIVE_LIFT_GOOD_WINDOW_BONUS = 40;

// Keep drag, racket smoothing and scoring on the same time grid at every refresh rate.
export function fixedStep(update) {
  const dt = 1 / 60;
  let remainder = 0;
  return elapsed => {
    remainder += Math.min(elapsed, .1);
    while (remainder >= dt - 1e-10) {
      remainder -= dt;
      update(dt);
    }
  };
}

// Depth determines when the ball is reachable. Only the aim across the face
// determines how close to the string bed's center it lands.
export function contactPosition(ball, center) {
  const dx = ball.x - center.x;
  const dy = ball.y - center.y;
  if (Math.hypot(dx, dy, ball.z - center.z) > POS_REACH) return 'out';
  return gradePosition(Math.hypot(dx, dy));
}

/** Position radii (world units) at contact. */
export const POS_PERFECT = 1.6;
export const POS_GOOD = 3.2;
export const POS_REACH = 4.2;

export const HIT_STOP_PERFECT = 0.14;
export const HIT_STOP_GOOD = 0.07;

/**
 * Pentatonic scale semitones for combo hits (Sakurai coordinate-audio-visual-priority).
 * Sustained rallies climb the pitch ladder to heighten auditory tension.
 */
export const COMBO_PENTATONIC_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16];

/**
 * Calculate pitch multiplier for a combo count.
 * @param {number} [combo]
 * @returns {number}
 */
export function comboPitchMultiplier(combo = 1) {
  const current = combo ?? 1;
  const effectiveStep = Math.max(0, Math.min(COMBO_PENTATONIC_SEMITONES.length - 1, Math.floor(current) - 1));
  const semitones = COMBO_PENTATONIC_SEMITONES[effectiveStep];
  return Math.pow(2, semitones / 12);
}

/**
 * @param {number} waveTier  0–2 drill phase or score-attack wave floor
 * @param {number} [combo]
 * @param {number} [bonusMs]  reaction calibration offset (e.g. mobile touch tolerance)
 * @param {number} [angleBias] racket tilt angle: +1 forward net angle (W), -1 defensive back-lift (S)
 */
export function getTimingWindowsMs(waveTier = 0, combo = 0, bonusMs = 0, angleBias = 0) {
  const tier = Math.min(6, Math.max(0, waveTier) + Math.floor(combo / 8));
  const defensiveBonus = angleBias === -1 ? DEFENSIVE_LIFT_GOOD_WINDOW_BONUS : 0;
  return {
    perfect: Math.max(50, WINDOW_PERFECT_MS - tier * 8),
    good: Math.max(140, WINDOW_GOOD_MS - tier * 16 + bonusMs + defensiveBonus),
  };
}

/**
 * Estimate when a shuttle at `pos` with `vel` will cross impactZ (seconds).
 * Returns null if not approaching the plane.
 * @param {{ z: number }} pos
 * @param {{ z: number }} vel
 * @param {number} [impactZ]
 */
export function etaToImpact(pos, vel, impactZ = IMPACT_Z) {
  if (vel.z <= 0.01) return null;
  const dz = impactZ - pos.z;
  if (dz <= 0) return 0;
  return dz / vel.z;
}

/**
 * Grade a swing against impact timing (seconds).
 * @param {number} swingAgeSec  seconds since swing started when contact/impact happens
 * @param {number} swingDurationSec
 * @param {number} etaAtSwingStart  estimated seconds to impact when swing began (null → treat as late)
 * @param {{ perfect: number, good: number }} windowsMs
 * @returns {'perfect' | 'good' | 'late'}
 */
export function gradeTiming(swingAgeSec, swingDurationSec, etaAtSwingStart, windowsMs) {
  // Ideal: swing peak (~half duration) lands on impact.
  const peak = swingDurationSec * 0.45;
  let errMs;
  if (etaAtSwingStart == null || !Number.isFinite(etaAtSwingStart)) {
    errMs = 400;
  } else {
    // At swing start, eta was T. Contact happens at swingAge. Error = |T - peak|.
    errMs = Math.abs(etaAtSwingStart - peak) * 1000;
  }
  if (errMs <= windowsMs.perfect) return 'perfect';
  if (errMs <= windowsMs.good) return 'good';
  return 'late';
}

/**
 * @param {number} distance
 * @returns {'perfect' | 'good' | 'reach' | 'out'}
 */
export function gradePosition(distance) {
  if (distance <= POS_PERFECT) return 'perfect';
  if (distance <= POS_GOOD) return 'good';
  if (distance <= POS_REACH) return 'reach';
  return 'out';
}

/**
 * Combine timing + position into a contact grade when the racket touches the shuttle.
 * @param {{
 *   swinging: boolean,
 *   timing: 'perfect'|'good'|'late',
 *   position: 'perfect'|'good'|'reach'|'out',
 * }} input
 * @returns {ContactGrade}
 */
export function combineContact(input) {
  if (input.position === 'out') return 'miss';
  if (!input.swinging) return 'block';
  if (input.timing === 'perfect' && (input.position === 'perfect' || input.position === 'good')) {
    return 'perfect';
  }
  if (input.timing === 'good' || input.position === 'perfect') {
    return 'good';
  }
  if (input.timing === 'late' && input.position === 'reach') {
    return 'block';
  }
  if (input.timing === 'late') return 'block';
  return 'good';
}

/**
 * Aim zone from normalised pointer X (−1…1) for counterattack direction.
 * @param {number} mouseX
 * @returns {'left' | 'center' | 'right'}
 */
export function aimZoneFromMouse(mouseX) {
  if (mouseX < -0.28) return 'left';
  if (mouseX > 0.28) return 'right';
  return 'center';
}

/**
 * Score-attack points for a graded contact.
 * @param {ContactGrade} grade
 * @param {number} combo  combo before this hit
 * @param {'left'|'center'|'right'} aimZone
 */
export function scoreForContact(grade, combo, aimZone) {
  if (grade === 'miss') return 0;
  if (grade === 'block') return 40;
  const corner = aimZone === 'center' ? 1 : 1.35;
  if (grade === 'perfect') {
    return Math.round((1000 + combo * 120) * corner);
  }
  if (grade === 'good') {
    return Math.round((320 + combo * 40) * corner);
  }
  return 0;
}

/**
 * Whether a perfect/good return wins the versus point against CPU cover style.
 * @param {ContactGrade} grade
 * @param {'left'|'center'|'right'} aimZone
 * @param {{ coverLeft: number, coverCenter: number, coverRight: number, defense: number }} cover
 * @param {() => number} rng
 */
export function versusReturnWinsPoint(grade, aimZone, cover, rng) {
  if (grade === 'perfect') {
    const weak =
      aimZone === 'left'
        ? 1 - cover.coverLeft
        : aimZone === 'right'
          ? 1 - cover.coverRight
          : 1 - cover.coverCenter;
    return rng() < Math.min(0.97, 0.72 + weak * 0.35);
  }
  if (grade === 'good') {
    const covered =
      aimZone === 'left'
        ? cover.coverLeft
        : aimZone === 'right'
          ? cover.coverRight
          : cover.coverCenter;
    const chance = Math.max(0.12, 0.55 - covered * 0.35 - cover.defense * 0.15);
    return rng() < chance;
  }
  return false;
}
