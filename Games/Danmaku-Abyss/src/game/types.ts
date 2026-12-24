import type { SpellCard } from './constants';

export interface Vec {
  x: number;
  y: number;
}

export interface Bullet {
  id: number;
  x: number;
  y: number;
  /** Current heading in radians; waveforms rewrite this over time. */
  angle: number;
  speed: number;
  r: number;
  hue: number;
  age: number;
  lifetime: number;
  waveform: import('./constants').Waveform;
  /** Radians/sec applied to `angle` for spiral bullets. */
  curl: number;
  /** Whether this bullet has already been counted toward the graze multiplier. */
  grazed: boolean;
  /**
   * Part of a field-spanning wall. Drawn differently on purpose: a row that
   * denies the whole screen except one gap has to be readable at a glance as a
   * different kind of threat from a spray, or the pattern reads as unfair
   * rather than as a rule you can play around.
   */
  isWall?: boolean;
}

export interface Enemy {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  r: number;
  /** Boss enemies host spell cards; midway enemies just run one emitter set. */
  isBoss: boolean;
  card: SpellCard | null;
  cardIndex: number;
  cardElapsed: number;
  /** Per-card tracking for Perfect Spell Card Capture Bonus (no hit, no bomb). */
  cardDamaged?: boolean;
  cardBombed?: boolean;
  /** Per-emitter accumulated time, so each emitter keeps its own volley cadence. */
  emitterClocks: number[];
  emitterAngles: number[];
  /** Target position for the simple entry glide; null once it has arrived. */
  entryTo: Vec | null;
  entryFrom: Vec | null;
  entryT: number;
  score: number;
}

export interface PowerFragment {
  id: number;
  x: number;
  y: number;
  vy: number;
  age: number;
  /** 'power' (default) restores power tier; 'star' is a golden Star Crystal from bullet alchemy. */
  kind?: 'power' | 'star';
  /** Auto-pulls straight to the player (used for alchemy Star Crystals & Chrono Alchemy). */
  autoPull?: boolean;
}

/** Short-lived visual beam emitted by Mirror Parry counter-beams or Graze lightning arcs. */
export interface FxBeam {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'parry' | 'arc';
  life: number;
  maxLife: number;
}

/** Floating celebration callout when a Boss Spell Card is captured cleanly (no hit, no bomb). */
export interface CaptureBanner {
  text: string;
  subtext: string;
  timer: number;
  maxTimer: number;
}

export type Phase = 'playing' | 'upgrade' | 'won' | 'lost';

export interface PlayerInput {
  /** -1..1 each; the engine normalises diagonals. */
  dx: number;
  dy: number;
  /** Distance left to the steering pointer. Keyboard movement is unbounded. */
  targetDistance?: number;
  focus: boolean;
  bomb: boolean;
  /** Craft special (edge-triggered, like bomb). */
  special: boolean;
  /** Abyss Overdrive activation (V key / HUD button when overdrive >= 100). */
  overdrive?: boolean;
}

/**
 * Per-run knobs for title modes / level-pack entries. Free play uses the
 * defaults (`endStage = STAGE_COUNT`, no intensity bonus, full midway).
 */
export interface RunConfig {
  /** Inclusive stage at which clearing the boss ends the mode. */
  endStage: number;
  /** Added on top of every `intensityFor` read for this run. */
  intensityBonus: number;
  skipMidway: boolean;
  startCardIndex: number;
  /** Fight only the opening card, then treat the stage as cleared. */
  singleCard: boolean;
}

export interface RunState {
  seed: number;
  seedCode: string;
  tick: number;
  phase: Phase;

  stage: number;
  /** Continuous difficulty scalar. Everything about the danmaku scales off this. */
  intensity: number;

  px: number;
  py: number;
  lives: number;
  bombs: number;
  powerTier: number;
  invuln: number;
  focus: boolean;

  bullets: Bullet[];
  enemies: Enemy[];
  fragments: PowerFragment[];
  nextId: number;

  grazeCount: number;
  grazeMult: number;
  peakGrazeMult: number;
  score: number;
  captures: number;
  /** Boss spell cards defeated without taking a hit AND without using a Bomb. */
  spellsCaptured: number;

  /** Upgrade ids taken this run, in order. */
  upgrades: string[];
  /** The three ids currently on offer, when phase is 'upgrade'. */
  offered: string[];

  /** Seconds of midway remaining before the stage boss arrives. */
  midwayLeft: number;
  bossSpawned: boolean;
  elapsed: number;
  /** Set when a spell card ends, for the banner; cleared after it is shown. */
  lastCardResult: 'captured' | 'timeout' | null;

  /** Mode / pack run knobs. Free play leaves defaults. */
  config: RunConfig;
  /** Active mode pack id, or null for free play. */
  modeId: string | null;

  /** Selected craft id for this run (shot / focus tradeoffs). */
  craftId: string;
  /** Spell card ids captured this run (for progress / gallery). */
  capturedCardIds: string[];

  /** Seconds until the craft special can fire again. */
  specialCd: number;
  /** Seconds remaining on an active craft special. */
  specialLeft: number;
  /**
   * Facing used by dash specials. Updated from non-zero move input each tick
   * so a standing ship still dashes in the last steered direction.
   */
  facingX: number;
  facingY: number;

  /** Abyss Overdrive gauge (0..100). */
  overdrive: number;
  /** Remaining seconds of active Abyss Overdrive time-dilation. */
  overdriveLeft: number;
  /** Total duration of the current Overdrive activation (for HUD gauge ratio). */
  overdriveMax: number;

  /** Telemetry counters for presentation juice (parries & lightning arcs). */
  parryCount: number;
  arcCount: number;
  /** Short-lived visual beams (Mirror Parry counter-beams & graze lightning arcs). */
  fxBeams: FxBeam[];
  /** Floating celebration banner for Perfect Spell Card Capture Bonus. */
  captureBanner: CaptureBanner | null;
}
