import type { RelicId } from './types';

export type SynergyTag = 'gale' | 'maw' | 'gilded' | 'blood';

export interface SynergyDef {
  id: SynergyTag;
  name: string;
  icon: string;
  badgeClass: string;
  activeClass: string;
  tier2Text: string;
  tier4Text: string;
}

export const SYNERGY_DEFS: SynergyDef[] = [
  {
    id: 'gale',
    name: '疾風',
    icon: '💨',
    badgeClass: 'border-cyan-500/40 bg-cyan-950/50 text-cyan-200',
    activeClass: 'border-cyan-300 bg-cyan-900/70 text-cyan-50 shadow-cyan-400/20 shadow',
    tier2Text: '衝刺冷卻 −25%、衝刺距離 +1',
    tier4Text: '衝刺耗能 −10、衝刺擊殺返還 15 能量',
  },
  {
    id: 'maw',
    name: '貪饕',
    icon: '🦷',
    badgeClass: 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200',
    activeClass: 'border-emerald-300 bg-emerald-900/70 text-emerald-50 shadow-emerald-400/20 shadow',
    tier2Text: '連段時窗 +25%、長蛇分數加成 +50%',
    tier4Text: '長蛇門檻降至 8；衝刺可撞碎內部牆壁',
  },
  {
    id: 'gilded',
    name: '黃金',
    icon: '✨',
    badgeClass: 'border-amber-500/40 bg-amber-950/50 text-amber-200',
    activeClass: 'border-amber-300 bg-amber-900/70 text-amber-50 shadow-amber-400/20 shadow',
    tier2Text: '金蘋果額外 +12 能量、過層 +2 金幣',
    tier4Text: '商店重抽半價、金幣獲取額外 +35%',
  },
  {
    id: 'blood',
    name: '血契',
    icon: '🩸',
    badgeClass: 'border-rose-500/40 bg-rose-950/50 text-rose-200',
    activeClass: 'border-rose-300 bg-rose-900/70 text-rose-50 shadow-rose-400/20 shadow',
    tier2Text: '分數 +25%、毒脈衝冷卻 −25%',
    tier4Text: '毒脈衝耗能 −10；殘血(≤2)分數再 +50%',
  },
];

export const SYNERGY_BY_ID: Record<SynergyTag, SynergyDef> = SYNERGY_DEFS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<SynergyTag, SynergyDef>,
);

/** Each non-consumable relic contributes to 1–2 synergy archetypes. */
export const RELIC_TAGS: Partial<Record<RelicId, SynergyTag[]>> = {
  // 疾風 (Speed / Dash / Mobility)
  swift: ['gale'],
  tide: ['gale'],
  burrow: ['gale', 'blood'],
  kite: ['gale'],
  tremor: ['gale', 'maw'],
  ration: ['gale', 'maw'],
  core: ['gale'],
  whetstone: ['gale', 'gilded'],
  warp: ['gale'],
  lodestone: ['gale', 'maw'],

  // 貪饕 (Length / Devour / Survival / Retaliation)
  coil: ['maw'],
  hunger: ['maw'],
  gluttony: ['maw', 'gilded'],
  magnet: ['maw', 'gilded'],
  echo: ['maw'],
  shed: ['maw'],
  fang: ['maw', 'blood'],
  thorn: ['maw'],
  moulting: ['maw'],
  heart: ['maw'],
  scales: ['maw'],
  dust: ['maw'],
  hourglass: ['maw'],
  vigil: ['maw', 'blood'],
  ghost: ['maw'],

  // 黃金 (Economy / Luck / Score)
  mirror: ['gilded'],
  lantern: ['gilded'],
  gilded: ['gilded'],
  compass: ['gilded'],
  alchemy: ['gilded'],
  crest: ['gilded', 'gale'],
  venom: ['gilded', 'blood'],

  // 血契 (High-risk / Trade-off / Energy Control)
  blood: ['blood'],
  tallow: ['blood', 'gilded'],
  ascetic: ['blood'],
  husk: ['blood', 'gilded'],
  patience: ['blood'],
  torpor: ['blood'],
  frost: ['blood'],
  anchor: ['blood'],
  saltline: ['blood'],
  ember: ['blood'],
};

export interface SynergyStatus {
  def: SynergyDef;
  count: number;
  tier: 0 | 2 | 4;
}

export function getRelicTags(id: RelicId): SynergyTag[] {
  return RELIC_TAGS[id] ?? [];
}

export function countSynergyTags(relics: RelicId[]): Record<SynergyTag, number> {
  const counts: Record<SynergyTag, number> = {
    gale: 0,
    maw: 0,
    gilded: 0,
    blood: 0,
  };
  for (const id of relics) {
    for (const tag of getRelicTags(id)) {
      counts[tag] += 1;
    }
  }
  return counts;
}

export function getSynergyTier(count: number): 0 | 2 | 4 {
  if (count >= 4) return 4;
  if (count >= 2) return 2;
  return 0;
}

export function synergyTierFor(relics: RelicId[], tag: SynergyTag): 0 | 2 | 4 {
  return getSynergyTier(countSynergyTags(relics)[tag]);
}

export function getSynergyStatuses(relics: RelicId[]): SynergyStatus[] {
  const counts = countSynergyTags(relics);
  return SYNERGY_DEFS.map((def) => ({
    def,
    count: counts[def.id],
    tier: getSynergyTier(counts[def.id]),
  }));
}

export interface SynergyPreviewHit {
  tag: SynergyTag;
  nextCount: number;
  triggersTier: 2 | 4 | null;
}

/** Shows how picking `candidate` advances synergy tags (and whether it unlocks tier 2 or 4). */
export function previewSynergyGain(relics: RelicId[], candidate: RelicId): SynergyPreviewHit[] {
  const counts = countSynergyTags(relics);
  return getRelicTags(candidate).map((tag) => {
    const before = counts[tag];
    const nextCount = before + 1;
    const triggersTier: 2 | 4 | null =
      before < 4 && nextCount >= 4 ? 4 : before < 2 && nextCount >= 2 ? 2 : null;
    return { tag, nextCount, triggersTier };
  });
}
