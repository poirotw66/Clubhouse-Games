import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import { playLose, playWin } from '@clubhouse/shared/synthAudio';
import {
  RefreshCw,
  ScrollText,
  SlidersHorizontal,
  Undo2,
  Lightbulb,
} from 'lucide-react';
import { BoardGrid } from './components/BoardGrid';
import { MenuScreen, type MenuView } from './components/MenuScreen';
import { RulesModal } from './components/RulesModal';
import { StoneTray } from './components/StoneTray';
import { AnalysisDrawer } from './components/AnalysisDrawer';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import type { Board, Piece, Difficulty } from './utils/reversiLogic';
import {
  createInitialBoard,
  getLegalMoves,
  applyMove,
  getFlips,
  countPieces,
  getWinner,
  getBestMove,
  DIFFICULTY_LABELS,
  DIFFICULTY_BLURBS,
} from './utils/reversiLogic';
import {
  createSeries,
  applySeriesResult,
  seriesLabel,
  seriesScoreLine,
  type SeriesLength,
  type SeriesMatch,
} from './utils/match';
import { opponentByIndex } from './utils/opponents';
import {
  loadLadder,
  saveLadder,
  applyLadderWin,
  applyLadderLoss,
  applyPuzzleSolve,
  formatStars,
  isPuzzleUnlocked,
  ratePuzzleAttempt,
  type LadderProgress,
  type PuzzleStars,
} from './utils/ladder';
import { PUZZLES, getPuzzle, describePuzzleObjective, type PuzzleRuntime } from './utils/puzzles';
import {
  isOptimalMove,
  bestExactReply,
  solveExact,
  getPuzzleCounterRefutation,
  type PuzzleRefutation,
} from './utils/solver';
import { teachingHint } from './utils/teach';
import { appendReviewMove, buildGameReview, type PlacedMove, type GameReview } from './utils/review';
import {
  STREAK_KEY,
  BEST_STREAK_KEY,
  MARGIN_KEY,
  loadSeriesLength,
  readStoredInt,
  saveSeriesLength,
  writeStoredInt,
} from './utils/storage';
import {
  calculateCascadeWave,
  calculateFlipsMap,
  calculateStability,
  getCellRiskType,
  toAlgebraic,
  type CascadeStep,
} from './utils/tactics';
import {
  playCascadeComboFanfare,
  playCascadeNote,
  playGoldenFortressChime,
  playTactileDrop,
} from './utils/reversiAudio';

const BOT_DELAY_MS = 560;
const FLIP_MS = 380;
const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];

type GamePhase = 'playing' | 'over';
type PlayMode = 'two' | 'bot' | 'ladder' | 'puzzle';

interface GameState {
  board: Board;
  currentTurn: Piece;
  phase: GamePhase;
  winner: Piece | 'draw' | null;
  message: string;
}

interface HistoryEntry {
  state: GameState;
  lastMove: [number, number] | null;
  reviewLog: PlacedMove[];
  puzzlePlies: number;
}

function getInitialState(board: Board = createInitialBoard(), turn: Piece = 'black'): GameState {
  const legal = getLegalMoves(board, turn);
  const sideLabel = turn === 'black' ? '黑方' : '白方';
  return {
    board,
    currentTurn: turn,
    phase: 'playing',
    winner: null,
    message: legal.length > 0 ? `${sideLabel}下子` : `${sideLabel}無合法手，請按 Pass`,
  };
}

function passTurn(state: GameState): GameState {
  const nextTurn: Piece = state.currentTurn === 'black' ? 'white' : 'black';
  const legal = getLegalMoves(state.board, nextTurn);
  if (legal.length > 0) {
    return {
      ...state,
      currentTurn: nextTurn,
      message: nextTurn === 'black' ? '黑方下子' : '白方下子',
    };
  }
  const otherLegal = getLegalMoves(state.board, state.currentTurn);
  if (otherLegal.length === 0) {
    const winner = getWinner(state.board);
    return {
      ...state,
      phase: 'over',
      winner,
      message: winner === 'draw' ? '和局' : winner === 'black' ? '黑方勝' : '白方勝',
    };
  }
  return passTurn({
    ...state,
    currentTurn: nextTurn,
    message: nextTurn === 'black' ? '黑方無合法手，跳過' : '白方無合法手，跳過',
  });
}

export default function App() {
  const [menuView, setMenuView] = useState<MenuView>('home');
  const [playMode, setPlayMode] = useState<PlayMode | null>(null);
  const [playerSide, setPlayerSide] = useState<Piece>('black');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [seriesLength, setSeriesLength] = useState<SeriesLength>(() => loadSeriesLength());
  const setSeriesLengthAndRemember = (n: SeriesLength) => {
    setSeriesLength(n);
    saveSeriesLength(n);
  };
  const [series, setSeries] = useState<SeriesMatch | null>(null);
  const [ladderIndex, setLadderIndex] = useState(0);
  const [ladder, setLadder] = useState<LadderProgress>(() => loadLadder());
  const [puzzle, setPuzzle] = useState<PuzzleRuntime | null>(null);
  const [puzzlePlies, setPuzzlePlies] = useState(0);
  const [puzzleFailed, setPuzzleFailed] = useState(false);
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  const [puzzleUsedHint, setPuzzleUsedHint] = useState(false);
  const [puzzleUsedUndo, setPuzzleUsedUndo] = useState(false);
  const [lastPuzzleStars, setLastPuzzleStars] = useState<PuzzleStars | null>(null);
  const [puzzleRefutation, setPuzzleRefutation] = useState<PuzzleRefutation | null>(null);

  const [state, setState] = useState<GameState>(getInitialState);
  const [showRules, setShowRules] = useState(false);
  const [rulesInitialTab, setRulesInitialTab] = useState<'origin' | 'rules'>('origin');
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [tacticalVision, setTacticalVision] = useState(false);
  const [cursorCell, setCursorCell] = useState<[number, number] | null>(null);
  const [hoveredCell, setHoveredCell] = useState<[number, number] | null>(null);

  const [lastMove, setLastMove] = useState<[number, number] | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [hintCell, setHintCell] = useState<[number, number] | null>(null);
  const [flipCells, setFlipCells] = useState<Set<string>>(new Set());
  const [cascadeMap, setCascadeMap] = useState<Map<string, CascadeStep>>(new Map());
  const [recentCornerLocked, setRecentCornerLocked] = useState<string | null>(null);
  const [comboBanner, setComboBanner] = useState<string | null>(null);
  const [reviewLog, setReviewLog] = useState<PlacedMove[]>([]);
  const [review, setReview] = useState<GameReview | null>(null);

  const [winStreak, setWinStreak] = useState(() => readStoredInt(STREAK_KEY));
  const [bestStreak, setBestStreak] = useState(() => readStoredInt(BEST_STREAK_KEY));
  const [bestMargin, setBestMargin] = useState(() => readStoredInt(MARGIN_KEY));

  const botScheduled = useRef(false);
  const prevPhaseRef = useRef<GamePhase>('playing');
  const statsRecordedRef = useRef(false);
  const flipTimer = useRef<number | null>(null);
  const cornerTimer = useRef<number | null>(null);
  const comboTimer = useRef<number | null>(null);
  const cascadeAudioTimers = useRef<number[]>([]);
  const boardShellRef = useRef<HTMLDivElement | null>(null);

  // Clean up all timers on unmount
  useEffect(() => {
    return () => {
      if (flipTimer.current) window.clearTimeout(flipTimer.current);
      if (cornerTimer.current) window.clearTimeout(cornerTimer.current);
      if (comboTimer.current) window.clearTimeout(comboTimer.current);
      for (const t of cascadeAudioTimers.current) window.clearTimeout(t);
    };
  }, []);

  const placePieceFx = useCallback((r: number, c: number) => {
    const cell = boardShellRef.current?.querySelector(`[data-reversi-cell="${r},${c}"]`);
    haptic('place');
    particles('dust', { el: cell ?? boardShellRef.current });
  }, []);

  const celebrateWin = useCallback(() => {
    haptic('win');
    particles('confetti', { el: boardShellRef.current, strength: 1.1 });
    shake(boardShellRef.current, 0.95);
  }, []);

  const activeOpponent =
    playMode === 'ladder' ? opponentByIndex(ladderIndex) : undefined;
  const botStyle = activeOpponent?.style;
  const botDifficulty = activeOpponent?.difficulty ?? difficulty;

  const legalMoves = state.phase === 'playing' ? getLegalMoves(state.board, state.currentTurn) : [];
  const legalSet = new Set(legalMoves.map(([r, c]) => `${r},${c}`));
  const { black, white } = countPieces(state.board);

  const flipsMap = useMemo(
    () => calculateFlipsMap(state.board, state.currentTurn),
    [state.board, state.currentTurn],
  );

  const stabilityAnalysis = useMemo(
    () => calculateStability(state.board),
    [state.board],
  );

  const cpuColor: Piece = playerSide === 'black' ? 'white' : 'black';
  const puzzleOpp: Piece | null =
    playMode === 'puzzle' && puzzle ? (puzzle.side === 'black' ? 'white' : 'black') : null;
  const isBotTurn =
    (playMode === 'bot' || playMode === 'ladder' || (playMode === 'puzzle' && puzzleOpp !== null)) &&
    state.phase === 'playing' &&
    !puzzleFailed &&
    !puzzleSolved &&
    state.currentTurn === (puzzleOpp ?? cpuColor);

  const humanSide = playMode === 'puzzle' && puzzle ? puzzle.side : playerSide;
  const isHumanTurn =
    playMode === 'two' ||
    ((playMode === 'bot' || playMode === 'ladder' || playMode === 'puzzle') &&
      state.currentTurn === humanSide);
  const humanCanClick =
    state.phase === 'playing' && isHumanTurn && !isBotTurn && !puzzleFailed;
  const showLegalHints = humanCanClick;
  const canUndo = history.length > 0 && !isBotTurn && (state.phase === 'playing' || puzzleFailed);
  const canHint = humanCanClick && legalMoves.length > 0;

  const activeFocusCell = hoveredCell ?? cursorCell;

  const previewFlips = useMemo(() => {
    if (!activeFocusCell || !humanCanClick) return new Set<string>();
    const [r, c] = activeFocusCell;
    if (!legalSet.has(`${r},${c}`)) return new Set<string>();
    const flips = getFlips(state.board, r, c, state.currentTurn);
    return new Set(flips.map(([fr, fc]) => `${fr},${fc}`));
  }, [activeFocusCell, humanCanClick, legalSet, state.board, state.currentTurn]);

  const teach =
    state.phase === 'playing' && playMode !== 'puzzle'
      ? teachingHint(state.board, state.currentTurn)
      : puzzle
        ? { id: 'puzzle-tip', title: puzzle.title, detail: puzzle.tip, cells: undefined as [number, number][] | undefined }
        : null;
  const teachCells = new Set((teach?.cells ?? []).map(([r, c]) => `${r},${c}`));

  const executeCascadeMove = useCallback(
    (r: number, c: number, color: Piece): Board => {
      const wave = calculateCascadeWave(state.board, r, c, color);
      const nextBoard = applyMove(state.board, r, c, color);
      const isCorner = wave.isCorner;

      // 1. Tactile Drop Impact Audio & Particle Juice
      playTactileDrop(isCorner);
      placePieceFx(r, c);

      // 2. Corner Golden Fortress Lock
      if (isCorner) {
        playGoldenFortressChime();
        setRecentCornerLocked(`${r},${c}`);
        if (cornerTimer.current) window.clearTimeout(cornerTimer.current);
        cornerTimer.current = window.setTimeout(() => setRecentCornerLocked(null), 850);
        const cellEl = boardShellRef.current?.querySelector(`[data-reversi-cell="${r},${c}"]`);
        particles('confetti', { el: cellEl ?? boardShellRef.current, strength: 0.85 });
        shake(boardShellRef.current, 0.6);
      }

      // 3. Domino Cascade Wave Flips
      if (wave.items.length > 0) {
        const stepMap = new Map<string, CascadeStep>();
        const flipKeys = new Set<string>();
        for (const item of wave.items) {
          stepMap.set(item.key, { stepIndex: item.stepIndex, delayMs: item.delayMs });
          flipKeys.add(item.key);
        }
        setCascadeMap(stepMap);
        setFlipCells(flipKeys);

        // Cancel previous wave audio timers
        for (const t of cascadeAudioTimers.current) window.clearTimeout(t);
        cascadeAudioTimers.current = [];

        // Sequential ascending musical pitch & sparkle wave
        wave.itemsByStep.forEach((stepItems, s) => {
          const timer = window.setTimeout(() => {
            playCascadeNote(s, wave.maxStep + 1);
            haptic('tap');
            for (const item of stepItems) {
              const el = boardShellRef.current?.querySelector(
                `[data-reversi-cell="${item.r},${item.c}"]`,
              );
              particles('sparkle', { el: el ?? boardShellRef.current, strength: 0.35 });
            }
          }, s * 70);
          cascadeAudioTimers.current.push(timer);
        });

        // Combo title announcement & fanfare
        if (wave.comboTitle) {
          setComboBanner(wave.comboTitle);
          if (comboTimer.current) window.clearTimeout(comboTimer.current);
          comboTimer.current = window.setTimeout(() => setComboBanner(null), 1800);
          if (wave.totalFlips >= 5) {
            const fanfareTimer = window.setTimeout(() => {
              playCascadeComboFanfare(wave.totalFlips);
            }, wave.maxStep * 70 + 80);
            cascadeAudioTimers.current.push(fanfareTimer);
          }
        }

        const totalDuration = wave.maxStep * 70 + FLIP_MS;
        if (flipTimer.current) window.clearTimeout(flipTimer.current);
        flipTimer.current = window.setTimeout(() => {
          setFlipCells(new Set());
          setCascadeMap(new Map());
        }, totalDuration);
      }

      return nextBoard;
    },
    [state.board, placePieceFx],
  );

  const pushHistory = useCallback(() => {
    setHistory((h) => [...h, { state, lastMove, reviewLog, puzzlePlies }]);
  }, [state, lastMove, reviewLog, puzzlePlies]);

  const applyMoveAndAdvance = useCallback(
    (nextBoard: Board, nextTurn: Piece, nextMessage: string) => {
      const nextLegal = getLegalMoves(nextBoard, nextTurn);
      if (nextLegal.length > 0) {
        setState({
          board: nextBoard,
          currentTurn: nextTurn,
          phase: 'playing',
          winner: null,
          message: nextMessage,
        });
        return;
      }
      const otherTurn: Piece = nextTurn === 'black' ? 'white' : 'black';
      const otherLegal = getLegalMoves(nextBoard, otherTurn);
      if (otherLegal.length === 0) {
        const winner = getWinner(nextBoard);
        setState({
          board: nextBoard,
          currentTurn: nextTurn,
          phase: 'over',
          winner,
          message: winner === 'draw' ? '和局' : winner === 'black' ? '黑方勝' : '白方勝',
        });
        return;
      }
      setState({
        board: nextBoard,
        currentTurn: otherTurn,
        phase: 'playing',
        winner: null,
        message:
          nextTurn === 'black'
            ? '黑方無合法手，跳過；白方下子'
            : '白方無合法手，跳過；黑方下子',
      });
    },
    [],
  );

  const finishPuzzleSuccess = useCallback(
    (finalBoard: Board) => {
      const stars = ratePuzzleAttempt({
        usedHint: puzzleUsedHint,
        usedUndo: puzzleUsedUndo,
      });
      setLastPuzzleStars(stars);
      setPuzzleSolved(true);
      setState((s) => ({
        ...s,
        board: finalBoard,
        phase: 'over',
        winner: getWinner(finalBoard),
        message: `謎題完成！${formatStars(stars)}`,
      }));
      playWin();
      celebrateWin();
      if (puzzle) {
        setLadder((prev) => {
          const next = applyPuzzleSolve(prev, puzzle.id, stars);
          saveLadder(next);
          return next;
        });
      }
    },
    [puzzle, puzzleUsedHint, puzzleUsedUndo, celebrateWin],
  );

  const failPuzzle = useCallback((msg: string) => {
    setPuzzleFailed(true);
    setState((s) => ({
      ...s,
      phase: 'over',
      winner: null,
      message: msg,
    }));
    playLose();
  }, []);

  // Bot / puzzle reply
  useEffect(() => {
    if (!isBotTurn || showRules || showAnalysis || showShortcutsModal || botScheduled.current) return;
    botScheduled.current = true;
    const timer = window.setTimeout(() => {
      const botColor: Piece =
        playMode === 'puzzle' && puzzle
          ? puzzle.side === 'black'
            ? 'white'
            : 'black'
          : cpuColor;
      const moves = getLegalMoves(state.board, botColor);
      if (moves.length === 0) {
        setState((s) => passTurn(s));
        botScheduled.current = false;
        return;
      }

      let best: [number, number] | null = null;
      if (playMode === 'puzzle') {
        best = bestExactReply(state.board, botColor);
      } else {
        best = getBestMove(state.board, botColor, botDifficulty, botStyle);
      }
      if (!best) {
        setState((s) => passTurn(s));
        botScheduled.current = false;
        return;
      }
      const [r, c] = best;
      const nextBoard = executeCascadeMove(r, c, botColor);
      setLastMove([r, c]);
      setReviewLog((log) => appendReviewMove(log, state.board, botColor, [r, c], false));
      const nextTurn: Piece = botColor === 'black' ? 'white' : 'black';
      const nextMessage =
        playMode === 'puzzle'
          ? '輪到你下子'
          : nextTurn === playerSide
            ? '輪到你下子'
            : '電腦思考中…';
      applyMoveAndAdvance(nextBoard, nextTurn, nextMessage);
      botScheduled.current = false;
    }, BOT_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      botScheduled.current = false;
    };
  }, [
    isBotTurn,
    showRules,
    showAnalysis,
    showShortcutsModal,
    state.board,
    state.currentTurn,
    playMode,
    puzzle,
    cpuColor,
    botDifficulty,
    botStyle,
    playerSide,
    applyMoveAndAdvance,
    executeCascadeMove,
  ]);

  // End-of-game: audio, streaks, ladder, series, review
  useEffect(() => {
    if (state.phase !== 'over' || prevPhaseRef.current === 'over') {
      prevPhaseRef.current = state.phase;
      return;
    }
    prevPhaseRef.current = state.phase;

    if (playMode === 'puzzle') {
      return;
    }

    if (state.winner && state.winner !== 'draw') {
      celebrateWin();
    }

    const vsCpu = playMode === 'bot' || playMode === 'ladder';
    if (vsCpu && state.winner && state.winner !== 'draw') {
      if (state.winner === playerSide) playWin();
      else playLose();
    }

    if (vsCpu && !statsRecordedRef.current) {
      statsRecordedRef.current = true;
      const margin = Math.abs(black - white);
      const playerWon = state.winner === playerSide;
      const drawn = state.winner === 'draw' || state.winner === null;

      if (playerWon) {
        setWinStreak((s) => {
          const next = s + 1;
          writeStoredInt(STREAK_KEY, next);
          setBestStreak((best) => {
            const nb = Math.max(best, next);
            if (nb !== best) writeStoredInt(BEST_STREAK_KEY, nb);
            return nb;
          });
          return next;
        });
        setBestMargin((m) => {
          const next = Math.max(m, margin);
          writeStoredInt(MARGIN_KEY, next);
          return next;
        });
      } else if (!drawn) {
        setWinStreak(0);
        writeStoredInt(STREAK_KEY, 0);
      }

      if (playMode === 'ladder') {
        setLadder((prev) => {
          if (playerWon) {
            const { progress } = applyLadderWin(prev, ladderIndex);
            saveLadder(progress);
            return progress;
          }
          const progress = applyLadderLoss(prev, ladderIndex);
          saveLadder(progress);
          return progress;
        });
      }

      if (series && !series.over) {
        const result = drawn ? 'draw' : playerWon ? 'player' : 'cpu';
        setSeries((s) => (s ? applySeriesResult(s, result) : s));
      }
    }

    if (vsCpu || playMode === 'two') {
      setReview(buildGameReview(reviewLog));
    }
  }, [
    state.phase,
    state.winner,
    playMode,
    playerSide,
    black,
    white,
    ladderIndex,
    series,
    reviewLog,
    celebrateWin,
  ]);

  const handleCellClick = useCallback(
    (r: number, c: number) => {
      if (state.phase !== 'playing' || isBotTurn || puzzleFailed) return;
      if (playMode === 'bot' || playMode === 'ladder') {
        if (state.currentTurn !== playerSide) return;
      }
      if (playMode === 'puzzle' && puzzle) {
        if (state.currentTurn !== puzzle.side || puzzlePlies >= puzzle.maxPlies) return;
      }
      if (!legalSet.has(`${r},${c}`)) return;

      if (playMode === 'puzzle' && puzzle) {
        const ok = isOptimalMove(state.board, puzzle.side, [r, c], puzzle.goal);
        if (!ok) {
          pushHistory();
          const refutation = getPuzzleCounterRefutation(state.board, [r, c], puzzle.side);
          if (refutation) {
            setLastMove(refutation.counterMove);
            setPuzzleRefutation(refutation);
            const refAlg = toAlgebraic(refutation.counterMove[0], refutation.counterMove[1]);
            failPuzzle(`你下在 ${toAlgebraic(r, c)}，對手回應 ${refAlg}，使你無法達成目標。`);
            setState((s) => ({
              ...s,
              board: refutation.boardAfterRefutation,
            }));
          } else {
            const nextBoard = executeCascadeMove(r, c, puzzle.side);
            setLastMove([r, c]);
            setPuzzleRefutation(null);
            failPuzzle('這手無法達成目標。再試一次！');
            setState((s) => ({ ...s, board: nextBoard }));
          }
          return;
        }
        setPuzzleRefutation(null);
      }

      pushHistory();
      setHintCell(null);
      const color = state.currentTurn;
      const nextBoard = executeCascadeMove(r, c, color);
      setLastMove([r, c]);
      setCursorCell([r, c]);
      setReviewLog((log) => appendReviewMove(log, state.board, color, [r, c], true));

      if (playMode === 'puzzle' && puzzle) {
        const nextPlies = puzzlePlies + 1;
        setPuzzlePlies(nextPlies);

        const playerLegal = getLegalMoves(nextBoard, puzzle.side);
        const opp = puzzle.side === 'black' ? 'white' : 'black';
        const oppLegal = getLegalMoves(nextBoard, opp);
        const terminal = playerLegal.length === 0 && oppLegal.length === 0;

        if (terminal) {
          const winner = getWinner(nextBoard);
          const start = solveExact(puzzle.board, puzzle.side);
          const { black: b, white: w } = countPieces(nextBoard);
          const diff = puzzle.side === 'black' ? b - w : w - b;
          const solved =
            puzzle.goal === 'win'
              ? winner === puzzle.side
              : puzzle.goal === 'draw'
                ? winner === 'draw'
                : diff === start.score;
          if (solved) finishPuzzleSuccess(nextBoard);
          else failPuzzle('終局未達目標。');
          return;
        }

        const nextTurn: Piece = color === 'black' ? 'white' : 'black';
        applyMoveAndAdvance(nextBoard, nextTurn, '電腦應手…');
        return;
      }

      const nextTurn: Piece = color === 'black' ? 'white' : 'black';
      const nextMessage =
        playMode === 'bot' || playMode === 'ladder'
          ? nextTurn === playerSide
            ? '輪到你下子'
            : '電腦思考中…'
          : nextTurn === 'black'
            ? '黑方下子'
            : '白方下子';
      applyMoveAndAdvance(nextBoard, nextTurn, nextMessage);
    },
    [
      state.phase,
      state.currentTurn,
      state.board,
      isBotTurn,
      playMode,
      playerSide,
      puzzle,
      puzzlePlies,
      puzzleFailed,
      legalSet,
      applyMoveAndAdvance,
      pushHistory,
      executeCascadeMove,
      failPuzzle,
      finishPuzzleSuccess,
    ],
  );

  // Puzzle: after game becomes terminal via bot replies, check goal
  useEffect(() => {
    if (playMode !== 'puzzle' || !puzzle || puzzleFailed || puzzleSolved) return;
    if (state.phase !== 'over') {
      // Check after automatic passes and replies, only when another player move is needed.
      if (state.currentTurn === puzzle.side && legalMoves.length && puzzlePlies >= puzzle.maxPlies) {
        failPuzzle('手數用盡，尚未達成目標。');
      }
      return;
    }
    const winner = state.winner;
    const { black: b, white: w } = countPieces(state.board);
    const diff = puzzle.side === 'black' ? b - w : w - b;
    const start = solveExact(puzzle.board, puzzle.side);
    let ok = false;
    if (puzzle.goal === 'win') ok = winner === puzzle.side;
    else if (puzzle.goal === 'draw') ok = winner === 'draw';
    else ok = diff === start.score;
    if (ok) {
      finishPuzzleSuccess(state.board);
    } else if (!puzzleFailed) {
      failPuzzle('終局未達目標。');
    }
  }, [
    playMode,
    puzzle,
    puzzleFailed,
    puzzleSolved,
    puzzlePlies,
    state.currentTurn,
    legalMoves.length,
    state.phase,
    state.winner,
    state.board,
    failPuzzle,
    finishPuzzleSuccess,
  ]);

  const handlePass = useCallback(() => {
    if (state.phase !== 'playing' || legalMoves.length > 0) return;
    if ((playMode === 'bot' || playMode === 'ladder') && state.currentTurn !== playerSide) return;
    if (playMode === 'puzzle' && puzzle && state.currentTurn !== puzzle.side) return;
    pushHistory();
    setHintCell(null);
    setState((s) => passTurn(s));
  }, [state.phase, state.currentTurn, legalMoves.length, playMode, playerSide, puzzle, pushHistory]);

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState(prev.state);
    setLastMove(prev.lastMove);
    setReviewLog(prev.reviewLog);
    setPuzzlePlies(prev.puzzlePlies);
    setPuzzleFailed(false);
    setPuzzleSolved(false);
    setPuzzleRefutation(null);
    setLastPuzzleStars(null);
    if (playMode === 'puzzle') setPuzzleUsedUndo(true);
    setHintCell(null);
    setReview(null);
    setFlipCells(new Set());
    setCascadeMap(new Map());
    setRecentCornerLocked(null);
    setComboBanner(null);
    if (flipTimer.current) window.clearTimeout(flipTimer.current);
    if (cornerTimer.current) window.clearTimeout(cornerTimer.current);
    if (comboTimer.current) window.clearTimeout(comboTimer.current);
    for (const t of cascadeAudioTimers.current) window.clearTimeout(t);
    cascadeAudioTimers.current = [];
    botScheduled.current = false;
    statsRecordedRef.current = false;
    prevPhaseRef.current = 'playing';
  }, [history, canUndo, playMode]);

  const handleHint = useCallback(() => {
    if (state.phase !== 'playing' || isBotTurn) return;
    if ((playMode === 'bot' || playMode === 'ladder') && state.currentTurn !== playerSide) return;
    if (playMode === 'puzzle' && puzzle) {
      const solved = solveExact(state.board, puzzle.side);
      if (solved.bestMove) {
        setHintCell(solved.bestMove);
        setCursorCell(solved.bestMove);
        setPuzzleUsedHint(true);
      }
      return;
    }
    if (legalMoves.length === 0) return;
    const best = getBestMove(state.board, state.currentTurn, 'hard');
    if (best) {
      setHintCell(best);
      setCursorCell(best);
    }
  }, [state.phase, state.board, state.currentTurn, isBotTurn, playMode, playerSide, puzzle, legalMoves.length]);

  const backToMenu = useCallback(() => {
    setPlayMode(null);
    setMenuView('home');
    setShowAnalysis(false);
    setPuzzle(null);
    setSeries(null);
    setState(getInitialState());
    setLastMove(null);
    setCursorCell(null);
    setHoveredCell(null);
    setHistory([]);
    setHintCell(null);
    setFlipCells(new Set());
    setReviewLog([]);
    setReview(null);
    setPuzzlePlies(0);
    setPuzzleFailed(false);
    setPuzzleSolved(false);
    setPuzzleRefutation(null);
    setPuzzleUsedHint(false);
    setPuzzleUsedUndo(false);
    setLastPuzzleStars(null);
    botScheduled.current = false;
    statsRecordedRef.current = false;
    prevPhaseRef.current = 'playing';
  }, []);

  const startTwoPlayer = useCallback(() => {
    setPlayMode('two');
    setSeries(null);
    setState(getInitialState());
    setHistory([]);
    setHintCell(null);
    setCursorCell(null);
    setHoveredCell(null);
    setLastMove(null);
    setReviewLog([]);
    setReview(null);
    statsRecordedRef.current = false;
    prevPhaseRef.current = 'playing';
  }, []);

  const startVsBot = useCallback(
    (side: Piece) => {
      setPlayMode('bot');
      setPlayerSide(side);
      setSeries(createSeries(seriesLength));
      setState(getInitialState());
      setHistory([]);
      setHintCell(null);
      setCursorCell(null);
      setHoveredCell(null);
      setLastMove(null);
      setReviewLog([]);
      setReview(null);
      botScheduled.current = false;
      statsRecordedRef.current = false;
      prevPhaseRef.current = 'playing';
    },
    [seriesLength],
  );

  const startLadder = useCallback(
    (index: number, side: Piece) => {
      setPlayMode('ladder');
      setLadderIndex(index);
      setPlayerSide(side);
      setSeries(createSeries(seriesLength));
      setState(getInitialState());
      setHistory([]);
      setHintCell(null);
      setCursorCell(null);
      setHoveredCell(null);
      setLastMove(null);
      setReviewLog([]);
      setReview(null);
      botScheduled.current = false;
      statsRecordedRef.current = false;
      prevPhaseRef.current = 'playing';
    },
    [seriesLength],
  );

  const startPuzzle = useCallback(
    (index: number) => {
      const p = getPuzzle(index);
      if (!p) return;
      if (!isPuzzleUnlocked(index, ladder) && !isPuzzleUnlocked(index, loadLadder())) return;
      setPlayMode('puzzle');
      setPuzzle(p);
      setPlayerSide(p.side);
      setSeries(null);
      setPuzzlePlies(0);
      setPuzzleFailed(false);
      setPuzzleSolved(false);
      setPuzzleRefutation(null);
      setPuzzleUsedHint(false);
      setPuzzleUsedUndo(false);
      setLastPuzzleStars(null);
      setState(getInitialState(p.board, p.side));
      setHistory([]);
      setHintCell(null);
      setCursorCell(null);
      setHoveredCell(null);
      setLastMove(null);
      setReviewLog([]);
      setReview(null);
      botScheduled.current = false;
      statsRecordedRef.current = false;
      prevPhaseRef.current = 'playing';
    },
    [ladder],
  );

  const replaySame = useCallback(() => {
    statsRecordedRef.current = false;
    prevPhaseRef.current = 'playing';
    setReview(null);
    setReviewLog([]);
    setHistory([]);
    setHintCell(null);
    setCursorCell(null);
    setHoveredCell(null);
    setLastMove(null);
    setFlipCells(new Set());
    botScheduled.current = false;

    if (playMode === 'puzzle' && puzzle) {
      setPuzzlePlies(0);
      setPuzzleFailed(false);
      setPuzzleSolved(false);
      setPuzzleRefutation(null);
      setPuzzleUsedHint(false);
      setPuzzleUsedUndo(false);
      setLastPuzzleStars(null);
      setState(getInitialState(puzzle.board, puzzle.side));
      return;
    }

    if (series && series.over) {
      setSeries(createSeries(series.length));
    }

    setState(getInitialState());
  }, [playMode, puzzle, series]);

  // Physical Keyboard Matrix Navigation & Hotkeys
  useEffect(() => {
    if (playMode === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (showRules || showShortcutsModal || showAnalysis) {
        if (e.key === 'Escape') {
          setShowRules(false);
          setShowShortcutsModal(false);
          setShowAnalysis(false);
        }
        return;
      }

      // Preserve browser shortcuts and native form/button keyboard controls.
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if ((e.key === 'Enter' || e.key === ' ') && target?.closest('button, a, [role="button"]')) return;

      if (e.key === '?' || e.key === '/') {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
        return;
      }

      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        setTacticalVision((v) => !v);
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        if (canHint) handleHint();
        return;
      }

      if (e.key === 'z' || e.key === 'Z' || e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        if (canUndo) handleUndo();
        return;
      }

      if (e.key === 'p' || e.key === 'P') {
        if (humanCanClick && legalMoves.length === 0) {
          e.preventDefault();
          handlePass();
        }
        return;
      }

      // WASD / Arrow Navigation
      const isArrow = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key);
      const isWASD = ['w', 'a', 's', 'd', 'W', 'A', 'S', 'D'].includes(e.key);

      if (isArrow || isWASD) {
        e.preventDefault();
        setCursorCell((curr) => {
          let r = curr ? curr[0] : 3;
          let c = curr ? curr[1] : 3;
          if (!curr && legalMoves.length > 0) {
            return legalMoves[0];
          }
          if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
            r = (r - 1 + 8) % 8;
          } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
            r = (r + 1) % 8;
          } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
            c = (c - 1 + 8) % 8;
          } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
            c = (c + 1) % 8;
          }
          return [r, c];
        });
        return;
      }

      if (e.key === ' ' || e.key === 'Enter') {
        if (cursorCell && humanCanClick && legalSet.has(`${cursorCell[0]},${cursorCell[1]}`)) {
          e.preventDefault();
          handleCellClick(cursorCell[0], cursorCell[1]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    playMode,
    showRules,
    showShortcutsModal,
    showAnalysis,
    canHint,
    handleHint,
    canUndo,
    handleUndo,
    humanCanClick,
    legalMoves.length,
    handlePass,
    cursorCell,
    legalSet,
    handleCellClick,
  ]);

  useEffect(() => {
    if (state.phase !== 'over' || showRules || showShortcutsModal || showAnalysis) return;
    const handleOverKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if ((e.key === ' ' || e.key === 'Enter') && (e.target as HTMLElement)?.closest('button, a')) return;
      if (puzzleFailed && canUndo && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (playMode === 'puzzle' && puzzleSolved && puzzle && puzzle.index < PUZZLES.length - 1) {
          startPuzzle(puzzle.index + 1);
          return;
        }
        replaySame();
      }
    };
    window.addEventListener('keydown', handleOverKeyDown, true);
    return () => window.removeEventListener('keydown', handleOverKeyDown, true);
  }, [state.phase, showRules, showShortcutsModal, showAnalysis, playMode, puzzleSolved, puzzleFailed, canUndo, handleUndo, puzzle, startPuzzle, replaySame]);

  // Subtle coordinate & flip readout for hovered/focused cell
  const reticleReadout = useMemo(() => {
    if (!activeFocusCell) return null;
    const [r, c] = activeFocusCell;
    const alg = toAlgebraic(r, c);
    const cell = state.board[r][c];
    const isLegal = legalSet.has(`${r},${c}`);
    const flips = flipsMap.get(`${r},${c}`);
    const risk = getCellRiskType(state.board, r, c);

    if (cell) {
      return {
        alg,
        text: cell === 'black' ? '黑子' : '白子',
        tone: 'text-[#b59e80] border-[#d5b27a]/18 bg-[#1a110b]/75',
      };
    }

    if (isLegal) {
      const riskNote =
        risk === 'corner'
          ? ' · 角位'
          : risk === 'x-square'
            ? ' · X 格'
            : risk === 'c-square'
              ? ' · C 格'
              : '';
      return {
        alg,
        text: `翻轉 ${flips} 枚${riskNote}`,
        tone:
          risk === 'corner'
            ? 'text-[#f3d495] border-[#d5b27a]/55 bg-[#362313]/85'
            : risk === 'x-square'
              ? 'text-rose-200 border-rose-400/45 bg-rose-950/75'
              : 'text-[#e9d8bc] border-[#d5b27a]/35 bg-[#193b29]/85',
      };
    }

    return null;
  }, [activeFocusCell, state.board, legalSet, flipsMap]);

  if (playMode === null) {
    return (
      <MenuScreen
        view={menuView}
        setView={setMenuView}
        showRules={showRules}
        setShowRules={setShowRules}
        difficulty={difficulty}
        setDifficulty={setDifficulty}
        seriesLength={seriesLength}
        setSeriesLength={setSeriesLengthAndRemember}
        ladder={ladder}
        puzzles={PUZZLES}
        winStreak={winStreak}
        bestStreak={bestStreak}
        bestMargin={bestMargin}
        onTwoPlayer={startTwoPlayer}
        onStartBot={startVsBot}
        onStartLadder={startLadder}
        onStartPuzzle={startPuzzle}
      />
    );
  }

  let statusMessage = state.message;
  if (playMode === 'puzzle' && puzzle) {
    if (puzzleFailed) statusMessage = state.message;
    else if (puzzleSolved) statusMessage = '謎題完成！';
    else if (isBotTurn) statusMessage = '對手應手…';
    else statusMessage = `${describePuzzleObjective(puzzle)} · 已用 ${puzzlePlies}/${puzzle.maxPlies} 手`;
  } else if ((playMode === 'bot' || playMode === 'ladder') && state.phase === 'playing') {
    statusMessage = isBotTurn
      ? '電腦思考中…'
      : state.currentTurn === playerSide
        ? legalMoves.length > 0
          ? '輪到你下子'
          : '無合法手，請按 Pass'
        : state.message;
  }

  const gameOverMessage = (() => {
    if (playMode === 'puzzle') {
      if (puzzleSolved) return '謎題完成';
      if (puzzleFailed) return '挑戰失敗';
      return state.message;
    }
    if ((playMode === 'bot' || playMode === 'ladder') && state.winner) {
      if (state.winner === 'draw') return '和局';
      return state.winner === playerSide ? '你贏了' : '電腦贏了';
    }
    if (state.winner === 'draw') return '和局';
    if (state.winner === 'black') return '黑方獲勝';
    if (state.winner === 'white') return '白方獲勝';
    return '對局結束';
  })();

  const resultVariant =
    playMode === 'puzzle'
      ? puzzleSolved
        ? 'win'
        : 'lose'
      : playMode !== 'two' && state.winner && state.winner !== 'draw'
        ? state.winner === playerSide
          ? 'win'
          : 'lose'
        : 'neutral';

  const endMargin = Math.abs(black - white);
  const seriesDone = series?.over ?? false;

  const blackLabel = playMode !== 'two' && humanSide === 'black' ? '你 (黑)' : '黑方';
  const whiteLabel = playMode !== 'two' && humanSide === 'white' ? '你 (白)' : '白方';

  return (
    <div className="rv-tabletop-stage min-h-screen text-[#f4ead8] flex flex-col items-center px-3 pt-2.5 pb-4 sm:px-5 sm:pt-3 sm:pb-5 min-w-0 overflow-x-hidden">
      <BackToMenu onBackToTitle={backToMenu} />

      {/* Minimal Top Bar — clears fixed BackToMenu on desktop, sits cleanly below on mobile */}
      <header className="w-full max-w-[1160px] sm:pl-[234px] flex items-center justify-between gap-2 min-h-[44px] mb-2 sm:mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="rv-serif text-lg sm:text-xl font-bold tracking-wide text-[#faf2e3] whitespace-nowrap">
            黑白棋
          </h1>
          {playMode === 'two' && (
            <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#2a1c12]/90 border border-[#d5b27a]/28 text-[11px] sm:text-xs text-[#e5cfa9] font-medium whitespace-nowrap">
              雙人對局
            </span>
          )}
          {playMode === 'bot' && (
            <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#16422c]/90 border border-[#d5b27a]/35 text-[11px] sm:text-xs text-[#f0dfc2] font-medium whitespace-nowrap">
              電腦・{DIFFICULTY_LABELS[difficulty]}
            </span>
          )}
          {playMode === 'ladder' && activeOpponent && (
            <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#2a1c12]/90 border border-[#d5b27a]/35 text-[11px] sm:text-xs font-semibold text-[#f3dfb8] whitespace-nowrap">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: activeOpponent.accent }}
                aria-hidden="true"
              />
              {activeOpponent.name}
            </span>
          )}
          {playMode === 'puzzle' && puzzle && (
            <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#2a1c12]/90 border border-[#d5b27a]/35 text-[11px] sm:text-xs text-[#f0dfc2] font-medium whitespace-nowrap">
              殘局 {puzzle.index + 1} · {puzzle.title}
            </span>
          )}

          {/* Compact inline difficulty selector on desktop in Bot mode */}
          {playMode === 'bot' && (
            <div
              className="hidden md:inline-flex items-center gap-1 ml-1 p-0.5 rounded-full bg-[#1a110b]/80 border border-[#d5b27a]/20"
              role="group"
              aria-label="電腦難度"
            >
              {DIFFICULTIES.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDifficulty(id)}
                  aria-pressed={difficulty === id}
                  title={DIFFICULTY_BLURBS[id]}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                    difficulty === id
                      ? 'bg-[#4f311c] text-[#fdf4e4] border border-[#d5b27a]/50'
                      : 'text-[#b59d7d] hover:text-[#f2e5cf]'
                  }`}
                >
                  {DIFFICULTY_LABELS[id]}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quiet Top-Right Utility Pair */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAnalysis(true)}
            className={`rv-walnut-pill min-h-[40px] sm:min-h-[42px] px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 touch-manipulation transition-colors cursor-pointer ${
              tacticalVision ? 'border-[#d5b27a]/70 text-[#fbe9c6]' : ''
            }`}
            aria-label="對局分析"
            title="開啟對局分析與戰術透視"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#d5b27a]" />
            <span>對局分析</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRulesInitialTab('origin');
              setShowRules(true);
            }}
            className="rv-walnut-pill min-h-[40px] sm:min-h-[42px] px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 touch-manipulation transition-colors cursor-pointer"
            aria-label="規則圖鑑"
            title="由來、規則與手感設定"
          >
            <ScrollText className="w-3.5 h-3.5 text-[#d5b27a]" />
            <span className="hidden xs:inline sm:inline">規則圖鑑</span>
          </button>
        </div>
      </header>

      {/* Mobile Bot Difficulty Bar */}
      {playMode === 'bot' && (
        <div
          className="flex md:hidden items-center justify-center gap-1.5 mb-2 text-xs"
          role="group"
          aria-label="電腦難度"
        >
          {DIFFICULTIES.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setDifficulty(id)}
              aria-pressed={difficulty === id}
              className={`px-3 py-1 min-h-[34px] rounded-full border text-xs touch-manipulation transition-colors ${
                difficulty === id
                  ? 'bg-[#4f311c] border-[#d5b27a]/65 text-[#fdf4e4] font-semibold'
                  : 'bg-[#1c120c]/85 border-[#d5b27a]/20 text-[#b59d7d]'
              }`}
            >
              {DIFFICULTY_LABELS[id]}
            </button>
          ))}
        </div>
      )}

      {/* Optional Series Line */}
      {series && series.length > 1 && (
        <p className="text-[#e3c286] text-xs mb-1.5 rv-mono">
          {seriesLabel(series.length)} · {seriesScoreLine(series)}
          {seriesDone
            ? series.winner === 'player'
              ? ' · 你拿下系列賽！'
              : series.winner === 'cpu'
                ? ' · 系列賽敗北'
                : ' · 系列賽結束'
            : ` · 第 ${series.gameIndex + 1} 局`}
        </p>
      )}

      {/* Compact Puzzle Objective Banner (only shown in Puzzle Mode) */}
      {playMode === 'puzzle' && puzzle && state.phase === 'playing' && !puzzleRefutation && (
        <div className="w-full max-w-[580px] mb-2 px-3.5 py-1.5 rounded-full bg-[#241811]/90 border border-[#d5b27a]/30 text-center text-xs text-[#e9d8bc]">
          <span className="text-[#e4c180] font-semibold">目標：</span>
          {describePuzzleObjective(puzzle)}（已用 {puzzlePlies}/{puzzle.maxPlies} 手）
        </div>
      )}

      {/* Puzzle Counter-Refutation Alert */}
      {puzzleRefutation && (
        <div className="w-full max-w-[580px] mb-2 py-1.5 px-3.5 rounded-xl bg-rose-950/90 text-rose-100 text-xs font-semibold text-center border border-rose-400/60">
          對手於 {toAlgebraic(puzzleRefutation.counterMove[0], puzzleRefutation.counterMove[1])} 反擊破局！按 R 重試或按 Z 悔棋
        </div>
      )}

      {/* Centerpiece Tabletop Stage: Board Commands Primary Visual Focus */}
      <main className="flex-1 w-full max-w-[1160px] flex flex-col items-center justify-center">
        {/* Mobile/Tablet Twin Recessed Stone Trays */}
        <div className="w-full max-w-[374px] sm:max-w-[580px] flex lg:hidden items-stretch gap-2.5 mb-2.5">
          <StoneTray
            side="black"
            label={blackLabel}
            count={black}
            isActive={state.phase === 'playing' && state.currentTurn === 'black'}
            variant="compact"
          />
          <StoneTray
            side="white"
            label={whiteLabel}
            count={white}
            isActive={state.phase === 'playing' && state.currentTurn === 'white'}
            variant="compact"
          />
        </div>

        {/* Desktop: Symmetrical Carved Walnut Stone Trays Flanking the Board */}
        <div className="w-full flex items-center justify-center gap-6 xl:gap-10 relative">
          <div className="hidden lg:flex flex-col items-center shrink-0">
            <StoneTray
              side="black"
              label={blackLabel}
              subLabel="先手黑子"
              count={black}
              isActive={state.phase === 'playing' && state.currentTurn === 'black'}
              variant="tabletop"
            />
          </div>

          <div className="relative flex items-center justify-center shrink-0">
            {/* Subtle Floating Combo Callout */}
            {comboBanner && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-1 rounded-full bg-[#3a2414]/95 border border-[#e3c07f]/80 text-[#fdf3de] text-xs font-semibold tracking-wide shadow-lg whitespace-nowrap pointer-events-none">
                {comboBanner}
              </div>
            )}

            <BoardGrid
              board={state.board}
              legalSet={legalSet}
              lastMove={lastMove}
              hintCell={hintCell}
              cursorCell={cursorCell}
              refutationCell={puzzleRefutation?.counterMove ?? null}
              flipCells={flipCells}
              cascadeMap={cascadeMap}
              previewFlips={previewFlips}
              teachCells={teachCells}
              showLegalHints={showLegalHints}
              humanCanClick={humanCanClick}
              phasePlaying={state.phase === 'playing'}
              tacticalVision={tacticalVision}
              flipsMap={flipsMap}
              recentCornerLocked={recentCornerLocked}
              stabilityAnalysis={stabilityAnalysis}
              onCellClick={handleCellClick}
              onCellHover={(r, c) => setHoveredCell(r !== null && c !== null ? [r, c] : null)}
              shellRef={boardShellRef}
            />
          </div>

          <div className="hidden lg:flex flex-col items-center shrink-0">
            <StoneTray
              side="white"
              label={whiteLabel}
              subLabel="後手白子"
              count={white}
              isActive={state.phase === 'playing' && state.currentTurn === 'white'}
              variant="tabletop"
            />
          </div>
        </div>

        {/* Quiet Tabletop Status & Action Bar */}
        <div className="w-full max-w-[374px] sm:max-w-[580px] mt-3 flex flex-col items-center gap-2">
          {/* Status Whisper + Optional Focus Coordinate */}
          <div className="w-full flex items-center justify-between gap-2 px-2 min-h-[24px] text-xs">
            <span className="text-[#ccb596] font-medium truncate">{statusMessage}</span>
            {reticleReadout && (
              <span
                className={`rv-mono text-[11px] px-2 py-0.5 rounded-full border shrink-0 ${reticleReadout.tone}`}
              >
                {reticleReadout.alg} · {reticleReadout.text}
              </span>
            )}
          </div>

          {/* Pass Button (only when no legal moves remain for active player) */}
          {state.phase === 'playing' && humanCanClick && legalMoves.length === 0 && (
            <button
              type="button"
              onClick={handlePass}
              className="rv-baize-cta px-6 py-2.5 min-h-[44px] rounded-full text-sm font-semibold shadow-lg cursor-pointer"
            >
              Pass（放棄本回合，按 P）
            </button>
          )}

          {/* Quiet Tactile Tabletop Controls (Undo / Hint / New Game) */}
          <div className="flex items-center justify-center gap-2 sm:gap-2.5 flex-wrap">
            <TouchButton
              label={
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <Undo2 className="w-4 h-4 text-[#d5b27a]" />
                  <span>悔棋</span>
                </span>
              }
              ariaLabel="悔棋"
              title="悔棋 (按 Z)"
              disabled={!canUndo}
              onClick={handleUndo}
              className="rv-walnut-pill px-3.5 py-2 rounded-full inline-flex items-center justify-center transition-colors"
            />
            <TouchButton
              label={
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <Lightbulb className="w-4 h-4 text-[#d5b27a]" />
                  <span>提示</span>
                </span>
              }
              ariaLabel="提示"
              title="走法提示 (按 H)"
              disabled={!canHint}
              onClick={handleHint}
              className="rv-walnut-pill px-3.5 py-2 rounded-full inline-flex items-center justify-center transition-colors"
            />
            <TouchButton
              label={
                <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <RefreshCw className="w-4 h-4 text-[#d5b27a]" />
                  <span>新對局</span>
                </span>
              }
              ariaLabel="新對局"
              title="新對局 (回選單)"
              onClick={backToMenu}
              className="rv-walnut-pill px-3.5 py-2 rounded-full inline-flex items-center justify-center transition-colors"
            />
          </div>
        </div>
      </main>

      {/* Optional Slide-Over Analysis Drawer (collapsed by default) */}
      <AnalysisDrawer
        isOpen={showAnalysis}
        onClose={() => setShowAnalysis(false)}
        board={state.board}
        currentTurn={state.currentTurn}
        blackCount={black}
        whiteCount={white}
        tacticalVision={tacticalVision}
        onToggleTacticalVision={() => setTacticalVision((v) => !v)}
        playMode={playMode}
        playerSide={playerSide}
        difficulty={difficulty}
        activeOpponent={activeOpponent}
        series={series}
        puzzle={puzzle}
        puzzlePlies={puzzlePlies}
        stabilityAnalysis={stabilityAnalysis}
        teachTip={teach ? { title: teach.title, detail: teach.detail } : null}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
      />

      {/* Result Overlay when Game is Over */}
      {state.phase === 'over' && (
        <ResultOverlay
          title={gameOverMessage}
          variant={resultVariant}
          badge={
            playMode === 'puzzle'
              ? puzzleSolved
                ? lastPuzzleStars
                  ? formatStars(lastPuzzleStars)
                  : '過關'
                : '失敗'
              : state.winner === 'draw'
                ? '和局'
                : seriesDone
                  ? '系列賽'
                  : undefined
          }
          subtitle={
            review
              ? review.summary
              : playMode === 'puzzle' && puzzle
                ? puzzleSolved
                  ? `${puzzle.tip}（無提示／無悔棋可拿滿星）`
                  : `${state.message} ${puzzle.tip}`
                : activeOpponent
                  ? state.winner === playerSide
                    ? activeOpponent.catchphrases.lose
                    : activeOpponent.catchphrases.win
                  : undefined
          }
          stats={[
            { label: '黑子', value: black },
            { label: '白子', value: white },
            { label: '勝差', value: endMargin },
            ...(playMode === 'puzzle' && puzzleSolved && lastPuzzleStars
              ? [{ label: '星級', value: formatStars(lastPuzzleStars) }]
              : []),
            ...(series && series.length > 1
              ? [{ label: '系列賽', value: seriesScoreLine(series) }]
              : []),
            ...(review?.mistakes.length
              ? [{ label: '關鍵失誤', value: review.mistakes.length }]
              : []),
            ...(playMode === 'bot' || playMode === 'ladder'
              ? [
                  { label: '連勝', value: winStreak },
                  { label: '最佳連勝', value: bestStreak },
                ]
              : []),
          ]}
          primaryLabel={
            playMode === 'puzzle'
              ? puzzleSolved && puzzle && puzzle.index < PUZZLES.length - 1
                ? '下一題 (Space / Enter / R)'
                : '再試一次 (Space / Enter / R)'
              : series && !series.over
                ? '下一局 (Space / Enter / R)'
                : '再玩一局 (Space / Enter / R)'
          }
          onPrimary={() => {
            if (playMode === 'puzzle' && puzzleSolved && puzzle && puzzle.index < PUZZLES.length - 1) {
              startPuzzle(puzzle.index + 1);
              return;
            }
            replaySame();
          }}
          onSecondary={puzzleFailed && canUndo ? handleUndo : backToMenu}
          secondaryLabel={puzzleFailed && canUndo ? "悔棋 (Z)" : "回到主選單"}
        />
      )}

      {/* Review Box on Game Over */}
      {state.phase === 'over' && review && review.lessons.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,24rem)] pointer-events-none">
          <div className="rv-walnut-panel rounded-xl p-3 text-left text-xs text-[#dfd0b8] pointer-events-auto">
            <p className="font-semibold text-[#e6c384] mb-1">對局複盤</p>
            {review.mistakes.slice(0, 2).map((m) => (
              <p key={`${m.ply}-${m.move.join(',')}`} className="mb-1">
                · {m.reason}
              </p>
            ))}
            {review.lessons.slice(0, 2).map((l) => (
              <p key={l.title} className="text-[#b8a184]">
                <span className="text-[#f0d39a]">{l.title}</span> — {l.detail}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal */}
      <KeyboardShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
      />

      {/* Rules & Origin Lore Modal */}
      {showRules && (
        <RulesModal
          onClose={() => setShowRules(false)}
          initialTab={rulesInitialTab}
        />
      )}
    </div>
  );
}
