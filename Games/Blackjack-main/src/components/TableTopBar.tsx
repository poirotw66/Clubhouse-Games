import React from 'react';
import { Flame, Settings2, SlidersHorizontal, Trophy } from 'lucide-react';
import type { TableTier } from '../utils/tables';
import type { GameRulesConfig } from '../utils/storage';
import { blackjackPayoutLabel } from '../utils/rules';
import type { StandingRow } from '../utils/tournament';
import { publicAsset } from '../utils/assetUrl';

export interface TableTopBarProps {
  table: TableTier;
  balance: number;
  currentBet: number;
  sideBet: number;
  sideBetsAllowed: boolean;
  rules: GameRulesConfig;
  tableMode: 'career' | 'daily' | 'tournament';
  modeProgressLabel: string | null;
  streak: number;
  streakTitle: string;
  tinStandings: StandingRow[];
  drawerOpen: boolean;
  onOpenModes: () => void;
  onOpenRules: () => void;
  onToggleDrawer: () => void;
}

export const TableTopBar: React.FC<TableTopBarProps> = ({
  table,
  balance,
  currentBet,
  sideBet,
  sideBetsAllowed,
  rules,
  tableMode,
  modeProgressLabel,
  streak,
  streakTitle,
  tinStandings,
  drawerOpen,
  onOpenModes,
  onOpenRules,
  onToggleDrawer,
}) => {
  const subtitleText =
    tableMode === 'career'
      ? `${rules.dealerRule} · ${rules.deckCount}副 · BJ ${blackjackPayoutLabel(rules.bjPayout)}`
      : modeProgressLabel;

  return (
    <header className="w-full max-w-6xl z-20 shrink-0 sm:pt-12 lg:pt-0 lg:pl-[14.5rem]">
      <div className="bj-walnut-surface rounded-2xl px-2.5 py-2 sm:px-4 sm:py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2">
        {/* Primary row: VIP Player Portrait + Bankroll + Title */}
        <div className="flex items-center justify-between sm:justify-start gap-2.5 sm:gap-5 min-w-0 sm:flex-1">
          {/* VIP Player Portrait & Bankroll */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative w-8 h-8 sm:w-10 sm:h-10 rounded-full p-[2px] bg-gradient-to-br from-[#fde68a] via-[#c8a45c] to-[#6e4e1c] shadow-[0_0_14px_rgba(228,198,128,0.32)] shrink-0">
              <img
                src={publicAsset('avatars/player-vip.jpg')}
                alt="豪賭名士"
                className="w-full h-full rounded-full object-cover bg-[#0b1f17]"
              />
            </div>
            <div className="leading-tight shrink-0">
              <div className="text-[10.5px] sm:text-xs text-[#d6c7ae] font-bold tracking-wide whitespace-nowrap">
                餘額 · {table.name}
              </div>
              <div className="text-[15px] sm:text-lg font-black text-[#f8e7c4] tabular-nums whitespace-nowrap drop-shadow-[0_1px_8px_rgba(228,198,128,0.28)]">
                ${balance.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Club Title & Mode/Rule Subtitle */}
          <div className="text-right sm:text-left min-w-0">
            <div className="flex items-center justify-end sm:justify-start gap-1.5">
              <h1
                className="text-sm sm:text-base font-black tracking-[0.14em] text-[#faf6ee] whitespace-nowrap"
                style={{ fontFamily: "Georgia, 'Noto Serif TC', serif" }}
              >
                二十一點
              </h1>
              {streak >= 2 && (
                <span
                  className="inline-flex items-center gap-0.5 bg-[#c8a45c]/20 border border-[#c8a45c]/50 text-[#f3dfb4] px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0"
                  title={`${streak} 連勝 · ${streakTitle}`}
                >
                  <Flame className="w-3 h-3 text-[#e4c680]" />
                  <span>{streak}連勝</span>
                </span>
              )}
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#baa78b] tracking-wider whitespace-nowrap">
              {subtitleText}
            </div>
          </div>
        </div>

        {/* Secondary row on mobile / Right cluster on desktop */}
        <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-[#c8a45c]/18 min-w-0 sm:shrink-0">
          <div className="text-[10.5px] sm:text-[11px] text-[#cbbba2] font-semibold tabular-nums min-w-0 truncate sm:mr-2">
            下注 <span className="text-[#f3d58d] font-bold">${currentBet}</span>
            {sideBetsAllowed && sideBet > 0 && (
              <span className="text-[#a4d8bc]"> · 對子 ${sideBet}</span>
            )}
            <span
              className={`text-[#9e8c74] ${
                sideBetsAllowed && sideBet > 0 ? 'hidden sm:inline' : 'max-[359px]:hidden'
              }`}
            >
              {' '}
              · 下限 ${table.minBet}
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenModes}
              aria-label="模式"
              title="模式（每日牌靴／錫標賽）"
              className="min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 rounded-full bg-[#312015] hover:bg-[#412b1d] border border-[#c8a45c]/32 text-[#f4ead8] text-[11px] sm:text-xs font-bold tracking-wider flex items-center gap-1 sm:gap-1.5 transition-colors touch-manipulation"
            >
              <Trophy className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#e4c680] shrink-0" />
              <span>模式</span>
            </button>

            <button
              type="button"
              onClick={onOpenRules}
              aria-label="規則"
              title="規則與設定"
              className="min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 rounded-full bg-[#312015] hover:bg-[#412b1d] border border-[#c8a45c]/32 text-[#f4ead8] text-[11px] sm:text-xs font-bold tracking-wider flex items-center gap-1 sm:gap-1.5 transition-colors touch-manipulation"
            >
              <Settings2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#d6c7ae] shrink-0" />
              <span>規則</span>
            </button>

            <button
              type="button"
              onClick={onToggleDrawer}
              aria-label="牌桌數據"
              aria-expanded={drawerOpen}
              title="牌桌數據、策略提示與手冊"
              className={`min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 rounded-full border text-[11px] sm:text-xs font-bold tracking-wider flex items-center gap-1 sm:gap-1.5 transition-colors touch-manipulation ${
                drawerOpen
                  ? 'bg-[#c8a45c]/25 border-[#e4c680]/70 text-[#faf0da]'
                  : 'bg-[#312015] hover:bg-[#412b1d] border-[#c8a45c]/32 text-[#f4ead8]'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#e4c680] shrink-0" />
              <span className="sm:hidden">數據</span>
              <span className="hidden sm:inline">牌桌數據</span>
            </button>
          </div>
        </div>
      </div>

      {tableMode === 'tournament' && tinStandings.length > 0 && (
        <div
          className="mt-1.5 flex gap-1.5 overflow-x-auto pb-0.5"
          aria-label="錫標賽排名"
        >
          {tinStandings.map(row => (
            <div
              key={row.id}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                row.isPlayer
                  ? 'border-[#e4c680]/60 bg-[#3a2617]/90 text-[#f8e7c4]'
                  : 'border-[#c8a45c]/20 bg-[#1f140d]/80 text-[#c7b79e]'
              }`}
            >
              #{row.rank} {row.name} ${row.balance}
              {row.eliminated ? ' · 淘汰' : ''}
            </div>
          ))}
        </div>
      )}
    </header>
  );
};
