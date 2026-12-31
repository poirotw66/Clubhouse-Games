import React from 'react';
import { Settings, Heart, BookOpen, Palette, Flame } from 'lucide-react';
import { GameMode } from '../types';
import { qpDifficultyLabel } from '../constants';

interface TopBarProps {
  level: number;
  mode: GameMode;
  difficultyLabel?: string;
  /** Puzzle-pack / mix-challenge stage display name (Traditional Chinese). */
  packStageName?: string;
  coins: number;
  /** Live pour count for the top HUD readout. */
  moves?: number;
  /** Live productive chain/completion combo streak. */
  combo?: number;
  onSettings: () => void;
  onOpenLore?: () => void;
  onOpenThemes?: () => void;
  /** Optional QP challenge countdown / move budget line. */
  challengeStatus?: string;
}

function modeEyebrow(mode: GameMode): string {
  if (mode === 'adventure') return '關卡';
  if (mode === 'puzzle_pack') return '關卡包';
  if (mode === 'mix_challenge') return '混合挑戰';
  if (mode === 'mechanism_pack') return '機制挑戰';
  if (mode === 'daily') return '每日一題';
  return '難度';
}

function modeTitle(
  mode: GameMode,
  level: number,
  difficultyLabel: string | undefined,
  packStageName: string | undefined,
): string | number {
  if (mode === 'adventure') return `第 ${level} 關`;
  if (mode === 'puzzle_pack' || mode === 'mix_challenge' || mode === 'mechanism_pack') {
    return packStageName ?? `第 ${level} 關`;
  }
  if (mode === 'daily') return packStageName ?? difficultyLabel ?? '今日';
  return qpDifficultyLabel(difficultyLabel);
}

export const TopBar: React.FC<TopBarProps> = ({
  level,
  mode,
  difficultyLabel,
  packStageName,
  coins,
  moves,
  combo = 0,
  onSettings,
  onOpenLore,
  onOpenThemes,
  challengeStatus,
}) => {
  return (
    <div className="w-full flex items-center justify-between gap-2 md:gap-3">
      {/* Left/Center: Level, Moves & Combo Obsidian-Gold Glass Card */}
      <div className="flex-1 min-w-0 flex items-center">
        <div className="mls-glass-card rounded-2xl px-3 md:px-4 py-1.5 md:py-2 flex items-center justify-between gap-2 min-w-0 w-full">
          <div className="flex flex-col items-start min-w-0">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-amber-300/95 text-[10px] md:text-xs font-black tracking-[0.14em] uppercase drop-shadow">
                {modeEyebrow(mode)}
              </span>
              {challengeStatus && (
                <span className="px-1.5 py-0.2 rounded-md bg-rose-500/20 border border-rose-400/40 text-[10px] font-bold text-rose-200 tabular-nums">
                  {challengeStatus}
                </span>
              )}
            </div>
            <h1 className="text-white text-sm md:text-xl font-black drop-shadow-md truncate max-w-full tracking-tight">
              {modeTitle(mode, level, difficultyLabel, packStageName)}
            </h1>
          </div>

          {/* Moves & Live Combo Readouts */}
          {(moves != null || combo >= 2) && (
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {moves != null && (
                <div
                  className="px-2 py-1 rounded-xl bg-black/40 border border-cyan-400/25 flex flex-col items-center leading-none"
                  title="本關倒次"
                >
                  <span className="text-[8px] md:text-[9px] text-cyan-200/70 font-bold tracking-wider">
                    步數
                  </span>
                  <span className="text-xs md:text-sm font-black text-white font-mono tabular-nums mt-0.5">
                    {moves}
                  </span>
                </div>
              )}
              {combo >= 2 && (
                <div
                  className="px-2 py-1 rounded-xl bg-gradient-to-br from-amber-500/30 to-purple-600/30 border border-amber-300/55 shadow-[0_0_14px_rgba(245,196,81,0.3)] flex items-center gap-1 leading-none"
                  title="連續精煉連擊"
                >
                  <Flame size={12} className="text-amber-300 flex-shrink-0" />
                  <span className="text-xs font-black text-amber-100 font-mono tabular-nums">
                    ×{combo}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Theme Switcher + Lore + Settings + Coins */}
      <div className="flex items-center gap-1.5 md:gap-2 flex-shrink-0">
        {onOpenThemes && (
          <button
            type="button"
            onClick={onOpenThemes}
            className="touch-target w-10 h-10 md:w-11 md:h-11 rounded-xl mls-glass-card flex items-center justify-center text-cyan-200 hover:text-amber-200 hover:border-amber-300/50 active:scale-95 transition-all touch-active"
            aria-label="切換工坊場景"
            title="切換工坊場景"
          >
            <Palette size={18} className="md:w-5 md:h-5" />
          </button>
        )}
        {onOpenLore && (
          <button
            type="button"
            onClick={onOpenLore}
            className="touch-target w-10 h-10 md:w-11 md:h-11 rounded-xl mls-glass-card flex items-center justify-center text-purple-200 hover:text-white hover:border-purple-300/50 active:scale-95 transition-all touch-active"
            aria-label="由來與圖鑑"
            title="由來與圖鑑"
          >
            <BookOpen size={18} className="md:w-5 md:h-5 text-purple-300" />
          </button>
        )}
        {onSettings && (
          <button
            type="button"
            onClick={onSettings}
            className="touch-target w-10 h-10 md:w-11 md:h-11 rounded-xl mls-glass-card flex items-center justify-center text-slate-200/85 hover:text-white hover:border-amber-300/45 active:scale-95 transition-all touch-active"
            aria-label="設定"
            title="設定"
          >
            <Settings size={18} className="md:w-5 md:h-5" />
          </button>
        )}
        <div className="mls-coins mls-glass-pill flex items-center gap-1.5 md:gap-2 rounded-2xl px-2.5 md:px-3.5 py-1.5 md:py-2">
          <div className="w-6 h-6 md:w-7 md:h-7 bg-gradient-to-br from-amber-200 via-yellow-400 to-amber-600 rounded-lg flex items-center justify-center shadow-[0_0_10px_rgba(245,196,81,0.45)] border border-amber-100/70">
            <Heart className="w-3 h-3 md:w-3.5 md:h-3.5 text-slate-950 fill-slate-950" />
          </div>
          <span className="text-amber-100 font-black text-sm md:text-lg tabular-nums tracking-wide">
            {coins}
          </span>
        </div>
      </div>
    </div>
  );
};
