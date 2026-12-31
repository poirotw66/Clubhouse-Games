import React, { useState } from 'react';
import type { TacticalRadar } from '../game/tactics';
import type { MatchState } from '../game/types';
import { TacticalRadarPanel } from './TacticalRadarPanel';
import { OpponentDossierPanel } from './OpponentDossierPanel';

interface Props {
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  radar: TacticalRadar;
  match: MatchState | null;
  seatLabel: (seat: number) => string;
}

export function TacticalMobileBar({
  drawerOpen,
  setDrawerOpen,
  radar,
  match,
  seatLabel,
}: Props): React.ReactElement {
  React.useEffect(() => {
    if (!drawerOpen) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const close = () => setDrawerOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    desktop.addEventListener('change', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', close);
    };
  }, [drawerOpen, setDrawerOpen]);
  const [activeTab, setActiveTab] = useState<'radar' | 'dossier'>('radar');

  const {
    spadesTwoStatus,
    unseenDeuceCount,
    humanTurns,
    isNextSeatCritical,
    criticalSeats,
  } = radar;

  return (
    <>
      {/* Compact Quick-Strip (Mobile / Tablet) */}
      <div
        className="bt-glass-panel w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl text-xs"
        role="region"
        aria-label="戰情速報條"
      >
        <div className="flex items-center gap-2 overflow-x-auto py-0.5 no-scrollbar">
          {/* Spades 2 indicator */}
          <div className="flex items-center gap-1 font-bold shrink-0">
            <span className="text-amber-300">♠2:</span>
            {spadesTwoStatus.status === 'inHand' && (
              <span className="text-emerald-300">我方</span>
            )}
            {spadesTwoStatus.status === 'played' && (
              <span className="text-emerald-100/50">已出</span>
            )}
            {spadesTwoStatus.status === 'unseen' && (
              <span className="text-rose-300 font-black animate-pulse">未現</span>
            )}
          </div>

          <span className="text-amber-200/30">·</span>

          {/* Unseen 2s */}
          <div className="shrink-0 text-emerald-100/80 tabular-nums">
            剩 2: <strong className="text-amber-200">{unseenDeuceCount}</strong> 張
          </div>

          <span className="text-amber-200/30">·</span>

          {/* Turns to empty */}
          <div className="shrink-0 text-emerald-100/80 tabular-nums">
            預估 <strong className="text-emerald-300">{humanTurns}</strong> 輪
          </div>

          {/* Taiwanese Red Alert Line Banner */}
          {isNextSeatCritical && (
            <>
              <span className="text-amber-200/30">·</span>
              <span className="shrink-0 font-black text-rose-200 bg-rose-500/25 px-1.5 py-0.5 rounded-full border border-rose-400/45 animate-pulse">
                🚨 下家頂大！
              </span>
            </>
          )}

          {!isNextSeatCritical && criticalSeats.length > 0 && (
            <>
              <span className="text-amber-200/30">·</span>
              <span className="shrink-0 font-bold text-amber-200 bg-amber-500/20 px-1.5 py-0.5 rounded-full border border-amber-400/40">
                ⚠️ 剩 1 張戒備
              </span>
            </>
          )}
        </div>

        {/* Modal Trigger */}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="shrink-0 min-h-[36px] px-3 py-1 rounded-xl border border-amber-300/40 bg-amber-400/14 hover:bg-amber-400/22 text-amber-100 font-bold text-[11px] touch-manipulation transition-colors"
        >
          戰情情報
        </button>
      </div>

      {/* Slide-over Drawer / Modal for Mobile */}
      {drawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="戰情儀表板抽屜"
          className="fixed inset-0 z-50 flex flex-col justify-end bg-[#020a08]/80 backdrop-blur-md sm:items-center sm:justify-center p-0 sm:p-4"
        >
          <div className="bt-glass-panel w-full max-w-lg max-h-[85vh] rounded-t-3xl sm:rounded-3xl p-4 flex flex-col gap-3 overflow-hidden">
            <header className="flex items-center justify-between border-b border-amber-300/20 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-amber-300 text-base">✦</span>
                <span className="font-black text-amber-100 text-sm tracking-wide">
                  VIP 牌廳雙翼戰情儀表板
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-9 h-9 rounded-full border border-amber-200/25 bg-emerald-950/80 hover:bg-emerald-900 text-amber-100 flex items-center justify-center font-bold text-sm touch-manipulation"
                aria-label="關閉戰情儀表板"
              >
                ✕
              </button>
            </header>

            {/* Tab switch for mobile */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('radar')}
                className={`flex-1 min-h-[44px] py-1.5 rounded-xl border text-xs font-bold transition-colors touch-manipulation ${
                  activeTab === 'radar'
                    ? 'border-amber-300/55 bg-amber-400/18 text-amber-100'
                    : 'border-amber-200/15 bg-emerald-950/55 text-emerald-100/65'
                }`}
              >
                ✦ 戰情情報雷達
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('dossier')}
                className={`flex-1 min-h-[44px] py-1.5 rounded-xl border text-xs font-bold transition-colors touch-manipulation ${
                  activeTab === 'dossier'
                    ? 'border-amber-300/55 bg-amber-400/18 text-amber-100'
                    : 'border-amber-200/15 bg-emerald-950/55 text-emerald-100/65'
                }`}
              >
                🗂️ 對手檔案與錦囊
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="overflow-y-auto flex-1 pr-1 flex flex-col gap-3">
              {activeTab === 'radar' ? (
                <TacticalRadarPanel radar={radar} seatLabel={seatLabel} />
              ) : (
                <OpponentDossierPanel
                  radar={radar}
                  match={match}
                  seatLabel={seatLabel}
                />
              )}
            </div>

            <footer className="pt-2 border-t border-amber-300/15 text-center">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="bt-brass-btn w-full min-h-[46px] py-2.5 rounded-xl font-black text-xs touch-manipulation"
              >
                返回牌桌
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
