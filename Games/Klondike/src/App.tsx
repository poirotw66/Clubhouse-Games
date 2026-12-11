import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { ScoreFlash } from '@clubhouse/shared/ScoreFlash';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import {
  playCard,
  playError,
  playGoal,
  playMove,
  playScore,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { Card } from './components/Card';
import { EmptySlot } from './components/EmptySlot';
import { RulesModal } from './components/RulesModal';
import { StatsPanel } from './components/StatsPanel';
import { CardFlyLayer, type FlyCard } from './components/CardFlyLayer';
import { WinCascade } from './components/WinCascade';
import { GameState, DragSource, CardType } from './types';
import { dealDailySolvable, dealGame, dealSolvableGame, shuffleDeck } from './utils/deck';
import {
  canMoveToTableau,
  canMoveToFoundation,
  applyDraw,
  canAutoComplete,
  findFoundationAutoMove,
  findHint,
  isValidTableauStack,
  DrawCount,
  HintMove,
} from './utils/gameLogic';
import {
  canRecycle,
  clampScore,
  initialScore,
  pointsFromFoundation,
  pointsRecycle,
  pointsReveal,
  pointsToFoundation,
  pointsUndo,
  pointsWasteToTableau,
  scoreLabel,
  standardTimePenaltyTicks,
  standardWinBonus,
  type ScoreMode,
} from './utils/scoring';
import { computeStreak, dateKey, dailyBaseSeed, todaysBest } from './utils/daily';
import { CHALLENGES, evaluateChallenges, type ChallengeId } from './utils/challenges';
import {
  loadDaily,
  loadSettings,
  loadStats,
  recordDaily,
  recordGameResult,
  saveSettings,
  winRate,
  type KlondikeSettings,
  type KlondikeStats,
} from './utils/storage';
import { buildDailyShareText, copyText } from './utils/share';
import {
  RotateCcw,
  Undo2,
  Bot,
  Square,
  Lightbulb,
  Info,
  BarChart3,
  Calendar,
  Share2,
  Eye,
  Zap,
} from 'lucide-react';
import { CockpitLeftWing } from './components/CockpitLeftWing';
import { CockpitRightWing } from './components/CockpitRightWing';
import { MobileTacticalStrip } from './components/MobileTacticalStrip';
import {
  getStockTelemetry,
  getHiddenCardsTelemetry,
  getFoundationTelemetry,
  computeMovableAnalysis,
  getVegasYieldTelemetry,
  getMasterAdvice,
  getStockXRayTelemetry,
  getFoundationVelocityTelemetry,
  getStepEfficiencyTelemetry,
} from './utils/cockpitAnalysis';
import { klondikeAudio } from './utils/klondikeAudio';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function clonePiles(state: GameState): Omit<GameState, 'history'> {
  return {
    tableau: state.tableau.map((col) => col.map((c) => ({ ...c }))),
    foundation: state.foundation.map((pile) => pile.map((c) => ({ ...c }))),
    waste: state.waste.map((c) => ({ ...c })),
    stock: state.stock.map((c) => ({ ...c })),
    seed: state.seed,
  };
}

function dealForSettings(settings: KlondikeSettings): GameState {
  if (settings.playDaily) {
    const seed = dailyBaseSeed(dateKey());
    return dealDailySolvable(seed, settings.drawCount);
  }
  if (settings.solvableOnly) {
    return dealSolvableGame(settings.drawCount);
  }
  return dealGame();
}

export default function App() {
  const [settings, setSettings] = useState<KlondikeSettings>(loadSettings);
  const [gameState, setGameState] = useState<GameState>(() => dealForSettings(loadSettings()));
  const [stats, setStats] = useState<KlondikeStats>(loadStats);
  const [dailyRecords, setDailyRecords] = useState(loadDaily);
  const [score, setScore] = useState(() => initialScore(loadSettings().scoreMode));
  const [moveCount, setMoveCount] = useState(0);
  const [recycleCount, setRecycleCount] = useState(0);
  const [usedUndo, setUsedUndo] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timePenaltyThrough, setTimePenaltyThrough] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [isAutoCompleting, setIsAutoCompleting] = useState(false);
  const [isGameOverNoMoves, setIsGameOverNoMoves] = useState(false);
  const [draggingSource, setDraggingSource] = useState<DragSource | null>(null);
  const [selectedSource, setSelectedSource] = useState<DragSource | null>(null);
  const [hint, setHint] = useState<HintMove | null>(null);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [rulesInitialTab, setRulesInitialTab] = useState<'origin' | 'rules'>('origin');
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [seedDraft, setSeedDraft] = useState(() => String(dealForSettings(loadSettings()).seed));
  const [flash, setFlash] = useState<{ text: string; tone: 'good' | 'bad' | 'neutral'; key: number } | null>(
    null,
  );
  const [flights, setFlights] = useState<FlyCard[]>([]);
  const [clearedThisWin, setClearedThisWin] = useState<ChallengeId[]>([]);
  const [resultRecorded, setResultRecorded] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [tacticalHighlight, setTacticalHighlight] = useState(true);
  const [lastKeyPressed, setLastKeyPressed] = useState<string | null>(null);
  const [usedReshuffle, setUsedReshuffle] = useState(false);
  const [reshuffleNotice, setReshuffleNotice] = useState<string | null>(null);

  const noProgressCount = useRef(0);
  const autoCompleteIdle = useRef(0);
  const prevWonRef = useRef(false);
  const prevNoMovesRef = useRef(false);
  const timerActiveRef = useRef(true);
  const foundationRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scoreRef = useRef(score);
  const moveRef = useRef(moveCount);
  const recycleRef = useRef(recycleCount);
  const metaHistory = useRef<{ score: number; moves: number; recycles: number }[]>([]);
  const boardRef = useRef<HTMLDivElement>(null);

  const drawCount = settings.drawCount;
  const scoreMode = settings.scoreMode;
  const isBusy = isAutoPlaying || isAutoCompleting;
  const isGameWon = gameState.foundation.every((pile) => pile.length === 13);
  const todayKey = dateKey();
  const dailyStreak = computeStreak(dailyRecords, todayKey);
  const todayBest = todaysBest(dailyRecords, todayKey);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);
  useEffect(() => {
    moveRef.current = moveCount;
  }, [moveCount]);
  useEffect(() => {
    recycleRef.current = recycleCount;
  }, [recycleCount]);

  const bumpScore = useCallback((delta: number) => {
    if (delta === 0) return;
    setScore((s) => clampScore(s + delta, scoreMode));
    setFlash({
      text: delta > 0 ? `+${delta}` : String(delta),
      tone: delta > 0 ? 'good' : 'bad',
      key: Date.now(),
    });
  }, [scoreMode]);

  const [moveNote, setMoveNote] = useState('');
  const clearHint = () => {
    setHint(null);
    setMoveNote('');
  };
  const explainInvalid = (message: string) => {
    setMoveNote(message);
    playError();
  };

  const resetRuntime = (next: GameState, mode: ScoreMode = scoreMode) => {
    klondikeAudio.playRiffleShuffle();
    setGameState(next);
    setSeedDraft(String(next.seed));
    setScore(initialScore(mode));
    setMoveCount(0);
    setRecycleCount(0);
    setUsedUndo(false);
    setUsedReshuffle(false);
    setReshuffleNotice(null);
    setElapsedSec(0);
    setTimePenaltyThrough(0);
    setIsAutoPlaying(false);
    setIsAutoCompleting(false);
    setIsGameOverNoMoves(false);
    setSelectedSource(null);
    clearHint();
    setClearedThisWin([]);
    setResultRecorded(false);
    setFlights([]);
    metaHistory.current = [];
    noProgressCount.current = 0;
    autoCompleteIdle.current = 0;
    timerActiveRef.current = true;
    prevWonRef.current = false;
  };

  const persistSettings = (next: KlondikeSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const startNewGame = useCallback(() => {
    resetRuntime(dealForSettings(settings), settings.scoreMode);
  }, [settings]);

  const redealSame = () => {
    if (settings.solvableOnly || settings.playDaily) {
      resetRuntime(
        settings.playDaily
          ? dealDailySolvable(dailyBaseSeed(dateKey()), drawCount)
          : dealSolvableGame(drawCount, gameState.seed),
        scoreMode,
      );
      return;
    }
    resetRuntime(dealGame(gameState.seed), scoreMode);
  };

  const dealSeedInput = () => {
    const n = Number(seedDraft.trim());
    if (!Number.isFinite(n)) return;
    const next = { ...settings, playDaily: false };
    persistSettings(next);
    if (next.solvableOnly) {
      resetRuntime(dealSolvableGame(drawCount, n >>> 0), next.scoreMode);
    } else {
      resetRuntime(dealGame(n >>> 0), next.scoreMode);
    }
  };

  const changeDrawCount = (n: DrawCount) => {
    if (n === drawCount) return;
    const next = { ...settings, drawCount: n };
    persistSettings(next);
    resetRuntime(dealForSettings(next), next.scoreMode);
  };

  const changeScoreMode = (mode: ScoreMode) => {
    if (mode === scoreMode) return;
    const next = { ...settings, scoreMode: mode };
    persistSettings(next);
    resetRuntime(dealForSettings(next), mode);
  };

  const toggleSolvable = () => {
    const next = { ...settings, solvableOnly: !settings.solvableOnly, playDaily: false };
    persistSettings(next);
    resetRuntime(dealForSettings(next), next.scoreMode);
  };

  const toggleDaily = () => {
    const next = {
      ...settings,
      playDaily: !settings.playDaily,
      solvableOnly: !settings.playDaily ? true : settings.solvableOnly,
    };
    persistSettings(next);
    resetRuntime(dealForSettings(next), next.scoreMode);
  };

  const sourcesEqual = (a: DragSource, b: DragSource): boolean => {
    if (a.type !== b.type) return false;
    if (a.type === 'tableau' && b.type === 'tableau') {
      return a.colIndex === b.colIndex && a.cardIndex === b.cardIndex;
    }
    if (a.type === 'foundation' && b.type === 'foundation') {
      return a.pileIndex === b.pileIndex;
    }
    return a.type === 'waste' && b.type === 'waste';
  };

  const canSelectSource = (source: DragSource): boolean => {
    const state = gameState;
    if (source.type === 'waste') return state.waste.length > 0;
    if (source.type === 'foundation') return state.foundation[source.pileIndex].length > 0;
    const col = state.tableau[source.colIndex];
    return col.length > 0 && col[source.cardIndex].faceUp && isValidTableauStack(col, source.cardIndex);
  };

  const spawnFlyToFoundation = (card: CardType, foundationIndex: number, sourceEl?: Element | null) => {
    const destEl = foundationRefs.current[foundationIndex];
    if (!sourceEl || !destEl) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = sourceEl.getBoundingClientRect();
    const to = destEl.getBoundingClientRect();
    const id = `${card.id}-${Date.now()}`;
    setFlights((prev) => [
      ...prev,
      {
        id,
        card,
        from: { x: from.left, y: from.top, w: from.width, h: from.height },
        to: { x: to.left, y: to.top, w: to.width, h: to.height },
      },
    ]);
  };

  const executeMove = (
    source: DragSource,
    target: { type: 'tableau' | 'foundation'; index: number },
    cardsToMove: CardType[],
    sourceEl?: Element | null,
  ) => {
    clearHint();
    let moveBonus = 0;
    if (target.type === 'foundation') {
      moveBonus += pointsToFoundation(scoreMode);
      if (sourceEl) spawnFlyToFoundation(cardsToMove[0]!, target.index, sourceEl);
    } else if (source.type === 'waste') {
      moveBonus += pointsWasteToTableau(scoreMode);
    } else if (source.type === 'foundation') {
      moveBonus += pointsFromFoundation(scoreMode);
    }

    let revealBonus = 0;
    if (source.type === 'tableau') {
      const col = gameState.tableau[source.colIndex];
      const beneath = source.cardIndex > 0 ? col[source.cardIndex - 1] : undefined;
      if (beneath && !beneath.faceUp) revealBonus = pointsReveal(scoreMode);
    }

    setGameState((prevState) => {
      const nextState = {
        ...prevState,
        tableau: prevState.tableau.map((col) => [...col]),
        foundation: prevState.foundation.map((pile) => [...pile]),
        waste: [...prevState.waste],
        stock: [...prevState.stock],
        history: [...prevState.history, clonePiles(prevState)],
      };

      if (source.type === 'tableau') {
        nextState.tableau[source.colIndex].splice(source.cardIndex);
        const col = nextState.tableau[source.colIndex];
        if (col.length > 0 && !col[col.length - 1].faceUp) {
          col[col.length - 1] = { ...col[col.length - 1], faceUp: true };
        }
      } else if (source.type === 'waste') {
        nextState.waste.pop();
      } else if (source.type === 'foundation') {
        nextState.foundation[source.pileIndex].pop();
      }

      if (target.type === 'tableau') {
        nextState.tableau[target.index].push(...cardsToMove);
      } else if (target.type === 'foundation') {
        nextState.foundation[target.index].push(...cardsToMove);
      }

      return nextState;
    });

    metaHistory.current.push({
      score: scoreRef.current,
      moves: moveRef.current,
      recycles: recycleRef.current,
    });
    setMoveCount((m) => m + 1);
    bumpScore(moveBonus + revealBonus);
    if (target.type === 'foundation') {
      const currentFoundationCards = gameState.foundation.reduce((a, b) => a + b.length, 0);
      klondikeAudio.playFoundationAscent(currentFoundationCards + cardsToMove.length);
      playScore();
      shake(boardRef.current, 0.22);
      haptic('success');
    } else {
      klondikeAudio.playCardSnap();
      playMove();
      shake(boardRef.current, 0.12);
      haptic('tap');
    }
  };

  const attemptMove = (
    source: DragSource,
    target: { type: 'tableau' | 'foundation'; index: number },
    sourceEl?: Element | null,
  ) => {
    const state = gameState;
    let cardsToMove: CardType[] = [];

    if (source.type === 'tableau') {
      cardsToMove = state.tableau[source.colIndex].slice(source.cardIndex);
    } else if (source.type === 'waste') {
      if (state.waste.length === 0) return;
      cardsToMove = [state.waste[state.waste.length - 1]];
    } else if (source.type === 'foundation') {
      if (state.foundation[source.pileIndex].length === 0) return;
      cardsToMove = [
        state.foundation[source.pileIndex][state.foundation[source.pileIndex].length - 1],
      ];
    }

    if (cardsToMove.length === 0) return;
    const movingCard = cardsToMove[0];

    if (target.type === 'tableau') {
      const targetCol = state.tableau[target.index];
      const targetTopCard = targetCol.length > 0 ? targetCol[targetCol.length - 1] : undefined;
      if (canMoveToTableau(movingCard, targetTopCard)) {
        executeMove(source, target, cardsToMove, sourceEl);
      } else {
        explainInvalid(targetTopCard ? '請接在不同顏色、大一點的牌下。' : '空列只能放 K 或以 K 開頭的牌組。');
      }
    } else if (target.type === 'foundation') {
      if (cardsToMove.length > 1) return explainInvalid('基座一次只能收一張牌。');
      const targetPile = state.foundation[target.index];
      const targetTopCard = targetPile.length > 0 ? targetPile[targetPile.length - 1] : undefined;
      if (canMoveToFoundation(movingCard, targetTopCard)) {
        executeMove(source, target, cardsToMove, sourceEl);
      } else {
        explainInvalid(targetTopCard ? '基座要同花色，依序往上接。' : '空基座要從 A 開始。');
      }
    }
  };

  const handleCardTap = (source: DragSource, el?: HTMLElement | null) => {
    if (isBusy) return;
    clearHint();
    if (selectedSource) {
      if (sourcesEqual(selectedSource, source)) {
        setSelectedSource(null);
        return;
      }
      if (source.type === 'tableau') {
        attemptMove(selectedSource, { type: 'tableau', index: source.colIndex }, el);
      } else if (source.type === 'foundation') {
        attemptMove(selectedSource, { type: 'foundation', index: source.pileIndex }, el);
      }
      setSelectedSource(null);
      return;
    }
    if (canSelectSource(source)) setSelectedSource(source);
  };

  const handleFoundationZoneTap = (pileIndex: number) => {
    if (isBusy || !selectedSource) return;
    clearHint();
    attemptMove(selectedSource, { type: 'foundation', index: pileIndex });
    setSelectedSource(null);
  };

  const handleTableauZoneTap = (colIndex: number) => {
    if (isBusy || !selectedSource) return;
    clearHint();
    attemptMove(selectedSource, { type: 'tableau', index: colIndex });
    setSelectedSource(null);
  };

  const handleAutoCollect = useCallback(() => {
    if (isBusy || isGameWon) return;
    clearHint();
    if (canAutoComplete(gameState.tableau)) {
      setIsAutoCompleting(true);
      setFlash({ text: '全解自動收牌中', tone: 'good', key: Date.now() });
      return;
    }
    const move = findFoundationAutoMove(gameState);
    if (move) {
      executeMove(move.source, { type: 'foundation', index: move.foundationIndex }, move.cards);
      setFlash({ text: '自動收牌 +1', tone: 'good', key: Date.now() });
    } else {
      playError();
      setFlash({ text: '暫無可收進基座之牌', tone: 'neutral', key: Date.now() });
    }
  }, [isBusy, isGameWon, gameState, scoreMode]);

  const handleDragStart = (e: React.DragEvent, source: DragSource) => {
    e.dataTransfer.setData('application/json', JSON.stringify(source));
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => setDraggingSource(source), 0);
  };

  const handleDragEnd = () => setDraggingSource(null);
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDropOnTableau = (e: React.DragEvent, colIndex: number) => {
    e.preventDefault();
    try {
      const source: DragSource = JSON.parse(e.dataTransfer.getData('application/json'));
      attemptMove(source, { type: 'tableau', index: colIndex });
    } catch {
      /* ignore */
    }
  };

  const handleDropOnFoundation = (e: React.DragEvent, pileIndex: number) => {
    e.preventDefault();
    try {
      const source: DragSource = JSON.parse(e.dataTransfer.getData('application/json'));
      attemptMove(source, { type: 'foundation', index: pileIndex }, e.currentTarget);
    } catch {
      /* ignore */
    }
  };

  const handleDoubleClick = (source: DragSource, el?: HTMLElement | null) => {
    if (isBusy) return;
    const state = gameState;
    let card: CardType | undefined;
    if (source.type === 'tableau') {
      const col = state.tableau[source.colIndex];
      if (source.cardIndex === col.length - 1) card = col[source.cardIndex];
    } else if (source.type === 'waste') {
      card = state.waste[state.waste.length - 1];
    }
    if (!card) return;
    for (let i = 0; i < 4; i++) {
      const pile = state.foundation[i];
      const topCard = pile.length > 0 ? pile[pile.length - 1] : undefined;
      if (canMoveToFoundation(card, topCard)) {
        executeMove(source, { type: 'foundation', index: i }, [card], el);
        return;
      }
    }
  };

  const drawCard = () => {
    clearHint();
    setGameState((prevState) => {
      if (prevState.stock.length === 0) return prevState;
      const drawn = applyDraw(prevState.stock, prevState.waste, drawCount);
      return {
        ...prevState,
        stock: drawn.stock,
        waste: drawn.waste,
        history: [...prevState.history, clonePiles(prevState)],
      };
    });
    metaHistory.current.push({
      score: scoreRef.current,
      moves: moveRef.current,
      recycles: recycleRef.current,
    });
    setMoveCount((m) => m + 1);
    klondikeAudio.playCardFlick();
    playCard();
    shake(boardRef.current, 0.1);
    haptic('tap');
  };

  const recycleWaste = () => {
    if (gameState.stock.length || !gameState.waste.length) return;
    if (!canRecycle(scoreMode, drawCount, recycleCount)) {
      playError();
      setFlash({ text: '無法再循環', tone: 'bad', key: Date.now() });
      return;
    }
    clearHint();
    const penalty = pointsRecycle(scoreMode, drawCount);
    setGameState((prevState) => {
      if (prevState.stock.length > 0 || prevState.waste.length === 0) return prevState;
      return {
        ...prevState,
        stock: [...prevState.waste].reverse().map((c) => ({ ...c, faceUp: false })),
        waste: [],
        history: [...prevState.history, clonePiles(prevState)],
      };
    });
    metaHistory.current.push({
      score: scoreRef.current,
      moves: moveRef.current,
      recycles: recycleRef.current,
    });
    setRecycleCount((c) => c + 1);
    setMoveCount((m) => m + 1);
    bumpScore(penalty);
    klondikeAudio.playCardFlick();
    playCard();
    shake(boardRef.current, 0.12);
    haptic('tap');
  };

  const undo = () => {
    if (isBusy || gameState.history.length === 0) return;
    clearHint();
    setGameState((prevState) => {
      if (prevState.history.length === 0) return prevState;
      const previous = prevState.history[prevState.history.length - 1];
      return { ...previous, history: prevState.history.slice(0, -1) };
    });
    const meta = metaHistory.current.pop();
    if (meta) {
      const tax = pointsUndo(scoreMode);
      setScore(clampScore(meta.score + tax, scoreMode));
      setMoveCount(meta.moves);
      setRecycleCount(meta.recycles);
      if (tax !== 0) {
        setFlash({ text: String(tax), tone: 'bad', key: Date.now() });
      }
    }
    setUsedUndo(true);
  };

  const copyDailyShare = async () => {
    const record =
      todaysBest(dailyRecords, todayKey) ??
      ({
        date: todayKey,
        won: isGameWon,
        score: scoreRef.current,
        elapsedSec,
        moves: moveRef.current,
        drawCount,
        scoreMode,
      } as const);
    const streakRecords =
      record.won && !dailyRecords.some((r) => r.date === todayKey && r.won)
        ? [...dailyRecords, { ...record, won: true }]
        : dailyRecords;
    const text = buildDailyShareText({
      ...record,
      streak: computeStreak(streakRecords, todayKey),
    });
    const ok = await copyText(text);
    setShareCopied(ok);
    setFlash({
      text: ok ? '已複製分享文案' : '無法複製',
      tone: ok ? 'good' : 'bad',
      key: Date.now(),
    });
    if (ok) window.setTimeout(() => setShareCopied(false), 2000);
  };

  const showHint = () => {
    if (isBusy || isGameWon) return;
    const move = findHint(gameState, canRecycle(scoreMode, drawCount, recycleCount));
    setSelectedSource(null);
    setHint(move);
    if (!move) return explainInvalid('目前沒有可建議的走法，試試復原。');
    if (move.kind === 'draw') setMoveNote('翻開牌庫，看看下一張能放在哪裡。');
    if (move.kind === 'recycle') setMoveNote('點空牌庫，回收廢牌再翻一輪。');
    if (move.kind === 'move') {
      const { source, target } = move;
      const from = source.type === 'waste' ? '廢牌頂張'
        : source.type === 'foundation' ? `基座 ${source.pileIndex + 1}` : `第 ${source.colIndex + 1} 列`;
      const to = target.type === 'foundation' ? `基座 ${target.index + 1}` : `第 ${target.index + 1} 列`;
      const reveal = source.type === 'tableau' && source.cardIndex > 0 &&
        !gameState.tableau[source.colIndex][source.cardIndex - 1].faceUp;
      setMoveNote(`${from} → ${to}${reveal ? '，翻開底下的暗牌' : ''}。`);
    }
    playGoal();
  };

  const isSourceHinted = (source: DragSource): boolean => {
    if (!hint || hint.kind !== 'move') return false;
    if (hint.source.type !== source.type) return false;
    if (source.type === 'waste') return true;
    if (source.type === 'foundation' && hint.source.type === 'foundation') {
      return hint.source.pileIndex === source.pileIndex;
    }
    if (source.type === 'tableau' && hint.source.type === 'tableau') {
      return (
        hint.source.colIndex === source.colIndex && source.cardIndex >= hint.source.cardIndex
      );
    }
    return false;
  };

  const isTargetHinted = (type: 'tableau' | 'foundation', index: number): boolean =>
    hint?.kind === 'move' && hint.target.type === type && hint.target.index === index;

  const checkCanMoveToFoundation = (card: CardType) => {
    for (let i = 0; i < 4; i++) {
      const pile = gameState.foundation[i];
      const topCard = pile.length > 0 ? pile[pile.length - 1] : undefined;
      if (canMoveToFoundation(card, topCard)) return true;
    }
    return false;
  };

  const checkHasMoves = (state: GameState): boolean =>
    findHint(state, canRecycle(scoreMode, drawCount, recycleCount)) !== null;

  useEffect(() => {
    if (!timerActiveRef.current || isGameWon || isGameOverNoMoves) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isGameWon, isGameOverNoMoves]);

  useEffect(() => {
    if (scoreMode !== 'standard' || isGameWon || isGameOverNoMoves) return;
    const { penalty, appliedThroughSec } = standardTimePenaltyTicks(elapsedSec, timePenaltyThrough);
    if (penalty !== 0) {
      setTimePenaltyThrough(appliedThroughSec);
      setScore((s) => clampScore(s + penalty, scoreMode));
    }
  }, [elapsedSec, scoreMode, isGameWon, isGameOverNoMoves, timePenaltyThrough]);

  useEffect(() => {
    if (isGameWon) return;
    if (isAutoCompleting) {
      setIsGameOverNoMoves(false);
      return;
    }
    if (!checkHasMoves(gameState)) {
      setIsGameOverNoMoves(true);
      setIsAutoPlaying(false);
    } else {
      setIsGameOverNoMoves(false);
    }
  }, [gameState, isGameWon, isAutoCompleting, scoreMode, drawCount, recycleCount]);

  useEffect(() => {
    if (!isGameWon || prevWonRef.current || resultRecorded) {
      prevWonRef.current = isGameWon;
      return;
    }
    prevWonRef.current = true;
    playWin();
    haptic('success');
    shake(boardRef.current, 0.8);
    particles('confetti');
    timerActiveRef.current = false;
    setIsAutoCompleting(false);
    setIsAutoPlaying(false);

    let finalScore = scoreRef.current;
    if (scoreMode === 'standard') {
      const bonus = standardWinBonus(elapsedSec);
      if (bonus > 0) {
        finalScore += bonus;
        setScore(finalScore);
        setFlash({ text: `通關 +${bonus}`, tone: 'good', key: Date.now() });
      }
    }

    const cleared = evaluateChallenges({
      won: true,
      usedUndo,
      usedReshuffle,
      moves: moveRef.current,
      elapsedSec,
      score: finalScore,
      scoreMode,
    });
    setClearedThisWin(cleared);

    setStats((prev) =>
      recordGameResult(prev, {
        won: true,
        drawCount,
        scoreMode,
        score: finalScore,
        elapsedSec,
        moves: moveRef.current,
        usedReshuffle,
        clearedChallenges: cleared,
      }),
    );

    if (settings.playDaily) {
      setDailyRecords(
        recordDaily({
          date: dateKey(),
          won: true,
          score: finalScore,
          elapsedSec,
          moves: moveRef.current,
          drawCount,
          scoreMode,
        }),
      );
    }
    setResultRecorded(true);
  }, [
    isGameWon,
    resultRecorded,
    elapsedSec,
    scoreMode,
    drawCount,
    usedUndo,
    settings.playDaily,
  ]);

  useEffect(() => {
    if (!isGameOverNoMoves || isGameWon || resultRecorded) {
      prevNoMovesRef.current = isGameOverNoMoves;
      return;
    }
    if (isGameOverNoMoves && !prevNoMovesRef.current) {
      playError();
      haptic('error');
      shake(boardRef.current, 0.35);
      setStats((prev) =>
        recordGameResult(prev, {
          won: false,
          drawCount,
          scoreMode,
          score: scoreRef.current,
          elapsedSec,
          moves: moveRef.current,
          clearedChallenges: [],
        }),
      );
      if (settings.playDaily) {
        setDailyRecords(
          recordDaily({
            date: dateKey(),
            won: false,
            score: scoreRef.current,
            elapsedSec,
            moves: moveRef.current,
            drawCount,
            scoreMode,
          }),
        );
      }
      setResultRecorded(true);
    }
    prevNoMovesRef.current = isGameOverNoMoves;
  }, [
    isGameOverNoMoves,
    isGameWon,
    resultRecorded,
    drawCount,
    scoreMode,
    elapsedSec,
    settings.playDaily,
  ]);

  useEffect(() => {
    if (isGameWon || isAutoPlaying || isGameOverNoMoves || isAutoCompleting) return;
    if (!canAutoComplete(gameState.tableau)) return;
    const offFoundation =
      gameState.tableau.some((col) => col.length > 0) ||
      gameState.stock.length > 0 ||
      gameState.waste.length > 0;
    if (offFoundation) {
      autoCompleteIdle.current = 0;
      setIsAutoCompleting(true);
    }
  }, [gameState, isGameWon, isAutoPlaying, isGameOverNoMoves, isAutoCompleting]);

  useEffect(() => {
    if (!isAutoCompleting || isGameWon) return;
    const timer = window.setTimeout(() => {
      const move = findFoundationAutoMove(gameState);
      if (move) {
        autoCompleteIdle.current = 0;
        executeMove(move.source, { type: 'foundation', index: move.foundationIndex }, move.cards);
        return;
      }
      if (gameState.stock.length > 0) {
        autoCompleteIdle.current += 1;
        if (autoCompleteIdle.current > 60) {
          setIsAutoCompleting(false);
          return;
        }
        drawCard();
        return;
      }
      if (gameState.waste.length > 0 && canRecycle(scoreMode, drawCount, recycleCount)) {
        autoCompleteIdle.current += 1;
        if (autoCompleteIdle.current > 60) {
          setIsAutoCompleting(false);
          return;
        }
        recycleWaste();
        return;
      }
      setIsAutoCompleting(false);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [isAutoCompleting, gameState, isGameWon, scoreMode, drawCount, recycleCount]);

  const reshuffleBoard = () => {
    setUsedReshuffle(true);
    setReshuffleNotice('⚠️ 已使用重新洗牌：本局失去「純技連勝」與「真才實學（無洗牌）」挑戰資格');
    setFlash({
      text: '已重新洗牌（純技連勝中斷）',
      tone: 'bad',
      key: Date.now(),
    });
    setGameState((prevState) => {
      const cardsToCollect: CardType[] = [];
      prevState.tableau.forEach((col) => cardsToCollect.push(...col));
      cardsToCollect.push(...prevState.stock);
      cardsToCollect.push(...prevState.waste);
      const shuffled = shuffleDeck(
        cardsToCollect.map((c) => ({ ...c, faceUp: false })),
        (prevState.seed + moveCount + 1) >>> 0,
      );
      const newTableau: CardType[][] = Array.from({ length: 7 }, () => []);
      let cardIndex = 0;
      for (let i = 0; i < 7; i++) {
        for (let j = i; j < 7; j++) {
          if (cardIndex < shuffled.length) {
            newTableau[j].push(shuffled[cardIndex]);
            cardIndex++;
          }
        }
      }
      for (let i = 0; i < 7; i++) {
        if (newTableau[i].length > 0) {
          newTableau[i][newTableau[i].length - 1].faceUp = true;
        }
      }
      return {
        ...prevState,
        tableau: newTableau,
        stock: shuffled.slice(cardIndex),
        waste: [],
        history: [...prevState.history, clonePiles(prevState)],
      };
    });
    setIsGameOverNoMoves(false);
    setIsAutoCompleting(false);
    setResultRecorded(false);
    clearHint();
  };

  const makeAutoMove = () => {
    const state = gameState;
    const doMove = (action: () => void, isProgress: boolean) => {
      if (isProgress) noProgressCount.current = 0;
      else noProgressCount.current += 1;
      action();
    };

    for (let c = 0; c < 7; c++) {
      const col = state.tableau[c];
      if (col.length === 0) continue;
      const card = col[col.length - 1];
      for (let f = 0; f < 4; f++) {
        const pile = state.foundation[f];
        const topF = pile.length > 0 ? pile[pile.length - 1] : undefined;
        if (canMoveToFoundation(card, topF)) {
          doMove(
            () =>
              executeMove(
                { type: 'tableau', colIndex: c, cardIndex: col.length - 1 },
                { type: 'foundation', index: f },
                [card],
              ),
            true,
          );
          return;
        }
      }
    }

    if (state.waste.length > 0) {
      const card = state.waste[state.waste.length - 1];
      for (let f = 0; f < 4; f++) {
        const topF =
          state.foundation[f].length > 0
            ? state.foundation[f][state.foundation[f].length - 1]
            : undefined;
        if (canMoveToFoundation(card, topF)) {
          doMove(() => executeMove({ type: 'waste' }, { type: 'foundation', index: f }, [card]), true);
          return;
        }
      }
      for (let c = 0; c < 7; c++) {
        const topT =
          state.tableau[c].length > 0
            ? state.tableau[c][state.tableau[c].length - 1]
            : undefined;
        if (canMoveToTableau(card, topT)) {
          doMove(() => executeMove({ type: 'waste' }, { type: 'tableau', index: c }, [card]), true);
          return;
        }
      }
    }

    for (let srcC = 0; srcC < 7; srcC++) {
      const srcCol = state.tableau[srcC];
      for (let cardIdx = 0; cardIdx < srcCol.length; cardIdx++) {
        const card = srcCol[cardIdx];
        if (!card.faceUp) continue;
        const isRevealing = cardIdx > 0 && !srcCol[cardIdx - 1].faceUp;
        const isKingToEmpty = card.rank === 'K' && cardIdx > 0;
        if (!isRevealing && !isKingToEmpty) continue;
        for (let tgtC = 0; tgtC < 7; tgtC++) {
          if (srcC === tgtC) continue;
          const topT =
            state.tableau[tgtC].length > 0
              ? state.tableau[tgtC][state.tableau[tgtC].length - 1]
              : undefined;
          if (canMoveToTableau(card, topT)) {
            const cardsToMove = srcCol.slice(cardIdx);
            doMove(
              () =>
                executeMove(
                  { type: 'tableau', colIndex: srcC, cardIndex: cardIdx },
                  { type: 'tableau', index: tgtC },
                  cardsToMove,
                ),
              true,
            );
            return;
          }
        }
      }
    }

    if (state.stock.length > 0) {
      doMove(() => drawCard(), false);
      return;
    }
    if (state.waste.length > 0 && canRecycle(scoreMode, drawCount, recycleCount)) {
      doMove(() => recycleWaste(), false);
      return;
    }
    setIsAutoPlaying(false);
  };

  useEffect(() => {
    if (!isAutoPlaying || isGameWon || isAutoCompleting) return;
    if (noProgressCount.current > 100) {
      setIsAutoPlaying(false);
      noProgressCount.current = 0;
      return;
    }
    const timer = setTimeout(() => makeAutoMove(), 150);
    return () => clearTimeout(timer);
  }, [isAutoPlaying, gameState, isGameWon, isAutoCompleting]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // One physical press performs one action; browser shortcuts keep their native behavior.
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const shortcutTarget = e.target instanceof HTMLElement ? e.target : null;
      if (shortcutTarget?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if ((e.key === ' ' || e.key === 'Enter') && shortcutTarget?.closest('button, a, [role="button"]')) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (isRulesOpen) setIsRulesOpen(false);
        else if (isStatsOpen) setIsStatsOpen(false);
        else setSelectedSource(null);
        return;
      }
      if (isRulesOpen || isStatsOpen || isBusy) return;

      if (isGameWon || isGameOverNoMoves) {
        if (e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          if (isGameWon) {
            startNewGame();
          } else {
            reshuffleBoard();
          }
          return;
        }
      }

      const notifyKey = (name: string) => {
        setLastKeyPressed(name);
        window.setTimeout(() => setLastKeyPressed(null), 1200);
      };

      if (e.code === 'Space') {
        e.preventDefault();
        if (gameState.stock.length > 0) {
          drawCard();
          notifyKey('Space (翻牌)');
        } else if (gameState.waste.length > 0) {
          recycleWaste();
          notifyKey('Space (循環)');
        }
        return;
      }

      if (e.key >= '1' && e.key <= '7') {
        const colIdx = Number(e.key) - 1;
        if (selectedSource) {
          attemptMove(selectedSource, { type: 'tableau', index: colIdx });
          setSelectedSource(null);
          notifyKey(`${e.key} (移至列 ${e.key})`);
        } else {
          const col = gameState.tableau[colIdx];
          if (col.length > 0) {
            const firstFaceUp = col.findIndex((c) => c.faceUp);
            const cardIdx =
              firstFaceUp >= 0 && isValidTableauStack(col, firstFaceUp)
                ? firstFaceUp
                : col.length - 1;
            setSelectedSource({ type: 'tableau', colIndex: colIdx, cardIndex: cardIdx });
            notifyKey(`${e.key} (選取列 ${e.key})`);
          }
        }
        return;
      }

      if (e.key === '0' || e.code === 'KeyW') {
        if (gameState.waste.length > 0) {
          if (selectedSource?.type === 'waste') {
            setSelectedSource(null);
          } else {
            setSelectedSource({ type: 'waste' });
            notifyKey('W (選取廢牌)');
          }
        }
        return;
      }

      if (e.code === 'KeyA') {
        e.preventDefault();
        handleAutoCollect();
        notifyKey('A (自動收牌)');
        return;
      }

      if (e.code === 'KeyH') {
        e.preventDefault();
        showHint();
        notifyKey('H (提示)');
        return;
      }

      if (e.code === 'KeyZ') {
        e.preventDefault();
        undo();
        notifyKey('Z (復原)');
        return;
      }

      if (e.code === 'KeyV') {
        e.preventDefault();
        setTacticalHighlight((prev) => !prev);
        notifyKey('V (戰術高亮)');
        return;
      }

      if (e.code === 'KeyN') {
        e.preventDefault();
        startNewGame();
        notifyKey('N (新局)');
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    gameState,
    selectedSource,
    isRulesOpen,
    isStatsOpen,
    isBusy,
    isGameWon,
    handleAutoCollect,
    startNewGame,
  ]);

  const stockTel = getStockTelemetry(gameState, scoreMode, drawCount, recycleCount);
  const hiddenTel = getHiddenCardsTelemetry(gameState.tableau);
  const foundationTel = getFoundationTelemetry(gameState.foundation);
  const movableAnalysis = computeMovableAnalysis(gameState);
  const vegasTel = getVegasYieldTelemetry(gameState.foundation, score, stats);
  const xrayTel = getStockXRayTelemetry(gameState);
  const velocityTel = getFoundationVelocityTelemetry(foundationTel.totalCards, elapsedSec);
  const stepEfficiency = getStepEfficiencyTelemetry(
    moveCount,
    foundationTel.totalCards,
    hiddenTel.revealedCount,
  );
  const masterAdvice = getMasterAdvice(
    gameState,
    hiddenTel,
    foundationTel,
    stockTel,
    movableAnalysis.totalMovableCount,
  );
  const canAutoCollect = Boolean(
    !isBusy &&
      !isGameWon &&
      (canAutoComplete(gameState.tableau) || findFoundationAutoMove(gameState)),
  );

  const modeBest = stats.byMode[`${drawCount}-${scoreMode}`];

  return (
    <div
      className="min-h-screen text-white p-4 md:p-8 font-sans select-none bg-cover bg-center"
      style={{
        backgroundColor: '#064e3b',
        backgroundImage: [
          'radial-gradient(ellipse at 50% 25%, rgba(16,185,129,0.24) 0%, rgba(4,47,36,0.88) 75%)',
          'linear-gradient(rgba(4,47,36,0.5), rgba(4,47,36,0.72))',
          `url(${import.meta.env.BASE_URL}felt.jpg)`,
        ].join(', '),
      }}
    >
      <BackToMenu onBackToTitle={startNewGame} titleLabel="回到主選單" />
      <div className="max-w-[1540px] mx-auto relative">
        {flash && (
          <div className="absolute left-1/2 top-24 -translate-x-1/2 z-30 w-40 h-20">
            <ScoreFlash
              text={flash.text}
              tone={flash.tone}
              flashKey={flash.key}
              onDone={() => setFlash(null)}
            />
          </div>
        )}

        <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">接龍</h1>
            <p className="text-sm text-white/70 mt-1 tabular-nums">
              {scoreLabel(scoreMode)} {score}
              {scoreMode === 'vegas' ? ` · 籌碼 ${stats.vegasBankroll}` : ''}
              {' · '}
              時間 {formatTime(elapsedSec)}
              {' · '}
              步數 {moveCount}
              {' · '}
              勝率 {Math.round(winRate(stats) * 100)}%
              {settings.playDaily ? ` · 每日連勝 ${dailyStreak}` : ''}
            </p>
            <p className="text-xs text-white/50 mt-0.5 tabular-nums">
              最佳分 {modeBest?.bestScore ?? '—'}
              {' · '}
              最佳時間{' '}
              {modeBest?.bestTimeSec == null ? '—' : formatTime(modeBest.bestTimeSec)}
              {' · '}
              連勝 {stats.currentStreak}
              {' · '}
              純技連勝 {stats.pureStreak ?? stats.currentStreak}
              {usedReshuffle ? ' · ⚠️ 本局已重洗' : ''}
              {settings.playDaily && todayBest
                ? ` · 今日最佳 ${todayBest.won ? `${todayBest.score} 分` : '未過關'}`
                : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:gap-3 items-center">
            <div className="flex rounded-lg overflow-hidden border border-white/20">
              <button
                type="button"
                onClick={() => changeDrawCount(1)}
                disabled={isBusy}
                className={`min-h-[44px] min-w-[44px] px-3 py-2 text-sm touch-manipulation ${drawCount === 1 ? 'bg-white text-emerald-900 font-semibold' : 'bg-black/20 hover:bg-black/30'}`}
              >
                翻 1
              </button>
              <button
                type="button"
                onClick={() => changeDrawCount(3)}
                disabled={isBusy}
                className={`min-h-[44px] min-w-[44px] px-3 py-2 text-sm touch-manipulation ${drawCount === 3 ? 'bg-white text-emerald-900 font-semibold' : 'bg-black/20 hover:bg-black/30'}`}
              >
                翻 3
              </button>
            </div>
            <div className="flex rounded-lg overflow-hidden border border-white/20">
              <button
                type="button"
                onClick={() => changeScoreMode('standard')}
                disabled={isBusy}
                className={`min-h-[44px] px-3 py-2 text-sm touch-manipulation ${scoreMode === 'standard' ? 'bg-white text-emerald-900 font-semibold' : 'bg-black/20'}`}
              >
                標準
              </button>
              <button
                type="button"
                onClick={() => changeScoreMode('vegas')}
                disabled={isBusy}
                className={`min-h-[44px] px-3 py-2 text-sm touch-manipulation ${scoreMode === 'vegas' ? 'bg-white text-emerald-900 font-semibold' : 'bg-black/20'}`}
              >
                維加斯
              </button>
            </div>
            <button
              type="button"
              onClick={toggleSolvable}
              disabled={isBusy || settings.playDaily}
              className={`min-h-[44px] px-3 py-2 rounded-lg text-sm touch-manipulation ${settings.solvableOnly ? 'bg-amber-400/90 text-emerald-950 font-semibold' : 'bg-black/20'}`}
              title="保證可解發牌"
            >
              可解局
            </button>
            <button
              type="button"
              onClick={toggleDaily}
              disabled={isBusy}
              id="klondike-daily"
              className={`flex items-center gap-1 min-h-[44px] px-3 py-2 rounded-lg text-sm touch-manipulation ${settings.playDaily ? 'bg-sky-400/90 text-emerald-950 font-semibold' : 'bg-black/20'}`}
            >
              <Calendar size={18} /> 每日
            </button>
            {settings.playDaily && todayBest && (
              <button
                type="button"
                onClick={() => void copyDailyShare()}
                id="klondike-share"
                className="flex items-center gap-1 min-h-[44px] px-3 py-2 rounded-lg text-sm bg-sky-500/30 border border-sky-300/40 touch-manipulation"
                aria-label="複製分享結果"
              >
                <Share2 size={18} />
                <span className="hidden sm:inline">
                  {shareCopied ? '已複製' : '分享'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsStatsOpen(true)}
              className="flex items-center gap-1 min-h-[44px] px-3 py-2 bg-black/20 rounded-lg touch-manipulation"
              aria-label="戰績"
            >
              <BarChart3 size={18} />
              <span className="hidden sm:inline">戰績</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRulesInitialTab('origin');
                setIsRulesOpen(true);
              }}
              className="flex items-center gap-1 min-h-[44px] px-3 py-2 bg-emerald-500/25 border border-emerald-400/45 hover:bg-emerald-500/35 text-emerald-100 rounded-lg text-sm font-bold touch-manipulation"
              aria-label="由來與圖鑑"
              title="文化由來與決策圖鑑"
            >
              <span>📜</span>
              <span>圖鑑</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRulesInitialTab('rules');
                setIsRulesOpen(true);
              }}
              className="flex items-center gap-1 min-h-[44px] px-3 py-2 bg-black/20 rounded-lg touch-manipulation"
              aria-label="規則"
            >
              <Info size={18} />
              <span className="hidden sm:inline">規則</span>
            </button>
            <button
              type="button"
              onClick={showHint}
              disabled={isBusy || isGameWon}
              className="flex items-center gap-1 min-h-[44px] px-3 py-2 bg-black/20 rounded-lg disabled:opacity-50 touch-manipulation"
              aria-label="提示"
            >
              <Lightbulb size={18} />
              <span className="hidden sm:inline">提示</span>
            </button>
            <button
              type="button"
              onClick={() => setTacticalHighlight((prev) => !prev)}
              className={`flex items-center gap-1 min-h-[44px] px-3 py-2 rounded-lg text-sm touch-manipulation ${
                tacticalHighlight
                  ? 'bg-amber-400/90 text-emerald-950 font-semibold shadow-md'
                  : 'bg-black/20 hover:bg-black/30'
              }`}
              aria-label="切換可動牌高亮"
              title="切換戰術視野高亮 (快捷鍵: V)"
            >
              <Eye size={18} />
              <span className="hidden sm:inline">高亮</span>
            </button>
            <button
              type="button"
              onClick={handleAutoCollect}
              disabled={!canAutoCollect}
              className={`flex items-center gap-1 min-h-[44px] px-3 py-2 rounded-lg text-sm touch-manipulation disabled:opacity-50 ${
                canAutoCollect
                  ? 'bg-emerald-500/80 hover:bg-emerald-500 text-white font-semibold'
                  : 'bg-black/20'
              }`}
              aria-label="一鍵自動收牌"
              title="一鍵自動收牌 (快捷鍵: A)"
            >
              <Zap size={18} />
              <span className="hidden sm:inline">收牌</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsAutoPlaying(!isAutoPlaying);
                setIsAutoCompleting(false);
                noProgressCount.current = 0;
                clearHint();
              }}
              className={`flex items-center gap-1 min-h-[44px] px-3 py-2 rounded-lg touch-manipulation ${isAutoPlaying ? 'bg-red-500/80' : 'bg-blue-500/80'}`}
              aria-label={isAutoPlaying ? '停止自動' : '自動玩'}
            >
              {isAutoPlaying ? <Square size={18} /> : <Bot size={18} />}
              <span className="hidden sm:inline">{isAutoPlaying ? '停止' : '自動'}</span>
            </button>
            <button
              type="button"
              onClick={undo}
              disabled={gameState.history.length === 0 || isBusy}
              className="flex items-center gap-1 min-h-[44px] px-3 py-2 bg-black/20 rounded-lg disabled:opacity-50 touch-manipulation"
              aria-label="復原"
            >
              <Undo2 size={18} />
              <span className="hidden sm:inline">復原</span>
            </button>
            <button
              type="button"
              onClick={startNewGame}
              className="flex items-center gap-1 min-h-[44px] px-3 py-2 bg-black/20 rounded-lg touch-manipulation"
              aria-label="新局"
            >
              <RotateCcw size={18} />
              <span className="hidden sm:inline">新局</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-4 text-sm">
          <label className="sr-only" htmlFor="klondike-seed">
            局號
          </label>
          <input
            id="klondike-seed"
            type="text"
            inputMode="numeric"
            value={seedDraft}
            onChange={(e) => setSeedDraft(e.target.value)}
            disabled={settings.playDaily || isBusy}
            className="min-h-[44px] w-28 px-3 rounded-lg bg-black/30 border border-white/20 tabular-nums"
          />
          <button
            type="button"
            onClick={dealSeedInput}
            disabled={settings.playDaily || isBusy}
            className="min-h-[44px] px-3 rounded-lg bg-black/20 touch-manipulation disabled:opacity-50"
          >
            發此局
          </button>
          <button
            type="button"
            onClick={redealSame}
            disabled={isBusy}
            className="min-h-[44px] px-3 rounded-lg bg-black/20 touch-manipulation"
          >
            重新發同局
          </button>
          {settings.playDaily && (
            <span className="text-sky-200/90">今日挑戰（台北時間）· {dateKey()}</span>
          )}
        </div>

        {/* Mobile Tactical Strip (< xl) */}
        <MobileTacticalStrip
          className="block xl:hidden mb-4"
          stockTel={stockTel}
          hiddenTel={hiddenTel}
          foundationTel={foundationTel}
          vegasTel={vegasTel}
          xrayTel={xrayTel}
          velocityTel={velocityTel}
          stepEfficiency={stepEfficiency}
          scoreMode={scoreMode}
          score={score}
          elapsedSec={elapsedSec}
          tacticalHighlight={tacticalHighlight}
          onToggleTacticalHighlight={() => setTacticalHighlight((prev) => !prev)}
          onAutoCollect={handleAutoCollect}
          canAutoCollect={canAutoCollect}
          movableCount={movableAnalysis.totalMovableCount}
          onShowHint={showHint}
          isBusy={isBusy}
          isGameWon={isGameWon}
          masterAdvice={masterAdvice}
          lastKeyPressed={lastKeyPressed}
        />

        {/* Dual-wing Cockpit Container */}
        <div className="flex flex-col xl:flex-row items-start justify-center gap-6">
          {/* Left Wing (xl+) */}
          <div className="hidden xl:block w-72 shrink-0 sticky top-6">
            <CockpitLeftWing
              stockTel={stockTel}
              hiddenTel={hiddenTel}
              foundationTel={foundationTel}
              xrayTel={xrayTel}
              velocityTel={velocityTel}
              scoreMode={scoreMode}
              tacticalHighlight={tacticalHighlight}
              onToggleTacticalHighlight={() => setTacticalHighlight((prev) => !prev)}
              onAutoCollect={handleAutoCollect}
              canAutoCollect={canAutoCollect}
              movableCount={movableAnalysis.totalMovableCount}
            />
          </div>

          {/* Center Table */}
          <div ref={boardRef} className="kl-board flex-1 min-w-0 max-w-4xl w-full">
            <p role="status" className="mb-2 min-h-5 text-xs font-medium text-emerald-100">
              {moveNote || (selectedSource ? '點選要移往的牌位，再點原牌可取消。' : '點選一張牌或牌組，再點目的地。')}
            </p>
            {reshuffleNotice && (
              <div className="mb-4 px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs sm:text-sm text-center font-bold backdrop-blur-md shadow-lg animate-pulse">
                {reshuffleNotice}
              </div>
            )}
            {isAutoCompleting && !isGameWon && (
              <p className="mb-4 text-sm text-emerald-200/90 font-medium">自動完成中…</p>
            )}

            <div className="kl-reserve flex justify-between mb-12 gap-4 pb-4">
              <div className="flex gap-4 shrink-0">
                <button
                  type="button"
                  aria-label={gameState.stock.length > 0 ? '從牌庫翻牌' : '回收廢牌'}
                  disabled={isBusy || (!gameState.stock.length && (!gameState.waste.length || !canRecycle(scoreMode, drawCount, recycleCount)))}
                  onClick={() => {
                    if (gameState.stock.length > 0) drawCard();
                    else recycleWaste();
                  }}
                  className={`cursor-pointer shrink-0 ${hint?.kind === 'draw' || hint?.kind === 'recycle' ? 'ring-4 ring-sky-400 rounded-xl' : ''}`}
                >
                  {gameState.stock.length > 0 ? (
                    <Card faceDown isHinted={hint?.kind === 'draw'} />
                  ) : (
                    <div className="w-16 h-24 sm:w-24 sm:h-36 rounded-xl border-2 border-black/20 flex items-center justify-center hover:bg-black/10 touch-manipulation">
                      <RotateCcw className="text-black/30" size={32} />
                    </div>
                  )}
                </button>

                <div className="kl-waste-fan relative w-16 h-24 sm:w-24 sm:h-36 shrink-0">
                  {gameState.waste.length === 0 ? (
                    <EmptySlot />
                  ) : (
                    gameState.waste.map((card, index) => {
                      if (index < gameState.waste.length - 3) return null;
                      const displayIndex = index - Math.max(0, gameState.waste.length - 3);
                      const isTop = index === gameState.waste.length - 1;
                      const wasteSource: DragSource = { type: 'waste' };
                      return (
                        <div
                          key={card.id}
                          className="absolute top-0 left-0"
                          data-waste-fan={displayIndex}
                          style={{
                            transform: `translateX(calc(${displayIndex} * var(--kl-waste-fan-x)))`,
                          }}
                        >
                          <Card
                            card={card}
                            isDraggable={isTop && !isBusy}
                            isDragging={draggingSource?.type === 'waste' && isTop}
                            isSelected={selectedSource?.type === 'waste' && isTop}
                            isHinted={isTop && isSourceHinted(wasteSource)}
                            isPlayableToFoundation={isTop && checkCanMoveToFoundation(card)}
                            isTacticalMovable={
                              tacticalHighlight &&
                              isTop &&
                              movableAnalysis.movableCardIds.has(card.id)
                            }
                            onDragStart={(e) => isTop && !isBusy && handleDragStart(e, wasteSource)}
                            onDragEnd={handleDragEnd}
                            onClick={isTop ? (el) => handleCardTap(wasteSource, el) : undefined}
                            onDoubleClick={(el) => isTop && handleDoubleClick(wasteSource, el)}
                          />
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex gap-4 shrink-0 ml-auto">
                {gameState.foundation.map((pile, index) => (
                  <div
                    key={`foundation-${index}`}
                    ref={(el) => {
                      foundationRefs.current[index] = el;
                    }}
                    className={`relative w-16 h-24 sm:w-24 sm:h-36 shrink-0 ${isTargetHinted('foundation', index) ? 'ring-4 ring-sky-400 rounded-xl' : ''}`}
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDropOnFoundation(e, index)}
                    onClick={() => handleFoundationZoneTap(index)}
                  >
                    <EmptySlot />
                    {pile.map((card, cardIndex) => {
                      const isTop = cardIndex === pile.length - 1;
                      const foundationSource: DragSource = { type: 'foundation', pileIndex: index };
                      return (
                        <div key={card.id} className="absolute top-0 left-0">
                          <Card
                            card={card}
                            isDraggable={isTop && !isBusy}
                            isDragging={
                              draggingSource?.type === 'foundation' &&
                              draggingSource.pileIndex === index &&
                              isTop
                            }
                            isSelected={
                              selectedSource?.type === 'foundation' &&
                              selectedSource.pileIndex === index &&
                              isTop
                            }
                            onDragStart={(e) => handleDragStart(e, foundationSource)}
                            onDragEnd={handleDragEnd}
                            onClick={isTop ? () => handleCardTap(foundationSource) : undefined}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="kl-columns flex justify-between gap-2 sm:gap-4 pb-8">
              {gameState.tableau.map((col, colIndex) => (
                <div
                  key={`tableau-${colIndex}`}
                  data-tableau-col={colIndex}
                  className={`kl-tableau-col relative w-16 sm:w-24 min-h-[50vh] shrink-0 ${isTargetHinted('tableau', colIndex) ? 'ring-4 ring-sky-400/80 rounded-xl' : ''}`}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDropOnTableau(e, colIndex)}
                >
                  {col.length === 0 && (
                    <button
                      type="button"
                      aria-label={`空牌列 ${colIndex + 1}`}
                      className="w-full"
                      onClick={() => handleTableauZoneTap(colIndex)}
                    >
                      <EmptySlot />
                    </button>
                  )}
                  {col.map((card, cardIndex) => {
                    const isBottom = cardIndex === col.length - 1;
                    const tableauSource: DragSource = { type: 'tableau', colIndex, cardIndex };
                    const isSelected =
                      selectedSource?.type === 'tableau' &&
                      selectedSource.colIndex === colIndex &&
                      cardIndex >= selectedSource.cardIndex;
                    return (
                      <div
                        key={card.id}
                        data-tableau-slot={cardIndex}
                        data-face-up={card.faceUp ? 'true' : 'false'}
                        className="relative"
                      >
                        <Card
                          card={card}
                          isDraggable={card.faceUp && !isBusy}
                          isDragging={
                            draggingSource?.type === 'tableau' &&
                            draggingSource.colIndex === colIndex &&
                            cardIndex >= draggingSource.cardIndex
                          }
                          isSelected={isSelected}
                          isHinted={isSourceHinted(tableauSource)}
                          isPlayableToFoundation={isBottom && checkCanMoveToFoundation(card)}
                          isTacticalMovable={
                            tacticalHighlight &&
                            card.faceUp &&
                            movableAnalysis.movableCardIds.has(card.id)
                          }
                          onDragStart={(e) => card.faceUp && handleDragStart(e, tableauSource)}
                          onDragEnd={handleDragEnd}
                          onClick={(el) => card.faceUp && handleCardTap(tableauSource, el)}
                          onDoubleClick={(el) => card.faceUp && handleDoubleClick(tableauSource, el)}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Right Wing (xl+) */}
          <div className="hidden xl:block w-72 shrink-0 sticky top-6">
            <CockpitRightWing
              scoreMode={scoreMode}
              vegasTel={vegasTel}
              stepEfficiency={stepEfficiency}
              score={score}
              elapsedSec={elapsedSec}
              masterAdvice={masterAdvice}
              lastKeyPressed={lastKeyPressed}
            />
          </div>
        </div>
      </div>

      <CardFlyLayer
        flights={flights}
        onFlightDone={(id) => setFlights((prev) => prev.filter((f) => f.id !== id))}
      />
      <WinCascade active={isGameWon} foundations={gameState.foundation} />

      {isGameWon && (
        <ResultOverlay
          title="你贏了！"
          variant="win"
          subtitle={
            clearedThisWin.length > 0
              ? `挑戰達成：${clearedThisWin
                  .map((id) => CHALLENGES.find((c) => c.id === id)?.name)
                  .filter(Boolean)
                  .join('、')}`
              : settings.playDaily
                ? `每日挑戰完成 · 連續 ${computeStreak(dailyRecords, todayKey)} 天`
                : '恭喜完成接龍'
          }
          stats={[
            { label: '分數', value: score },
            { label: '本局時間', value: formatTime(elapsedSec) },
            { label: '步數', value: moveCount },
            { label: '勝率', value: `${Math.round(winRate(stats) * 100)}%` },
            {
              label: scoreMode === 'vegas' ? '累計籌碼' : '連勝',
              value: scoreMode === 'vegas' ? stats.vegasBankroll : stats.currentStreak,
            },
          ]}
          onPrimary={startNewGame}
          primaryLabel={settings.playDaily ? '再挑戰今日 (Space / Enter / R)' : '新局 (Space / Enter / R)'}
          secondaryLabel={
            settings.playDaily
              ? shareCopied
                ? '已複製分享文案'
                : '複製分享結果'
              : '重新發同局'
          }
          onSecondary={settings.playDaily ? () => void copyDailyShare() : redealSame}
        />
      )}

      {isGameOverNoMoves && !isGameWon && (
        <ResultOverlay
          title="無法再移動"
          variant="lose"
          subtitle={
            scoreMode === 'vegas'
              ? `本局 ${score} · 累計籌碼 ${stats.vegasBankroll}（重新洗牌將中斷純技連勝）`
              : '⚠️ 重新洗牌將中斷「純技連勝」並失去本局「真才實學（無洗牌）」徽章資格'
          }
          stats={[
            { label: '分數', value: score },
            { label: '步數', value: moveCount },
            { label: '純技連勝', value: usedReshuffle ? '已中斷' : `${stats.pureStreak ?? stats.currentStreak} 連勝` },
          ]}
          primaryLabel="重新洗牌 (Space / Enter / R)"
          onPrimary={reshuffleBoard}
          secondaryLabel="回到主選單"
          onSecondary={startNewGame}
        />
      )}

      <RulesModal
        isOpen={isRulesOpen}
        onClose={() => setIsRulesOpen(false)}
        initialTab={rulesInitialTab}
      />
      <StatsPanel
        open={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        stats={stats}
        daily={dailyRecords}
        drawCount={drawCount}
        scoreMode={scoreMode}
      />
    </div>
  );
}
