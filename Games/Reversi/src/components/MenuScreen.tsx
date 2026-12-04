import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { BookOpen, Brain, Puzzle, ScrollText, Swords, Users } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { RulesModal } from './RulesModal';
import {
  SERIES_OPTIONS,
  seriesLabel,
  type SeriesLength,
} from '../utils/match';
import {
  OPPONENTS,
  type OpponentDef,
} from '../utils/opponents';
import { describePuzzleObjective, puzzleCount, type PuzzleDef } from '../utils/puzzles';
import { STRATEGY_PRIMER } from '../utils/teach';
import {
  DIFFICULTY_BLURBS,
  DIFFICULTY_LABELS,
  type Difficulty,
  type Piece,
} from '../utils/reversiLogic';
import type { LadderProgress } from '../utils/ladder';
import {
  formatStars,
  isOpponentUnlocked,
  isPuzzleUnlocked,
  puzzleStarTotal,
} from '../utils/ladder';

const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];

export type MenuView = 'home' | 'bot' | 'ladder' | 'puzzles' | 'strategy';

export interface MenuScreenProps {
  view: MenuView;
  setView: (v: MenuView) => void;
  showRules: boolean;
  setShowRules: (v: boolean) => void;
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  seriesLength: SeriesLength;
  setSeriesLength: (n: SeriesLength) => void;
  ladder: LadderProgress;
  puzzles: PuzzleDef[];
  winStreak: number;
  bestStreak: number;
  bestMargin: number;
  onTwoPlayer: () => void;
  onStartBot: (side: Piece) => void;
  onStartLadder: (index: number, side: Piece) => void;
  onStartPuzzle: (index: number) => void;
}

export function MenuScreen({
  view,
  setView,
  showRules,
  setShowRules,
  difficulty,
  setDifficulty,
  seriesLength,
  setSeriesLength,
  ladder,
  puzzles,
  winStreak,
  bestStreak,
  bestMargin,
  onTwoPlayer,
  onStartBot,
  onStartLadder,
  onStartPuzzle,
}: MenuScreenProps): ReactElement {
  const solvedCount = Object.keys(ladder.puzzlesSolved).length;
  const starTotal = puzzleStarTotal(ladder);
  const starMax = puzzleCount() * 3;

  return (
    <div className="rv-tabletop-stage min-h-screen text-[#f4ead8] flex flex-col items-center justify-center p-4 sm:p-6 min-w-0">
      <BackToMenu />

      <div className="rv-walnut-panel w-full max-w-[420px] rounded-[26px] px-6 py-7 sm:px-8 sm:py-8 flex flex-col items-center text-center relative">
        {/* Decorative inlaid 2x2 Reversi tabletop crest */}
        <div
          className="rv-walnut-frame w-16 h-16 rounded-2xl p-1.5 mb-4 flex items-center justify-center"
          aria-hidden="true"
        >
          <div className="rv-felt-surface w-full h-full rounded-[9px] grid grid-cols-2 grid-rows-2 p-1 gap-1">
            <span className="rv-mini-disc-white rounded-full w-full h-full" />
            <span className="rv-mini-disc-black rounded-full w-full h-full" />
            <span className="rv-mini-disc-black rounded-full w-full h-full" />
            <span className="rv-mini-disc-white rounded-full w-full h-full" />
          </div>
        </div>

        <p className="rv-mono text-[10px] tracking-[0.26em] uppercase text-[#c7a56e] mb-1">
          TOURNAMENT TABLETOP · 8×8
        </p>
        <h1 className="rv-serif text-3xl font-bold tracking-wide text-[#faf2e3] mb-1.5">
          黑白棋
        </h1>
        <p className="text-[#b8a184] text-xs mb-6 rv-mono">
          連勝 {winStreak} · 最佳 {bestStreak} · 勝差 {bestMargin} · 謎題 {solvedCount}/{puzzleCount()} · ★ {starTotal}/{starMax}
        </p>

        {view === 'home' && (
          <div className="flex flex-col gap-2.5 w-full">
            <button
              type="button"
              onClick={onTwoPlayer}
              className="rv-baize-cta flex items-center justify-center gap-2.5 w-full min-h-[50px] py-3.5 rounded-xl font-semibold text-[15px] transition-all touch-manipulation cursor-pointer"
            >
              <Users className="w-5 h-5 text-[#e6c88e]" />
              雙人對戰
            </button>

            <button
              type="button"
              onClick={() => setView('bot')}
              className="rv-walnut-pill flex items-center justify-center gap-2.5 w-full min-h-[50px] py-3.5 rounded-xl font-semibold text-[15px] transition-all touch-manipulation cursor-pointer"
            >
              <Swords className="w-5 h-5 text-[#d5b27a]" />
              對戰電腦
            </button>

            <div className="grid grid-cols-2 gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={() => setView('ladder')}
                className="rv-walnut-pill flex items-center justify-center gap-2 min-h-[48px] py-3 rounded-xl text-sm font-semibold transition-all touch-manipulation cursor-pointer"
              >
                <Brain className="w-4 h-4 text-[#d5b27a]" />
                對手名冊
              </button>
              <button
                type="button"
                onClick={() => setView('puzzles')}
                className="rv-walnut-pill flex items-center justify-center gap-2 min-h-[48px] py-3 rounded-xl text-sm font-semibold transition-all touch-manipulation cursor-pointer"
              >
                <Puzzle className="w-4 h-4 text-[#d5b27a]" />
                殘局謎題
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-[#d5b27a]/15 mt-1">
              <button
                type="button"
                onClick={() => setView('strategy')}
                className="flex items-center justify-center gap-1.5 min-h-[44px] py-2.5 rounded-xl border border-[#d5b27a]/18 bg-[#1d130d]/70 hover:bg-[#2b1d14] text-[#d4bfa0] hover:text-[#faf0df] text-xs font-medium transition-colors touch-manipulation cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#c4a16a]" />
                戰略要點
              </button>
              <button
                type="button"
                onClick={() => setShowRules(true)}
                className="flex items-center justify-center gap-1.5 min-h-[44px] py-2.5 rounded-xl border border-[#d5b27a]/24 bg-[#1a2c21]/75 hover:bg-[#1e3a2a] text-[#e7d6b8] text-xs font-medium transition-colors touch-manipulation cursor-pointer"
                aria-label="由來與規則圖鑑"
              >
                <ScrollText className="w-4 h-4 text-[#d5b27a]" />
                <span>由來與規則圖鑑</span>
              </button>
            </div>
          </div>
        )}

        {view === 'bot' && (
          <BotSetup
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            seriesLength={seriesLength}
            setSeriesLength={setSeriesLength}
            onBack={() => setView('home')}
            onStart={onStartBot}
          />
        )}

        {view === 'ladder' && (
          <LadderSetup
            ladder={ladder}
            seriesLength={seriesLength}
            setSeriesLength={setSeriesLength}
            onBack={() => setView('home')}
            onStart={onStartLadder}
          />
        )}

        {view === 'puzzles' && (
          <PuzzleSetup
            puzzles={puzzles}
            ladder={ladder}
            onBack={() => setView('home')}
            onStart={onStartPuzzle}
          />
        )}

        {view === 'strategy' && (
          <div className="w-full text-left space-y-3">
            <h2 className="rv-serif text-lg font-bold text-[#f7ecd8]">戰略要點</h2>
            <ul className="space-y-3 text-sm text-[#e4d5bc] max-h-[52vh] overflow-y-auto pr-1">
              {STRATEGY_PRIMER.map((tip) => (
                <li
                  key={tip.id}
                  className="rounded-xl border border-[#d5b27a]/16 bg-[#1a110b]/70 p-3"
                >
                  <p className="font-semibold text-[#e6c486]">{tip.title}</p>
                  <p className="text-xs text-[#cbb697] mt-1 leading-relaxed">{tip.detail}</p>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setView('home')}
              className="rv-baize-cta mt-2 w-full min-h-[44px] py-2.5 rounded-xl font-semibold text-sm transition-colors cursor-pointer"
            >
              返回
            </button>
          </div>
        )}
      </div>

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  );
}

function BotSetup({
  difficulty,
  setDifficulty,
  seriesLength,
  setSeriesLength,
  onBack,
  onStart,
}: {
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  seriesLength: SeriesLength;
  setSeriesLength: (n: SeriesLength) => void;
  onBack: () => void;
  onStart: (side: Piece) => void;
}): ReactElement {
  return (
    <div className="w-full flex flex-col gap-3.5 text-left">
      <button
        type="button"
        onClick={onBack}
        className="text-xs text-[#c7b08e] hover:text-[#faf0df] self-start transition-colors cursor-pointer"
      >
        ← 返回主選單
      </button>

      <div className="space-y-2">
        <p className="text-[#d6c2a5] text-xs font-medium">電腦強度</p>
        <div className="flex gap-2" role="group" aria-label="電腦難度">
          {DIFFICULTIES.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setDifficulty(id)}
              aria-pressed={difficulty === id}
              title={DIFFICULTY_BLURBS[id]}
              className={`flex-1 px-2 py-2.5 min-h-[44px] rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                difficulty === id
                  ? 'bg-[#164a30] border-[#d5b27a]/80 text-[#fdf6e9] shadow-sm'
                  : 'bg-[#1d130d]/85 border-[#d5b27a]/18 text-[#bfa98a] hover:border-[#d5b27a]/40'
              }`}
            >
              {DIFFICULTY_LABELS[id]}
            </button>
          ))}
        </div>
        <p className="text-[#a58e71] text-xs">{DIFFICULTY_BLURBS[difficulty]}</p>
      </div>

      <details
        className="rv-more-modes rounded-xl border border-[#d5b27a]/20 bg-[#1a110b]/75 px-3.5 py-1.5"
        open={seriesLength > 1}
      >
        <summary className="min-h-[44px] cursor-pointer list-none touch-manipulation flex items-center justify-between gap-2 text-sm text-[#e8d7bc] font-medium">
          <span>更多賽制</span>
          <span className="text-xs font-normal text-[#b59d7d]">
            {seriesLength === 1 ? '目前：單局' : `目前：${seriesLabel(seriesLength)}`}
          </span>
        </summary>
        <div className="mt-2 pb-2 flex gap-2" role="group" aria-label="系列賽長度">
          {SERIES_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSeriesLength(n)}
              aria-pressed={seriesLength === n}
              className={`flex-1 px-2 py-2 min-h-[44px] rounded-xl border text-xs font-semibold touch-manipulation transition-colors cursor-pointer ${
                seriesLength === n
                  ? 'bg-[#4f321d] border-[#d5b27a] text-[#fdf4e4]'
                  : 'bg-[#22160f] border-[#d5b27a]/20 text-[#bfa98a] hover:border-[#d5b27a]/45'
              }`}
            >
              {seriesLabel(n)}
            </button>
          ))}
        </div>
      </details>

      <div className="space-y-2 pt-0.5">
        <p className="text-[#d6c2a5] text-xs font-medium">選擇執子開局</p>
        <div className="flex gap-3">
          <SideButton side="black" label="執黑" sub="先手" onClick={() => onStart('black')} />
          <SideButton side="white" label="執白" sub="後手" onClick={() => onStart('white')} />
        </div>
      </div>
    </div>
  );
}

function LadderSetup({
  ladder,
  seriesLength,
  setSeriesLength,
  onBack,
  onStart,
}: {
  ladder: LadderProgress;
  seriesLength: SeriesLength;
  setSeriesLength: (n: SeriesLength) => void;
  onBack: () => void;
  onStart: (index: number, side: Piece) => void;
}): ReactElement {
  const [ladderSide, setLadderSide] = useState<Piece>('black');

  return (
    <div className="w-full flex flex-col gap-3 text-left">
      <button
        type="button"
        onClick={onBack}
        className="text-xs text-[#c7b08e] hover:text-[#faf0df] self-start transition-colors cursor-pointer"
      >
        ← 返回主選單
      </button>
      <p className="text-xs text-[#ccb799]">勝出後解鎖下一位名家對手，每位風格迥異。</p>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-[#d6c2a5] font-medium">挑戰執子</span>
        <div className="flex gap-1.5 rounded-xl bg-[#18100b] p-1 border border-[#d5b27a]/20">
          <button
            type="button"
            onClick={() => setLadderSide('black')}
            aria-pressed={ladderSide === 'black'}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold touch-manipulation transition cursor-pointer ${
              ladderSide === 'black'
                ? 'bg-[#362417] text-[#faf1e1] border border-[#d5b27a]/55 shadow-sm'
                : 'text-[#a58e71] hover:text-[#e6d6bc]'
            }`}
          >
            ● 執黑（先手）
          </button>
          <button
            type="button"
            onClick={() => setLadderSide('white')}
            aria-pressed={ladderSide === 'white'}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold touch-manipulation transition cursor-pointer ${
              ladderSide === 'white'
                ? 'bg-[#f4ebd9] text-[#1f150e] shadow-sm'
                : 'text-[#a58e71] hover:text-[#e6d6bc]'
            }`}
          >
            ○ 執白（後手）
          </button>
        </div>
      </div>

      <details
        className="rv-more-modes rounded-xl border border-[#d5b27a]/20 bg-[#1a110b]/75 px-3 py-1.5"
        open={seriesLength > 1}
      >
        <summary className="min-h-[44px] cursor-pointer list-none touch-manipulation flex items-center justify-between gap-2 text-xs text-[#e8d7bc] font-medium">
          <span>更多賽制</span>
          <span className="font-normal text-[#b59d7d]">
            {seriesLength === 1 ? '目前：單局' : `目前：${seriesLabel(seriesLength)}`}
          </span>
        </summary>
        <div className="mt-2 pb-1.5 flex gap-2" role="group" aria-label="系列賽長度">
          {SERIES_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSeriesLength(n)}
              aria-pressed={seriesLength === n}
              className={`flex-1 px-2 py-1.5 min-h-[44px] rounded-lg border text-xs touch-manipulation cursor-pointer ${
                seriesLength === n
                  ? 'bg-[#4f321d] border-[#d5b27a] text-[#fdf4e4]'
                  : 'bg-[#22160f] border-[#d5b27a]/20 text-[#bfa98a]'
              }`}
            >
              {seriesLabel(n)}
            </button>
          ))}
        </div>
      </details>

      <ul className="flex flex-col gap-2 max-h-[48vh] overflow-y-auto pr-0.5">
        {OPPONENTS.map((op, index) => (
          <OpponentCard
            key={op.id}
            op={op}
            index={index}
            unlocked={isOpponentUnlocked(index, ladder.clearedCount)}
            cleared={Boolean(ladder.cleared[op.id])}
            ladderSide={ladderSide}
            onChallenge={(side) => onStart(index, side)}
          />
        ))}
      </ul>
    </div>
  );
}

function OpponentCard({
  op,
  index,
  unlocked,
  cleared,
  ladderSide,
  onChallenge,
}: {
  op: OpponentDef;
  index: number;
  unlocked: boolean;
  cleared: boolean;
  ladderSide: Piece;
  onChallenge: (side: Piece) => void;
}): ReactElement {
  return (
    <li
      className={`rounded-xl border p-3 transition-colors ${
        unlocked
          ? 'bg-[#20150e]/90 border-[#d5b27a]/28'
          : 'bg-[#150e09]/70 border-[#d5b27a]/10 opacity-60'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm text-[#f7ecd8] flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: unlocked ? op.accent : '#6b5a49' }}
              aria-hidden="true"
            />
            <span>
              {index + 1}. {op.name}
              {cleared ? ' ✓' : ''}
            </span>
          </p>
          <p className="text-[11px] text-[#c9ab7a] mt-0.5">{op.tagline}</p>
          <p className="text-xs text-[#bfa98c] mt-1 leading-snug">{op.blurb}</p>
        </div>
        <div className="shrink-0 flex flex-col gap-1.5 items-end">
          <button
            type="button"
            disabled={!unlocked}
            onClick={() => onChallenge(ladderSide)}
            className="rv-baize-cta disabled:opacity-45 disabled:cursor-not-allowed px-3 py-2 rounded-lg text-xs font-semibold shadow-sm touch-manipulation cursor-pointer"
          >
            {unlocked ? `挑戰 (${ladderSide === 'black' ? '先手黑' : '後手白'})` : '鎖定'}
          </button>
          {unlocked && (
            <button
              type="button"
              onClick={() => onChallenge(ladderSide === 'black' ? 'white' : 'black')}
              className="text-[11px] text-[#b49c7d] hover:text-[#f1d6a1] transition underline underline-offset-2 touch-manipulation cursor-pointer"
            >
              換選{ladderSide === 'black' ? '執白（電腦先手）' : '執黑（先手）'}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

function PuzzleSetup({
  puzzles,
  ladder,
  onBack,
  onStart,
}: {
  puzzles: PuzzleDef[];
  ladder: LadderProgress;
  onBack: () => void;
  onStart: (index: number) => void;
}): ReactElement {
  return (
    <div className="w-full flex flex-col gap-3 text-left">
      <button
        type="button"
        onClick={onBack}
        className="text-xs text-[#c7b08e] hover:text-[#faf0df] self-start transition-colors cursor-pointer"
      >
        ← 返回主選單
      </button>
      <p className="text-xs text-[#ccb799] leading-relaxed">
        固定殘局，逐題解鎖。無提示／無悔棋通關可拿 ★★★；選錯一手會立刻失敗。
      </p>
      <ul className="flex flex-col gap-2 max-h-[54vh] overflow-y-auto pr-0.5">
        {puzzles.map((p, index) => {
          const unlocked = isPuzzleUnlocked(index, ladder);
          const done = Boolean(ladder.puzzlesSolved[p.id]);
          const stars = ladder.puzzleStars[p.id] ?? 0;
          return (
            <li key={p.id}>
              <button
                type="button"
                disabled={!unlocked}
                onClick={() => onStart(index)}
                aria-label={
                  unlocked
                    ? `${index + 1}. ${p.title}${done ? ` ${formatStars(stars)}` : ''}`
                    : `${index + 1}. ${p.title}（鎖定）`
                }
                className={`w-full text-left rounded-xl border p-3 transition-colors ${
                  unlocked
                    ? 'border-[#d5b27a]/28 bg-[#20150e]/90 hover:bg-[#2c1d13] hover:border-[#d5b27a]/55 cursor-pointer'
                    : 'border-[#d5b27a]/10 bg-[#150e09]/65 opacity-60 cursor-not-allowed'
                }`}
              >
                <p className="font-semibold text-sm text-[#f7ecd8] flex items-center justify-between gap-2">
                  <span>
                    {index + 1}. {p.title}
                    {done ? ' ✓' : unlocked ? '' : ' 🔒'}
                  </span>
                  <span className="text-[#e2be79] text-sm tracking-tight" aria-hidden="true">
                    {unlocked ? formatStars(stars) : '☆☆☆'}
                  </span>
                </p>
                <p className="text-xs text-[#9ed3b0] mt-0.5">{describePuzzleObjective(p)}</p>
                <p className="text-xs text-[#b59d7d] mt-0.5">
                  {unlocked ? p.brief : '完成上一題後解鎖'}
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SideButton({
  side,
  label,
  sub,
  onClick,
}: {
  side: Piece;
  label: string;
  sub: string;
  onClick: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rv-stone-tray flex-1 flex flex-col items-center gap-2 px-5 py-4 rounded-2xl hover:border-[#d5b27a]/65 transition-all cursor-pointer"
    >
      <span className="rv-stone-well w-14 h-14 rounded-full flex items-center justify-center">
        <span
          className={`w-9 h-9 rounded-full ${
            side === 'black' ? 'rv-mini-disc-black' : 'rv-mini-disc-white'
          }`}
          aria-hidden="true"
        />
      </span>
      <span className="font-semibold text-sm text-[#f8efe0]">{label}</span>
      <span className="text-[11px] text-[#b8a184]">{sub}</span>
    </button>
  );
}
