import type { ReactNode } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { BookOpen, Play, Sparkles, Swords, Target, Trophy } from 'lucide-react';
import type { Difficulty, Mode } from '../utils/tetrisLogic';
import { MODES } from '../utils/tetrisLogic';
import { PieceIcon } from './PieceIcon';

const MODE_ORDER: Mode[] = ['marathon', 'sprint', 'ultra', 'versus'];
const DAILY_ORDER: Mode[] = ['dailySprint', 'dailyUltra'];
const PRACTICE_ORDER: Mode[] = ['cheese', 'tspin'];
const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];

interface TabletopMenuProps {
  orbitButton: ReactNode;
  mode: Mode;
  difficulty: Difficulty;
  onSelectDifficulty: (d: Difficulty) => void;
  onLaunchMode: (nextMode: Mode) => void;
  onOpenLore: () => void;
}

export function TabletopMenu({
  orbitButton,
  mode,
  difficulty,
  onSelectDifficulty,
  onLaunchMode,
  onOpenLore,
}: TabletopMenuProps) {
  return (
    <div className="tetris-studio cosmic-menu-stage min-h-screen flex flex-col items-center justify-center px-4 py-14 sm:py-10 min-w-0 text-[#eef6ff]">
      <BackToMenu />

      <div className="w-full max-w-4xl flex flex-col items-center gap-5 relative z-10">
        {/* Floating Cosmic Glass Hero Header */}
        <header className="cosmic-glass-hero w-full rounded-3xl px-6 py-5 sm:px-8 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="tetris-mini-well cosmic-emblem-well rounded-2xl p-3 flex items-center gap-2 shrink-0"
              aria-hidden="true"
            >
              <PieceIcon type="T" cell={12} />
              <PieceIcon type="I" cell={10} />
            </div>
            <div className="text-center sm:text-left">
              <div className="inline-flex items-center gap-1.5 text-[10px] tracking-[0.26em] uppercase text-[#7ef4ff] font-semibold">
                <Sparkles className="w-3 h-3 text-[#ffd479]" />
                <span>CLUBHOUSE · COSMIC ORBIT EDITION</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-[#f8fdff] via-[#b4f3ff] to-[#ffd989] bg-clip-text text-transparent mt-0.5">
                俄羅斯方塊
              </h1>
              <p className="text-xs sm:text-sm text-[#a9c2e6] mt-1">
                星際晶體共振 · SRS 旋轉系統、每日種子挑戰、全消解謎與 T-Spin 特訓
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenLore}
            aria-label="由來與決策心法"
            className="cosmic-pill-btn min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 touch-manipulation cursor-pointer shrink-0"
          >
            <BookOpen className="w-4 h-4 text-[#ffd479]" />
            <span>由來與決策心法</span>
          </button>
        </header>

        {/* Floating Smoked-Glass Mode Selection Matrix */}
        <div className="cosmic-glass-panel w-full rounded-3xl p-5 sm:p-6 space-y-5">
          {/* Orbit 8-Stage Puzzle Strip */}
          <div className="cosmic-orbit-banner rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs sm:text-sm text-[#d6e9ff]">
              {orbitButton}
              <span className="text-[#b8d2f4]">八關限步星軌解謎，清空盤面點亮星辰。</span>
            </div>
            <span className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#8ceeff]/80 hidden sm:inline">
              6×6 PERFECT CLEAR
            </span>
          </div>

          {/* Standard Modes */}
          <section>
            <div className="flex items-center gap-2 mb-2.5 px-0.5">
              <Trophy className="w-3.5 h-3.5 text-[#5ceeff]" />
              <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8ceeff]">
                標準模式
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
              {MODE_ORDER.map((id) => {
                const info = MODES[id];
                const isSelected = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onLaunchMode(id)}
                    className={`cosmic-mode-card group flex flex-col text-left p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? 'cosmic-mode-card--cyan-active'
                        : 'cosmic-mode-card--idle hover:border-[#5ceeff]/55'
                    }`}
                  >
                    <span className="text-sm font-bold text-[#f4f9ff] mb-1 flex items-center justify-between">
                      <span>{info.label}</span>
                      {isSelected && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#5ceeff] shadow-[0_0_8px_#5ceeff]" />
                      )}
                    </span>
                    <span className="text-xs leading-snug text-[#9eb8dc] group-hover:text-[#c4dcfa]">
                      {info.blurb}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Daily + Practice Paired Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section>
              <div className="flex items-center gap-2 mb-2.5 px-0.5">
                <Sparkles className="w-3.5 h-3.5 text-[#4ef2be]" />
                <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#5ef7c6]">
                  每日挑戰
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DAILY_ORDER.map((id) => {
                  const info = MODES[id];
                  const isSelected = mode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onLaunchMode(id)}
                      className={`cosmic-mode-card group flex flex-col text-left p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? 'cosmic-mode-card--emerald-active'
                          : 'cosmic-mode-card--idle hover:border-[#4ef2be]/55'
                      }`}
                    >
                      <span className="text-sm font-bold text-[#f4f9ff] mb-1 flex items-center justify-between">
                        <span>{info.label}</span>
                        {isSelected && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#4ef2be] shadow-[0_0_8px_#4ef2be]" />
                        )}
                      </span>
                      <span className="text-xs leading-snug text-[#9eb8dc] group-hover:text-[#c4dcfa]">
                        {info.blurb}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <div className="flex items-center gap-2 mb-2.5 px-0.5">
                <Target className="w-3.5 h-3.5 text-[#cb92ff]" />
                <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#d3a4ff]">
                  技巧特訓
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PRACTICE_ORDER.map((id) => {
                  const info = MODES[id];
                  const isSelected = mode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onLaunchMode(id)}
                      className={`cosmic-mode-card group flex flex-col text-left p-3.5 rounded-2xl border transition-all duration-200 cursor-pointer ${
                        isSelected
                          ? 'cosmic-mode-card--violet-active'
                          : 'cosmic-mode-card--idle hover:border-[#cb92ff]/55'
                      }`}
                    >
                      <span className="text-sm font-bold text-[#f4f9ff] mb-1 flex items-center justify-between">
                        <span>{info.label}</span>
                        {isSelected && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#cb92ff] shadow-[0_0_8px_#cb92ff]" />
                        )}
                      </span>
                      <span className="text-xs leading-snug text-[#9eb8dc] group-hover:text-[#c4dcfa]">
                        {info.blurb}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Bottom Bar: Difficulty + Launch CTA */}
          <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 bg-[#080f24]/75 border border-[#7ac6ff]/20 px-3 py-1.5 rounded-full text-xs text-[#a9c2e6]">
              <Swords className="w-3.5 h-3.5 text-[#ffd479]" />
              <span className="font-semibold">對戰難度：</span>
              {DIFFICULTY_ORDER.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onSelectDifficulty(d)}
                  className={`px-3 py-1 rounded-full font-semibold transition-all cursor-pointer ${
                    difficulty === d
                      ? 'bg-gradient-to-r from-[#21c8e8] to-[#7c5cff] text-[#050816] shadow-[0_0_12px_rgba(56,242,255,0.45)]'
                      : 'text-[#a9c2e6] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {d === 'easy' ? '簡單' : d === 'normal' ? '普通' : '困難'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onLaunchMode(mode)}
              className="cosmic-cta-btn min-h-[46px] px-7 py-2.5 rounded-2xl font-bold text-sm inline-flex items-center gap-2 transition-all cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>開始遊玩（{MODES[mode].label}）</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
