import type { ReactNode } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { BookOpen, Play } from 'lucide-react';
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
    <div className="tetris-studio min-h-screen flex flex-col items-center justify-center px-4 py-14 sm:py-8 min-w-0">
      <BackToMenu />

      <div className="w-full max-w-4xl flex flex-col items-center gap-6">
        {/* Orbit cabinet title */}
        <header className="tetris-cabinet-frame w-full rounded-3xl px-6 py-5 sm:px-8 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[#f8f3ea]">
          <div className="flex items-center gap-4">
            <div
              className="tetris-mini-well rounded-2xl p-2.5 flex items-center gap-1.5 shrink-0"
              aria-hidden="true"
            >
              <PieceIcon type="T" cell={11} />
              <PieceIcon type="L" cell={11} />
            </div>
            <div className="text-center sm:text-left">
              <div className="text-[11px] tracking-[0.22em] uppercase text-[#dfc181] font-semibold">
                Clubhouse · Orbit Series
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-wide text-[#fbf7ef] mt-0.5">
                俄羅斯方塊
              </h1>
              <p className="text-xs sm:text-sm text-[#d9cbb8] mt-0.5">
                星軌機台 · 每日挑戰、全消解謎與 T-Spin 特訓
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenLore}
            aria-label="由來與決策心法"
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#c7a257]/60 bg-[#101d36]/80 hover:bg-[#263c60] text-[#f5e7cb] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors touch-manipulation cursor-pointer shrink-0"
          >
            <BookOpen className="w-4 h-4 text-[#dfc181]" />
            <span>由來與決策心法</span>
          </button>
        </header>

        {/* Mode Selection Tabletop Board */}
        <div className="tetris-pedestal w-full rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-3 text-sm">
            {orbitButton} 八關限步解謎，清空盤面收集星星。
          </div>
          {/* Standard Modes */}
          <section>
            <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7a6958] mb-2.5 px-0.5">
              標準模式
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
              {MODE_ORDER.map((id) => {
                const info = MODES[id];
                const isSelected = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onLaunchMode(id)}
                    className={`flex flex-col text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#4a3121] text-[#faf6ee] border-[#c7a257] shadow-md'
                        : 'bg-[#fbf8f2] text-[#2b221a] border-[#dfd4c2] hover:bg-[#f2eadc] hover:border-[#c7a257]/70'
                    }`}
                  >
                    <span className="text-sm font-bold mb-1">{info.label}</span>
                    <span
                      className={`text-xs leading-snug ${
                        isSelected ? 'text-[#e3d3bc]' : 'text-[#6a5b4c]'
                      }`}
                    >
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
              <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#356b4d] mb-2.5 px-0.5">
                每日挑戰
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DAILY_ORDER.map((id) => {
                  const info = MODES[id];
                  const isSelected = mode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onLaunchMode(id)}
                      className={`flex flex-col text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#356b4d] text-[#faf6ee] border-[#7ac499] shadow-md'
                          : 'bg-[#fbf8f2] text-[#2b221a] border-[#dfd4c2] hover:bg-[#edf5ef] hover:border-[#4b9b6d]/60'
                      }`}
                    >
                      <span className="text-sm font-bold mb-1">{info.label}</span>
                      <span
                        className={`text-xs leading-snug ${
                          isSelected ? 'text-[#d8eee0]' : 'text-[#6a5b4c]'
                        }`}
                      >
                        {info.blurb}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6d4575] mb-2.5 px-0.5">
                技巧特訓
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PRACTICE_ORDER.map((id) => {
                  const info = MODES[id];
                  const isSelected = mode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onLaunchMode(id)}
                      className={`flex flex-col text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#684370] text-[#faf6ee] border-[#c492cc] shadow-md'
                          : 'bg-[#fbf8f2] text-[#2b221a] border-[#dfd4c2] hover:bg-[#f5eef7] hover:border-[#8d5b97]/60'
                      }`}
                    >
                      <span className="text-sm font-bold mb-1">{info.label}</span>
                      <span
                        className={`text-xs leading-snug ${
                          isSelected ? 'text-[#eadbee]' : 'text-[#6a5b4c]'
                        }`}
                      >
                        {info.blurb}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Bottom Bar: Difficulty + Launch CTA */}
          <div className="pt-4 border-t border-[#e3d9c8] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 bg-[#efe7d8] border border-[#d8cbb6] px-3 py-1.5 rounded-full text-xs text-[#5b4b3c]">
              <span className="font-semibold">對戰難度：</span>
              {DIFFICULTY_ORDER.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onSelectDifficulty(d)}
                  className={`px-2.5 py-1 rounded-full font-semibold transition-colors cursor-pointer ${
                    difficulty === d
                      ? 'bg-[#4a3121] text-[#faf6ee]'
                      : 'text-[#6a5b4c] hover:text-[#2b221a]'
                  }`}
                >
                  {d === 'easy' ? '簡單' : d === 'normal' ? '普通' : '困難'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onLaunchMode(mode)}
              className="min-h-[46px] px-7 py-2.5 rounded-2xl bg-[#4a3121] hover:bg-[#5c3d29] text-[#faf6ee] border border-[#c7a257] font-bold text-sm inline-flex items-center gap-2 shadow-md transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 text-[#e5c989]" />
              <span>開始遊玩（{MODES[mode].label}）</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
