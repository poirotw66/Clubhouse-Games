import { Dices, Flame, HeartPulse, Zap } from 'lucide-react';
import { relicImageUrl } from '../artUrls';
import {
  ENERGY_UPGRADE_AMOUNT,
  ENERGY_UPGRADE_COST,
  HEAL_COST,
  PACT_BLOOD_COINS,
  PACT_FEAST_GROWTH,
  PACT_FEAST_SCORE,
  PACT_GILDED_COST,
  PACT_GILDED_IRONSNAKE_ENERGY,
} from '../game/config';
import { RARITY_CLASS, RARITY_LABEL, RELIC_BY_ID } from '../game/relics';
import { SYNERGY_BY_ID, getSynergyStatuses, previewSynergyGain } from '../game/synergies';
import type { FloorEventId, RelicId } from '../game/types';

interface RelicPickerProps {
  floor: number;
  choices: RelicId[];
  ownedRelics: RelicId[];
  coins: number;
  hp: number;
  maxHp: number;
  picksLeft: number;
  rerollCost: number;
  floorEvent: FloorEventId[] | null;
  floorEventResolved: boolean;
  /** Ironsnake: HP is fixed at 1, so shop heal is hidden. */
  ironsnake?: boolean;
  onChoose: (id: RelicId) => void;
  onReroll: () => void;
  onHeal: () => void;
  onEnergyUpgrade: () => void;
  onPact: (pact: FloorEventId) => void;
  onSkipPact: () => void;
}

export function RelicPicker({
  floor,
  choices,
  ownedRelics,
  coins,
  hp,
  maxHp,
  picksLeft,
  rerollCost,
  floorEvent,
  floorEventResolved,
  ironsnake = false,
  onChoose,
  onReroll,
  onHeal,
  onEnergyUpgrade,
  onPact,
  onSkipPact,
}: RelicPickerProps) {
  const canReroll = coins >= rerollCost;
  const canHeal = !ironsnake && coins >= HEAL_COST && hp < maxHp;
  const canUpgradeEnergy = coins >= ENERGY_UPGRADE_COST;
  const synergies = getSynergyStatuses(ownedRelics);
  const showPact = Boolean(floorEvent && floorEvent.length > 0 && !floorEventResolved);

  const pactMeta: Record<FloorEventId, { title: string; cost: string; reward: string; disabled: boolean; style: string }> = {
    blood_pact: {
      title: '鮮血契約',
      cost: '失去 1 HP',
      reward: `+${PACT_BLOOD_COINS} 金幣 · 額外 1 次遺物挑選`,
      disabled: ironsnake || hp <= 1,
      style: 'border-rose-500/60 bg-rose-950/50 text-rose-100 hover:bg-rose-900/60',
    },
    feast_pact: {
      title: '貪饕試煉',
      cost: `蛇身成長 +${PACT_FEAST_GROWTH}`,
      reward: `能量補滿 · +${PACT_FEAST_SCORE} 分`,
      disabled: false,
      style: 'border-emerald-500/60 bg-emerald-950/50 text-emerald-100 hover:bg-emerald-900/60',
    },
    gilded_pact: {
      title: '黃金稅吏',
      cost: `支付 ${PACT_GILDED_COST} 金幣`,
      reward: ironsnake ? `能量上限 +${PACT_GILDED_IRONSNAKE_ENERGY}` : '最大 HP +1 並回復 1 HP',
      disabled: coins < PACT_GILDED_COST,
      style: 'border-amber-500/60 bg-amber-950/50 text-amber-100 hover:bg-amber-900/60',
    },
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="選擇遺物"
    >
      <div className="w-full max-w-2xl my-auto">
        <p className="text-center text-xs font-semibold uppercase tracking-widest text-amber-300 mb-1">
          第 {floor} 層通過
        </p>
        <h2 className="text-center text-2xl sm:text-3xl font-bold mb-1">選擇一件遺物</h2>
        <p className="text-center text-sm text-slate-400 mb-3">
          {picksLeft > 1 ? `還可挑選 ${picksLeft} 次 · ` : ''}
          {choices.length >= 4 ? '四選一' : '三選一'}
          {' · '}集滿同標籤 2/4 件觸發共鳴
        </p>

        {/* Active Synergy Overview */}
        <div className="flex flex-wrap justify-center gap-1.5 mb-4">
          {synergies.map(({ def, count, tier }) => (
            <span
              key={def.id}
              title={`2件：${def.tier2Text} / 4件：${def.tier4Text}`}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                tier > 0 ? def.activeClass : 'border-slate-700/80 bg-slate-900/70 text-slate-400'
              }`}
            >
              <span aria-hidden>{def.icon}</span>
              {def.name} {count}/{tier >= 2 ? 4 : 2}
            </span>
          ))}
        </div>

        {/* Between-Floor Pact Event */}
        {showPact && floorEvent && (
          <div className="mb-4 rounded-2xl border border-amber-500/40 bg-slate-900/90 p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-amber-300">
                <Flame className="w-3.5 h-3.5" />
                蛇窟岔路 · 可選契約
              </span>
              <button
                type="button"
                onClick={onSkipPact}
                className="text-[11px] text-slate-400 hover:text-slate-200 underline underline-offset-2"
              >
                穩健前行（略過）
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {floorEvent.map((pactId) => {
                const meta = pactMeta[pactId];
                return (
                  <button
                    key={pactId}
                    type="button"
                    disabled={meta.disabled}
                    onClick={() => onPact(pactId)}
                    className={`rounded-xl border px-3 py-2 text-left transition disabled:opacity-35 ${meta.style}`}
                  >
                    <div className="text-xs font-bold">{meta.title}</div>
                    <div className="text-[11px] opacity-80">代價：{meta.cost}</div>
                    <div className="text-[11px] font-semibold">{meta.reward}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          className={`grid gap-3 ${
            choices.length >= 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
          }`}
        >
          {choices.map((id) => {
            const relic = RELIC_BY_ID[id];
            const hits = previewSynergyGain(ownedRelics, id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChoose(id)}
                className={`snake-relic-card flex flex-col items-center gap-2 rounded-2xl border-2 p-4 text-center transition-transform hover:-translate-y-1 hover:brightness-110 ${RARITY_CLASS[relic.rarity]}`}
              >
                <img
                  src={relicImageUrl(id)}
                  alt=""
                  className="w-12 h-12 rounded-xl object-cover border border-white/10 shadow"
                  draggable={false}
                  aria-hidden
                />
                <span className="text-base font-bold">{relic.name}</span>
                <span className="text-[11px] uppercase tracking-wider opacity-70">
                  {RARITY_LABEL[relic.rarity]}
                </span>
                {hits.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-1">
                    {hits.map((hit) => {
                      const def = SYNERGY_BY_ID[hit.tag];
                      return (
                        <span
                          key={hit.tag}
                          className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                            hit.triggersTier ? def.activeClass : def.badgeClass
                          }`}
                        >
                          {def.icon}
                          {def.name}
                          {hit.triggersTier ? ` ★${hit.triggersTier}` : ''}
                        </span>
                      );
                    })}
                  </div>
                )}
                <span className="text-xs leading-relaxed opacity-90">{relic.text}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <span className="text-sm text-amber-300">金幣 {coins}</span>
          <button
            type="button"
            onClick={onReroll}
            disabled={!canReroll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800"
          >
            <Dices className="w-4 h-4" />
            重抽（{rerollCost} 金幣）
          </button>
          {!ironsnake && (
            <button
              type="button"
              onClick={onHeal}
              disabled={!canHeal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-700/70 bg-rose-950/60 px-4 py-2 text-sm font-semibold hover:bg-rose-900/60 disabled:opacity-40 disabled:hover:bg-rose-950/60"
            >
              <HeartPulse className="w-4 h-4" />
              治療 1 HP（{HEAL_COST} 金幣）
            </button>
          )}
          <button
            type="button"
            onClick={onEnergyUpgrade}
            disabled={!canUpgradeEnergy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-700/70 bg-cyan-950/60 px-4 py-2 text-sm font-semibold hover:bg-cyan-900/60 disabled:opacity-40 disabled:hover:bg-cyan-950/60"
          >
            <Zap className="w-4 h-4 text-cyan-300" />
            動能上限 +{ENERGY_UPGRADE_AMOUNT}（{ENERGY_UPGRADE_COST} 金幣）
          </button>
          {ironsnake && (
            <span className="text-xs text-rose-300/80">Ironsnake・HP 固定 1</span>
          )}
        </div>
      </div>
    </div>
  );
}
