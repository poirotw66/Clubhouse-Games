export const LANE_COUNT = 3;
export const LANE_WIDTH = 2.4;
export const ROAD_HALF_WIDTH = (LANE_COUNT * LANE_WIDTH) / 2;

export const BASE_SPEED = 28;
export const MAX_SPEED = 72;
export const SPEED_RAMP_PER_METER = 0.045;
export const BOOST_SPEED = 18;
export const BOOST_DURATION = 1.35;

/** Jump clears low obstacles; duration is air time in seconds. */
export const JUMP_DURATION = 0.58;
export const JUMP_HEIGHT = 1.55;

/** Dash: brief i-frames + speed burst, then cooldown. */
export const DASH_DURATION = 0.38;
export const DASH_IFRAME = 0.32;
export const DASH_SPEED_BONUS = 22;
export const DASH_COOLDOWN_BASE = 2.6;

/** Hitstop duration on crash or shield break (~0.09s freeze-frame). */
export const HITSTOP_DURATION = 0.09;

/** Input buffer duration for responsive jump / dash chaining (~100ms). */
export const INPUT_BUFFER_DURATION = 0.10;

/** Near-miss adrenaline: short speed drip stacked on each scrub. */
export const NEAR_MISS_SPEED_BONUS = 3.5;
export const NEAR_MISS_SPEED_DECAY = 1.8;

export const POWERUP_DURATION_BASE = 5.2;
export const MULTIPLIER_POWER = 2;
export const SLOWMO_SCALE = 0.62;
export const SHIELD_FLASH_SEC = 0.45;

export type PowerupKind = 'shield' | 'magnet' | 'multiplier' | 'slowmo';

export type RushDifficulty = 'chill' | 'normal' | 'rush';

export const RUSH_DIFFICULTIES: RushDifficulty[] = ['chill', 'normal', 'rush'];

export const RUSH_DIFFICULTY_LABELS: Record<RushDifficulty, string> = {
  chill: '悠閒',
  normal: '標準',
  rush: '狂飆',
};

/** Speed / spawn tuning relative to the normal baseline. */
export const RUSH_TUNING: Record<
  RushDifficulty,
  { speedMul: number; gapMul: number; maxSpeedMul: number }
> = {
  chill: { speedMul: 0.78, gapMul: 1.28, maxSpeedMul: 0.85 },
  normal: { speedMul: 1, gapMul: 1, maxSpeedMul: 1 },
  rush: { speedMul: 1.22, gapMul: 0.78, maxSpeedMul: 1.12 },
};

export const BESTS_KEY = 'cyber-neon-rush:bests-v2';
/** Legacy single-best keys (migrated into `normal`). */
export const BEST_SCORE_KEY = 'cyber-neon-rush:best-score';
export const BEST_DISTANCE_KEY = 'cyber-neon-rush:best-distance';
/** First-run tip dismissed — do not show again. */
export const TIP_SEEN_KEY = 'cyber-neon-rush:tip-seen';

/** High-stiffness spring for snappy lane changes. */
export const LANE_SPRING = 160;
export const LANE_DAMPING = 18;

export const TRACK_SEGMENT_LENGTH = 8;
export const TRACK_AHEAD = 220;
export const TRACK_BEHIND = 40;

export const OBSTACLE_SPAWN_AHEAD = 180;
export const OBSTACLE_DESPAWN_BEHIND = 12;
export const OBSTACLE_MIN_GAP = 12;
export const OBSTACLE_MAX_GAP = 26;

/**
 * Near-miss detection window tightened from 3.2 to 2.0 (strictly smaller than
 * LANE_WIDTH = 2.4) to eliminate passive adjacent-lane farming.
 */
export const NEAR_MISS_WINDOW = 2.0;
export const PERFECT_MISS_WINDOW = 1.1;
export const NEAR_MISS_SCORE = 100;
export const PERFECT_MISS_SCORE = 220;
export const BOOST_SCORE = 180;
export const POWERUP_SCORE = 140;
export const DISTANCE_SCORE_PER_M = 2.5;

/** Combo fades if no near-miss / pickup within this many seconds. */
export const COMBO_DECAY_SEC = 3.8;
export const FEVER_COMBO = 5;

export const CAMERA_FOLLOW = 10;
export const CAMERA_LOOK_AHEAD = 16;
/** Higher chase cam so the road clearly fills the lower frame. */
export const CAMERA_HEIGHT = 7.2;
export const CAMERA_BACK = 11;
export const CAMERA_LOOK_Y = 0.6;
export const CAMERA_SWAY_GAIN = 0.45;
export const CAMERA_ROLL_GAIN = 0.12;

/** Opening stretch uses single-lane obstacles only (meters along track). */
export const EARLY_SAFE_Z = 130;
/** First obstacle appears after this many meters. */
export const FIRST_OBSTACLE_Z = 72;

/** Overclock meter, EMP pulse, and Overdrive burst tuning. */
export const OVERCLOCK_MAX = 100;
export const EMP_COST = 50;
export const OVERDRIVE_COST = 100;
export const OVERDRIVE_DURATION = 4.2;
export const OVERDRIVE_SMASH_EXTEND = 0.22;
export const OVERDRIVE_MAX_EXTEND = 2.2;
export const OVERDRIVE_SPEED_BONUS = 18;

export const EMP_RANGE_Z = 52;
export const PURSUIT_EMP_PUSH = 12;

export const NEAR_MISS_CHARGE = 12;
export const PERFECT_MISS_CHARGE = 24;
export const SLIPSTREAM_CHARGE_PER_SEC = 22;
export const CHARGE_STRIP_PER_SEC = 28;
export const SLAM_SHATTER_CHARGE = 10;

export const SMASH_SCORE = 260;
export const SLAM_SCORE = 180;
export const RAMP_SCORE = 160;
export const ZONE_BONUS_SCORE = 400;
export const SLIPSTREAM_SPEED_BONUS = 9;

export const RAMP_JUMP_DURATION = 0.92;
export const RAMP_JUMP_HEIGHT = 2.65;

export const TRAFFIC_SPEED_RATIO = 0.42;

/**
 * Lane 0 = screen-left, lane 2 = screen-right.
 * +Z chase cams in Three.js map world +X to screen-left (local +X = world -X),
 * so left lanes must use positive X.
 */
export function laneToX(lane: number): number {
  return (1 - lane) * LANE_WIDTH;
}

export function clampLane(lane: number): number {
  return Math.max(0, Math.min(LANE_COUNT - 1, lane));
}
