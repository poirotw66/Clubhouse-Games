/* Pure Stunt Arena logic & 3D course definitions. Zero DOM or Three.js dependencies. */

export const MAX_AIR = 100;
export const DEFAULT_COURSE_ID = 'low-needle';
export const STUNT_COURSE_STORAGE_KEY = 'wallflip3.stuntCourse';

// Canonical launch lip coordinates for track course 0 (Loop 165°, R10.5, straight 8.8).
const BASE_TOP_X = -5.8;
const BASE_TOP_Y = 22.9;

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const INVERT_COS_LIMIT = -0.55;
const INVERT_ALT_MIN = 3.0;
const INVERT_HOLD_SEC = 0.45;
const LOW_SAVE_ALT_MAX = 4.0;
const LOW_SAVE_TILT_TRIGGER = 25 * DEG;
const LOW_SAVE_DESCENT_TRIGGER = 5.2;
const LOW_SAVE_SPIN_LIMIT = 2.5;
const RING_PLANE_THICKNESS = 0.65;

const freezeRing = r => Object.freeze({ ...r });
const freezeCourse = c => Object.freeze({
  ...c,
  rings: Object.freeze(c.rings.map(freezeRing)),
  bullseye: Object.freeze({ ...c.bullseye }),
});

/**
 * Three selectable 3D stunt ring courses aligned with achievable flight arcs
 * from the curved ramp wall (course 0 reference top: x=-5.8, y=22.9).
 *
 * Ring kinds:
 * - 'refill': cyan air-refill ring (+20% air reserve, clamped to MAX_AIR)
 * - 'gold':   gold bonus ring (higher trick points and combo boost)
 */
export const STUNT_COURSES = Object.freeze([
  freezeCourse({
    id: 'low-needle',
    name: '低空穿針',
    nameEn: 'Low Needle',
    desc: '高速貼地穿環，考驗精準控高',
    descEn: 'Fast low-altitude hoops rewarding tight flight control',
    rings: [
      { id: 'ln-1', kind: 'refill', x: -28,  y: 24.8, z: 0, r: 4.4, pts: 120, airRefill: 20 },
      { id: 'ln-2', kind: 'gold',   x: -60,  y: 22.2, z: 0, r: 4.0, pts: 200, airRefill: 0 },
      { id: 'ln-3', kind: 'refill', x: -94,  y: 17.8, z: 0, r: 4.2, pts: 120, airRefill: 20 },
      { id: 'ln-4', kind: 'gold',   x: -130, y: 11.8, z: 0, r: 3.9, pts: 250, airRefill: 0 },
      { id: 'ln-5', kind: 'gold',   x: -164, y: 6.2,  z: 0, r: 3.8, pts: 300, airRefill: 0 },
    ],
    bullseye: {
      centerX: -215,
      centerZ: 0,
      outerRadius: 11.8,
      innerRadius: 4.2,
      outerMult: 1.25,
      innerMult: 1.5,
    },
  }),
  freezeCourse({
    id: 'high-loop',
    name: '高空迴圈',
    nameEn: 'High Loop',
    desc: '補氣環接力，衝刺高空黃金頂點多連翻',
    descEn: 'Air-refill chain fueling high-altitude gold apex rings for multi-flips',
    rings: [
      { id: 'hl-1', kind: 'refill', x: -32,  y: 26.2, z: 0, r: 4.6, pts: 120, airRefill: 20 },
      { id: 'hl-2', kind: 'gold',   x: -66,  y: 29.8, z: 0, r: 4.4, pts: 250, airRefill: 0 },
      { id: 'hl-3', kind: 'refill', x: -106, y: 34.0, z: 0, r: 4.6, pts: 150, airRefill: 20 },
      { id: 'hl-4', kind: 'gold',   x: -146, y: 31.8, z: 0, r: 4.4, pts: 300, airRefill: 0 },
      { id: 'hl-5', kind: 'refill', x: -190, y: 23.8, z: 0, r: 4.6, pts: 150, airRefill: 20 },
      { id: 'hl-6', kind: 'gold',   x: -236, y: 15.2, z: 0, r: 4.3, pts: 350, airRefill: 0 },
    ],
    bullseye: {
      centerX: -320,
      centerZ: 0,
      outerRadius: 11.8,
      innerRadius: 4.5,
      outerMult: 1.25,
      innerMult: 1.5,
    },
  }),
  freezeCourse({
    id: 'golden-stairs',
    name: '黃金階梯',
    nameEn: 'Golden Stairs',
    desc: '步步高升黃金環陣，俯衝收尾直擊紅心',
    descEn: 'Ascending gold ring staircase leading into a precision bullseye dive',
    rings: [
      { id: 'gs-1', kind: 'refill', x: -24,  y: 24.5, z: 0, r: 4.5, pts: 120, airRefill: 20 },
      { id: 'gs-2', kind: 'gold',   x: -54,  y: 27.6, z: 0, r: 4.2, pts: 220, airRefill: 0 },
      { id: 'gs-3', kind: 'gold',   x: -86,  y: 30.8, z: 0, r: 4.2, pts: 280, airRefill: 0 },
      { id: 'gs-4', kind: 'refill', x: -120, y: 33.4, z: 0, r: 4.4, pts: 150, airRefill: 20 },
      { id: 'gs-5', kind: 'gold',   x: -172, y: 20.5, z: 0, r: 4.0, pts: 350, airRefill: 0 },
      { id: 'gs-6', kind: 'gold',   x: -222, y: 9.8,  z: 0, r: 4.0, pts: 400, airRefill: 0 },
    ],
    bullseye: {
      centerX: -275,
      centerZ: 0,
      outerRadius: 11.8,
      innerRadius: 4.2,
      outerMult: 1.25,
      innerMult: 1.5,
    },
  }),
]);

export const TRICK_LABELS = Object.freeze({
  hoop:       Object.freeze({ tc: '穿環',           en: 'Hoop Pass' }),
  goldHoop:   Object.freeze({ tc: '黃金穿環',       en: 'Gold Hoop' }),
  refill:     Object.freeze({ tc: '補氣',           en: 'Air Refill' }),
  flip:       Object.freeze({ tc: '單圈翻滾',       en: 'Single Flip' }),
  doubleFlip: Object.freeze({ tc: '二連翻',         en: 'Double Flip' }),
  tripleFlip: Object.freeze({ tc: '三連翻+',        en: 'Triple Flip+' }),
  invertHang: Object.freeze({ tc: '倒飛滯空',       en: 'Inverted Hang' }),
  lowSave:    Object.freeze({ tc: '貼地拉起',       en: 'Low Save' }),
  outerRing:       Object.freeze({ tc: '靶區著陸 ×1.25', en: 'Outer Ring ×1.25' }),
  bullseye:        Object.freeze({ tc: '紅心著陸 ×1.5',  en: 'Bullseye ×1.5' }),
  perfectApex:     Object.freeze({ tc: '頂點翻滾',       en: 'PERFECT APEX' }),
  cleanSweep:      Object.freeze({ tc: '全環制霸',       en: 'CLEAN SWEEP' }),
  butterTouchdown: Object.freeze({ tc: '絲滑著陸',       en: 'BUTTER TOUCHDOWN' }),
});

export function normalizeCourseId(id) {
  return STUNT_COURSES.some(c => c.id === id) ? id : DEFAULT_COURSE_ID;
}

/**
 * Resolve a stunt course definition, optionally shifting rings relative to a
 * different ramp top coordinate so alternate track courses stay aligned.
 */
export function getStuntCourse(id, trackTop = null) {
  const base = STUNT_COURSES.find(c => c.id === id) || STUNT_COURSES[0];
  if (!trackTop || !Number.isFinite(trackTop.x) || !Number.isFinite(trackTop.y)) {
    return base;
  }
  const dx = trackTop.x - BASE_TOP_X;
  const dy = trackTop.y - BASE_TOP_Y;
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return base;
  return freezeCourse({
    ...base,
    rings: base.rings.map(r => ({
      ...r,
      x: Math.round((r.x + dx) * 10) / 10,
      y: Math.max(3.6, Math.round((r.y + dy) * 10) / 10),
    })),
    bullseye: {
      ...base.bullseye,
      centerX: Math.round((base.bullseye.centerX + dx) * 10) / 10,
    },
  });
}

/**
 * Swept segment-vs-hoop intersection test in the YZ plane perpendicular to X.
 * Prevents high-speed tunneling between physics substeps.
 * Returns null on miss, or { t, x, y, z, dist } on pass-through.
 */
export function segmentPassesRing(prev, curr, ring, margin = 0) {
  if (!prev || !curr || !ring) return null;
  const x0 = prev.x, y0 = prev.y, z0 = prev.z ?? 0;
  const x1 = curr.x, y1 = curr.y, z1 = curr.z ?? 0;
  const rx = ring.x, ry = ring.y, rz = ring.z ?? 0;
  const radius = (ring.r || 0) + Math.max(0, margin);
  if (
    !Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(z0) ||
    !Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(z1) ||
    !Number.isFinite(rx) || !Number.isFinite(ry) || !Number.isFinite(rz) ||
    radius <= 0
  ) {
    return null;
  }

  const d0 = x0 - rx;
  const d1 = x1 - rx;

  // Case 1: Segment crosses the ring's YZ plane (strictly or touching an endpoint).
  if ((d0 <= 0 && d1 >= 0) || (d0 >= 0 && d1 <= 0)) {
    const denom = x1 - x0;
    if (Math.abs(denom) > 1e-9) {
      const t = Math.max(0, Math.min(1, (rx - x0) / denom));
      const hy = y0 + (y1 - y0) * t;
      const hz = z0 + (z1 - z0) * t;
      const dist = Math.hypot(hy - ry, hz - rz);
      if (dist <= radius) return { t, x: rx, y: hy, z: hz, dist };
      return null;
    }
    // Coplanar segment (x0 == x1 == rx): test closest YZ point on segment to ring center.
    const sy = y1 - y0, sz = z1 - z0;
    const lenSq = sy * sy + sz * sz;
    const t = lenSq > 1e-9
      ? Math.max(0, Math.min(1, ((ry - y0) * sy + (rz - z0) * sz) / lenSq))
      : 0;
    const hy = y0 + sy * t;
    const hz = z0 + sz * t;
    const dist = Math.hypot(hy - ry, hz - rz);
    return dist <= radius ? { t, x: rx, y: hy, z: hz, dist } : null;
  }

  // Case 2: Near-plane grazing fallback inside ring aperture thickness.
  if (Math.abs(d1) <= RING_PLANE_THICKNESS) {
    const dist = Math.hypot(y1 - ry, z1 - rz);
    if (dist <= radius) return { t: 1, x: x1, y: y1, z: z1, dist };
  }
  return null;
}

/**
 * Restore compressed air reserve clamped safely to [0, maxAir].
 */
export function applyAirRefill(currentAir, amount = 20, maxAir = MAX_AIR) {
  const safeMax = Math.max(0, Number.isFinite(maxAir) ? maxAir : MAX_AIR);
  const before = Math.max(0, Math.min(safeMax, Number.isFinite(currentAir) ? currentAir : 0));
  const add = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const air = Math.min(safeMax, before + add);
  return { air, gained: Math.round((air - before) * 100) / 100 };
}

/**
 * Evaluate touchdown distance against a concentric bullseye pad.
 */
export function evaluateBullseye(x, z, pad, safeLanding = true) {
  if (!safeLanding || !pad || !Number.isFinite(x)) {
    return { tier: 'miss', mult: 1, dist: Infinity, labelKey: null };
  }
  const dist = Math.hypot(x - pad.centerX, (Number.isFinite(z) ? z : 0) - (pad.centerZ || 0));
  if (dist <= pad.innerRadius) {
    return { tier: 'bullseye', mult: pad.innerMult ?? 1.5, dist, labelKey: 'bullseye' };
  }
  if (dist <= pad.outerRadius) {
    return { tier: 'outer', mult: pad.outerMult ?? 1.25, dist, labelKey: 'outerRing' };
  }
  return { tier: 'miss', mult: 1, dist, labelKey: null };
}

/**
 * Compute live stunt score breakdown from accumulated trick records and bullseye multiplier.
 */
export function computeComboScore(rawScore, comboMult, bullseyeMult = 1) {
  const safeRaw = Math.max(0, Number.isFinite(rawScore) ? rawScore : 0);
  const safeCombo = Math.max(1, Number.isFinite(comboMult) ? comboMult : 1);
  const safeBullseye = Math.max(1, Number.isFinite(bullseyeMult) ? bullseyeMult : 1);
  const liveScore = Math.round(safeRaw * safeCombo);
  const finalScore = Math.round(safeRaw * safeCombo * safeBullseye);
  return {
    rawScore: Math.round(safeRaw),
    comboMult: Math.round(safeCombo * 100) / 100,
    bullseyeMult: safeBullseye,
    liveScore,
    finalScore,
  };
}

function tiltAngle(roll = 0, pitch = 0) {
  const wrapped = ((roll % TAU) + TAU) % TAU;
  return Math.max(Math.min(wrapped, TAU - wrapped), Math.abs(pitch));
}

function wrapToPi(rad) {
  if (!Number.isFinite(rad)) return 0;
  return ((((rad + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
}

/**
 * Predict ballistic ground impact point and landing readiness from current flight state.
 * Accepts flat `{ x, y, vx, vy, theta, onRamp }` or nested `{ pos, vel, theta, onRamp }`,
 * and also falls back to `roll`/`pitch` and `mode` when given a WallFlipSimulation state.
 */
export function predictLandingPoint(state, gravity = 9.81) {
  const rawX = state?.pos && Number.isFinite(state.pos.x) ? state.pos.x : state?.x;
  const rawY = state?.pos && Number.isFinite(state.pos.y) ? state.pos.y : state?.y;
  const vx = state?.vel && Number.isFinite(state.vel.x) ? state.vel.x : state?.vx;
  const vy = state?.vel && Number.isFinite(state.vel.y) ? state.vel.y : state?.vy;
  const groundY = Number.isFinite(state?.groundY) ? state.groundY : 0;
  const finiteX = Number.isFinite(rawX) ? rawX : 0;

  let tiltDeg = 0;
  if (state && Number.isFinite(state.theta)) {
    tiltDeg = Math.abs((wrapToPi(state.theta) * 180) / Math.PI);
  } else if (state && (Number.isFinite(state.roll) || Number.isFinite(state.pitch))) {
    const roll = Number.isFinite(state.roll) ? state.roll : 0;
    const pitch = Number.isFinite(state.pitch) ? state.pitch : 0;
    tiltDeg = Math.min(180, (tiltAngle(roll, pitch) * 180) / Math.PI);
  }

  const onRamp = Boolean(state?.onRamp) || (typeof state?.mode === 'string' && state.mode !== 'air');
  const altY = Number.isFinite(rawY) ? rawY - groundY : NaN;

  if (
    !state ||
    onRamp ||
    !Number.isFinite(rawX) ||
    !Number.isFinite(altY) ||
    !Number.isFinite(vx) ||
    !Number.isFinite(vy) ||
    !Number.isFinite(gravity) ||
    gravity <= 0 ||
    altY <= 0.15
  ) {
    return {
      valid: false,
      x: finiteX,
      timeToImpact: 0,
      impactSpeedMs: 0,
      impactSpeedKmh: 0,
      tiltDeg,
      levelSafe: tiltDeg <= 14,
    };
  }

  const t = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * gravity * altY))) / gravity;
  const predX = rawX + vx * t;
  const impactVy = Math.abs(vy - gravity * t);
  const impactSpeedMs = impactVy;
  const impactSpeedKmh = impactVy * 3.6;
  const levelSafe = tiltDeg <= 14 && impactSpeedMs <= 7.5;

  return {
    valid: true,
    x: predX,
    timeToImpact: t,
    impactSpeedMs,
    impactSpeedKmh,
    tiltDeg,
    levelSafe,
  };
}

/**
 * Compute bilingual podium grade badge from banked run score, ring progress, and bullseye tier.
 */
export function evaluateStuntGrade({
  finalScore = 0,
  ringsPassed = 0,
  ringsTotal = 3,
  bullseyeTier = null,
  banked = true,
} = {}) {
  if (!banked) {
    return { grade: 'D', color: '#f87171', titleTc: '墜毀未入帳', titleEn: 'CRASHED' };
  }
  const score = Number.isFinite(finalScore) ? finalScore : 0;
  const passed = Number.isFinite(ringsPassed) ? ringsPassed : 0;
  const total = Number.isFinite(ringsTotal) && ringsTotal > 0 ? ringsTotal : 3;
  const isGold = bullseyeTier === 'gold' || bullseyeTier === 'bullseye';
  const hasBullseye = Boolean(bullseyeTier) && bullseyeTier !== 'miss' && bullseyeTier !== 'none';

  if (score >= 4200 || (isGold && passed >= total && score >= 3000)) {
    return { grade: 'S+', color: '#fde047', titleTc: '傳奇特技王', titleEn: 'LEGENDARY APEX' };
  }
  if (score >= 2800 || (isGold && passed >= 2)) {
    return { grade: 'S', color: '#38bdf8', titleTc: '大師級演出', titleEn: 'MASTER STUNT' };
  }
  if (score >= 1700 || (hasBullseye && passed >= 1)) {
    return { grade: 'A', color: '#4ade80', titleTc: '精準完賽', titleEn: 'ACE PILOT' };
  }
  if (score >= 900) {
    return { grade: 'B', color: '#a78bfa', titleTc: '穩健落地', titleEn: 'CLEAN FLIGHT' };
  }
  return { grade: 'C', color: '#94a3b8', titleTc: '安全抵達', titleEn: 'SAFE TOUCHDOWN' };
}

/**
 * Stateful per-run tracker combining sky hoops, air refills, trick combos,
 * low-altitude recovery detection, and bullseye touchdown scoring.
 */
export function createArenaRun(courseId = DEFAULT_COURSE_ID, options = {}) {
  const course = options.course || getStuntCourse(courseId, options.trackTop || null);
  const maxAir = options.maxAir ?? MAX_AIR;
  const ringMargin = options.ringMargin ?? 0.55;
  const carHeight = options.carHeight ?? 0.66;

  const collectedSet = new Set();
  const tricks = [];
  let ringsPassed = 0;
  let airRefills = 0;
  let totalAirGained = 0;
  let comboCount = 0;
  let multBonus = 0;
  let rawScore = 0;
  let lastRollMilestone = 0;
  let hasPerfectApex = false;
  let hasCleanSweep = false;
  let invertedHangSec = 0;
  let hasInvertedHang = false;
  let wasSteepLow = false;
  let hasLowSave = false;
  let butterTouchdown = false;
  let finished = false;
  let banked = false;
  let bullseyeTier = 'miss';
  let bullseyeMult = 1;
  let bullseyeDist = Infinity;

  function addTrick(type, pts, multDelta, meta = {}) {
    comboCount += 1;
    rawScore += pts;
    multBonus += multDelta;
    const entry = {
      type,
      pts,
      multDelta,
      combo: comboCount,
      comboMult: Math.round((1 + multBonus) * 100) / 100,
      ...meta,
    };
    tricks.push(entry);
    return entry;
  }

  function step({ prevPos, currPos, state, dt = 0, rolls = 0 } = {}) {
    if (finished || !state || state.mode !== 'air') {
      return { events: [], airRefill: 0, airGained: 0, nextAir: state?.air ?? 0 };
    }
    const events = [];
    let airRefillTotal = 0;
    let airGainedTotal = 0;
    let workingAir = Number.isFinite(state.air) ? state.air : 0;

    // 1. Swept segment check against every uncollected ring.
    if (prevPos && currPos) {
      for (const ring of course.rings) {
        if (collectedSet.has(ring.id)) continue;
        const hit = segmentPassesRing(prevPos, currPos, ring, ringMargin);
        if (!hit) continue;
        collectedSet.add(ring.id);
        ringsPassed += 1;

        const isGold = ring.kind === 'gold';
        const trick = addTrick(
          isGold ? 'goldHoop' : 'hoop',
          ring.pts,
          isGold ? 0.35 : 0.2,
          { ringId: ring.id, kind: ring.kind },
        );
        events.push({ kind: 'ring', ring, hit, trick, ringsPassed });

        if (ring.airRefill > 0) {
          const refilled = applyAirRefill(workingAir, ring.airRefill, maxAir);
          workingAir = refilled.air;
          airRefillTotal += ring.airRefill;
          airGainedTotal += refilled.gained;
          airRefills += 1;
          totalAirGained = Math.round((totalAirGained + refilled.gained) * 100) / 100;
          const refillTrick = addTrick('refill', 60, 0.1, { airGained: refilled.gained, ringId: ring.id });
          events.push({ kind: 'airRefill', ring, hit, amount: ring.airRefill, gained: refilled.gained, nextAir: workingAir, trick: refillTrick });
        }
      }
    }

    // 1b. Clean sweep bonus when every ring on the course is collected.
    if (!hasCleanSweep && course.rings.length > 0 && ringsPassed === course.rings.length) {
      hasCleanSweep = true;
      const trick = addTrick('cleanSweep', 500, 0.25, {
        key: 'cleanSweep',
        label: '全環制霸',
        en: 'CLEAN SWEEP',
        points: 500,
        ringsTotal: course.rings.length,
      });
      events.push({
        kind: 'trick',
        key: 'cleanSweep',
        label: '全環制霸',
        en: 'CLEAN SWEEP',
        points: 500,
        trick,
      });
    }

    // 2. Multi-flip milestones + perfect apex flip bonus.
    const curRolls = Math.max(0, Math.floor(rolls || 0));
    const prevRollMilestone = lastRollMilestone;
    while (curRolls > lastRollMilestone) {
      lastRollMilestone += 1;
      let type = 'flip';
      let pts = 150;
      let multDelta = 0.25;
      if (lastRollMilestone === 2) {
        type = 'doubleFlip';
        pts = 300;
        multDelta = 0.5;
      } else if (lastRollMilestone >= 3) {
        type = 'tripleFlip';
        pts = 450 + (lastRollMilestone - 3) * 200;
        multDelta = 0.75;
      }
      const trick = addTrick(type, pts, multDelta, { rolls: lastRollMilestone });
      events.push({ kind: 'trick', trick });
    }
    const deltaFlips = lastRollMilestone - prevRollMilestone;
    const stateY = Number.isFinite(state.y) ? state.y : state.pos?.y;
    const stateVy = Number.isFinite(state.vy) ? state.vy : state.vel?.y;
    if (
      deltaFlips > 0 &&
      !hasPerfectApex &&
      Number.isFinite(stateVy) &&
      Math.abs(stateVy) <= 2.8 &&
      Number.isFinite(stateY) &&
      stateY >= 22
    ) {
      hasPerfectApex = true;
      const trick = addTrick('perfectApex', 350, 0.2, {
        key: 'perfectApex',
        label: '頂點翻滾',
        en: 'PERFECT APEX',
        points: 350,
        y: Math.round(stateY * 10) / 10,
        vy: Math.round(stateVy * 100) / 100,
      });
      events.push({
        kind: 'trick',
        key: 'perfectApex',
        label: '頂點翻滾',
        en: 'PERFECT APEX',
        points: 350,
        trick,
      });
    }

    // 3. Inverted hang time.
    const altM = Math.max(0, (state.y ?? 0) - carHeight);
    const levelCos = Math.cos(state.roll || 0) * Math.cos(state.pitch || 0);
    if (levelCos <= INVERT_COS_LIMIT && altM > INVERT_ALT_MIN && dt > 0) {
      invertedHangSec += dt;
      if (!hasInvertedHang && invertedHangSec >= INVERT_HOLD_SEC) {
        hasInvertedHang = true;
        const trick = addTrick('invertHang', 220, 0.3, { duration: Math.round(invertedHangSec * 100) / 100 });
        events.push({ kind: 'trick', trick });
      }
    }

    // 4. Low-altitude last-second recovery (level out below 4m before touchdown).
    const tilt = tiltAngle(state.roll || 0, state.pitch || 0);
    const descent = Math.max(0, -(state.vy || 0));
    const spin = Math.abs(state.rw || 0);
    if (altM > 0 && altM < LOW_SAVE_ALT_MAX) {
      if (tilt > LOW_SAVE_TILT_TRIGGER || descent > LOW_SAVE_DESCENT_TRIGGER) {
        wasSteepLow = true;
      } else if (wasSteepLow && !hasLowSave && tilt <= LOW_SAVE_TILT_TRIGGER && spin <= LOW_SAVE_SPIN_LIMIT) {
        hasLowSave = true;
        const trick = addTrick('lowSave', 280, 0.4, { altM: Math.round(altM * 10) / 10 });
        events.push({ kind: 'trick', trick });
      }
    }

    return {
      events,
      airRefill: airRefillTotal,
      airGained: airGainedTotal,
      nextAir: workingAir,
    };
  }

  function finish(arg1 = {}, arg2, arg3) {
    if (finished) return snapshot();
    let win = false;
    let x = 0;
    let z = 0;
    let tiltDeg;
    let descentKmh;
    if (arg1 !== null && typeof arg1 === 'object') {
      ({ win = false, x = 0, z = 0, tiltDeg, descentKmh } = arg1);
    } else {
      x = Number.isFinite(arg1) ? arg1 : 0;
      win = Boolean(arg2);
      const opts = arg3 && typeof arg3 === 'object' ? arg3 : {};
      z = Number.isFinite(opts.z) ? opts.z : 0;
      tiltDeg = opts.tiltDeg;
      descentKmh = opts.descentKmh;
    }

    finished = true;
    banked = !!win;
    const padResult = evaluateBullseye(x, z, course.bullseye, banked);
    bullseyeTier = padResult.tier;
    bullseyeMult = padResult.mult;
    bullseyeDist = padResult.dist;
    if (banked && padResult.tier === 'bullseye') {
      addTrick('bullseye', 200, 0, { tier: 'bullseye', mult: padResult.mult });
    } else if (banked && padResult.tier === 'outer') {
      addTrick('outerRing', 100, 0, { tier: 'outer', mult: padResult.mult });
    }
    if (
      banked &&
      Number.isFinite(tiltDeg) &&
      Number.isFinite(descentKmh) &&
      Math.abs(tiltDeg) <= 6 &&
      Math.abs(descentKmh) <= 12
    ) {
      butterTouchdown = true;
      addTrick('butterTouchdown', 250, 0, {
        key: 'butterTouchdown',
        label: '絲滑著陸',
        en: 'BUTTER TOUCHDOWN',
        points: 250,
        tiltDeg: Math.round(Math.abs(tiltDeg) * 10) / 10,
        descentKmh: Math.round(Math.abs(descentKmh) * 10) / 10,
      });
    }
    return snapshot();
  }

  function snapshot() {
    const comboMult = 1 + multBonus;
    const score = computeComboScore(rawScore, comboMult, bullseyeMult);
    const finalScore = banked ? score.finalScore : 0;
    const grade = evaluateStuntGrade({
      finalScore,
      ringsPassed,
      ringsTotal: course.rings.length,
      bullseyeTier,
      banked,
    });
    return {
      courseId: course.id,
      course,
      collectedSet,
      ringsPassed,
      ringsTotal: course.rings.length,
      airRefills,
      totalAirGained,
      comboCount,
      comboMult: score.comboMult,
      rawScore: score.rawScore,
      liveScore: score.liveScore,
      finalScore,
      potentialScore: score.finalScore,
      finished,
      banked,
      bullseyeTier,
      bullseyeMult,
      bullseyeDist,
      invertedHangSec: Math.round(invertedHangSec * 100) / 100,
      hasInvertedHang,
      hasLowSave,
      hasPerfectApex,
      hasCleanSweep,
      butterTouchdown,
      grade,
      tricks: tricks.map(tr => ({ ...tr })),
    };
  }

  function debugState() {
    const snap = snapshot();
    return {
      courseId: snap.courseId,
      courses: STUNT_COURSES.map(c => ({
        id: c.id,
        name: c.name,
        nameEn: c.nameEn,
        ringCount: c.rings.length,
        bullseye: { ...c.bullseye },
      })),
      ringsPassed: snap.ringsPassed,
      ringsTotal: snap.ringsTotal,
      airRefills: snap.airRefills,
      totalAirGained: snap.totalAirGained,
      comboCount: snap.comboCount,
      comboMult: snap.comboMult,
      rawScore: snap.rawScore,
      liveScore: snap.liveScore,
      finalScore: snap.finalScore,
      banked: snap.banked,
      finished: snap.finished,
      bullseyeTier: snap.bullseyeTier,
      bullseyeMult: snap.bullseyeMult,
      invertedHangSec: snap.invertedHangSec,
      hasInvertedHang: snap.hasInvertedHang,
      hasLowSave: snap.hasLowSave,
      hasPerfectApex: snap.hasPerfectApex,
      hasCleanSweep: snap.hasCleanSweep,
      butterTouchdown: snap.butterTouchdown,
      grade: snap.grade,
      tricks: snap.tricks,
      rings: course.rings.map(r => ({
        id: r.id,
        kind: r.kind,
        x: r.x,
        y: r.y,
        z: r.z,
        r: r.r,
        passed: collectedSet.has(r.id),
      })),
      bullseye: { ...course.bullseye },
    };
  }

  return {
    get course() { return course; },
    get courseId() { return course.id; },
    step,
    finish,
    snapshot,
    debugState,
  };
}

/**
 * Summarize tricks by type in display order for concise result cards.
 */
export function summarizeTricks(tricks = [], locale = 'tc') {
  const en = locale === 'en';
  const counts = new Map();
  for (const tr of tricks) {
    if (!tr || !tr.type) continue;
    counts.set(tr.type, (counts.get(tr.type) || 0) + 1);
  }
  const out = [];
  for (const [type, count] of counts.entries()) {
    const labelObj = TRICK_LABELS[type];
    const base = labelObj ? (en ? labelObj.en : labelObj.tc) : type;
    out.push({
      type,
      count,
      label: count > 1 ? `${base} ×${count}` : base,
    });
  }
  return out;
}

export function formatTrickCallout(trick, locale = 'tc') {
  if (!trick) return '';
  const en = locale === 'en';
  const labelObj = TRICK_LABELS[trick.type];
  let label = labelObj ? (en ? labelObj.en : labelObj.tc) : trick.type;
  if (trick.type === 'tripleFlip' && trick.rolls > 3) {
    label = en ? `${trick.rolls}× Flip!` : `${trick.rolls}連翻!`;
  }
  if (trick.type === 'refill' && trick.airGained > 0) {
    return `${label} +${Math.round(trick.airGained)}%`;
  }
  if (trick.type === 'bullseye' || trick.type === 'outerRing') {
    return `${label} +${trick.pts}`;
  }
  return `${label} +${trick.pts}`;
}

export function readStoredCourseId() {
  try {
    return normalizeCourseId(globalThis.localStorage?.getItem(STUNT_COURSE_STORAGE_KEY));
  } catch {
    return DEFAULT_COURSE_ID;
  }
}

export function saveStoredCourseId(id) {
  const valid = normalizeCourseId(id);
  try {
    globalThis.localStorage?.setItem(STUNT_COURSE_STORAGE_KEY, valid);
  } catch {
    // Session-only fallback when storage is unavailable.
  }
  return valid;
}
