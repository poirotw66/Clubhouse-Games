import React, { useState } from 'react';
import type { Card } from '../game/types';
import type {
  KeyCardInfo,
  MomentumMetrics,
  ScoreLeverage,
  TableProjectionOption,
} from '../game/tactics';
import { ScoreOscilloscope } from './ScoreOscilloscope';

interface Props {
  leverage: ScoreLeverage;
  radar: KeyCardInfo[];
  projections: TableProjectionOption[];
  selectedCard: Card | null;
  onSelectHandCard: (card: Card) => void;
  onTargetClick?: (card: Card) => void;
  isMobileDrawer?: boolean;
  momentum?: MomentumMetrics | null;
}

const LOCATION_STYLES: Record<
  KeyCardInfo['location'],
  { label: string; bg: string; text: string; border: string }
> = {
  mine: {
    label: '己收',
    bg: 'bg-emerald-950/75',
    text: 'text-emerald-300',
    border: 'border-emerald-500/55',
  },
  in_hand: {
    label: '在手',
    bg: 'bg-purple-950/75',
    text: 'text-purple-200',
    border: 'border-purple-400/50',
  },
  on_table: {
    label: '池中',
    bg: 'bg-amber-950/85',
    text: 'text-amber-300',
    border: 'border-amber-400/80',
  },
  opponent: {
    label: '敵收',
    bg: 'bg-rose-950/80',
    text: 'text-rose-300',
    border: 'border-rose-500/55',
  },
  hidden: {
    label: '深藏',
    bg: 'bg-stone-950/60',
    text: 'text-stone-400',
    border: 'border-amber-200/10',
  },
};

export function TacticalLeftWing({
  leverage,
  radar,
  projections,
  selectedCard,
  onSelectHandCard,
  onTargetClick,
  isMobileDrawer = false,
  momentum,
}: Props): React.ReactElement {
  const [radarFilter, setRadarFilter] = useState<'all' | 'ace' | 'red_five' | 'nine' | 'face'>('all');

  const {
    myScore,
    par,
    deckTotal,
    margin,
    tableRedPoints,
    opponentsTotalScore,
    remainingUnknownRedPoints,
    dangerCardsOnTable,
    hasResonantOpportunity,
    statusLabel,
    statusDesc,
  } = leverage;

  const myPct = Math.min(100, Math.max(0, (myScore / deckTotal) * 100));
  const oppPct = Math.min(100, Math.max(0, (opponentsTotalScore / deckTotal) * 100));
  const tablePct = Math.min(100, Math.max(0, (tableRedPoints / deckTotal) * 100));
  const unknownPct = Math.max(0, 100 - myPct - oppPct - tablePct);

  const filteredRadar = radar.filter((card) => {
    if (radarFilter === 'all') return true;
    if (radarFilter === 'face') return card.category === 'ten' || card.category === 'face';
    return card.category === radarFilter;
  });

  return (
    <aside
      className={`flex flex-col gap-3 text-amber-50 select-none ${
        isMobileDrawer ? 'w-full' : 'w-72 xl:w-80 shrink-0'
      }`}
      aria-label="左翼：勝勢天秤與牌情雷達"
    >
      {/* 紅點勝負心電儀 */}
      {momentum && (
        <ScoreOscilloscope metrics={momentum} myScore={myScore} par={par} />
      )}

      {/* 勝勢天秤區塊 */}
      <section className="pr-parlor-glass rounded-2xl p-3.5">
        <div className="flex items-center justify-between pb-2 border-b border-amber-400/15">
          <div className="flex items-center gap-1.5">
            <span className="text-base" role="img" aria-label="天秤">⚖️</span>
            <span className="text-xs font-black tracking-wide text-amber-100">勝勢天秤</span>
          </div>
          <span className="text-[11px] font-mono tabular-nums font-semibold text-amber-300/80">
            標準分 {par.toFixed(0)} / {deckTotal}
          </span>
        </div>

        {/* 核心指標 */}
        <div className="my-2.5 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-amber-100/60 font-medium">當前累積紅點</div>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-2xl font-black text-amber-200 tabular-nums">{myScore}</span>
              <span className="text-xs text-rose-300/80 font-bold">紅點</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-amber-100/60 font-medium">合格差額</div>
            <div
              className={`text-sm font-black tabular-nums mt-0.5 ${
                margin >= 0 ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {margin >= 0 ? `+${margin.toFixed(0)} 分 (已達標)` : `差 ${Math.abs(margin).toFixed(0)} 分`}
            </div>
          </div>
        </div>

        {/* 堆疊進度條 */}
        <div className="mt-2">
          <div className="h-2 w-full rounded-full bg-stone-950/90 overflow-hidden flex gap-0.5">
            <div
              className="bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-300"
              style={{ width: `${myPct}%` }}
              title={`你已奪：${myScore} 分`}
            />
            <div
              className="bg-gradient-to-r from-rose-700 to-rose-400 transition-all duration-300"
              style={{ width: `${oppPct}%` }}
              title={`對手已奪：${opponentsTotalScore} 分`}
            />
            <div
              className="bg-amber-400 transition-all duration-300"
              style={{ width: `${tablePct}%` }}
              title={`桌面待撿：${tableRedPoints} 分`}
            />
            <div
              className="bg-stone-600/80 transition-all duration-300"
              style={{ width: `${unknownPct}%` }}
              title={`暗牌庫存：${remainingUnknownRedPoints} 分`}
            />
          </div>

          <div className="mt-2 grid grid-cols-2 gap-1 text-[10px] text-amber-100/65 tabular-nums">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span>你已奪 {myScore} 分</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
              <span>對手 {opponentsTotalScore} 分</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
              <span>池中待撿 {tableRedPoints} 分</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-stone-500 shrink-0" />
              <span>暗牌庫存 {remainingUnknownRedPoints} 分</span>
            </div>
          </div>
        </div>

        {/* 局勢研判與共振即時標籤 */}
        <div className="mt-3 rounded-xl bg-emerald-950/45 border border-emerald-400/20 p-2.5 text-[11px] flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-100">{statusLabel}</span>
            {hasResonantOpportunity && (
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-gradient-to-r from-rose-600 to-amber-400 text-stone-950 animate-pulse">
                ✨合十共振
              </span>
            )}
          </div>
          <div className="text-emerald-200/80 text-[10px] leading-relaxed">
            {statusDesc}
          </div>
        </div>
      </section>

      {/* 大分牌透視雷達 */}
      <section className="pr-parlor-glass rounded-2xl p-3.5">
        <div className="flex items-center justify-between pb-2 border-b border-amber-400/15">
          <div className="flex items-center gap-1.5">
            <span className="text-base" role="img" aria-label="雷達">🎯</span>
            <span className="text-xs font-black tracking-wide text-amber-100">大分牌透視雷達</span>
          </div>
          <div className="flex items-center gap-1">
            {dangerCardsOnTable > 0 && (
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-rose-950 border border-rose-500/60 text-rose-200 animate-pulse tabular-nums">
                池有 {dangerCardsOnTable} 張天王
              </span>
            )}
            <span className="text-[10px] text-amber-100/50">公開牌</span>
          </div>
        </div>

        {/* 分類篩選標籤 */}
        <div className="mt-2 flex gap-1 text-[10px]">
          {(
            [
              ['all', '全部'],
              ['ace', '👑天王A'],
              ['red_five', '⚡過紅5'],
              ['nine', '🔑金鑰9'],
              ['face', '💎10/花'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRadarFilter(key)}
              className={`flex-1 py-1 rounded-lg font-bold transition-colors ${
                radarFilter === key
                  ? 'bg-amber-400/20 border border-amber-300/60 text-amber-200'
                  : 'bg-stone-950/50 border border-amber-200/10 text-stone-400 hover:text-amber-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* 關鍵大分網格 */}
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {filteredRadar.map((card) => {
            const loc = LOCATION_STYLES[card.location];
            const isClickable = card.location === 'on_table' && onTargetClick;
            return (
              <div
                key={card.id}
                onClick={() => {
                  if (card.location === 'on_table' && onTargetClick) {
                    onTargetClick({
                      id: card.id,
                      suit: card.suit,
                      rank: card.rank,
                    });
                  }
                }}
                className={`relative flex flex-col items-center justify-between p-1.5 rounded-lg border text-center transition-transform ${
                  loc.bg
                } ${loc.border} ${
                  isClickable ? 'cursor-pointer hover:scale-105 hover:border-amber-300 ring-1 ring-amber-400/50' : ''
                }`}
                title={`${card.label}（${card.points} 分）· 狀態：${loc.label} · 湊十需配 ${card.matchingRank}`}
              >
                <div className="flex items-center justify-between w-full text-[9px] font-bold text-stone-200 leading-none">
                  <span className={card.suit === 'hearts' || card.suit === 'diamonds' ? 'text-rose-400' : 'text-stone-300'}>
                    {card.label}
                  </span>
                  <span className="text-amber-300/95 font-black tabular-nums">{card.points}</span>
                </div>
                <div className={`mt-1 text-[9px] font-bold px-1 rounded ${loc.text}`}>
                  {loc.label}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-amber-100/55 px-0.5">
          <span>🟢 己收</span>
          <span>🟣 在手</span>
          <span className="text-amber-300 font-semibold">🟡 池中待吃</span>
          <span>🔴 敵收</span>
          <span>⚪ 未現</span>
        </div>
      </section>

      {/* 牌池最佳吃牌組合投影 */}
      <section className="pr-parlor-glass rounded-2xl p-3.5">
        <div className="flex items-center justify-between pb-2 border-b border-amber-400/15">
          <div className="flex items-center gap-1.5">
            <span className="text-base" role="img" aria-label="投影">🧮</span>
            <span className="text-xs font-black tracking-wide text-amber-100">吃牌試算投影</span>
          </div>
          <span className="text-[10px] text-amber-300/80 tabular-nums">
            {projections.filter((p) => p.canCapture).length} 組可吃
          </span>
        </div>

        <div className="mt-2.5 flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
          {projections.length === 0 && (
            <div className="text-center py-4 text-xs text-stone-400">手牌已空</div>
          )}
          {projections.map((p) => {
            const isSelected = selectedCard?.id === p.handCard.id;
            return (
              <button
                key={p.handCard.id}
                type="button"
                onClick={() => onSelectHandCard(p.handCard)}
                className={`w-full text-left rounded-xl p-2 border transition-all text-xs flex items-center justify-between ${
                  isSelected
                    ? 'border-amber-300 bg-rose-950/55 ring-1 ring-amber-300/60'
                    : 'border-amber-200/10 bg-stone-950/45 hover:bg-stone-900/70 hover:border-amber-300/35'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`font-black px-1.5 py-0.5 rounded text-[11px] ${
                      p.handCard.suit === 'hearts' || p.handCard.suit === 'diamonds'
                        ? 'bg-rose-950 text-rose-300 border border-rose-700/60'
                        : 'bg-stone-800 text-stone-200 border border-stone-600/50'
                    }`}
                  >
                    {p.handCard.suit === 'hearts'
                      ? '♥'
                      : p.handCard.suit === 'diamonds'
                        ? '♦'
                        : p.handCard.suit === 'spades'
                          ? '♠'
                          : '♣'}
                    {p.handCard.rank === 1
                      ? 'A'
                      : p.handCard.rank === 11
                        ? 'J'
                        : p.handCard.rank === 12
                          ? 'Q'
                          : p.handCard.rank === 13
                            ? 'K'
                            : p.handCard.rank}
                  </span>

                  <div className="truncate">
                    {p.canCapture ? (
                      <span className="font-semibold text-amber-100">
                        吃 {p.bestTarget ? `${p.bestTarget.suit === 'hearts' || p.bestTarget.suit === 'diamonds' ? '紅' : '黑'}${p.bestTarget.rank === 1 ? 'A' : p.bestTarget.rank}` : ''}
                        {p.targets.length > 1 ? ` 等 ${p.targets.length} 張` : ''}
                      </span>
                    ) : (
                      <span className="text-stone-400 text-[11px]">{p.discardSafetyLabel}</span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-1.5">
                  {p.isToolConversion && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-[9px] font-black text-amber-200">
                      以黑換紅
                    </span>
                  )}
                  {p.canCapture ? (
                    <span className="font-black text-amber-300 text-xs tabular-nums">
                      +{p.maxPoints}
                    </span>
                  ) : p.discardSafety === 'danger' ? (
                    <span className="text-[10px] text-rose-400 font-bold">高危</span>
                  ) : (
                    <span className="text-[10px] text-emerald-300/80 font-medium">安全</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
