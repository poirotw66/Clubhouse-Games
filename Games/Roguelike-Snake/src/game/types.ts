export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Vec {
  x: number;
  y: number;
}

export type FruitType = 'normal' | 'golden' | 'cursed';

export interface Fruit {
  pos: Vec;
  type: FruitType;
}

export type EnemyType = 'wisp' | 'stalker' | 'spitter';

export interface Enemy {
  id: number;
  type: EnemyType;
  pos: Vec;
  prev: Vec;
  offset: number;
  /** Elite foes carry a shield layer and drop rich rewards on defeat. */
  elite?: boolean;
  shield?: number;
  /** Timestamp until which an enemy flashes white/gold after a shield break or impact. */
  hitFlashUntil?: number;
}

export interface Projectile {
  id: number;
  pos: Vec;
  prev: Vec;
  dir: Dir;
  /** Prevents the same bolt from awarding graze energy more than once. */
  grazed?: boolean;
}

/** Floor trap that extends and retracts on a fixed tick cycle. */
export interface Spike {
  pos: Vec;
  offset: number;
}

export interface Boss {
  pos: Vec;
  hp: number;
  maxHp: number;
  hitFlashUntil: number;
  /** Timestamp until which boss defense shield is broken and vulnerable to Dash strikes. */
  breakUntil?: number;
  /** Enters enraged phase 2 once HP drops to half or below. */
  phase2?: boolean;
}

export type FloorEventId = 'blood_pact' | 'feast_pact' | 'gilded_pact';

export type FloorMutatorId = 'golden_tide' | 'volatile_veins' | 'blood_moon' | 'overgrowth';

export type EffectKind = 'ring' | 'burst' | 'slash' | 'coilSigil' | 'grazeSigil';

export interface Effect {
  kind: EffectKind;
  pos: Vec;
  born: number;
  life: number;
  color: string;
  radius: number;
}

export type GameEventType =
  | 'eat'
  | 'golden'
  | 'cursed'
  | 'combo'
  | 'graze'
  | 'coilCrush'
  | 'eliteBreak'
  | 'hurt'
  | 'kill'
  | 'dash'
  | 'wallBreak'
  | 'pulse'
  | 'bossHit'
  | 'bossPhase'
  | 'bossDown'
  | 'bossDeflect'
  | 'bossVulnerable'
  | 'pact'
  | 'exit'
  | 'floor'
  | 'die'
  | 'win';

export interface GameEvent {
  type: GameEventType;
  text?: string;
}

export type Phase = 'playing' | 'relic' | 'dead' | 'won';

export interface GameState {
  eclipse?: import('./eclipse').Eclipse;
  deathTip?: string;
  seed: number;
  /** Display / challenge seed string that produced `seed` (empty when random). */
  seedInput: string;
  rng: () => number;
  phase: Phase;
  endless: boolean;
  /** Active challenge-pack id when this run was started from the pack. */
  challengeId: string | null;
  /** Ironsnake hard mode: HP fixed at 1, relic offers are 4-pick-1. */
  ironsnake: boolean;
  /** True when this run was started via the daily seed button. */
  daily: boolean;
  /** Starting build / character identity id. */
  buildId: string;
  /** Boss floors (5 / 10 / 15) defeated this run, in order. */
  bossesDefeated: number[];

  floor: number;
  layout: string;
  tiles: Uint8Array;
  spikes: Spike[];

  snake: Vec[];
  prevSnake: Vec[];
  dir: Dir;
  pendingDirs: Dir[];
  growth: number;

  fruits: Fruit[];
  eaten: number;
  quota: number;
  enemies: Enemy[];
  projectiles: Projectile[];
  boss: Boss | null;
  exit: Vec | null;

  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  coins: number;
  score: number;
  kills: number;

  relics: RelicId[];
  relicChoices: RelicId[];
  pendingPicks: number;

  moveInterval: number;
  time: number;
  tick: number;
  invulnUntil: number;
  dashReadyAt: number;
  dashUntil: number;
  pulseReadyAt: number;
  ghostUsed: boolean;
  echoCount: number;
  dashCount: number;
  /** Eating combo counter, deadline timestamp, and run maximum. */
  combo: number;
  comboUntil: number;
  maxCombo: number;
  /** Interior walls shattered by heavy dash (maw 4-set). */
  wallBreaks: number;
  /** Active per-floor anomaly mutator (floors >= 2, non-boss, non-eclipse). */
  floorMutator: FloorMutatorId | null;
  /** Combat mastery stats tracked across the run. */
  grazes: number;
  coilCrushes: number;
  elitesSlain: number;
  /** Optional between-floor pact event available on the relic screen. */
  floorEvent: FloorEventId[] | null;
  floorEventResolved: boolean;

  effects: Effect[];
  events: GameEvent[];
  nextId: number;
}

export type RelicId =
  | 'scales'
  | 'coil'
  | 'venom'
  | 'husk'
  | 'ember'
  | 'frost'
  | 'tide'
  | 'hunger'
  | 'patience'
  | 'mirror'
  | 'lantern'
  | 'anchor'
  | 'kite'
  | 'saltline'
  | 'moulting'
  | 'burrow'
  | 'crest'
  | 'tremor'
  | 'dust'
  | 'gilded'
  | 'ration'
  | 'whetstone'
  | 'compass'
  | 'lodestone'
  | 'tallow'
  | 'vigil'
  | 'shed'
  | 'swift'
  | 'torpor'
  | 'magnet'
  | 'gluttony'
  | 'ascetic'
  | 'core'
  | 'alchemy'
  | 'ghost'
  | 'heart'
  | 'thorn'
  | 'hourglass'
  | 'echo'
  | 'fang'
  | 'warp'
  | 'blood'
  | 'bag'
  | 'mend';
