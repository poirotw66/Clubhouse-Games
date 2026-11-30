import type { Cell, EnemyType, TowerType } from './types.ts';

export const GRID_W = 12;
export const GRID_H = 8;

export const ENTRANCES: readonly Cell[] = [
  { x: 0, y: 3 },
  { x: 0, y: 4 },
];

export const PRIMARY_ENTRANCE: Cell = ENTRANCES[0];
export const EXIT: Cell = { x: 11, y: 3 };

export const INITIAL_ROCKS: readonly Cell[] = [
  { x: 3, y: 2 },
  { x: 3, y: 5 },
  { x: 8, y: 2 },
  { x: 8, y: 5 },
];

export const INITIAL_GOLD = 420;
export const INITIAL_LIVES = 20;

export interface TowerDef {
  type: TowerType;
  name: string;
  desc: string;
  cost: [number, number, number];
  damage: [number, number, number];
  range: [number, number, number];
  fireInterval: [number, number, number];
  canHitAir: boolean;
  splashRadius: number;
  chainTargets?: [number, number, number];
}

export const TOWER_DEFS: Record<TowerType, TowerDef> = {
  crossbow: {
    type: 'crossbow',
    name: '發條弩塔',
    desc: '高速點殺地面與空中敵軍，旋轉砲塔機動瞄準。',
    cost: [100, 130, 200],
    damage: [28, 54, 105],
    range: [3.8, 4.4, 5.2],
    fireInterval: [0.42, 0.35, 0.28],
    canHitAir: true,
    splashRadius: 0,
  },
  mortar: {
    type: 'mortar',
    name: '餘燼迫擊砲',
    desc: '高弧度拋物線火焰砲彈，範圍濺射與地面焦痕。',
    cost: [140, 180, 260],
    damage: [80, 165, 330],
    range: [5.6, 6.4, 7.2],
    fireInterval: [2.1, 1.8, 1.5],
    canHitAir: false,
    splashRadius: 1.8,
  },
  coil: {
    type: 'coil',
    name: '風暴電塔',
    desc: '彈跳連鎖閃電穿透多目標，破甲重創石魔與空中威脅。',
    cost: [160, 210, 310],
    damage: [44, 88, 170],
    range: [3.4, 4.0, 4.8],
    fireInterval: [0.95, 0.8, 0.65],
    canHitAir: true,
    splashRadius: 0,
    chainTargets: [3, 4, 6],
  },
};

export interface EnemyDef {
  type: EnemyType;
  name: string;
  baseHp: number;
  armor: number; // 0 to 1 damage reduction vs physical bolts
  speed: number;
  goldReward: number;
  isAir: boolean;
  scale: number;
}

export const ENEMY_DEFS: Record<EnemyType, EnemyDef> = {
  grunt: {
    type: 'grunt',
    name: '步兵骷髏',
    baseHp: 95,
    armor: 0.1,
    speed: 1.2,
    goldReward: 12,
    isAir: false,
    scale: 0.8,
  },
  runner: {
    type: 'runner',
    name: '疾風魔狼',
    baseHp: 65,
    armor: 0.05,
    speed: 2.3,
    goldReward: 15,
    isAir: false,
    scale: 0.75,
  },
  golem: {
    type: 'golem',
    name: '重甲石魔',
    baseHp: 360,
    armor: 0.65, // Strong physical resistance! Weak to coil & mortar
    speed: 0.75,
    goldReward: 32,
    isAir: false,
    scale: 1.25,
  },
  gargoyle: {
    type: 'gargoyle',
    name: '石像鬼',
    baseHp: 130,
    armor: 0.15,
    speed: 1.5,
    goldReward: 24,
    isAir: true, // Flies straight to exit ignoring maze
    scale: 0.9,
  },
  boss: {
    type: 'boss',
    name: '灰燼巨像 (Ash Colossus)',
    baseHp: 1800,
    armor: 0.4,
    speed: 0.65,
    goldReward: 180,
    isAir: false,
    scale: 2.2,
  },
};

export const BIOME_CONFIGS = {
  ashen_pass: {
    name: '灰燼山口',
    subtitle: '熾熱熔岩要塞 · 飛舞餘燼火屑',
    skyColor: 0x0f0b14,
    fogColor: 0x181016,
    fogNear: 15,
    fogFar: 45,
    ambientColor: 0x241718,
    sunColor: 0xffddaa,
    beaconColor: 0xff7722,
    weatherParticleColor: 0xff6622,
    slabBaseColor: 0x2a2426,
    slabTopColor: 0x3d3336,
  },
  frostfall: {
    name: '霜落冰原',
    subtitle: '極寒冰封絕壁 · 飛雪寒霜晶柱',
    skyColor: 0x08101c,
    fogColor: 0x0e1828,
    fogNear: 15,
    fogFar: 45,
    ambientColor: 0x142032,
    sunColor: 0xaad8ff,
    beaconColor: 0x38bdf8,
    weatherParticleColor: 0xe0f2fe,
    slabBaseColor: 0x1e293b,
    slabTopColor: 0x334155,
  },
} as const;

export const DIRECTIONS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
] as const;
