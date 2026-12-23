// Pure course definitions and gameplay logic for Clip-Clop's featured courses,
// compound 3D obstacles (water jumps, mud patches), pickups (speed arches, carrots),
// rival slipstream drafting, and perfect-hurdle surges. Zero DOM/Three.js deps.

export const DEFAULT_COURSE_ID = 'royal-meadow';
export const COURSE_IDS = Object.freeze(['royal-meadow', 'rainy-fen', 'grand-derby']);

export const COURSE_CONSTANTS = Object.freeze({
  WATER_CLEAR_Y: 1.28,       // horse.y threshold to clear water trench cleanly (standing ~1.158, jump peak ~1.55)
  WATER_ENTRY_SCALE: 0.80,   // one-time velocity multiplier on splashing into water
  WATER_DRAG_RATE: 1.35,     // recoverable drag per second while running grounded in water
  WATER_MIN_SPEED: 0.45,     // minimum forward speed under water drag
  MUD_CLEAR_Y: 1.26,         // jumping above this clears mud without drag/pitch nudge
  MUD_DRAG_RATE: 0.82,       // recoverable drag per second while grounded in mud
  MUD_MIN_SPEED: 0.55,       // minimum forward speed under mud drag
  MUD_PITCH_NUDGE: 0.65,     // gentle forward (nose-down, negative pitchV) nudge rate
  MUD_PITCH_FLOOR: -0.26,    // stop nudging forward beyond this angle so mud stays fair
  ARCH_HALF_WINDOW: 0.85,    // half-width trigger window along X
  ARCH_KICK: 0.52,           // instant m/s kick
  ARCH_SURGE_POWER: 0.85,    // sustained m/s^2 lift during surge
  ARCH_SURGE_DUR: 1.45,      // seconds
  ARCH_FEVER_GAIN: 18,       // rhythm/stamina boost
  ARCH_FOV_PUNCH: 4.4,       // degrees
  CARROT_RADIUS_X: 1.05,     // generous horizontal pickup radius
  CARROT_RADIUS_Y: 0.32,     // catches ground carrots on trot/hop; aerial carrots require a jump
  CARROT_KICK: 0.30,         // instant m/s kick
  CARROT_SURGE_POWER: 0.52,  // sustained m/s^2 lift
  CARROT_SURGE_DUR: 0.95,    // seconds
  CARROT_FEVER_GAIN: 14,     // rhythm/stamina boost
  CARROT_FOV_PUNCH: 2.8,     // degrees
  WATER_CLEAR_KICK: 0.38,    // clean water jump bonus kick
  WATER_CLEAR_POWER: 0.68,   // sustained m/s^2 lift
  WATER_CLEAR_DUR: 1.1,      // seconds
  WATER_CLEAR_FEVER: 12,
  WATER_CLEAR_FOV: 3.8,
  PERFECT_SURGE_POWER: 0.92, // sustained m/s^2 lift on perfect hurdle clearance
  PERFECT_SURGE_DUR: 1.35,   // seconds
  PERFECT_SURGE_FOV: 5.2,    // degrees
  PERFECT_SURGE_BONUS_KMH: 3.24, // nominal boost metric when perfect hurdle triggers (0.9 m/s * 3.6)
  DRAFT_MIN_GAP: -0.25,      // rivalX - playerX lower bound (just alongside)
  DRAFT_MAX_GAP: 6.2,        // rivalX - playerX upper bound (slipstream tail)
  DRAFT_MIN_SPEED: 0.75,     // minimum player vx to earn slipstream
  DRAFT_ACCEL: 0.52,         // gentle slipstream acceleration (m/s^2)
  DRAFT_SPEED_CAP: 4.3,      // drafting soft velocity cap
  BOOST_SPEED_CAP: 4.8,      // overall cap for boosts/surges so physics stays readable
});

export const COURSES = Object.freeze({
  'royal-meadow': Object.freeze({
    id: 'royal-meadow',
    nameKey: 'course_royal_meadow',
    briefKey: 'course_royal_meadow_brief',
    nameZh: '皇家草地',
    nameEn: 'Royal Meadow',
    weather: 'day',
    hurdles: Object.freeze([22, 32, 42]),
    waterJumps: Object.freeze([]),
    mudPatches: Object.freeze([]),
    speedArches: Object.freeze([14, 37]),
    carrots: Object.freeze([
      Object.freeze({ x: 9, y: 1.22 }),
      Object.freeze({ x: 17.5, y: 1.22 }),
      Object.freeze({ x: 27, y: 1.22 }),
      Object.freeze({ x: 39.5, y: 1.22 }),
      Object.freeze({ x: 45.5, y: 1.22 }),
    ]),
  }),
  'rainy-fen': Object.freeze({
    id: 'rainy-fen',
    nameKey: 'course_rainy_fen',
    briefKey: 'course_rainy_fen_brief',
    nameZh: '雨夜泥沼',
    nameEn: 'Rainy Fen',
    weather: 'fen',
    hurdles: Object.freeze([18, 36]),
    waterJumps: Object.freeze([
      Object.freeze({ x: 25, width: 1.4 }),
      Object.freeze({ x: 43, width: 1.5 }),
    ]),
    mudPatches: Object.freeze([
      Object.freeze({ x: 11, width: 3.4 }),
      Object.freeze({ x: 30.5, width: 3.8 }),
    ]),
    speedArches: Object.freeze([15.5, 39.5]),
    carrots: Object.freeze([
      Object.freeze({ x: 7.5, y: 1.22 }),
      Object.freeze({ x: 21.5, y: 1.22 }),
      Object.freeze({ x: 25, y: 1.58 }),
      Object.freeze({ x: 34, y: 1.22 }),
      Object.freeze({ x: 43, y: 1.58 }),
    ]),
  }),
  'grand-derby': Object.freeze({
    id: 'grand-derby',
    nameKey: 'course_grand_derby',
    briefKey: 'course_grand_derby_brief',
    nameZh: '黃金大障礙',
    nameEn: 'Grand Derby',
    weather: 'dusk',
    hurdles: Object.freeze([12, 20, 32, 41]),
    waterJumps: Object.freeze([
      Object.freeze({ x: 26, width: 1.5 }),
    ]),
    mudPatches: Object.freeze([
      Object.freeze({ x: 16, width: 2.6 }),
    ]),
    speedArches: Object.freeze([36, 44.5]),
    carrots: Object.freeze([
      Object.freeze({ x: 8, y: 1.22 }),
      Object.freeze({ x: 26, y: 1.58 }),
      Object.freeze({ x: 36.8, y: 1.22 }),
      Object.freeze({ x: 39, y: 1.22 }),
      Object.freeze({ x: 43.2, y: 1.22 }),
      Object.freeze({ x: 46.2, y: 1.22 }),
    ]),
  }),
});

export function getCourse(courseId) {
  return COURSES[courseId] || COURSES[DEFAULT_COURSE_ID];
}

export function getCourseWeather(courseId, isDaily = false, dailyWeather = 'day', isSunset = false) {
  if (isSunset) return 'dusk';
  if (isDaily) return dailyWeather || 'day';
  return getCourse(courseId).weather;
}

export function buildCourseState(courseId = DEFAULT_COURSE_ID, options = {}) {
  const course = getCourse(courseId);
  const enabled = options.enabled !== undefined ? !!options.enabled : true;
  const waterJumps = enabled
    ? course.waterJumps.map((w, idx) => ({
        id: idx + 1,
        x: w.x,
        width: w.width,
        start: w.x - w.width * 0.5,
        end: w.x + w.width * 0.5,
        hedgeX: w.x - w.width * 0.5 - 0.18,
        splashed: false,
        cleared: false,
        resolved: false,
        splashTimer: 0,
      }))
    : [];
  const mudPatches = enabled
    ? course.mudPatches.map((m, idx) => ({
        id: idx + 1,
        x: m.x,
        width: m.width,
        start: m.x - m.width * 0.5,
        end: m.x + m.width * 0.5,
        entered: false,
        cleared: false,
        kickTimer: 0,
      }))
    : [];
  const speedArches = enabled
    ? course.speedArches.map((x, idx) => ({
        id: idx + 1,
        x,
        triggered: false,
      }))
    : [];
  const carrots = enabled
    ? course.carrots.map((c, idx) => ({
        id: idx + 1,
        x: c.x,
        y: c.y,
        collected: false,
      }))
    : [];

  return {
    courseId: course.id,
    course,
    enabled,
    waterJumps,
    mudPatches,
    speedArches,
    carrots,
    surgeTimer: 0,
    surgeMaxDur: 1,
    surgePower: 0,
    surgeKind: '',
    surgePeakKmh: 0,
    currentSurgeKmh: 0,
    drafting: false,
    draftMeter: 0,
    fovPunch: 0,
    inWater: false,
    inMud: false,
    stats: {
      carrotsCollected: 0,
      carrotsTotal: carrots.length,
      waterCleared: 0,
      waterSplashed: 0,
      waterTotal: waterJumps.length,
      mudCleared: 0,
      mudHits: 0,
      mudTotal: mudPatches.length,
      archesHit: 0,
      archesTotal: speedArches.length,
      perfectSurges: 0,
      maxSurgeKmh: 0,
      draftSeconds: 0,
    },
  };
}

export function getWaterApproachInfo(state, horseX) {
  if (!state || !state.enabled || !state.waterJumps.length) {
    return { active: false, dist: 99, inPerfectZone: false, inGreatZone: false, jump: null };
  }
  const next = state.waterJumps.find(w => !w.resolved && horseX < w.hedgeX + 0.5);
  if (!next) return { active: false, dist: 99, inPerfectZone: false, inGreatZone: false, jump: null };
  const dist = next.hedgeX - horseX;
  if (dist > 6.5 || dist < -0.5) {
    return { active: false, dist, inPerfectZone: false, inGreatZone: false, jump: next };
  }
  return {
    active: true,
    dist,
    inPerfectZone: dist >= 0.8 && dist <= 2.4,
    inGreatZone: (dist >= 0.2 && dist < 0.8) || (dist > 2.4 && dist <= 3.6),
    jump: next,
  };
}

function recordMaxSurge(state, kmh) {
  const rounded = Math.round(Math.max(0, kmh) * 10) / 10;
  if (rounded > state.stats.maxSurgeKmh) {
    state.stats.maxSurgeKmh = rounded;
  }
}

export function activateSurge(state, kind, power, duration, fovPunch, bonusKmh = 0) {
  if (!state) return;
  const effectivePower = Math.max(state.surgeTimer > 0 ? state.surgePower * 0.85 : 0, power);
  state.surgeKind = kind;
  state.surgePower = effectivePower;
  state.surgeTimer = Math.max(state.surgeTimer, duration);
  state.surgeMaxDur = Math.max(state.surgeTimer, duration);
  state.fovPunch = Math.max(state.fovPunch, fovPunch);
  const nextKmh = Math.min(8.5, Math.max(state.currentSurgeKmh, bonusKmh));
  state.surgePeakKmh = nextKmh;
  state.currentSurgeKmh = nextKmh;
  recordMaxSurge(state, nextKmh);
}

export function triggerPerfectSurge(state, bonusKmh = COURSE_CONSTANTS.PERFECT_SURGE_BONUS_KMH) {
  if (!state || !state.enabled) return null;
  state.stats.perfectSurges++;
  activateSurge(
    state,
    'perfect',
    COURSE_CONSTANTS.PERFECT_SURGE_POWER,
    COURSE_CONSTANTS.PERFECT_SURGE_DUR,
    COURSE_CONSTANTS.PERFECT_SURGE_FOV,
    bonusKmh
  );
  return { type: 'perfect_surge', fovPunch: state.fovPunch, maxSurgeKmh: state.stats.maxSurgeKmh };
}

export function evaluateWaterJumps(state, horse, dt, events, applyPhysics = true) {
  let inWater = false;
  for (const w of state.waterJumps) {
    if (w.resolved) continue;
    if (horse.x >= w.start && horse.x <= w.end) {
      if (!horse.fallPose && horse.y < COURSE_CONSTANTS.WATER_CLEAR_Y) {
        inWater = true;
        const firstSplash = !w.splashed;
        if (firstSplash) {
          w.splashed = true;
          state.stats.waterSplashed++;
          if (applyPhysics && horse.vx > COURSE_CONSTANTS.WATER_MIN_SPEED) {
            horse.vx = Math.max(COURSE_CONSTANTS.WATER_MIN_SPEED, horse.vx * COURSE_CONSTANTS.WATER_ENTRY_SCALE);
          }
          w.splashTimer = 0.22;
          events.push({ type: 'water_splash', zone: w, first: true });
        } else {
          w.splashTimer -= dt;
          if (w.splashTimer <= 0) {
            w.splashTimer = 0.22;
            events.push({ type: 'water_splash', zone: w, first: false });
          }
        }
        if (applyPhysics && horse.vx > COURSE_CONSTANTS.WATER_MIN_SPEED) {
          horse.vx = Math.max(
            COURSE_CONSTANTS.WATER_MIN_SPEED,
            horse.vx * Math.max(0, 1 - COURSE_CONSTANTS.WATER_DRAG_RATE * dt)
          );
        }
      }
    } else if (horse.x > w.end) {
      w.resolved = true;
      if (!w.splashed) {
        w.cleared = true;
        state.stats.waterCleared++;
        if (applyPhysics) {
          horse.vx = Math.min(COURSE_CONSTANTS.BOOST_SPEED_CAP, horse.vx + COURSE_CONSTANTS.WATER_CLEAR_KICK);
        }
        const kmh = (COURSE_CONSTANTS.WATER_CLEAR_KICK + COURSE_CONSTANTS.WATER_CLEAR_POWER * 0.45) * 3.6;
        activateSurge(
          state,
          'water',
          COURSE_CONSTANTS.WATER_CLEAR_POWER,
          COURSE_CONSTANTS.WATER_CLEAR_DUR,
          COURSE_CONSTANTS.WATER_CLEAR_FOV,
          kmh
        );
        events.push({ type: 'water_clear', zone: w, fever: COURSE_CONSTANTS.WATER_CLEAR_FEVER });
      } else {
        events.push({ type: 'water_exit', zone: w });
      }
    }
  }
  state.inWater = inWater;
  return inWater;
}

export function evaluateMudPatches(state, horse, dt, events, applyPhysics = true) {
  let inMud = false;
  for (const m of state.mudPatches) {
    if (m.cleared) continue;
    if (horse.x >= m.start && horse.x <= m.end) {
      if (!horse.fallPose && horse.y < COURSE_CONSTANTS.MUD_CLEAR_Y) {
        inMud = true;
        if (!m.entered) {
          m.entered = true;
          state.stats.mudHits++;
          m.kickTimer = 0.24;
          events.push({ type: 'mud_enter', zone: m });
        } else {
          m.kickTimer -= dt;
          if (m.kickTimer <= 0) {
            m.kickTimer = 0.24;
            events.push({ type: 'mud_kick', zone: m });
          }
        }
        if (applyPhysics) {
          if (horse.vx > COURSE_CONSTANTS.MUD_MIN_SPEED) {
            horse.vx = Math.max(
              COURSE_CONSTANTS.MUD_MIN_SPEED,
              horse.vx * Math.max(0, 1 - COURSE_CONSTANTS.MUD_DRAG_RATE * dt)
            );
          }
          // Gentle nose-down (negative pitch) nudge unless already tilted forward past floor.
          if (horse.pitch > COURSE_CONSTANTS.MUD_PITCH_FLOOR) {
            horse.pitchV -= COURSE_CONSTANTS.MUD_PITCH_NUDGE * dt;
          }
        }
      }
    } else if (horse.x > m.end) {
      m.cleared = true;
      if (!m.entered) {
        state.stats.mudCleared++;
        events.push({ type: 'mud_clear', zone: m });
      }
    }
  }
  state.inMud = inMud;
  return inMud;
}

export function evaluatePickups(state, horse, events, applyPhysics = true) {
  if (horse.fallPose) return;

  for (const a of state.speedArches) {
    if (a.triggered) continue;
    if (Math.abs(horse.x - a.x) <= COURSE_CONSTANTS.ARCH_HALF_WINDOW) {
      a.triggered = true;
      state.stats.archesHit++;
      if (applyPhysics) {
        horse.vx = Math.min(COURSE_CONSTANTS.BOOST_SPEED_CAP, horse.vx + COURSE_CONSTANTS.ARCH_KICK);
      }
      const kmh = (COURSE_CONSTANTS.ARCH_KICK + COURSE_CONSTANTS.ARCH_SURGE_POWER * 0.5) * 3.6;
      activateSurge(
        state,
        'arch',
        COURSE_CONSTANTS.ARCH_SURGE_POWER,
        COURSE_CONSTANTS.ARCH_SURGE_DUR,
        COURSE_CONSTANTS.ARCH_FOV_PUNCH,
        kmh
      );
      events.push({ type: 'arch_boost', pickup: a, fever: COURSE_CONSTANTS.ARCH_FEVER_GAIN });
    }
  }

  for (const c of state.carrots) {
    if (c.collected) continue;
    const dx = Math.abs(horse.x - c.x);
    const dy = Math.abs(horse.y - c.y);
    if (dx <= COURSE_CONSTANTS.CARROT_RADIUS_X && dy <= COURSE_CONSTANTS.CARROT_RADIUS_Y) {
      c.collected = true;
      state.stats.carrotsCollected++;
      if (applyPhysics) {
        horse.vx = Math.min(COURSE_CONSTANTS.BOOST_SPEED_CAP, horse.vx + COURSE_CONSTANTS.CARROT_KICK);
      }
      const kmh = (COURSE_CONSTANTS.CARROT_KICK + COURSE_CONSTANTS.CARROT_SURGE_POWER * 0.45) * 3.6;
      activateSurge(
        state,
        'carrot',
        COURSE_CONSTANTS.CARROT_SURGE_POWER,
        COURSE_CONSTANTS.CARROT_SURGE_DUR,
        COURSE_CONSTANTS.CARROT_FOV_PUNCH,
        kmh
      );
      events.push({ type: 'carrot_collect', pickup: c, fever: COURSE_CONSTANTS.CARROT_FEVER_GAIN });
    }
  }
}

export function evaluateDrafting(state, horse, rival, dt, events, applyPhysics = true) {
  const canDraft = !!(
    rival &&
    rival.active &&
    typeof rival.x === 'number' &&
    !rival.fallen &&
    !horse.fallPose &&
    horse.vx >= COURSE_CONSTANTS.DRAFT_MIN_SPEED
  );
  const gap = canDraft ? rival.x - horse.x : Infinity;
  const active = canDraft && gap >= COURSE_CONSTANTS.DRAFT_MIN_GAP && gap <= COURSE_CONSTANTS.DRAFT_MAX_GAP;
  const wasDrafting = state.drafting;
  state.drafting = active;

  if (active) {
    state.draftMeter = Math.min(1, state.draftMeter + dt * 1.6);
    state.stats.draftSeconds += dt;
    if (applyPhysics && horse.vx < COURSE_CONSTANTS.DRAFT_SPEED_CAP) {
      horse.vx = Math.min(COURSE_CONSTANTS.DRAFT_SPEED_CAP, horse.vx + COURSE_CONSTANTS.DRAFT_ACCEL * dt);
    }
    if (!wasDrafting) {
      events.push({ type: 'draft_start', gap });
    }
    if (state.surgeTimer <= 0) {
      recordMaxSurge(state, 1.4);
    }
  } else {
    state.draftMeter = Math.max(0, state.draftMeter - dt * 1.2);
    if (wasDrafting) {
      events.push({ type: 'draft_end' });
    }
  }
  return active;
}

export function stepCourseFeatures(state, horse, dt, options = {}) {
  const events = [];
  if (!state) return { events, activeSurge: false, drafting: false, fovPunch: 0, inWater: false, inMud: false };
  const applyPhysics = options.applyPhysics !== false;
  const rival = options.rival || null;

  // Always decay transient visual punch & active surges smoothly.
  if (state.fovPunch > 0) {
    state.fovPunch = Math.max(0, state.fovPunch - dt * 6.5);
  }
  if (state.surgeTimer > 0) {
    state.surgeTimer = Math.max(0, state.surgeTimer - dt);
    if (applyPhysics && !horse.fallPose && horse.vx < COURSE_CONSTANTS.BOOST_SPEED_CAP) {
      horse.vx = Math.min(COURSE_CONSTANTS.BOOST_SPEED_CAP, horse.vx + state.surgePower * dt);
    }
    const ratio = state.surgeMaxDur > 0 ? state.surgeTimer / state.surgeMaxDur : 0;
    state.currentSurgeKmh = state.surgePeakKmh * ratio;
    if (state.surgeTimer === 0) {
      state.surgePower = 0;
      state.surgeKind = '';
      state.surgePeakKmh = 0;
      state.currentSurgeKmh = 0;
    }
  } else {
    state.currentSurgeKmh = 0;
  }

  if (!state.enabled) {
    state.inWater = false;
    state.inMud = false;
    state.drafting = false;
    state.draftMeter = 0;
    return {
      events,
      activeSurge: state.surgeTimer > 0,
      drafting: false,
      fovPunch: state.fovPunch,
      inWater: false,
      inMud: false,
    };
  }

  evaluateWaterJumps(state, horse, dt, events, applyPhysics);
  evaluateMudPatches(state, horse, dt, events, applyPhysics);
  evaluatePickups(state, horse, events, applyPhysics);
  evaluateDrafting(state, horse, rival, dt, events, applyPhysics);

  return {
    events,
    activeSurge: state.surgeTimer > 0,
    drafting: state.drafting,
    fovPunch: state.fovPunch,
    inWater: state.inWater,
    inMud: state.inMud,
  };
}
