export interface Cell {
  x: number;
  y: number;
}

export type TowerType = 'crossbow' | 'mortar' | 'coil' | 'guard';
export type TowerLevel = 1 | 2 | 3;

export interface Tower {
  id: string;
  type: TowerType;
  level: TowerLevel;
  x: number;
  y: number;
  damage: number;
  range: number;
  fireInterval: number;
  cooldown: number;
  rotation: number;
  kills: number;
  totalDamage: number;
  torqueSynergy: number; // Fire rate multiplier (e.g. 1.15 = +15%)
  targetId: string | null;
  muzzleFlashTime: number; // Timer for dynamic light flash
}

export type BossId =
  | 'ash_colossus'
  | 'frost_jotun'
  | 'brood_queen'
  | 'magma_colossus'
  | 'buried_king';

export type EnemyType =
  | 'grunt'
  | 'runner'
  | 'golem'
  | 'gargoyle'
  | 'boss'
  | 'scarab'
  | 'spider'
  | 'necromancer';

export interface Enemy {
  id: string;
  type: EnemyType;
  bossId?: BossId;
  name: string;
  x: number;
  y: number;
  z: number; // 0 for ground, > 0 for flying
  hp: number;
  maxHp: number;
  armor: number; // Damage resistance against physical bolts (0 to 1)
  speed: number; // Cells per second
  goldReward: number;
  isAir: boolean;
  pathIndex: number;
  path: Cell[];
  progress: number;
  slowFactor: number;
  slowTimer: number;
  isBoss: boolean;
  hitFlashTime: number;
  thresholdsPassed?: number[];
  abilityTimer?: number;
  auraRadius?: number;
}

export type ProjectileType = 'bolt' | 'mortar_shell' | 'chain_lightning';

export interface LightningBranch {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
}

export interface Projectile {
  id: string;
  type: ProjectileType;
  sourceX: number;
  sourceY: number;
  sourceZ: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetEnemyId: string | null;
  damage: number;
  splashRadius: number;
  progress: number;
  speed: number;
  arcHeight: number;
  targetsHit?: string[];
  branches?: LightningBranch[];
  lifetime?: number;
}

export interface TorqueLink {
  id: string;
  fromTowerId: string;
  toTowerId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  power: number; // 0 to 1
}

export interface TorqueNetwork {
  links: TorqueLink[];
  towerBoosts: Map<string, number>;
}

export type BiomeId =
  | 'ashen_pass'
  | 'frostfall'
  | 'mirefen'
  | 'emberscar'
  | 'duskmesa';

export interface Footman {
  id: string;
  towerId: string;
  index: number; // 0 or 1
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackCooldown: number;
  attackInterval: number;
  respawnTimer: number; // 0 if alive, > 0 if respawning
  engagedEnemyId: string | null;
  isAlive: boolean;
}

export interface BiomeState {
  id: BiomeId;
  name: string;
  waveCycle: number;
  transitionPhase: 'idle' | 'crumble' | 'rise';
  transitionProgress: number; // 0 to 1
}

export interface FlowField {
  distance: number[][];
  step: (({ dx: number; dy: number }) | null)[][];
}

export interface ScorchDecal {
  id: string;
  x: number;
  y: number;
  size: number;
  age: number;
  maxAge: number;
}

export interface ShatterDebris {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: string;
  size: number;
  age: number;
  maxAge: number;
}

export type SoundEventType =
  | 'bolt'
  | 'mortar_fire'
  | 'mortar_hit'
  | 'lightning'
  | 'kill'
  | 'wave_start'
  | 'boss_roar'
  | 'build'
  | 'upgrade'
  | 'sell'
  | 'biome_crumble'
  | 'biome_rise'
  | 'beacon_hit'
  | 'victory'
  | 'defeat'
  | 'footman_strike'
  | 'footman_death';

export interface SoundEvent {
  type: SoundEventType;
  x?: number;
  y?: number;
  volume?: number;
}

export interface GameState {
  wave: number;
  gold: number;
  lives: number;
  maxLives: number;
  score: number;
  speed: 1 | 2 | 3;
  isPaused: boolean;
  isManual: boolean; // false = autonomous AI demo; true = player manual command
  inWave: boolean;
  pendingSpawns: { type: EnemyType; timeRemaining: number }[];
  commanderCooldown: number;
  timeUntilNextWave: number;
  towers: Tower[];
  footmen: Footman[];
  enemies: Enemy[];
  projectiles: Projectile[];
  scorchDecals: ScorchDecal[];
  shatterDebris: ShatterDebris[];
  occupancy: boolean[][]; // [y][x] true = blocked by rock or tower
  rocks: Cell[];
  flowField: FlowField;
  torqueNetwork: TorqueNetwork;
  biome: BiomeState;
  selectedCell: Cell | null;
  selectedTowerId: string | null;
  buildMenuSelection: TowerType | null;
  stats: {
    totalKills: number;
    wavesCleared: number;
    goldEarned: number;
    bossesDefeated: number;
  };
  gameOver: boolean;
  victory: boolean;
  soundEvents: SoundEvent[];
}
