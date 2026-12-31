import React, { useState } from 'react';
import type { Card, MatchState } from '../game/types';
import type {
  GrandmasterWisdom,
  KeyCardInfo,
  MomentumMetrics,
  OpponentThreatProfile,
  ScoreLeverage,
  TableProjectionOption,
} from '../game/tactics';
import type { MilestoneId } from './MilestoneBadges';
import { TacticalLeftWing } from './TacticalLeftWing';
import { TacticalRightWing } from './TacticalRightWing';

interface Props {
  onDrawerChange: (open: boolean) => void;
  leverage: ScoreLeverage;
  radar: KeyCardInfo[];
  projections: TableProjectionOption[];
  threats: OpponentThreatProfile[];
  wisdom: GrandmasterWisdom;
  match: MatchState | null;
  selectedCard: Card | null;
  onSelectHandCard: (card: Card) => void;
  onTargetClick?: (card: Card) => void;
  momentum?: MomentumMetrics | null;
  earnedMilestones?: ReadonlySet<MilestoneId>;
}

export function TacticalMobileTicker({
  onDrawerChange,
  leverage,
  radar,
  projections,
  threats,
  wisdom,
  match,
  selectedCard,
  onSelectHandCard,
  onTargetClick,
  momentum,
  earnedMilestones,
}: Props): React.ReactElement {
  const [activeDrawer, setActiveDrawer] = useState<'left' | 'right' | null>(null);

  React.useEffect(() => {
    if (!activeDrawer) return;
    onDrawerChange(true);
    const desktop = window.matchMedia('(min-width: 1024px)');
    const close = () => setActiveDrawer(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    desktop.addEventListener('change', close);
    return () => {
      onDrawerChange(false);
      window.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', close);
    };
  }, [activeDrawer, onDrawerChange]);

  const tableCardsCount = radar.filter((r) => r.location === 'on_table').length;
  const dangerCardsCount = leverage.dangerCardsOnTable;

  return (
    <div className="w-full lg:hidden flex flex-col gap-2">
      {/* 行動端戰術速報條 */}
      <div className="pr-parlor-glass flex items-center justify-between gap-1.5 px-3 py-2 rounded-2xl text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`font-black px-2 py-0.5 rounded-full text-[10px] tabular-nums border ${
              leverage.margin >= 0
                ? 'bg-emerald-950/90 text-emerald-300 border-emerald-400/45'
                : 'bg-rose-950/90 text-amber-200 border-amber-400/40'
            }`}
          >
            {leverage.margin >= 0 ? `+${leverage.margin.toFixed(0)}分達標` : `差${Math.abs(leverage.margin).toFixed(0)}分`}
          </span>

          {dangerCardsCount > 0 ? (
            <span className="text-rose-300 font-black text-[11px] truncate flex items-center gap-1 animate-pulse tabular-nums">
              大牌 {dangerCardsCount} 張
            </span>
          ) : tableCardsCount > 0 ? (
            <span className="text-amber-300 font-bold text-[11px] truncate tabular-nums">
              高分牌 {tableCardsCount} 張
            </span>
          ) : (
            <span className="text-amber-100/70 text-[11px] truncate">
              {wisdom.title}
            </span>
          )}

          {momentum && (
            <span className="hidden sm:inline-block font-mono tabular-nums text-[10px] text-emerald-300/90 bg-emerald-950/70 border border-emerald-400/25 px-1.5 py-0.5 rounded-full">
              勝率 {momentum.winProbability}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveDrawer('left')}
            className="min-h-11 px-2.5 py-1 rounded-xl bg-emerald-950/70 border border-amber-400/35 hover:bg-emerald-900/70 text-[11px] font-bold text-amber-100 touch-manipulation transition-colors"
          >
            📊 牌情雷達
          </button>
          <button
            type="button"
            onClick={() => setActiveDrawer('right')}
            className="min-h-11 px-2.5 py-1 rounded-xl bg-rose-950/60 border border-amber-400/25 hover:bg-rose-900/60 text-[11px] font-bold text-amber-100 touch-manipulation transition-colors"
          >
            🕵️ 對手戰情
          </button>
        </div>
      </div>

      {/* 彈出式 Drawer 底部半屏面板 */}
      {activeDrawer && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/75 backdrop-blur-md pr-review-panel"
          onClick={() => setActiveDrawer(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="pr-parlor-glass-crimson w-full max-h-[85vh] overflow-y-auto border-t-2 border-amber-400/50 rounded-t-3xl p-4 flex flex-col gap-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-amber-400/20">
              <h3 className="font-black text-sm text-amber-100">
                {activeDrawer === 'left' ? '📊 勝勢天秤與牌情雷達' : '🕵️ 對手戰情與大師錦囊'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                className="w-8 h-8 rounded-full bg-stone-900/90 border border-amber-400/30 text-amber-100 font-bold text-sm flex items-center justify-center hover:bg-stone-800"
              >
                ✕
              </button>
            </div>

            {activeDrawer === 'left' ? (
              <TacticalLeftWing
                leverage={leverage}
                radar={radar}
                projections={projections}
                selectedCard={selectedCard}
                onSelectHandCard={(card) => {
                  onSelectHandCard(card);
                  setActiveDrawer(null);
                }}
                onTargetClick={(card) => {
                  if (onTargetClick) {
                    onTargetClick(card);
                    setActiveDrawer(null);
                  }
                }}
                isMobileDrawer={true}
                momentum={momentum}
              />
            ) : (
              <TacticalRightWing
                threats={threats}
                wisdom={wisdom}
                match={match}
                isMobileDrawer={true}
                earnedMilestones={earnedMilestones}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
