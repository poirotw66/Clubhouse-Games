import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { CHECKERS_LORE } from '@clubhouse/shared/lore/cardsBoard';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import {
  playCapture,
  playMove,
  playWin,
  playLose,
  playScore,
} from '@clubhouse/shared/synthAudio';
import type { Board, BotStyle, PieceColor, Move, RulesetId } from './utils/checkersLogic';
import {
  analyzeCheckersTactics,
  boardKey,
  createInitialBoard,
  getLegalMoves,
  getLegalMovesFrom,
  applyMove,
  countPieces,
  getWinner,
  isDarkSquare,
  isProgressMove,
  pickBotMove,
  isCaptureMove,
  captureHopCount,
  getHopSteps,
  getCapturedSquaresForMove,
  RULESETS,
  RULESET_IDS,
  colLabels,
} from './utils/checkersLogic';
import { Board3D } from './components/Board3D';
import { CapturePractice } from './components/CapturePractice';
import {
  ThreatRadarLeft,
  ThreatRadarRight,
  MobileTacticalBar,
} from './components/ThreatRadar';
import { BOARD_THEMES, type BoardThemeId } from './types/checkersThemes';
import {
  playHardwoodClack,
  playShatterStrike,
  playCoronationFanfare,
  playThreatSonar,
  playTactileClick,
} from './utils/checkersAudio';
import { createShatterEvent, type ShatterEvent } from './components/ShatterFx';
import { type CoronationEvent } from './components/CoronationOverlay';
import { getHint } from './utils/hints';
import {
  PUZZLES,
  puzzleBoard,
  isPuzzleUnlocked,
  ratePuzzleStars,
  formatStars,
  sideToMoveLabel,
  type PuzzleDef,
} from './utils/puzzles';
import {
  OPPONENTS,
  getOpponent,
  isOpponentUnlocked,
  type OpponentId,
} from './utils/opponents';
import {
  createMatch,
  applyGameResult,
  MATCH_LENGTHS,
  MATCH_LENGTH_LABELS,
  type MatchLength,
  type MatchState,
} from './utils/match';
import {
  buildReview,
  REVIEW_TAG_LABELS,
  type PlayedPly,
  type ReviewEntry,
} from './utils/review';
import {
  loadProgress,
  saveProgress,
  recordBotWin,
  recordBotLoss,
  recordPuzzleClear,
  recordSeriesWin,
  type CheckersProgress,
  type PuzzleStar,
} from './utils/storage';
/** Puzzle defense: deep, no blunders — forced-win lines stay honest. */
const PUZZLE_BOT_STYLE: BotStyle = {
  captureGreed: 0.45,
  crownHunger: 0.4,
  caution: 1,
  centerBias: 0.5,
  blunderOverride: 0,
  depthOverride: 6,
};
import {
  RefreshCw,
  BookOpen,
  Users,
  Bot,
  ChevronDown,
  Undo2,
  Lightbulb,
  Puzzle,
  Trophy,
} from 'lucide-react';

const BOT_DELAY_MS = 480;
const ANIM_MS = 260;

type GamePhase = 'playing' | 'over';
type GameMode = 'two' | 'bot' | 'puzzle' | 'series';

interface GameState {
  board: Board;
  currentTurn: PieceColor;
  phase: GamePhase;
  winner: PieceColor | 'draw' | null;
  continuationFrom: [number, number] | null;
  noProgressPlies: number;
  positionCounts: Record<string, number>;
}

interface LastMove {
  path: [number, number][];
  captured: number;
}

interface HistoryEntry {
  state: GameState;
  lastMove: LastMove | null;
  plies: PlayedPly[];
  puzzleMoves: number;
}

function getInitialState(ruleset: RulesetId): GameState {
  const board = createInitialBoard(ruleset);
  return {
    board,
    currentTurn: 'black',
    phase: 'playing',
    winner: null,
    continuationFrom: null,
    noProgressPlies: 0,
    positionCounts: { [boardKey(board, 'black')]: 1 },
  };
}

function nextDrawTracking(
  prevState: GameState,
  boardBefore: Board,
  move: Move,
  nextBoard: Board,
  nextTurn: PieceColor,
): { noProgressPlies: number; positionCounts: Record<string, number>; currentPositionCount: number } {
  const madeProgress = isProgressMove(boardBefore, move) || Boolean(prevState.continuationFrom);
  const noProgressPlies = madeProgress ? 0 : prevState.noProgressPlies + 1;
  const key = boardKey(nextBoard, nextTurn);
  const baseCounts = madeProgress ? {} : prevState.positionCounts;
  const currentPositionCount = (baseCounts[key] ?? 0) + 1;
  return {
    noProgressPlies,
    positionCounts: { ...baseCounts, [key]: currentPositionCount },
    currentPositionCount,
  };
}

function getMovesForState(state: GameState, ruleset: RulesetId): Move[] {
  if (state.continuationFrom) {
    const [r, c] = state.continuationFrom;
    return getLegalMovesFrom(state.board, state.currentTurn, r, c, ruleset);
  }
  return getLegalMoves(state.board, state.currentTurn, ruleset);
}

function getLandingSet(moves: Move[]): Set<string> {
  const set = new Set<string>();
  for (const m of moves) {
    const last = m.path[m.path.length - 1];
    set.add(`${last[0]},${last[1]}`);
  }
  return set;
}

function getOriginSet(moves: Move[]): Set<string> {
  const set = new Set<string>();
  for (const m of moves) set.add(`${m.from[0]},${m.from[1]}`);
  return set;
}

function getPathSet(moves: Move[]): Set<string> {
  const set = new Set<string>();
  for (const m of moves) {
    for (const [r, c] of m.path) set.add(`${r},${c}`);
  }
  return set;
}

function sq(r: number, c: number): string {
  return `${r},${c}`;
}

// ── Captured Piece Row ────────────────────────────────────────────────────────

function CapturedRow({ color, count }: { color: PieceColor; count: number }) {
  if (count === 0) return null;
  return (
    <div className="flex items-center gap-0.5 flex-wrap">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="w-3 h-3 rounded-full flex-shrink-0 bg-cover bg-center ring-1 ring-black/20"
          style={{
            backgroundColor: color === 'black' ? '#44403c' : '#fef3c7',
            backgroundImage: `url(${import.meta.env.BASE_URL}piece-${color}.jpg)`,
          }}
        />
      ))}
    </div>
  );
}

// ── Main App ─────────────────────────────────────────────────────────────────

export default function App() {
  const initialProgress = loadProgress();
  const [progress, setProgress] = useState<CheckersProgress>(initialProgress);
  const [ruleset, setRuleset] = useState<RulesetId>(initialProgress.lastRuleset);
  const [gameMode, setGameMode] = useState<GameMode>('bot');
  const [playerSide, setPlayerSide] = useState<PieceColor>('black');
  const [opponentId, setOpponentId] = useState<OpponentId>('rookie');
  const [puzzleId, setPuzzleId] = useState(PUZZLES[0].id);
  const [matchTarget, setMatchTarget] = useState<MatchLength>(
    initialProgress.lastMatchTarget,
  );
  const [match, setMatch] = useState<MatchState>(() => createMatch(matchTarget));
  const [state, setState] = useState<GameState>(() => getInitialState(ruleset));
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [rulesInitialTab, setRulesInitialTab] = useState<'origin' | 'rules'>('origin');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [hintMove, setHintMove] = useState<Move | null>(null);
  const [hintReason, setHintReason] = useState<string | null>(null);
  const [plies, setPlies] = useState<PlayedPly[]>([]);
  const [review, setReview] = useState<ReviewEntry[] | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [captureFx, setCaptureFx] = useState<Set<string>>(new Set());
  const [hopDest, setHopDest] = useState<string | null>(null);
  const [puzzleMoves, setPuzzleMoves] = useState(0);
  const [puzzleHintsUsed, setPuzzleHintsUsed] = useState(0);
  const [puzzleUndosUsed, setPuzzleUndosUsed] = useState(0);
  const [earnedStars, setEarnedStars] = useState<PuzzleStar | null>(null);
  const [focusedSquare, setFocusedSquare] = useState<[number, number] | null>(null);
  const [is3D, setIs3D] = useState(false);
  const [themeId, setThemeId] = useState<BoardThemeId>('walnut');
  const [showThreatLens, setShowThreatLens] = useState(true);
  const [activeMove, setActiveMove] = useState<Move | null>(null);
  const [shatterEvents, setShatterEvents] = useState<ShatterEvent[]>([]);
  const [coronationEvent, setCoronationEvent] = useState<CoronationEvent | null>(null);
  const botScheduled = useRef(false);
  const prevPhaseRef = useRef<GamePhase>('playing');
  const prevAlertRef = useRef('');
  const statsRecordedRef = useRef(false);
  const animLock = useRef(false);
  const boardShellRef = useRef<HTMLDivElement | null>(null);
  const practiceButton = useRef<HTMLButtonElement>(null);
  const restorePracticeFocus = useRef(false);

  useEffect(() => {
    if (!practiceOpen && restorePracticeFocus.current) {
      practiceButton.current?.focus();
      restorePracticeFocus.current = false;
    }
  }, [practiceOpen]);

  const theme = BOARD_THEMES[themeId];

  const rules = RULESETS[ruleset];
  const size = rules.size;
  const labels = colLabels(size);
  const piecesPerSide = rules.piecesPerSide;
  const activePuzzle: PuzzleDef =
    PUZZLES.find((p) => p.id === puzzleId) ?? PUZZLES[0];
  const opponent = getOpponent(opponentId);
  const beatenSet = new Set(progress.beatenOpponents);

  const { black, white } = countPieces(state.board);
  const blackCaptured = piecesPerSide - white;
  const whiteCaptured = piecesPerSide - black;

  const tactics = useMemo(
    () => analyzeCheckersTactics(state.board, state.currentTurn, ruleset),
    [state.board, state.currentTurn, ruleset],
  );

  const isBotTurn =
    state.phase === 'playing' &&
    state.currentTurn !== playerSide &&
    (gameMode === 'bot' || gameMode === 'series' || gameMode === 'puzzle');

  const moves = state.phase === 'playing' ? getMovesForState(state, ruleset) : [];
  const originSet = getOriginSet(moves);
  const mustCapture = moves.length > 0 && isCaptureMove(moves[0]);
  const movesFromSelected = selected
    ? moves.filter((m) => m.from[0] === selected[0] && m.from[1] === selected[1])
    : [];

  const landingSet =
    selected != null
      ? getLandingSet(movesFromSelected)
      : mustCapture
        ? getLandingSet(moves)
        : new Set<string>();

  const pathSet = selected != null ? getPathSet(movesFromSelected) : new Set<string>();

  const lastMovePathSet = lastMove
    ? new Set(lastMove.path.map(([r, c]) => sq(r, c)))
    : new Set<string>();
  const lastMoveDest = lastMove
    ? sq(
        lastMove.path[lastMove.path.length - 1][0],
        lastMove.path[lastMove.path.length - 1][1],
      )
    : null;

  const humanCanPlay =
    gameMode === 'two' ||
    ((gameMode === 'bot' || gameMode === 'series' || gameMode === 'puzzle') &&
      state.currentTurn === playerSide);

  const autoSelectKey = state.continuationFrom
    ? sq(state.continuationFrom[0], state.continuationFrom[1])
    : mustCapture && originSet.size === 1
      ? (originSet.values().next().value as string)
      : null;

  const playMoveJuice = useCallback(
    (boardBefore: Board, move: Move, opts: { won?: boolean; promoted?: boolean } = {}) => {
      const hops = captureHopCount(move);
      const boardEl = boardShellRef.current;
      const [lr, lc] = move.path[move.path.length - 1];
      const destEl =
        boardEl?.querySelector(`[data-ck-cell="${lr},${lc}"]`) ?? null;

      setActiveMove(move);
      window.setTimeout(() => setActiveMove(null), Math.max(hops * 240, ANIM_MS));

      if (hops > 0) {
        playCapture();
        const movingPiece = boardBefore[move.from[0]][move.from[1]];
        const victimColor: PieceColor = movingPiece?.color === 'black' ? 'white' : 'black';
        const steps = getHopSteps(boardBefore, move);

        const newEvents: ShatterEvent[] = [];
        steps.forEach((step, idx) => {
          if (step.captured) {
            newEvents.push(
              createShatterEvent(step.captured[0], step.captured[1], victimColor, idx + 1),
            );
            playShatterStrike(idx + 1);
          }
        });

        if (newEvents.length > 0) {
          setShatterEvents((prev) => [...prev, ...newEvents]);
          window.setTimeout(() => {
            setShatterEvents((prev) =>
              prev.filter((ev) => !newEvents.some((ne) => ne.id === ev.id)),
            );
          }, 650);
        }

        playHardwoodClack(1.3, hops);

        const fx = new Set<string>();
        const capturedCoords = getCapturedSquaresForMove(boardBefore, move);
        for (const cap of capturedCoords) {
          fx.add(sq(cap[0], cap[1]));
        }
        setCaptureFx(fx);
        window.setTimeout(() => setCaptureFx(new Set()), 420);

        if (hops >= 2) {
          haptic('combo');
          shake(boardEl, 0.85);
        } else {
          haptic('impact');
          shake(boardEl, 0.5);
        }
        for (const key of fx) {
          const [cr, cc] = key.split(',').map(Number);
          const cell =
            boardEl?.querySelector(`[data-ck-cell="${cr},${cc}"]`) ?? null;
          particles(hops >= 2 ? 'burst' : 'dust', {
            el: cell ?? destEl ?? boardEl,
            strength: hops >= 2 ? 1.15 : 0.9,
          });
        }
      } else {
        playHardwoodClack(0.9, 1);
        playMove();
        haptic('place');
        particles('dust', { el: destEl ?? boardEl, strength: 0.55 });
      }

      setHopDest(sq(lr, lc));
      window.setTimeout(() => setHopDest(null), ANIM_MS);

      // Golden Coronation Ceremony
      if (opts.promoted) {
        const piece = boardBefore[move.from[0]][move.from[1]];
        const cColor = piece?.color ?? 'black';
        setCoronationEvent({ r: lr, c: lc, color: cColor });
        playCoronationFanfare();
        haptic('win');
        particles('confetti', { el: destEl ?? boardEl, strength: 1.15 });
        shake(boardEl, 0.6);
        window.setTimeout(() => setCoronationEvent(null), 1800);
      } else if (opts.won) {
        haptic('win');
        particles('confetti', { el: boardEl, strength: 1.25 });
        shake(boardEl, 1);
      }
    },
    [],
  );

  useEffect(() => {
    if (
      state.phase === 'playing' &&
      state.currentTurn === playerSide &&
      tactics.oppCanCapture &&
      tactics.oppMaxJumpHops >= 2 &&
      prevAlertRef.current !== tactics.threatAlert
    ) {
      playThreatSonar();
    }
    prevAlertRef.current = tactics.threatAlert;
  }, [
    state.phase,
    state.currentTurn,
    playerSide,
    tactics.oppCanCapture,
    tactics.oppMaxJumpHops,
    tactics.threatAlert,
  ]);

  useEffect(() => {
    if (state.phase !== 'playing' || !humanCanPlay || isBotTurn || !autoSelectKey) return;
    const [r, c] = autoSelectKey.split(',').map(Number);
    setSelected((prev) => (prev?.[0] === r && prev?.[1] === c ? prev : [r, c]));
  }, [state.phase, autoSelectKey, humanCanPlay, isBotTurn]);

  useEffect(() => {
    if (practiceOpen || !isBotTurn || botScheduled.current || animLock.current) return;
    botScheduled.current = true;
    const timer = setTimeout(() => {
      const botColor: PieceColor = playerSide === 'black' ? 'white' : 'black';
      const move = pickBotMove(
        state.board,
        botColor,
        state.continuationFrom,
        gameMode === 'puzzle' ? 'hard' : opponent.difficulty,
        ruleset,
        gameMode === 'puzzle' ? PUZZLE_BOT_STYLE : opponent.style,
      );
      if (!move) {
        botScheduled.current = false;
        return;
      }
      const boardBefore = state.board;
      const nextBoard = applyMove(state.board, move, ruleset);
      const [lastR, lastC] = move.path[move.path.length - 1];
      const pieceBefore = boardBefore[move.from[0]][move.from[1]];
      const promoted = !!(
        pieceBefore &&
        !pieceBefore.king &&
        nextBoard[lastR][lastC]?.king
      );
      const moreCaptures = getLegalMovesFrom(nextBoard, botColor, lastR, lastC, ruleset).filter(
        (m) => isCaptureMove(m),
      );
      setPlies((p) => [...p, { color: botColor, move, boardBefore }]);
      if (moreCaptures.length > 0) {
        playMoveJuice(boardBefore, move, { promoted });
        setState({
          board: nextBoard,
          currentTurn: botColor,
          phase: 'playing',
          winner: null,
          continuationFrom: [lastR, lastC],
          noProgressPlies: 0,
          positionCounts: state.positionCounts,
        });
      } else {
        const nextTurn: PieceColor = botColor === 'black' ? 'white' : 'black';
        const drawTrack = nextDrawTracking(state, boardBefore, move, nextBoard, nextTurn);
        const winner = getWinner(nextBoard, nextTurn, ruleset, {
          noProgressPlies: drawTrack.noProgressPlies,
          positionCount: drawTrack.currentPositionCount,
        });
        playMoveJuice(boardBefore, move, { won: winner != null && winner !== 'draw', promoted });
        setState({
          board: nextBoard,
          currentTurn: nextTurn,
          phase: winner ? 'over' : 'playing',
          winner,
          continuationFrom: null,
          noProgressPlies: drawTrack.noProgressPlies,
          positionCounts: drawTrack.positionCounts,
        });
        setLastMove({
          path: move.path,
          captured: isCaptureMove(move) ? captureHopCount(move) : 0,
        });
      }
      setSelected(null);
      botScheduled.current = false;
    }, BOT_DELAY_MS);
    return () => {
      clearTimeout(timer);
      botScheduled.current = false;
    };
  }, [
    practiceOpen,
    isBotTurn,
    state.board,
    state.currentTurn,
    state.continuationFrom,
    playerSide,
    opponent,
    ruleset,
    playMoveJuice,
    gameMode,
  ]);

  useEffect(() => {
    if (state.phase !== 'over' || prevPhaseRef.current === 'over') {
      prevPhaseRef.current = state.phase;
      return;
    }
    const built = buildReview(plies, ruleset);
    setReview(built);

    if (gameMode === 'puzzle' && state.winner === activePuzzle.sideToMove) {
      if (puzzleMoves <= activePuzzle.winIn) {
        const stars = ratePuzzleStars(puzzleHintsUsed, puzzleUndosUsed);
        setEarnedStars(stars);
        playWin();
        setProgress((p) => recordPuzzleClear(p, activePuzzle.id, stars));
      } else {
        setEarnedStars(null);
        playLose();
      }
    } else if (gameMode === 'puzzle') {
      setEarnedStars(null);
      playLose();
    } else if (
      (gameMode === 'bot' || gameMode === 'series') &&
      state.winner
    ) {
      if (state.winner === 'draw') playScore();
      else if (state.winner === playerSide) playWin();
      else playLose();
    } else if (gameMode === 'two' && state.winner) {
      playScore();
    }

    if (!statsRecordedRef.current) {
      statsRecordedRef.current = true;
      const margin = Math.abs(black - white);
      if (gameMode === 'bot' && state.winner && state.winner !== 'draw') {
        if (state.winner === playerSide) {
          setProgress((p) => recordBotWin(p, margin, opponentId));
        } else {
          setProgress((p) => recordBotLoss(p));
        }
      }
      if (gameMode === 'series' && state.winner) {
        const side: 'a' | 'b' | 'draw' =
          state.winner === 'draw'
            ? 'draw'
            : state.winner === playerSide
              ? 'a'
              : 'b';
        setMatch((m) => {
          const next = applyGameResult(m, side);
          if (next.matchOver && next.matchWinner === 'a') {
            setProgress((p) => recordSeriesWin(p));
          }
          return next;
        });
        if (side !== 'draw') {
          if (state.winner === playerSide) {
            setProgress((p) => recordBotWin(p, margin, opponentId));
          } else {
            setProgress((p) => recordBotLoss(p));
          }
        }
      }
    }
    prevPhaseRef.current = state.phase;
  }, [
    state.phase,
    state.winner,
    gameMode,
    playerSide,
    black,
    white,
    plies,
    ruleset,
    opponentId,
    activePuzzle,
    puzzleMoves,
    puzzleHintsUsed,
    puzzleUndosUsed,
  ]);

  const applyPlayerMove = useCallback(
    (move: Move) => {
      if (!state.continuationFrom) {
        setHistory((h) => [...h, { state, lastMove, plies, puzzleMoves }]);
      }
      setHintMove(null);
      setHintReason(null);
      const boardBefore = state.board;
      const nextBoard = applyMove(state.board, move, ruleset);
      const [lastR, lastC] = move.path[move.path.length - 1];
      const pieceBefore = boardBefore[move.from[0]][move.from[1]];
      const promoted = !!(
        pieceBefore &&
        !pieceBefore.king &&
        nextBoard[lastR][lastC]?.king
      );
      const moreCaptures = getLegalMovesFrom(
        nextBoard,
        state.currentTurn,
        lastR,
        lastC,
        ruleset,
      ).filter((m) => isCaptureMove(m));
      setPlies((p) => [...p, { color: state.currentTurn, move, boardBefore }]);
      if (gameMode === 'puzzle' && state.currentTurn === playerSide && !state.continuationFrom) {
        setPuzzleMoves((n) => n + 1);
      }
      if (moreCaptures.length > 0) {
        playMoveJuice(boardBefore, move, { promoted });
        setState({
          board: nextBoard,
          currentTurn: state.currentTurn,
          phase: 'playing',
          winner: null,
          continuationFrom: [lastR, lastC],
          noProgressPlies: 0,
          positionCounts: state.positionCounts,
        });
      } else {
        const nextTurn: PieceColor = state.currentTurn === 'black' ? 'white' : 'black';
        const drawTrack = nextDrawTracking(state, boardBefore, move, nextBoard, nextTurn);
        const winner = getWinner(nextBoard, nextTurn, ruleset, {
          noProgressPlies: drawTrack.noProgressPlies,
          positionCount: drawTrack.currentPositionCount,
        });
        playMoveJuice(boardBefore, move, { won: winner != null && winner !== 'draw', promoted });
        setState({
          board: nextBoard,
          currentTurn: nextTurn,
          phase: winner ? 'over' : 'playing',
          winner,
          continuationFrom: null,
          noProgressPlies: drawTrack.noProgressPlies,
          positionCounts: drawTrack.positionCounts,
        });
        setLastMove({
          path: move.path,
          captured: isCaptureMove(move) ? captureHopCount(move) : 0,
        });
      }
      setSelected(null);
    },
    [state, lastMove, plies, puzzleMoves, ruleset, playMoveJuice, gameMode, playerSide],
  );

  const handleCellClick = useCallback(
    (r: number, c: number) => {
      if (state.phase !== 'playing' || !humanCanPlay || isBotTurn) return;
      if (!isDarkSquare(r, c)) return;
      const piece = state.board[r][c];
      const cellKey = sq(r, c);
      const isLanding = landingSet.has(cellKey);
      if (isLanding) {
        const candidates = (selected ? movesFromSelected : moves).filter(
          (m) => m.path[m.path.length - 1][0] === r && m.path[m.path.length - 1][1] === c,
        );
        if (candidates.length >= 1 && (candidates.length === 1 || selected)) {
          applyPlayerMove(candidates[0]);
          return;
        }
        return;
      }
      if (piece && piece.color === state.currentTurn) {
        if (
          state.continuationFrom &&
          (r !== state.continuationFrom[0] || c !== state.continuationFrom[1])
        ) {
          return;
        }
        const hasMoves = originSet.has(cellKey);
        if (hasMoves) {
          playTactileClick();
          if (mustCapture && selected?.[0] === r && selected?.[1] === c) return;
          setHintMove(null);
          setHintReason(null);
          setSelected(selected?.[0] === r && selected?.[1] === c ? null : [r, c]);
        }
        return;
      }
      if (!mustCapture) setSelected(null);
    },
    [
      state.phase,
      state.board,
      state.currentTurn,
      state.continuationFrom,
      selected,
      landingSet,
      movesFromSelected,
      moves,
      originSet,
      mustCapture,
      humanCanPlay,
      isBotTurn,
      applyPlayerMove,
    ],
  );

  const startPuzzle = useCallback((puzzle: PuzzleDef) => {
    setRuleset(puzzle.ruleset);
    setPuzzleId(puzzle.id);
    setGameMode('puzzle');
    const initialBoard = puzzleBoard(puzzle);
    setState({
      board: initialBoard,
      currentTurn: puzzle.sideToMove,
      phase: 'playing',
      winner: null,
      continuationFrom: null,
      noProgressPlies: 0,
      positionCounts: { [boardKey(initialBoard, puzzle.sideToMove)]: 1 },
    });
    setSelected(null);
    setLastMove(null);
    setHistory([]);
    setHintMove(null);
    setHintReason(null);
    setPlies([]);
    setReview(null);
    setShowReview(false);
    setPuzzleMoves(0);
    setPuzzleHintsUsed(0);
    setPuzzleUndosUsed(0);
    setEarnedStars(null);
    botScheduled.current = false;
    statsRecordedRef.current = false;
    prevPhaseRef.current = 'playing';
    setPlayerSide(puzzle.sideToMove);
  }, []);

  const resetGame = useCallback(() => {
    if (gameMode === 'puzzle') {
      startPuzzle(activePuzzle);
      return;
    }
    setState(getInitialState(ruleset));
    setSelected(null);
    setLastMove(null);
    setHistory([]);
    setHintMove(null);
    setHintReason(null);
    setPlies([]);
    setReview(null);
    setShowReview(false);
    setPuzzleMoves(0);
    setPuzzleHintsUsed(0);
    setPuzzleUndosUsed(0);
    setEarnedStars(null);
    botScheduled.current = false;
    statsRecordedRef.current = false;
    prevPhaseRef.current = 'playing';
  }, [gameMode, ruleset, activePuzzle, startPuzzle]);

  const changeRuleset = useCallback(
    (id: RulesetId) => {
      setRuleset(id);
      const next = { ...progress, lastRuleset: id };
      saveProgress(next);
      setProgress(next);
      setState(getInitialState(id));
      setSelected(null);
      setLastMove(null);
      setHistory([]);
      setHintMove(null);
      setHintReason(null);
      setPlies([]);
      setReview(null);
      setPuzzleMoves(0);
      setPuzzleHintsUsed(0);
      setPuzzleUndosUsed(0);
      setEarnedStars(null);
      botScheduled.current = false;
      statsRecordedRef.current = false;
      prevPhaseRef.current = 'playing';
      if (gameMode === 'puzzle') setGameMode('bot');
    },
    [progress, gameMode],
  );

  const canUndo = history.length > 0 && !isBotTurn && state.phase === 'playing';
  const canHint =
    state.phase === 'playing' && humanCanPlay && !isBotTurn && moves.length > 0;

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState(prev.state);
    setLastMove(prev.lastMove);
    setPlies(prev.plies);
    setPuzzleMoves(prev.puzzleMoves);
    if (gameMode === 'puzzle') setPuzzleUndosUsed((n) => n + 1);
    setSelected(null);
    setHintMove(null);
    setHintReason(null);
    botScheduled.current = false;
  }, [canUndo, history, gameMode]);

  const handleHint = useCallback(() => {
    if (!canHint) return;
    const hint = getHint(state.board, state.currentTurn, state.continuationFrom, ruleset);
    if (hint) {
      setHintMove(hint.move);
      setHintReason(hint.reason);
      if (gameMode === 'puzzle') setPuzzleHintsUsed((n) => n + 1);
    }
  }, [canHint, state.board, state.currentTurn, state.continuationFrom, ruleset, gameMode]);

  useEffect(() => {
    if (practiceOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      // Preserve browser shortcuts and native form/button keyboard controls.
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if ((e.key === 'Enter' || e.key === ' ') && target?.closest('button, a, [role="button"]')) return;
      if (showRules) {
        if (e.key === 'Escape') setShowRules(false);
        return;
      }
      const key = e.key;

      if (key === 'h' || key === 'H') {
        if (canHint) {
          e.preventDefault();
          handleHint();
        }
        return;
      }
      if (key === 'z' || key === 'Z' || key === 'Backspace') {
        if (canUndo) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }
      if (key === 'r' || key === 'R') {
        e.preventDefault();
        resetGame();
        return;
      }
      if (key === 'Escape') {
        e.preventDefault();
        setSelected(null);
        return;
      }
      if (key === 'v' || key === 'V') {
        e.preventDefault();
        setIs3D((val) => !val);
        return;
      }
      if (key === 't' || key === 'T') {
        e.preventDefault();
        setShowThreatLens((val) => !val);
        return;
      }

      const cur =
        focusedSquare ??
        (selected ? [selected[0], selected[1]] : [Math.floor(size / 2), Math.floor(size / 2)]);
      let [r, c] = cur;

      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        e.preventDefault();
        c = (c - 1 + size) % size;
        setFocusedSquare([r, c]);
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        e.preventDefault();
        c = (c + 1) % size;
        setFocusedSquare([r, c]);
      } else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
        e.preventDefault();
        r = (r - 1 + size) % size;
        setFocusedSquare([r, c]);
      } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
        e.preventDefault();
        r = (r + 1) % size;
        setFocusedSquare([r, c]);
      } else if (key === 'Enter' || key === ' ') {
        e.preventDefault();
        if (focusedSquare) {
          handleCellClick(focusedSquare[0], focusedSquare[1]);
        } else {
          setFocusedSquare([r, c]);
          handleCellClick(r, c);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    practiceOpen,
    showRules,
    focusedSquare,
    selected,
    size,
    canHint,
    canUndo,
    handleHint,
    handleUndo,
    resetGame,
    handleCellClick,
  ]);

  useEffect(() => {
    if (practiceOpen || state.phase !== 'over' || showReview || showRules) return;
    const handleOverKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (gameMode === 'series' && match.matchOver) {
          setMatch(createMatch(matchTarget));
        }
        resetGame();
      }
    };
    window.addEventListener('keydown', handleOverKeyDown);
    return () => window.removeEventListener('keydown', handleOverKeyDown);
  }, [practiceOpen, state.phase, showReview, showRules, gameMode, match.matchOver, matchTarget, resetGame]);

  const hintPathSet = hintMove
    ? new Set(hintMove.path.map(([r, c]) => sq(r, c)))
    : new Set<string>();
  const hintDest = hintMove
    ? sq(
        hintMove.path[hintMove.path.length - 1][0],
        hintMove.path[hintMove.path.length - 1][1],
      )
    : null;

  const isMyTurn = humanCanPlay && !isBotTurn && state.phase === 'playing';
  const bannerBg =
    state.phase === 'over'
      ? 'bg-stone-700/60 border-stone-600/30'
      : isBotTurn
        ? 'bg-sky-900/50 border-sky-600/40'
        : mustCapture
          ? 'bg-rose-900/50 border-rose-500/40'
          : state.continuationFrom
            ? 'bg-amber-900/60 border-amber-500/40'
            : 'bg-stone-800/60 border-stone-600/30';

  const bannerText =
    state.phase === 'over'
      ? state.winner === 'draw'
        ? '🤝 和局（40 步無進展／三次重複）'
        : state.winner === 'black'
          ? '⚫ 黑方獲勝'
          : '⚪ 白方獲勝'
      : state.continuationFrom
        ? '🔁 繼續跳吃'
        : mustCapture && isMyTurn
          ? '⚠️ 必須吃子'
          : isBotTurn
            ? gameMode === 'puzzle'
              ? '🤖 對手應著中…'
              : `🤖 ${opponent.name} 思考中…`
            : gameMode === 'puzzle'
              ? `🧩 ${activePuzzle.name}・${puzzleMoves}/${activePuzzle.winIn} 步`
              : gameMode === 'bot' || gameMode === 'series'
                ? state.currentTurn === playerSide
                  ? '👆 輪到你下子'
                  : ''
                : state.currentTurn === 'black'
                  ? '⚫ 黑方下子'
                  : '⚪ 白方下子';

  const puzzleSuccess =
    gameMode === 'puzzle' &&
    state.winner === activePuzzle.sideToMove &&
    puzzleMoves <= activePuzzle.winIn;

  const resultTitle =
    state.phase === 'over' && state.winner
      ? gameMode === 'puzzle'
        ? puzzleSuccess
          ? earnedStars
            ? `謎題破解！${formatStars(earnedStars)}`
            : '謎題破解！'
          : state.winner === activePuzzle.sideToMove
            ? '超過步數'
            : '挑戰失敗'
        : state.winner === 'draw'
          ? '和局'
          : gameMode === 'bot' || gameMode === 'series'
            ? state.winner === playerSide
              ? '你贏了！'
              : `${opponent.name} 獲勝`
            : state.winner === 'black'
              ? '黑方獲勝'
              : '白方獲勝'
      : '';

  const resultVariant =
    state.phase === 'over' && state.winner
      ? gameMode === 'puzzle'
        ? puzzleSuccess
          ? 'win'
          : 'lose'
        : state.winner === 'draw'
          ? 'neutral'
          : gameMode === 'bot' || gameMode === 'series'
            ? state.winner === playerSide
              ? 'win'
              : 'lose'
            : 'neutral'
      : 'neutral';

  const modeLabel =
    gameMode === 'two'
      ? '雙人對戰'
      : gameMode === 'puzzle'
        ? `謎題・${activePuzzle.name}`
        : gameMode === 'series'
          ? `系列賽 ${match.scoreA}–${match.scoreB}`
          : `對戰・${opponent.name}`;

  if (practiceOpen) return <CapturePractice onExit={() => setPracticeOpen(false)} />;

  return (
    <div
      className="min-h-screen text-white flex flex-col items-center p-3 pb-6 min-w-0 bg-cover bg-center"
      style={{
        backgroundColor: '#451a03',
        backgroundImage: [
          'linear-gradient(rgba(69,26,3,0.78), rgba(41,15,2,0.9))',
          `url(${import.meta.env.BASE_URL}table-bg.jpg)`,
        ].join(', '),
      }}
    >
      <BackToMenu onBackToTitle={resetGame} />

      <div className="ck-cockpit-shell">
        {/* Left Wing: Tactical Radar & Telemetry */}
        <ThreatRadarLeft
          tactics={tactics}
          is3D={is3D}
          onToggle3D={() => setIs3D((v) => !v)}
          showThreatLens={showThreatLens}
          onToggleThreatLens={() => setShowThreatLens((v) => !v)}
          currentThemeId={themeId}
          onSelectTheme={setThemeId}
        />

        {/* Center Stage: Board & Controls */}
        <main className="ck-board-center">
          <header className="w-full flex justify-between items-center mb-2 mt-1">
        <div>
          <h1 className="text-lg font-bold tracking-tight">西洋跳棋</h1>
          <p className="text-[11px] text-amber-200/70">{rules.label} · {modeLabel}</p>
        </div>
        <div className="flex items-center gap-1">
          <TouchButton
            label={<Undo2 className="w-4 h-4" />}
            ariaLabel="悔棋"
            title="悔棋"
            disabled={!canUndo}
            onClick={handleUndo}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors inline-flex items-center justify-center bg-transparent text-inherit border-0"
          />
          <TouchButton
            label={<Lightbulb className="w-4 h-4" />}
            ariaLabel="提示"
            title="提示"
            disabled={!canHint}
            onClick={handleHint}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors inline-flex items-center justify-center bg-transparent text-inherit border-0"
          />
          <button
            type="button"
            onClick={() => {
              setRulesInitialTab('origin');
              setShowRules(true);
            }}
            className="min-h-[44px] px-2.5 py-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-bold touch-manipulation inline-flex items-center gap-1"
            aria-label="由來與圖鑑"
            title="文化由來與決策圖鑑"
          >
            <span>📜</span>
            <span>圖鑑</span>
          </button>
          <TouchButton
            label={<BookOpen className="w-4 h-4" />}
            ariaLabel="規則說明"
            title="規則說明"
            onClick={() => {
              setRulesInitialTab('rules');
              setShowRules(true);
            }}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors inline-flex items-center justify-center bg-transparent text-inherit border-0"
          />
          <TouchButton
            label={<RefreshCw className="w-4 h-4" />}
            ariaLabel="新遊戲"
            onClick={resetGame}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors inline-flex items-center justify-center bg-transparent text-inherit border-0"
          />
        </div>
      </header>

      <button
        ref={practiceButton}
        type="button"
        onClick={() => {
          restorePracticeFocus.current = true;
          setPracticeOpen(true);
        }}
        className="w-full max-w-[480px] min-h-[44px] mb-2 px-3 rounded-xl border border-amber-400/55 bg-amber-600/25 text-amber-50 text-sm font-semibold hover:bg-amber-600/40 touch-manipulation"
      >
        戰術練習・跳吃與反擊
      </button>

      {/* Ruleset */}
      <div className="w-full max-w-[480px] flex gap-2 mb-2" role="group" aria-label="規則變體">
        {RULESET_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => changeRuleset(id)}
            aria-pressed={ruleset === id}
            className={`flex-1 px-3 py-2 min-h-[44px] rounded-xl border text-xs touch-manipulation transition-colors ${
              ruleset === id
                ? 'border-amber-400 bg-amber-600/30 text-amber-50'
                : 'border-stone-600 bg-stone-900/50 text-stone-300'
            }`}
          >
            <span className="font-semibold block">{RULESETS[id].label}</span>
            <span className="text-stone-400">{RULESETS[id].blurb}</span>
          </button>
        ))}
      </div>

      {/* Score */}
      <div className="w-full max-w-[480px] flex items-stretch justify-between gap-2 mb-2 px-1">
        <div
          className={`flex-1 flex flex-col gap-1 px-3 py-2 rounded-xl border transition-all duration-200 ${
            state.phase === 'playing' && state.currentTurn === 'black'
              ? 'bg-stone-700/60 border-amber-400/60 shadow-md'
              : 'bg-stone-900/40 border-stone-700/40'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-full bg-gradient-to-br from-stone-600 to-stone-900 ring-2 ring-stone-500 shadow-inner flex-shrink-0" />
            <span className="text-sm font-semibold">黑</span>
            <span className="text-lg font-bold tabular-nums leading-none ml-auto">{black}</span>
          </div>
          {blackCaptured > 0 && (
            <div className="mt-0.5">
              <CapturedRow color="white" count={blackCaptured} />
            </div>
          )}
        </div>
        <div className="flex flex-col items-center justify-center gap-1 px-1">
          <div
            className={`w-2 h-2 rounded-full transition-all duration-300 ${
              state.phase === 'playing'
                ? state.currentTurn === 'black'
                  ? 'bg-stone-300 shadow-[0_0_6px_2px_rgba(255,255,255,0.3)]'
                  : 'bg-amber-200 shadow-[0_0_6px_2px_rgba(251,191,36,0.4)]'
                : 'bg-stone-600'
            }`}
          />
        </div>
        <div
          className={`flex-1 flex flex-col gap-1 px-3 py-2 rounded-xl border transition-all duration-200 ${
            state.phase === 'playing' && state.currentTurn === 'white'
              ? 'bg-amber-900/40 border-amber-400/60 shadow-md'
              : 'bg-stone-900/40 border-stone-700/40'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold tabular-nums leading-none">{white}</span>
            <span className="text-sm font-semibold ml-auto">白</span>
            <span className="w-4 h-4 rounded-full bg-gradient-to-br from-amber-50 to-amber-200 ring-2 ring-amber-400 shadow-inner flex-shrink-0" />
          </div>
          {whiteCaptured > 0 && (
            <div className="mt-0.5 flex justify-end">
              <CapturedRow color="black" count={whiteCaptured} />
            </div>
          )}
        </div>
      </div>

      {(gameMode === 'bot' || gameMode === 'series') && (
        <p className="w-full max-w-[480px] text-stone-500 text-xs mb-1 px-1">
          連勝 {progress.winStreak} · 最佳 {progress.bestStreak} · 勝差 {progress.bestMargin}
          {gameMode === 'series' &&
            ` · 系列 ${match.scoreA}:${match.scoreB}（先達 ${match.target}）`}
        </p>
      )}

      {gameMode === 'puzzle' && (
        <p className="w-full max-w-[480px] text-stone-400 text-xs mb-1 px-1">
          {sideToMoveLabel(activePuzzle.sideToMove)} · {activePuzzle.blurb} · 已解{' '}
          {progress.puzzlesCleared.length}/{PUZZLES.length}
          {progress.puzzleStars[activePuzzle.id]
            ? ` · 最佳 ${formatStars(progress.puzzleStars[activePuzzle.id])}`
            : ''}
        </p>
      )}

      {hintReason && (
        <div className="w-full max-w-[480px] mb-2 py-2 px-3 rounded-xl border border-sky-500/40 bg-sky-950/50 text-sm text-sky-100">
          💡 {hintReason}
        </div>
      )}

      {bannerText && (
        <div
          className={`w-full max-w-[480px] mb-2 py-2 px-4 rounded-xl border text-sm font-medium text-center transition-all duration-200 ${bannerBg}`}
        >
          {bannerText}
        </div>
      )}

      {/* Mobile Tactical Bar */}
      <MobileTacticalBar
        tactics={tactics}
        is3D={is3D}
        onToggle3D={() => setIs3D((v) => !v)}
        showThreatLens={showThreatLens}
        onToggleThreatLens={() => setShowThreatLens((v) => !v)}
      />

      {/* 3D Isometric Luxury Hardwood Board */}
      <Board3D
        board={state.board}
        size={size}
        labels={labels}
        selected={selected}
        focusedSquare={focusedSquare}
        landingSet={landingSet}
        pathSet={pathSet}
        originSet={originSet}
        lastMovePathSet={lastMovePathSet}
        lastMoveDest={lastMoveDest}
        hintPathSet={hintPathSet}
        hintDest={hintDest}
        captureFx={captureFx}
        hopDest={hopDest}
        mustCapture={mustCapture}
        is3D={is3D}
        theme={theme}
        showThreatLens={showThreatLens}
        tactics={tactics}
        activeMove={activeMove}
        candidateMoves={selected ? movesFromSelected : mustCapture ? moves : []}
        shatterEvents={shatterEvents}
        coronationEvent={coronationEvent}
        onCellClick={handleCellClick}
        onCellFocus={(r, c) => setFocusedSquare([r, c])}
        boardRef={boardShellRef}
      />

      {/* Settings */}
      <div className="w-full max-w-[480px] mt-4">
        <button
          type="button"
          onClick={() => setSettingsOpen((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-stone-800/60 border border-stone-700/40 text-sm text-stone-300 hover:bg-stone-800/80 transition-colors"
        >
          <span className="flex items-center gap-2">
            {gameMode === 'two' ? (
              <Users className="w-4 h-4" />
            ) : gameMode === 'puzzle' ? (
              <Puzzle className="w-4 h-4" />
            ) : gameMode === 'series' ? (
              <Trophy className="w-4 h-4" />
            ) : (
              <Bot className="w-4 h-4" />
            )}
            {modeLabel}
          </span>
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${settingsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {settingsOpen && (
          <div className="mt-1 p-4 rounded-xl bg-stone-900/70 border border-stone-700/30 space-y-3 text-xs">
            <div>
              <p className="text-stone-400 mb-1.5">對戰模式</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['two', '雙人', Users],
                    ['bot', '電腦', Bot],
                    ['puzzle', '謎題', Puzzle],
                  ] as const
                ).map(([mode, label, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      if (mode === 'puzzle') {
                        const nextIdx = PUZZLES.findIndex(
                          (pz, i) =>
                            isPuzzleUnlocked(i, progress.puzzlesCleared) &&
                            !progress.puzzlesCleared.includes(pz.id),
                        );
                        const fallbackIdx = PUZZLES.findIndex((_, i) =>
                          isPuzzleUnlocked(i, progress.puzzlesCleared),
                        );
                        const pick =
                          PUZZLES[nextIdx >= 0 ? nextIdx : Math.max(0, fallbackIdx)] ??
                          PUZZLES[0];
                        startPuzzle(pick);
                        // Keep the panel open so the unlock list stays visible.
                        setSettingsOpen(true);
                        return;
                      }
                      setGameMode(mode);
                      setState(getInitialState(ruleset));
                      setPlies([]);
                      setReview(null);
                      setHistory([]);
                      setLastMove(null);
                      setSelected(null);
                      statsRecordedRef.current = false;
                      prevPhaseRef.current = 'playing';
                      setSettingsOpen(false);
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] rounded-full border transition-colors touch-manipulation ${
                      gameMode === mode
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                        : 'border-stone-600 bg-stone-900 text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {label}
                  </button>
                ))}
              </div>
              <details
                className="ck-more-modes mt-2 rounded-lg border border-stone-700/70 bg-stone-950/40 px-3 py-2"
                open={gameMode === 'series'}
              >
                <summary className="min-h-[44px] cursor-pointer list-none touch-manipulation flex items-center justify-between gap-2 text-stone-400">
                  <span>更多模式</span>
                  <span className="text-[11px] text-stone-500">
                    {gameMode === 'series' ? '目前：系列賽' : '系列賽（先取幾勝）'}
                  </span>
                </summary>
                <button
                  type="button"
                  onClick={() => {
                    setGameMode('series');
                    const m = createMatch(matchTarget);
                    setMatch(m);
                    setState(getInitialState(ruleset));
                    setPlies([]);
                    setReview(null);
                    setHistory([]);
                    setLastMove(null);
                    setSelected(null);
                    statsRecordedRef.current = false;
                    prevPhaseRef.current = 'playing';
                    setSettingsOpen(false);
                  }}
                  className={`mt-2 flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] rounded-full border transition-colors touch-manipulation ${
                    gameMode === 'series'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-stone-600 bg-stone-900 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  <Trophy className="w-3 h-3" />
                  系列賽
                </button>
              </details>
            </div>

            {(gameMode === 'bot' || gameMode === 'series') && (
              <>
                <div>
                  <p className="text-stone-400 mb-1.5">執子顏色</p>
                  <div className="flex gap-2">
                    {(['black', 'white'] as PieceColor[]).map((side) => (
                      <button
                        key={side}
                        type="button"
                        onClick={() => {
                          setPlayerSide(side);
                          resetGame();
                          setSettingsOpen(false);
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] rounded-full border transition-colors touch-manipulation ${
                          playerSide === side
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                            : 'border-stone-600 bg-stone-900 text-stone-300'
                        }`}
                      >
                        {side === 'black' ? '執黑' : '執白'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-stone-400 mb-1.5">對手名冊（打贏解鎖下一位）</p>
                  <div className="flex flex-col gap-1.5">
                    {OPPONENTS.map((opp) => {
                      const unlocked = isOpponentUnlocked(opp.id, beatenSet);
                      const selectedOpp = opponentId === opp.id;
                      const beaten = beatenSet.has(opp.id);
                      return (
                        <button
                          key={opp.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => {
                            setOpponentId(opp.id);
                            resetGame();
                            setSettingsOpen(false);
                          }}
                          className={`text-left px-3 py-2 min-h-[44px] rounded-lg border touch-manipulation ${
                            selectedOpp
                              ? 'border-emerald-400 bg-emerald-500/20'
                              : unlocked
                                ? 'border-stone-600 bg-stone-900'
                                : 'border-stone-800 bg-stone-950 opacity-50'
                          }`}
                        >
                          <span className="font-semibold">
                            {unlocked ? opp.name : '🔒 ???'}
                            {beaten ? ' ✓' : ''}
                          </span>
                          {unlocked && (
                            <span className="block text-stone-400">
                              {opp.tagline} ·「{opp.catchphrase.intro}」
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {gameMode === 'series' && (
              <div>
                <p className="text-stone-400 mb-1.5">系列賽長度</p>
                <div className="flex gap-2">
                  {MATCH_LENGTHS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setMatchTarget(t);
                        const nextProg = { ...progress, lastMatchTarget: t };
                        saveProgress(nextProg);
                        setProgress(nextProg);
                        setMatch(createMatch(t));
                        resetGame();
                      }}
                      className={`px-3 py-1.5 min-h-[44px] rounded-full border touch-manipulation ${
                        matchTarget === t
                          ? 'border-emerald-400 bg-emerald-500/20'
                          : 'border-stone-600 bg-stone-900'
                      }`}
                    >
                      {MATCH_LENGTH_LABELS[t]}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-stone-500">系列賽勝場 {progress.seriesWins}</p>
              </div>
            )}

            {gameMode === 'puzzle' && (
              <div>
                <p className="text-stone-400 mb-1.5">殘局謎題（{PUZZLES.length} 題・逐題解鎖）</p>
                <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                  {PUZZLES.map((pz, idx) => {
                    const unlocked = isPuzzleUnlocked(idx, progress.puzzlesCleared);
                    const stars = progress.puzzleStars[pz.id] ?? 0;
                    return (
                      <button
                        key={pz.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          if (!unlocked) return;
                          startPuzzle(pz);
                          setSettingsOpen(false);
                        }}
                        className={`text-left px-3 py-2 min-h-[44px] rounded-lg border touch-manipulation ${
                          !unlocked
                            ? 'border-stone-700 bg-stone-950 text-stone-500 opacity-70'
                            : puzzleId === pz.id
                              ? 'border-sky-400 bg-sky-500/20'
                              : 'border-stone-600 bg-stone-900'
                        }`}
                      >
                        <span className="font-semibold">
                          {unlocked ? `${idx + 1}. ${pz.name}` : `${idx + 1}. 🔒 ???`}
                          {stars > 0 ? ` ${formatStars(stars)}` : ''}
                        </span>
                        {unlocked && (
                          <span className="block text-stone-400">
                            {RULESETS[pz.ruleset].label} · {sideToMoveLabel(pz.sideToMove)} ·{' '}
                            {pz.winIn} 步內必勝 · {pz.blurb}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <JuiceSettingsPanel compact />
          </div>
        )}
      </div>
    </main>

    {/* Right Wing: Opponent Dossier & Workshop */}
    <ThreatRadarRight
      gameMode={gameMode}
      opponent={opponent}
      matchTarget={matchTarget}
      match={match}
      activePuzzle={activePuzzle}
      puzzleMoves={puzzleMoves}
      progress={progress}
      totalOpponents={OPPONENTS.length}
    />
  </div>

      {/* Result */}
      {state.phase === 'over' && !showReview && (
        <ResultOverlay
          title={resultTitle}
          subtitle={
            gameMode === 'series' && match.matchOver
              ? match.matchWinner === 'a'
                ? '系列賽獲勝！'
                : '系列賽落敗'
              : (gameMode === 'bot' || gameMode === 'series') && state.winner !== 'draw'
                ? state.winner === playerSide
                  ? opponent.catchphrase.lose
                  : opponent.catchphrase.win
                : state.winner === 'draw'
                  ? '40 步無進展或局面三次重複，雙方和局'
                  : undefined
          }
          variant={resultVariant}
          stats={[
            { label: '黑子剩餘', value: black },
            { label: '白子剩餘', value: white },
            ...(gameMode === 'puzzle'
              ? [
                  { label: '使用步數', value: puzzleMoves },
                  { label: '目標步數', value: activePuzzle.winIn },
                  {
                    label: '星級',
                    value: earnedStars
                      ? formatStars(earnedStars)
                      : progress.puzzleStars[activePuzzle.id]
                        ? formatStars(progress.puzzleStars[activePuzzle.id])
                        : '—',
                  },
                ]
              : [
                  { label: '黑方吃子', value: blackCaptured },
                  { label: '白方吃子', value: whiteCaptured },
                ]),
            ...(gameMode === 'series'
              ? [{ label: '系列比分', value: `${match.scoreA} : ${match.scoreB}` }]
              : []),
            ...(gameMode === 'bot' || gameMode === 'series'
              ? [
                  { label: '連勝', value: progress.winStreak },
                  { label: '最佳連勝', value: progress.bestStreak },
                ]
              : []),
          ]}
          primaryLabel={
            gameMode === 'series' && !match.matchOver
              ? '下一局 (Space / Enter / R)'
              : '再玩一局 (Space / Enter / R)'
          }
          onPrimary={() => {
            if (gameMode === 'series' && match.matchOver) {
              setMatch(createMatch(matchTarget));
            }
            resetGame();
          }}
          secondaryLabel="覆盤"
          onSecondary={() => setShowReview(true)}
        />
      )}

      {showReview && review && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="對局覆盤"
        >
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-5">
            <h2 className="text-lg font-bold mb-3">對局覆盤</h2>
            {review.length === 0 ? (
              <p className="text-stone-400 text-sm">本局沒有可註解的著法。</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {review.map((entry) => (
                  <li
                    key={entry.ply}
                    className="flex gap-2 rounded-lg bg-slate-800/80 px-3 py-2 border border-white/5"
                  >
                    <span className="text-stone-500 tabular-nums w-6">{entry.ply}.</span>
                    <span className="text-stone-300 w-8">
                      {entry.color === 'black' ? '黑' : '白'}
                    </span>
                    <span
                      className={`font-semibold w-10 ${
                        entry.tag === 'best' || entry.tag === 'good'
                          ? 'text-emerald-300'
                          : entry.tag === 'miss' || entry.tag === 'blunder'
                            ? 'text-rose-300'
                            : 'text-stone-300'
                      }`}
                    >
                      {REVIEW_TAG_LABELS[entry.tag]}
                    </span>
                    <span className="text-stone-200 flex-1">{entry.note}</span>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => {
                setShowReview(false);
                resetGame();
              }}
              className="mt-4 w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 font-semibold"
            >
              再玩一局
            </button>
            <button
              type="button"
              onClick={() => setShowReview(false)}
              className="mt-2 w-full min-h-[44px] rounded-xl bg-slate-700 font-semibold"
            >
              關閉覆盤
            </button>
          </div>
        </div>
      )}

      {showRules && (
        <OriginLoreModal
          dossier={CHECKERS_LORE}
          onClose={() => setShowRules(false)}
          initialTab={rulesInitialTab}
          extraTab={{
            id: 'settings',
            label: `規則速查與手感 (${rules.label})`,
            content: (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5">
                  <h3 className="text-base font-bold text-amber-300 mb-2">
                    目前模式規則（{rules.label}）
                  </h3>
                  <ul className="text-xs sm:text-sm text-slate-300 space-y-2 list-disc pl-4">
                    <li>
                      僅使用深色格；雙方各 {piecesPerSide} 子，黑方先手（謎題依題目）。
                    </li>
                    <li>兵斜向移動一格；可跳吃，可連續跳且必須跳完。</li>
                    {ruleset === 'american' ? (
                      <>
                        <li>兵僅向前跳吃；王斜向一格任意方向（短王）。</li>
                        <li>若可吃子則必須吃。</li>
                      </>
                    ) : (
                      <>
                        <li>兵可向前或向後跳吃；王為飛王，可沿斜線任意格數移動與遠距跳吃。</li>
                        <li>多種吃法時必須選擇吃子數最多的序列。</li>
                      </>
                    )}
                    <li>無合法移動或無子的一方輸；連續 40 回合無吃子且無兵前進，或同一局面重複三次，判為和局。</li>
                    <li>模式：雙人／電腦名冊／系列賽／殘局謎題；提示會說明建議理由。</li>
                  </ul>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5">
                  <h3 className="text-base font-bold text-amber-300 mb-2">手感反饋與特效設定</h3>
                  <JuiceSettingsPanel className="text-slate-200" />
                </div>
              </div>
            ),
          }}
        />
      )}
    </div>
  );
}
