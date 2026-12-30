import React, { useEffect, useRef, useState } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { INSTANT_FLASH_LORE } from '@clubhouse/shared/lore/puzzleStrategy';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { haptic } from '@clubhouse/shared/juice';
import { playLose, playWin } from '@clubhouse/shared/synthAudio';
import GameCanvas from './components/GameCanvas';
import { GameState, GameStats, PlayMode } from './types';
import {
  loadBest,
  saveBest,
  BestRecord,
  loadLadder,
  saveLadder,
  LadderProgress,
  applyLadderResult,
  applyDailyResult,
  dailyStreakFrom,
  isOpponentUnlocked,
} from './storage';
import {
  INTENSITY_LABELS,
  SCENARIO_BLURBS,
  SCENARIO_DEFAULT_INTENSITY,
  SCENARIO_IDS,
  SCENARIO_LABELS,
  VERSUS_POINTS_TO_WIN,
  type PracticeIntensity,
  type PracticeScenario,
} from './constants';
import { OPPONENTS, opponentByIndex, opponentAvatar, type OpponentDef } from './opponents';
import { dateKey, dailyOpponentIndex, dailySeedNumber } from './daily';
import { RANK_LABELS } from './ranks';
import { Sword, Info, Users, Calendar, Swords, Award } from 'lucide-react';
import { computeDanRankStatus } from './danRank';
import { DanRankBadge } from './components/DanRankBadge';
import { SumieVfxCanvas } from './components/SumieVfxCanvas';

type MenuView = 'home' | 'ladder' | 'practice' | 'dan';

const OPPONENT_SEALS: Record<string, string> = {
  ronin: '浪',
  bait: '影',
  twin: '雙',
  delay: '遲',
  surge: '鴉',
  mirror: '幻',
  chaos: '亂',
  master: '宗',
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>(GameState.MENU);
  const [menuView, setMenuView] = useState<MenuView>('home');
  const [playMode, setPlayMode] = useState<PlayMode>('challenge');
  const [practiceIntensity, setPracticeIntensity] = useState<PracticeIntensity>(2);
  const [practiceScenario, setPracticeScenario] = useState<PracticeScenario>('mixed');
  const [ladderIndex, setLadderIndex] = useState(0);
  const [ladder, setLadder] = useState<LadderProgress>(() => loadLadder());
  const [runSeed, setRunSeed] = useState<number | null>(null);
  const [activeOpponent, setActiveOpponent] = useState<OpponentDef | null>(null);
  const [lastStats, setLastStats] = useState<GameStats | null>(null);
  const [best, setBest] = useState<BestRecord>(() => loadBest());
  const [showLore, setShowLore] = useState(false);
  const previousStateRef = useRef<GameState>(GameState.MENU);

  const [dailyDate, setDailyDate] = useState(() => dateKey());
  const today = playMode === 'daily' && gameState !== GameState.MENU ? dailyDate : dateKey();
  const streak = dailyStreakFrom(ladder, today);
  const dailyIdx = dailyOpponentIndex(today);
  const dailyOpp = opponentByIndex(dailyIdx);
  const todayDaily = ladder.dailyRecords.find((r) => r.date === today);
  const danRankStatus = computeDanRankStatus(best, ladder, lastStats);

  const selectScenario = (id: PracticeScenario) => {
    setPracticeScenario(id);
    setPracticeIntensity(SCENARIO_DEFAULT_INTENSITY[id]);
  };

  const startChallenge = () => {
    setPlayMode('challenge');
    setActiveOpponent(null);
    setRunSeed(null);
    setLastStats(null);
    setGameState(GameState.PLAYING);
  };

  const startPractice = () => {
    setPlayMode('practice');
    setActiveOpponent(null);
    setRunSeed(null);
    setLastStats(null);
    setGameState(GameState.PLAYING);
  };

  const startDuel = (index: number) => {
    const opp = opponentByIndex(index);
    if (!opp || !isOpponentUnlocked(index, ladder.clearedCount)) return;
    setPlayMode('duel');
    setLadderIndex(index);
    setActiveOpponent(opp);
    setRunSeed(null);
    setLastStats(null);
    setMenuView('home');
    setGameState(GameState.PLAYING);
  };

  const startDaily = () => {
    const day = dateKey();
    const index = dailyOpponentIndex(day);
    const opp = opponentByIndex(index);
    if (!opp) return;
    setDailyDate(day);
    setPlayMode('daily');
    setLadderIndex(index);
    setActiveOpponent(opp);
    setRunSeed(dailySeedNumber(day));
    setLastStats(null);
    setGameState(GameState.PLAYING);
  };

  const startVersus = () => {
    setPlayMode('versus');
    setActiveOpponent(null);
    setRunSeed(null);
    setLastStats(null);
    setGameState(GameState.PLAYING);
  };

  const baseTier: PracticeIntensity =
    playMode === 'practice'
      ? practiceIntensity
      : playMode === 'duel' || playMode === 'daily'
        ? ((activeOpponent?.baseTier ?? 0) as PracticeIntensity)
        : 0;
  const activeScenario: PracticeScenario =
    playMode === 'practice'
      ? practiceScenario
      : activeOpponent
        ? activeOpponent.scenario
        : 'mixed';

  const handleGameOver = (stats: GameStats) => {
    if (playMode === 'challenge') {
      setBest(saveBest(stats.score, stats.maxCombo));
    }

    if (playMode === 'duel' && activeOpponent) {
      const { progress, newlyCleared } = applyLadderResult(ladder, ladderIndex, {
        won: Boolean(stats.duelWon),
        bestReactionMs: stats.bestReactionMs,
        rank: stats.rank,
      });
      void newlyCleared;
      const saved = saveLadder(progress);
      setLadder(saved);
    }

    if (playMode === 'daily' && activeOpponent) {
      let progress = applyLadderResult(ladder, ladderIndex, {
        won: Boolean(stats.duelWon),
        bestReactionMs: stats.bestReactionMs,
        rank: stats.rank,
      }).progress;
      progress = applyDailyResult(progress, {
        date: today,
        won: Boolean(stats.duelWon),
        bestReactionMs: stats.bestReactionMs,
        rank: stats.rank ?? 'C',
      });
      setLadder(saveLadder(progress));
    }

    setLastStats(stats);
    setGameState(GameState.GAMEOVER);
  };

  useEffect(() => {
    if (
      gameState === GameState.GAMEOVER &&
      previousStateRef.current !== GameState.GAMEOVER &&
      lastStats
    ) {
      if (playMode === 'practice' || playMode === 'versus') {
        /* no sting */
      } else if (
        (playMode === 'duel' || playMode === 'daily') &&
        lastStats.duelWon
      ) {
        playWin();
        haptic('win');
      } else if (
        (playMode === 'duel' || playMode === 'daily') &&
        lastStats.duelWon === false
      ) {
        playLose();
        haptic('error');
      } else if (lastStats.score >= 5000) {
        playWin();
        haptic('win');
      } else {
        playLose();
        haptic('error');
      }
    }
    previousStateRef.current = gameState;
  }, [gameState, lastStats, playMode]);

  const resultMeta = (() => {
    if (playMode === 'practice') {
      return {
        title: '練習結束',
        variant: 'neutral' as const,
        badge: SCENARIO_LABELS[practiceScenario],
        subtitle: `${SCENARIO_LABELS[practiceScenario]} · 強度 ${INTENSITY_LABELS[practiceIntensity]} · 不計入個人最佳`,
        primary: '再練習',
      };
    }
    if (playMode === 'versus') {
      const w = lastStats?.versusWinner;
      return {
        title: w === 1 ? '玩家一勝' : w === 2 ? '玩家二勝' : '對戰結束',
        variant: (w ? 'win' : 'neutral') as 'win' | 'neutral',
        badge: `先得 ${VERSUS_POINTS_TO_WIN}`,
        subtitle: '同機拔刀：左側 P1（A）／右側 P2（L）',
        primary: '再來一場',
      };
    }
    if (playMode === 'duel' || playMode === 'daily') {
      const won = Boolean(lastStats?.duelWon);
      const name = activeOpponent?.name ?? '對手';
      return {
        title: won ? `擊敗 ${name}！` : `敗給 ${name}`,
        variant: (won ? 'win' : 'lose') as 'win' | 'lose',
        badge: lastStats?.rank ? RANK_LABELS[lastStats.rank] : name,
        subtitle:
          playMode === 'daily'
            ? `每日對決 · ${today} · 連勝 ${dailyStreakFrom(ladder, today)}`
            : activeOpponent?.catchphrases[won ? 'lose' : 'win'] ?? '',
        primary: won && playMode === 'duel' && ladderIndex + 1 < OPPONENTS.length &&
          isOpponentUnlocked(ladderIndex + 1, ladder.clearedCount) ? '下一位' : '再挑戰',
      };
    }
    return {
      title:
        lastStats && lastStats.score >= 5000 ? '修練成功！' : '修練結束',
      variant: (lastStats && lastStats.score >= 5000 ? 'win' : 'lose') as
        | 'win'
        | 'lose',
      badge:
        lastStats && lastStats.score >= 10000
          ? '宗師'
          : lastStats && lastStats.score >= 5000
            ? '上級'
            : '見習',
      subtitle: '左右斬 · Perfect／Good 窗隨連段收斂 · 佯攻勿砍',
      primary: '再挑戰一次',
    };
  })();

  const [attempt, setAttempt] = useState(0);
  const restartSame = () => {
    setAttempt(n => n + 1);
    if (playMode === 'practice') startPractice();
    else if (playMode === 'versus') startVersus();
    else if (playMode === 'daily') startDaily();
    else if (playMode === 'duel') startDuel(ladderIndex);
    else startChallenge();
  };

  const resultPrimary = () => {
    if (playMode === 'duel' && lastStats?.duelWon) {
      const next = ladderIndex + 1;
      if (next < OPPONENTS.length && isOpponentUnlocked(next, ladder.clearedCount)) {
        startDuel(next);
        return;
      }
    }
    restartSame();
  };

  useEffect(() => {
    if (gameState !== GameState.GAMEOVER || !lastStats) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.code !== 'KeyR' && e.target instanceof Element && e.target.closest('a, button')) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR') {
        e.preventDefault();
        resultPrimary();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [gameState, lastStats, resultPrimary]);

  return (
    <div className="w-full h-dvh bg-[#110c0a] flex flex-col overflow-hidden font-sans text-amber-50 select-none">
      <BackToMenu
        onBackToTitle={
          gameState !== GameState.MENU
            ? () => {
                setGameState(GameState.MENU);
                setMenuView('home');
                setLastStats(null);
              }
            : undefined
        }
      />
      <div className="fixed inset-0 crt-overlay z-50 pointer-events-none opacity-35" />

      {gameState === GameState.MENU && (
        <div className="absolute inset-0 flex items-start justify-center z-40 overflow-y-auto">
          <div
            className="fixed inset-0 bg-[#140e0b] bg-cover bg-center"
            style={{ backgroundImage: `url(${import.meta.env.BASE_URL}dojo.webp)` }}
          />
          <div className="fixed inset-0 shoji-sunbeam pointer-events-none" />
          <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_50%_32%,rgba(251,191,36,0.08)_0%,rgba(14,10,8,0.44)_58%,rgba(9,6,5,0.88)_100%)] pointer-events-none" />
          <div className="fixed bottom-0 w-full h-1/2 bg-gradient-to-t from-[#0d0907] via-[#0d0907]/65 to-transparent pointer-events-none" />
          <SumieVfxCanvas ambientOnly className="fixed inset-0 w-full h-full z-[5]" />

          <div className="relative z-10 text-center max-w-lg w-full p-6 md:p-8 animate-fade-in my-6">
            {/* Crimson Sun & Katana Emblem */}
            <div className="mb-3 inline-flex items-center justify-center relative">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-red-600 via-red-700 to-red-950 border-2 border-amber-400/60 shadow-[0_0_32px_rgba(220,38,38,0.5)] flex items-center justify-center">
                <Sword size={34} className="text-amber-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]" />
              </div>
            </div>

            <div className="flex items-center justify-center gap-2.5 mb-1.5">
              <h1 className="text-5xl md:text-6xl font-calligraphy font-black text-transparent bg-clip-text bg-gradient-to-b from-amber-50 via-amber-200 to-amber-500 drop-shadow-[0_4px_18px_rgba(0,0,0,0.75)] tracking-wider">
                剎那一閃
              </h1>
              <span
                className="hanko-seal w-7 h-7 md:w-8 md:h-8 rounded-[4px] text-xs md:text-sm writing-vertical-rl self-start mt-1"
                aria-hidden="true"
              >
                一閃
              </span>
            </div>
            <p className="text-amber-200/85 font-calligraphy tracking-[0.38em] mb-4 text-sm drop-shadow">
              武士反應訓練
            </p>

            {/* 9-Dan Rank badge preview */}
            <div className="mb-4 flex justify-center">
              <button
                type="button"
                onClick={() => setMenuView('dan')}
                className="group focus:outline-none"
              >
                <DanRankBadge
                  status={danRankStatus}
                  compact
                  className="group-hover:scale-105 transition-transform"
                />
              </button>
            </div>

            {(best.highScore > 0 || best.maxCombo > 0 || streak > 0) && (
              <p className="mb-4 text-xs text-stone-300 font-display tracking-wider bg-[#140e0b]/75 inline-block px-3.5 py-1 rounded-full border border-amber-500/25 backdrop-blur-sm">
                個人最佳{' '}
                <span className="text-amber-300 tabular-nums font-bold">
                  {best.highScore.toLocaleString()}
                </span>
                {' · '}
                連段{' '}
                <span className="text-amber-400 tabular-nums font-bold">{best.maxCombo}</span>
                {streak > 0 && (
                  <>
                    {' · '}
                    每日連勝{' '}
                    <span className="text-cyan-300 tabular-nums font-bold">{streak}</span>
                  </>
                )}
              </p>
            )}

            {menuView === 'home' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setMenuView('ladder')}
                  className="w-full group relative px-8 py-4 rounded-lg bg-gradient-to-r from-red-800 via-red-700 to-amber-700 hover:from-red-700 hover:to-amber-500 text-amber-50 font-black font-calligraphy text-xl tracking-[0.2em] border border-amber-300/60 shadow-[0_8px_28px_rgba(185,28,28,0.45)] transition-all flex items-center justify-center gap-2.5"
                >
                  <Swords size={22} className="text-amber-200" />
                  對決階梯
                </button>

                <button
                  type="button"
                  onClick={() => setMenuView('dan')}
                  className="w-full px-8 py-3 rounded-lg bg-[#18110d]/90 text-amber-300 font-display font-bold text-lg tracking-wider border border-amber-500/45 hover:bg-[#261b14]/95 transition-colors flex items-center justify-center gap-2 shadow-md backdrop-blur-sm"
                >
                  <Award size={18} />
                  九段拔刀段位
                </button>

                <button
                  type="button"
                  onClick={startDaily}
                  className="w-full px-8 py-3 rounded-lg bg-[#18110d]/90 text-cyan-200 font-display font-bold text-lg tracking-wider border border-cyan-500/40 hover:bg-[#241b16]/95 transition-colors flex items-center justify-center gap-2 shadow-md backdrop-blur-sm"
                >
                  <Calendar size={18} />
                  每日對決
                  {dailyOpp && (
                    <span className="text-xs font-normal text-stone-300">
                      · {dailyOpp.name}
                      {todayDaily?.won ? ' ✓' : ''}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={startVersus}
                  className="w-full px-8 py-3 rounded-lg bg-[#18110d]/90 text-amber-200 font-display font-bold text-lg tracking-wider border border-amber-500/35 hover:bg-[#261b14]/95 transition-colors flex items-center justify-center gap-2 shadow-md backdrop-blur-sm"
                >
                  <Users size={18} />
                  雙人拔刀
                </button>

                <button
                  type="button"
                  onClick={startChallenge}
                  className="w-full px-8 py-3 rounded-lg bg-[#18110d]/90 text-amber-50 font-display font-bold text-lg tracking-wider border border-stone-500/45 hover:bg-[#261b14]/95 transition-colors shadow-md backdrop-blur-sm"
                >
                  挑戰模式（無盡）
                </button>

                <button
                  type="button"
                  onClick={() => setMenuView('practice')}
                  className="w-full px-8 py-3 rounded-lg bg-[#18110d]/90 text-emerald-300 font-display font-bold text-lg tracking-wider border border-emerald-500/40 hover:bg-[#241c17]/95 transition-colors min-h-[44px] touch-manipulation shadow-md backdrop-blur-sm"
                >
                  練習設定
                </button>

                <button
                  type="button"
                  onClick={() => setShowLore(true)}
                  className="w-full px-8 py-3 rounded-lg bg-red-950/70 text-amber-100 font-display font-bold text-base tracking-wider border border-amber-500/45 hover:bg-red-900/80 transition-colors min-h-[44px] touch-manipulation flex items-center justify-center gap-2 shadow-md backdrop-blur-sm"
                  aria-label="由來與決策心法"
                >
                  <span>📜</span>
                  <span>由來與決策心法</span>
                </button>
              </div>
            )}

            {menuView === 'ladder' && (
              <div className="ukiyo-scroll-card rounded-xl p-4 space-y-3 text-left backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setMenuView('home')}
                  className="text-sm text-amber-200/80 hover:text-amber-100 font-display tracking-wider"
                >
                  ← 返回
                </button>
                <p className="text-stone-400 text-xs font-display tracking-wider">
                  擊敗對手解鎖下一位 · 頭目戰為最終關
                </p>
                <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1 cockpit-scroll">
                  {OPPONENTS.map((op, index) => {
                    const unlocked = isOpponentUnlocked(index, ladder.clearedCount);
                    const cleared = Boolean(ladder.cleared[op.id]);
                    const ob = ladder.opponentBests[op.id];
                    const seal = OPPONENT_SEALS[op.id] ?? '刃';
                    return (
                      <div
                        key={op.id}
                        className={`rounded-lg border p-3 transition-colors ${
                          unlocked
                            ? 'bg-[#1a130f]/90 border-amber-500/35'
                            : 'bg-[#110c0a]/75 border-stone-800 opacity-60'
                        }`}
                        style={unlocked ? { borderColor: `${op.accent}88` } : undefined}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`relative w-13 h-13 rounded-lg overflow-hidden border-2 flex-shrink-0 bg-[#1f1712] ${
                                unlocked ? 'shadow-md' : 'grayscale opacity-50'
                              }`}
                              style={{ borderColor: unlocked ? op.accent : '#44403c' }}
                            >
                              <img
                                src={`${import.meta.env.BASE_URL}${opponentAvatar(op)}`}
                                alt={op.name}
                                className="w-full h-full object-cover object-top"
                              />
                              {cleared && (
                                <div className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[10px] font-bold shadow">
                                  ✓
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div
                                className="font-calligraphy font-bold text-base flex items-center gap-1.5"
                                style={{ color: unlocked ? op.accent : '#a8a29e' }}
                              >
                                <span
                                  className="hanko-seal w-4 h-4 rounded-[2px] text-[9px] shrink-0"
                                  aria-hidden="true"
                                >
                                  {seal}
                                </span>
                                <span className="truncate">
                                  {index + 1}. {op.name}
                                </span>
                                {op.isBoss && (
                                  <span className="hanko-seal text-[10px] px-1.5 py-0.5 rounded-[3px] shrink-0">
                                    頭目
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-stone-300 truncate mt-0.5">{op.tagline}</div>
                              <div className="text-[11px] text-stone-400 mt-0.5 leading-snug line-clamp-1">
                                {op.blurb}
                              </div>
                              {ob && (
                                <div className="text-[11px] text-amber-200/80 mt-1 font-display">
                                  {ob.rank ? RANK_LABELS[ob.rank] : '—'}
                                  {ob.bestReactionMs != null && (
                                    <> · 最快 {ob.bestReactionMs}ms</>
                                  )}
                                  {' · '}
                                  {ob.wins}勝
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!unlocked}
                            onClick={() => startDuel(index)}
                            className={`min-h-[44px] min-w-[72px] px-3 py-2 text-sm font-display font-bold tracking-wider border rounded-md transition-colors flex-shrink-0 ${
                              unlocked
                                ? 'bg-red-900/50 border-amber-400/70 text-amber-100 hover:bg-red-800/70'
                                : 'bg-stone-900 border-stone-700 text-stone-500'
                            }`}
                          >
                            {unlocked ? '挑戰' : '鎖定'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {menuView === 'practice' && (
              <div className="ukiyo-scroll-card rounded-xl p-4 space-y-2.5 text-left backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setMenuView('home')}
                  className="text-sm text-amber-200/80 hover:text-amber-100 font-display tracking-wider"
                >
                  ← 返回
                </button>
                <p className="text-stone-400 text-xs font-display tracking-wider">練習劇本</p>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="練習劇本">
                  {SCENARIO_IDS.map((id) => {
                    const selected = practiceScenario === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => selectScenario(id)}
                        aria-pressed={selected}
                        className={`min-h-[44px] px-2.5 py-2 rounded-lg text-left text-sm font-display font-bold tracking-wider border transition-colors ${
                          selected
                            ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                            : 'bg-[#1a130f]/85 border-stone-700 text-stone-400 hover:bg-[#261c16]'
                        }`}
                      >
                        <span className="block">{SCENARIO_LABELS[id]}</span>
                        <span className="block text-[10px] font-normal text-stone-400 mt-0.5 leading-tight">
                          {SCENARIO_BLURBS[id]}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-stone-400 text-xs font-display tracking-wider pt-1">
                  練習強度
                </p>
                <div className="flex gap-2 justify-center" role="group" aria-label="練習強度">
                  {([0, 2, 4] as PracticeIntensity[]).map((tier) => {
                    const selected = practiceIntensity === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setPracticeIntensity(tier)}
                        aria-pressed={selected}
                        className={`flex-1 min-h-[44px] px-2 py-2 rounded-lg text-sm font-display font-bold tracking-wider border transition-colors ${
                          selected
                            ? 'bg-red-900/50 border-amber-400 text-amber-100'
                            : 'bg-[#1a130f]/85 border-stone-700 text-stone-400 hover:bg-[#261c16]'
                        }`}
                      >
                        {INTENSITY_LABELS[tier]}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={startPractice}
                  className="w-full px-8 py-3 rounded-lg bg-gradient-to-r from-red-800 to-amber-700 hover:from-red-700 hover:to-amber-600 text-amber-50 font-display font-bold text-lg tracking-wider border border-amber-400/50 transition-colors"
                >
                  開始練習
                </button>
              </div>
            )}

            {menuView === 'dan' && (
              <div className="ukiyo-scroll-card rounded-xl p-4 space-y-3 text-left backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setMenuView('home')}
                  className="text-sm text-amber-200/80 hover:text-amber-100 font-display tracking-wider"
                >
                  ← 返回
                </button>
                <div className="flex items-center justify-between pb-2 border-b border-amber-500/20">
                  <div>
                    <h2 className="text-base font-bold font-calligraphy text-amber-50 tracking-wider">
                      九段拔刀段位晉階榜
                    </h2>
                    <p className="text-stone-400 text-[11px] font-display tracking-wider">
                      初段青竹至皆傳神速，以反應與劍技證道
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-stone-400 font-display">當前段位</span>
                    <div
                      className="text-sm font-bold font-calligraphy"
                      style={{ color: danRankStatus.currentRank.accent }}
                    >
                      {danRankStatus.currentRank.name}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1 cockpit-scroll">
                  {danRankStatus.allRanks.map((r) => (
                    <div
                      key={r.level}
                      className={`rounded-lg border p-3 transition-all ${
                        r.unlocked
                          ? 'bg-[#1a130f]/90 border-amber-500/35'
                          : 'bg-[#110c0a]/75 border-stone-800/80 opacity-60'
                      }`}
                      style={r.unlocked ? { borderColor: `${r.accent}66` } : undefined}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: r.unlocked ? r.accent : '#57534e' }}
                          />
                          <span
                            className="font-calligraphy font-bold text-sm md:text-base"
                            style={{ color: r.unlocked ? r.accent : '#a8a29e' }}
                          >
                            {r.name}
                          </span>
                          <span className="text-xs text-stone-400 font-display hidden sm:inline">
                            【{r.title}】
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-display font-bold px-1.5 py-0.5 rounded border ${
                            r.unlocked
                              ? 'border-amber-400/60 text-amber-200 bg-amber-950/60'
                              : 'border-stone-800 text-stone-500 bg-stone-900/50'
                          }`}
                        >
                          {r.unlocked ? '已達成' : '未解鎖'}
                        </span>
                      </div>
                      <div className="text-xs text-stone-300 leading-snug">
                        {r.requirement}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 text-left ukiyo-scroll-card p-5 rounded-xl text-sm text-stone-200 leading-relaxed backdrop-blur-md">
              <div className="flex items-center gap-2 mb-2 text-amber-300 font-bold uppercase font-calligraphy tracking-widest">
                <Info size={16} /> 玩法說明
              </div>
              <ol className="list-decimal pl-5 space-y-2 text-stone-300">
                <li>
                  按住 <strong className="text-cyan-300">左半／A（←）</strong> 或{' '}
                  <strong className="text-amber-300">右半／D（→）</strong> 進入拔刀待機（
                  <strong className="text-stone-200">Space／J</strong> 僅為中立格擋，無法反擊回血或破敵）。
                </li>
                <li>
                  看敵人暗器路線：<span className="text-cyan-300">上偏＝左斬</span>、
                  <span className="text-amber-300">下偏＝右斬</span>。
                </li>
                <li>
                  攻擊命中瞬間 <strong className="text-amber-100">放開對應側</strong> 反擊。
                </li>
                <li>
                  <strong className="text-rose-300">佯攻</strong>
                  ：紅閃後暗器消失——不要放開，看破得分。
                </li>
                <li>
                  太早放開／錯邊＝受罰；太晚＝受傷。按{' '}
                  <kbd className="px-1 py-0.5 rounded bg-stone-900 border border-amber-500/30 text-amber-200 text-xs font-mono">
                    R
                  </kbd>{' '}
                  可快速再戰。
                </li>
              </ol>
              <p className="md:hidden text-amber-300/90 text-xs mt-4 text-center">
                觸控：按住左或右半螢幕待機，放開即反擊
              </p>
              <div className="mt-4">
                <JuiceSettingsPanel compact />
              </div>
            </div>
          </div>
        </div>
      )}

      {gameState !== GameState.MENU && (
        <GameCanvas
          key={
            gameState === GameState.PLAYING
              ? `playing-${attempt}-${playMode}-${ladderIndex}-${baseTier}-${activeScenario}-${runSeed ?? 'r'}`
              : 'over'
          }
          gameActive={gameState === GameState.PLAYING}
          playMode={playMode}
          baseTier={baseTier}
          scenario={activeScenario}
          opponent={activeOpponent}
          seed={runSeed}
          onGameOver={handleGameOver}
          onRestart={restartSame}
          paused={showLore}
          onOpenLore={() => setShowLore(true)}
          onBackToMenu={() => {
            setGameState(GameState.MENU);
            setMenuView('home');
            setLastStats(null);
          }}
        />
      )}

      {gameState === GameState.GAMEOVER && lastStats && (
        <ResultOverlay
          title={resultMeta.title}
          subtitle={resultMeta.subtitle}
          badge={resultMeta.badge}
          variant={resultMeta.variant}
          stats={[
            ...(playMode === 'versus'
              ? [
                  { label: '玩家一', value: lastStats.versusP1 },
                  { label: '玩家二', value: lastStats.versusP2 },
                ]
              : [
                  { label: '總分', value: lastStats.score.toLocaleString() },
                  { label: '最高連段', value: lastStats.maxCombo },
                  { label: 'Perfect', value: lastStats.perfects },
                  { label: 'Good', value: lastStats.goods },
                  { label: '失誤', value: lastStats.misses },
                ]),
            ...(lastStats.bestReactionMs != null
              ? [{ label: '最快反應', value: `${lastStats.bestReactionMs} ms` }]
              : []),
            ...(lastStats.avgReactionMs != null
              ? [{ label: '平均反應', value: `${lastStats.avgReactionMs} ms` }]
              : []),
            ...(lastStats.rank
              ? [{ label: '評價', value: RANK_LABELS[lastStats.rank] }]
              : []),
            { label: '居合段位', value: danRankStatus.currentRank.name },
            ...(playMode === 'practice'
              ? [
                  { label: '練習劇本', value: SCENARIO_LABELS[practiceScenario] },
                  { label: '練習強度', value: INTENSITY_LABELS[practiceIntensity] },
                ]
              : playMode === 'challenge'
                ? [
                    { label: '個人最佳分數', value: best.highScore.toLocaleString() },
                    { label: '個人最高連段', value: String(best.maxCombo) },
                  ]
                : playMode === 'daily'
                  ? [
                      { label: '每日連勝', value: String(dailyStreakFrom(ladder, today)) },
                      { label: '佯攻失誤', value: lastStats.feints },
                    ]
                  : playMode === 'duel'
                    ? [
                        { label: '錯邊', value: lastStats.wrongSides },
                        { label: '佯攻失誤', value: lastStats.feints },
                      ]
                    : []),
          ]}
          primaryLabel={`${resultMeta.primary} (Space / Enter / R)`}
          onPrimary={resultPrimary}
          secondaryLabel="回到主選單"
          onSecondary={() => {
            setGameState(GameState.MENU);
            setMenuView('home');
            setLastStats(null);
          }}
        />
      )}

      {showLore && (
        <OriginLoreModal dossier={INSTANT_FLASH_LORE} onClose={() => setShowLore(false)} />
      )}
    </div>
  );
}
