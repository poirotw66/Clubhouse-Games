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
  guard: {
    type: 'guard',
    name: '哨兵守衛營',
    desc: '部署兩名發條重裝衛兵駐守要道，肉身攔截阻擋地面敵軍，陣亡後自動修復重組。',
    cost: [120, 160, 240],
    damage: [16, 32, 56],
    range: [1.8, 2.2, 2.6],
    fireInterval: [0.8, 0.7, 0.6],
    canHitAir: false,
    splashRadius: 0,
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
    name: '天頂石像鬼',
    baseHp: 130,
    armor: 0.15,
    speed: 1.5,
    goldReward: 24,
    isAir: true, // Flies straight to exit ignoring maze
    scale: 0.9,
  },
  scarab: {
    type: 'scarab',
    name: '沙漠毒甲蟲',
    baseHp: 48,
    armor: 0.1,
    speed: 2.1,
    goldReward: 8,
    isAir: false,
    scale: 0.6,
  },
  spider: {
    type: 'spider',
    name: '腐沼幼蛛',
    baseHp: 38,
    armor: 0.05,
    speed: 2.6,
    goldReward: 6,
    isAir: false,
    scale: 0.55,
  },
  necromancer: {
    type: 'necromancer',
    name: '亡靈術士',
    baseHp: 175,
    armor: 0.2,
    speed: 0.9,
    goldReward: 28,
    isAir: false,
    scale: 0.9,
  },
  boss: {
    type: 'boss',
    name: '灰燼巨像 (Ash Colossus)',
    baseHp: 2000,
    armor: 0.45,
    speed: 0.6,
    goldReward: 220,
    isAir: false,
    scale: 2.2,
  },
};

export const BIOME_ORDER = [
  'ashen_pass',
  'frostfall',
  'mirefen',
  'emberscar',
  'duskmesa',
] as const;

export const BIOME_CONFIGS = {
  ashen_pass: {
    name: '灰燼山口',
    subtitle: '熾熱熔岩要塞 · 飛舞餘燼火屑',
    skyColor: 0x0f0c14,
    fogColor: 0x1a1218,
    fogNear: 38,
    fogFar: 85,
    ambientColor: 0x3d292d,
    sunColor: 0xfff0d4,
    beaconColor: 0xff7a18,
    weatherParticleColor: 0xff6622,
    slabBaseColor: 0x2a2426,
    slabTopColor: 0x77717a,
    waterColor: 0xff4500, // Lava river
  },
  frostfall: {
    name: '霜落冰原',
    subtitle: '極寒冰封絕壁 · 飛雪寒霜晶柱',
    skyColor: 0x09121f,
    fogColor: 0x101b2b,
    fogNear: 38,
    fogFar: 85,
    ambientColor: 0x24364c,
    sunColor: 0xd4f0ff,
    beaconColor: 0x38bdf8,
    weatherParticleColor: 0xe0f2fe,
    slabBaseColor: 0x1e293b,
    slabTopColor: 0x93afc7,
    waterColor: 0x38bdf8, // Frozen stream
  },
  mirefen: {
    name: '螢火泥沼',
    subtitle: '幽暗泥沼毒障 · 螢光幽蝶迷霧',
    skyColor: 0x07150e,
    fogColor: 0x0d1f14,
    fogNear: 38,
    fogFar: 85,
    ambientColor: 0x1a3324,
    sunColor: 0xc7f9cc,
    beaconColor: 0x22c55e,
    weatherParticleColor: 0x4ade80,
    slabBaseColor: 0x14281d,
    slabTopColor: 0x617f6f,
    waterColor: 0x10b981, // Bog water
  },
  emberscar: {
    name: '餘燼裂谷',
    subtitle: '沸騰地脈斷層 · 裂谷熔核噴湧',
    skyColor: 0x170705,
    fogColor: 0x240d0a,
    fogNear: 38,
    fogFar: 85,
    ambientColor: 0x421b16,
    sunColor: 0xffeedd,
    beaconColor: 0xef4444,
    weatherParticleColor: 0xf87171,
    slabBaseColor: 0x2b1512,
    slabTopColor: 0x805f5e,
    waterColor: 0xdc2626, // Molten magma
  },
  duskmesa: {
    name: '黃昏沙丘',
    subtitle: '黃金古老石陵 · 飛沙塵暴遺蹟',
    skyColor: 0x16120b,
    fogColor: 0x221b10,
    fogNear: 38,
    fogFar: 85,
    ambientColor: 0x382d1c,
    sunColor: 0xfef08a,
    beaconColor: 0xeab308,
    weatherParticleColor: 0xfde047,
    slabBaseColor: 0x2b2416,
    slabTopColor: 0xb49373,
    waterColor: 0xca8a04, // Desert sand river
  },
} as const;

export const DIRECTIONS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
] as const;
