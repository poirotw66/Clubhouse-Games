/** Tunables for 蛇窟迴廊. Grid is square so the arena fits portrait and desktop alike. */
export const GRID = 21;

export const BASE_MOVE_MS = 150;
export const MIN_MOVE_MS = 90;
export const FLOOR_SPEEDUP_MS = 4;

export const START_LENGTH = 4;
export const MIN_LENGTH = 3;
export const HURT_SHRINK = 3;

export const START_HP = 3;
export const START_ENERGY = 60;
export const BASE_MAX_ENERGY = 100;

export const FRUIT_ENERGY = 12;
/** Trickle so a stranded run can always rebuild a dash. */
export const ENERGY_REGEN_PER_TICK = 0.15;
export const CURSED_ENERGY = 40;
export const MAX_FRUITS = 2;

export const DASH_COST = 30;
export const DASH_DISTANCE = 4;
export const DASH_COOLDOWN_MS = 600;
export const DASH_INVULN_MS = 300;
export const BLOOD_DASH_INTERVAL = 4;

export const INVULN_MS = 1200;
export const HOURGLASS_BONUS_MS = 1200;

export const MAX_FLOOR = 15;
export const BOSS_FLOORS = [5, 10, 15];

export const REROLL_COST = 4;
export const HEAL_COST = 8;
export const ENERGY_UPGRADE_COST = 6;
export const ENERGY_UPGRADE_AMOUNT = 20;
export const BOSS_BREAK_DURATION_MS = 3500;

export const SPIKE_CYCLE = 3;
export const SPIKE_ARMED = 1;

export const SCORE_FRUIT = 10;
export const SCORE_KILL = 25;
export const SCORE_FLOOR = 100;
export const SCORE_BOSS = 500;
export const SCORE_ESCAPE = 2000;
export const SCORE_HP_BONUS = 300;

export const STORAGE_KEY = 'clubhouse:roguelike-snake:best';
export const CHALLENGES_STORAGE_KEY = 'clubhouse:roguelike-snake:challenges';

/** Standard relic offers after clearing a floor. */
export const RELIC_CHOICE_COUNT = 3;
/** Ironsnake hard mode: HP fixed at 1, relic offers are 4-pick-1. */
export const IRONSNAKE_RELIC_CHOICE_COUNT = 4;

/** Combo & length risk-reward tuning. */
export const COMBO_WINDOW_MS = 4200;
export const COMBO_STEP_PCT = 15;
export const COMBO_MAX_BONUS_PCT = 120;
export const HEAVY_DASH_LENGTH = 10;
export const HEAVY_DASH_MAW4_LENGTH = 8;
export const LENGTH_SCORE_STEP = 3;
export const LENGTH_SCORE_STEP_PCT = 8;
export const LENGTH_SCORE_MAX_PCT = 80;

/** Between-floor pact event tuning. */
export const PACT_BLOOD_COINS = 12;
export const PACT_FEAST_GROWTH = 3;
export const PACT_FEAST_SCORE = 350;
export const PACT_GILDED_COST = 6;
export const PACT_GILDED_IRONSNAKE_ENERGY = 30;

/** Bullet graze, coil encirclement crush, and elite reward tuning. */
export const GRAZE_ENERGY = 8;
export const GRAZE_SCORE = 20;
export const COIL_MIN_LENGTH = 6;
export const COIL_MAX_POCKET_TILES = 24;
export const COIL_MIN_SNAKE_BORDER = 4;
export const COIL_CRUSH_ENERGY = 15;
export const ELITE_BONUS_COINS = 4;
export const ELITE_BONUS_ENERGY = 20;
