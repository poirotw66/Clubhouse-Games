import React from 'react';
import { Settings, Heart, BookOpen } from 'lucide-react';
import { GameMode } from '../types';
import { qpDifficultyLabel } from '../constants';

interface TopBarProps {
  level: number;
  mode: GameMode;
  difficultyLabel?: string;
  /** Puzzle-pack / mix-challenge stage display name (Traditional Chinese). */
  packStageName?: string;
  coins: number;
  onSettings: () => void;
  onOpenLore?: () => void;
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
  if (mode === 'adventure') return level;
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
  onSettings,
  onOpenLore,
  challengeStatus,
}) => {
  return (
    <div className="w-full flex items-center justify-between gap-2 md:gap-3">
      {/* Left: Level/Difficulty Card - Unified Design */}
      <div className="flex-1 min-w-0 flex items-center">
        <div className="bg-white/10 backdrop-blur-xl rounded-2xl px-3 md:px-4 py-2 md:py-2.5 border border-white/20 shadow-lg flex flex-col items-start min-w-0 w-full">
          <div className="text-yellow-400/90 text-[10px] md:text-xs font-bold tracking-wider mb-0.5 drop-shadow-md">
            {modeEyebrow(mode)}
          </div>
          <h1 className="text-white text-base md:text-2xl font-black drop-shadow-md font-mono truncate max-w-full">
            {modeTitle(mode, level, difficultyLabel, packStageName)}
          </h1>
          {challengeStatus && (
            <div className="text-[10px] md:text-xs font-bold text-rose-300 mt-0.5 tabular-nums">
              {challengeStatus}
            </div>
          )}
        </div>
      </div>

      {/* Right: Settings + Coins - Unified Card Design */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {onOpenLore && (
          <button
            onClick={onOpenLore}
            className="touch-target w-10 h-10 md:w-11 md:h-11 rounded-xl bg-white/10 backdrop-blur-xl flex items-center justify-center text-purple-200 hover:text-white active:bg-white/20 transition-all border border-white/20 shadow-lg touch-active"
            aria-label="由來與圖鑑"
            title="由來與圖鑑"
          >
            <BookOpen size={18} className="md:w-5 md:h-5 text-purple-300" />
          </button>
        )}
        {onSettings && (
          <button
            onClick={onSettings}
            className="touch-target w-10 h-10 md:w-11 md:h-11 rounded-xl bg-white/10 backdrop-blur-xl flex items-center justify-center text-white/70 active:bg-white/20 transition-all border border-white/20 shadow-lg touch-active"
            aria-label="設定"
          >
            <Settings size={18} className="md:w-5 md:h-5" />
          </button>
        )}
        <div className="mls-coins flex items-center gap-2 bg-white/10 backdrop-blur-xl rounded-2xl px-3 md:px-4 py-2 border border-white/20 shadow-lg">
          <div className="w-6 h-6 md:w-7 md:h-7 bg-gradient-to-br from-yellow-300 to-yellow-600 rounded-lg flex items-center justify-center shadow-inner border border-yellow-200/50">
            <Heart className="w-3 h-3 md:w-4 md:h-4 text-white fill-white drop-shadow-sm" />
          </div>
          <span className="text-white font-bold text-sm md:text-lg tabular-nums tracking-wide">{coins}</span>
        </div>
      </div>
    </div>
  );
};
