import type { FloorMutatorId } from './types';

export interface FloorMutatorDef {
  id: FloorMutatorId;
  name: string;
  icon: string;
  shortText: string;
  detailText: string;
  badgeClass: string;
}

export const FLOOR_MUTATORS: FloorMutatorDef[] = [
  {
    id: 'golden_tide',
    name: '黃金潮汐',
    icon: '🪙',
    shortText: '金果+150% · 金幣+30%',
    detailText: '本層金蘋果出現率大幅提升，所有金幣獲取額外 +30%。',
    badgeClass: 'border-amber-400/60 bg-amber-950/60 text-amber-200',
  },
  {
    id: 'volatile_veins',
    name: '狂湧地脈',
    icon: '⚡',
    shortText: '回能×3 · 衝刺冷卻−20%',
    detailText: '地脈湧動：能量自然回復為平時 3 倍，衝刺冷卻縮短 20%。',
    badgeClass: 'border-cyan-400/60 bg-cyan-950/60 text-cyan-200',
  },
  {
    id: 'blood_moon',
    name: '血月狩獵',
    icon: '🩸',
    shortText: '擊殺賞金×2 · 菁英出沒',
    detailText: '擊殺敵人獲得雙倍分數與金幣，且本層必有護盾菁英巡邏。',
    badgeClass: 'border-rose-400/60 bg-rose-950/60 text-rose-200',
  },
  {
    id: 'overgrowth',
    name: '巨蟒溫床',
    icon: '🌿',
    shortText: '成長+1 · 配額−1',
    detailText: '果實額外 +1 成長、出口配額 −1，更易達重鱗與蛇陣絞殺。',
    badgeClass: 'border-emerald-400/60 bg-emerald-950/60 text-emerald-200',
  },
];

export const FLOOR_MUTATOR_BY_ID: Record<FloorMutatorId, FloorMutatorDef> = FLOOR_MUTATORS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<FloorMutatorId, FloorMutatorDef>,
);

/** Deterministic floor mutator picker that does NOT consume `state.rng()`. */
export function rollFloorMutator(seed: number, floor: number, isBoss: boolean, isEclipse: boolean): FloorMutatorId | null {
  if (floor < 2 || isBoss || isEclipse) return null;
  const hash = (Math.imul(seed ^ (floor * 0x9e3779b1), 0x85ebca6b) >>> 0);
  return FLOOR_MUTATORS[hash % FLOOR_MUTATORS.length].id;
}
