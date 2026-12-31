import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { TETRIS_LORE } from '@clubhouse/shared/lore/puzzleStrategy';
import { haptic, particles, shake, loadJuiceSettings, subscribeJuiceSettings } from '@clubhouse/shared/juice';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { ScoreFlash } from '@clubhouse/shared/ScoreFlash';
import { playImpact, playLose, playMove, playWin } from '@clubhouse/shared/synthAudio';
import { TouchButton, touchControlsWrapClass } from '@clubhouse/shared/TouchButton';
import { RefreshCw, Pause, Play, CircleHelp, X, BarChart3, ChevronDown, BookOpen, Orbit, ArrowLeft, ArrowRight, ArrowDown, RotateCcw, RotateCw, ArrowDownToLine } from 'lucide-react';
import { OrbitPuzzles } from './components/OrbitPuzzles';
import { loadOrbitRecord } from './utils/orbit';
import {
  BoardWell,
  type ClearBurstState,
  type ClearBurstTier,
  type CosmicEnergyTier,
  type HardDropTrail,
  type LockFlashState,
} from './components/BoardWell';
import { LeftPedestal, MobileSummaryStrip, RightPedestal } from './components/CabinetPedestals';
import { TabletopDrawer, type DrawerTab } from './components/TabletopDrawer';
import { TabletopMenu } from './components/TabletopMenu';
import {
  isFanfareClear,
  isRapidRetryKey,
  playClearFeedback,
} from './utils/audioFeedback';
import {
  computeStackTelemetry,
  computeBagDistribution,
  computeCombatStats,
  createInitialClearStats,
  recordClearStats,
  type ClearRecordStats,
} from './utils/telemetry';
import type { Difficulty, Mode, ScoreBreakdown } from './utils/tetrisLogic';
import {
  BOARD_SIZE,
  MODES,
  applyGarbage,
  cancelGarbage,
  collides,
  formatClearCallouts,
  getCellsForActive,
  isDailyMode,
  isGoalMet,
  isPracticeMode,
  isVersusMode,
  movePiece,
  shiftPieceUpOnGarbage,
  spawnPiece,
  tryRotateWithKick,
} from './utils/tetrisLogic';
import {
  DIFFICULTY_PRESETS,
  PLAYER_GARBAGE_DROP_CAP,
  evaluateBestMove,
  thinkDelayMs,
} from './utils/cpuAi';
import {
  createInitialField,
  finishClearing,
  lockPiece,
  nextFromQueue,
  type FieldState,
} from './utils/gameStep';
import {
  buildDailyShareText,
  computeDailyStreak,
  copyText,
  dailyProgressRatio,
  dailySeed,
  formatShareTime,
  generateSeededPieces,
  getDayRecord,
  loadDailyMeta,
  mergeDailyResult,
  saveDailyMeta,
  todayKeyUTC8,
  type DailyKind,
  type DailyMeta,
} from './utils/daily';
import {
  CHEESE_DEFAULT,
  TSPIN_PUZZLES,
  cheesePracticeSeed,
  cheeseStars,
  createCheeseBoard,
  loadPracticeMeta,
  mergeCheeseResult,
  mergeTspinResult,
  puzzleBoardFromRows,
  savePracticeMeta,
  tspinStars,
  type PracticeMeta,
  type TSpinPuzzle,
} from './utils/practice';
import {
  CPU_STYLE_ORDER,
  CPU_STYLES,
  applyCpuStyle,
  isStyleUnlocked,
  loadVersusMeta,
  recordSeriesGame,
  resetSeries,
  saveVersusMeta,
  seriesComplete,
  type CpuStyleId,
  type VersusMeta,
} from './utils/versusMeta';

const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];

const GRAVITY_LEVEL_INTERVAL = 800;
/** Solo personal bests — do not rename (save compatibility). */
const BEST_KEY = 'clubhouse:tetris-best';
/** Versus W/L streak — do not rename (save compatibility). */
const VERSUS_KEY = 'clubhouse-tetris-versus';
/** Coach panel dismissed flag — separate from score saves. */
const COACH_KEY = 'clubhouse:tetris-coach';

/** Guideline-ish DAS/ARR; soft drop closer to 1G so mobile hold feels responsive. */
const DAS_MS = 167;
const ARR_MS = 33;
const SOFT_DROP_MS = 20;
const LOCK_DELAY_MS = 500;
const LOCK_RESET_LIMIT = 15;
const CLEAR_ANIM_MS = 220;

function useNarrow(breakpointPx = 768): boolean {
  const [narrow, setNarrow] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < breakpointPx : false,
  );
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpointPx - 1}px)`);
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [breakpointPx]);
  return narrow;
}

function readCoachDismissed(): boolean {
  try {
    const parsed = JSON.parse(localStorage.getItem(COACH_KEY) || '{}');
    return Boolean(parsed && parsed.dismissed);
  } catch {
    return false;
  }
}

function writeCoachDismissed(dismissed: boolean) {
  try {
    localStorage.setItem(COACH_KEY, JSON.stringify({ dismissed }));
  } catch {
    /* storage unavailable */
  }
}

function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, ms) / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`;
}

function readBest(): Partial<Record<'marathon' | 'sprint' | 'ultra', number>> {
  try {
    const parsed = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeBest(next: Partial<Record<'marathon' | 'sprint' | 'ultra', number>>) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
}

interface VersusStats {
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  lastDifficulty: Difficulty;
}

function readVersusStats(): VersusStats {
  try {
    const parsed = JSON.parse(localStorage.getItem(VERSUS_KEY) || '{}');
    if (!parsed || typeof parsed !== 'object') {
      return { wins: 0, losses: 0, streak: 0, bestStreak: 0, lastDifficulty: 'normal' };
    }
    return {
      wins: Number(parsed.wins) || 0,
      losses: Number(parsed.losses) || 0,
      streak: Number(parsed.streak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      lastDifficulty:
        parsed.lastDifficulty === 'easy' ||
        parsed.lastDifficulty === 'normal' ||
        parsed.lastDifficulty === 'hard'
          ? parsed.lastDifficulty
          : 'normal',
    };
  } catch {
    return { wins: 0, losses: 0, streak: 0, bestStreak: 0, lastDifficulty: 'normal' };
  }
}

function writeVersusStats(next: VersusStats) {
  try {
    localStorage.setItem(VERSUS_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
}


/** Presentation-only scale for clear / T-Spin / B2B juice — does not affect scoring. */
function clearJuiceStrength(breakdown: ScoreBreakdown): number {
  let strength = 0.5;
  if (breakdown.label.includes('DOUBLE')) strength = 0.7;
  else if (breakdown.label.includes('TRIPLE')) strength = 0.85;
  else if (breakdown.label.includes('TETRIS')) strength = 1.15;
  if (breakdown.label.includes('T-SPIN')) strength = Math.max(strength, 0.9);
  if (breakdown.isBackToBack) strength = Math.min(1.45, strength + 0.2);
  if (breakdown.nextCombo >= 2) {
    strength = Math.min(1.5, strength + 0.06 * Math.min(breakdown.nextCombo, 8));
  }
  return strength;
}

function flashTone(breakdown: ScoreBreakdown): 'good' | 'neutral' {
  if (
    breakdown.isBackToBack ||
    breakdown.label.includes('TETRIS') ||
    breakdown.label.includes('T-SPIN') ||
    breakdown.nextCombo >= 3
  ) {
    return 'good';
  }
  return 'neutral';
}

function starsLabel(n: number): string {
  if (n <= 0) return '—';
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

export default function App() {
  const narrow = useNarrow();
  const [screen, setScreen] = useState<'menu' | 'play'>('play');
  const [mode, setMode] = useState<Mode>('marathon');
  const [difficulty, setDifficulty] = useState<Difficulty>(readVersusStats().lastDifficulty);
  const [player, setPlayer] = useState<FieldState>(createInitialField);
  const [cpu, setCpu] = useState<FieldState>(createInitialField);
  const [best, setBest] = useState(readBest);
  const [versusStats, setVersusStats] = useState(readVersusStats);
  const [versusWinner, setVersusWinner] = useState<'player' | 'cpu' | null>(null);
  const [coachOpen, setCoachOpen] = useState(() => !readCoachDismissed());
  const [orbitOpen, setOrbitOpen] = useState(false);
  const [orbitRecord, setOrbitRecord] = useState(loadOrbitRecord);
  const [effects, setEffects] = useState(() => loadJuiceSettings().fx);
  useEffect(() => subscribeJuiceSettings(settings => setEffects(settings.fx)), []);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('stats');
  const [dropFlashKey, setDropFlashKey] = useState(0);
  const [dropTrail, setDropTrail] = useState<HardDropTrail | null>(null);
  const [lockFlash, setLockFlash] = useState<LockFlashState | null>(null);
  const [clearBurst, setClearBurst] = useState<ClearBurstState | null>(null);
  const fxTimerRef = useRef<{ trail?: number; lock?: number; burst?: number }>({});
  const [showLore, setShowLore] = useState(false);
  const [flash, setFlash] = useState<{
    text: string;
    tone: 'good' | 'neutral';
    key: number;
  } | null>(null);
  const [cpuFlash, setCpuFlash] = useState<{
    text: string;
    tone: 'good' | 'neutral';
    key: number;
  } | null>(null);
  const [dailyMeta, setDailyMeta] = useState<DailyMeta>(loadDailyMeta);
  const [practiceMeta, setPracticeMeta] = useState<PracticeMeta>(loadPracticeMeta);
  const [versusMeta, setVersusMeta] = useState<VersusMeta>(loadVersusMeta);
  const [puzzleIndex, setPuzzleIndex] = useState(0);
  const [shareCopied, setShareCopied] = useState(false);
  const [lastStars, setLastStars] = useState(0);
  const [clearStats, setClearStats] = useState<ClearRecordStats>(createInitialClearStats);
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(() => new Set());
  const cheeseAttemptRef = useRef(0);
  const dailyRecordedRef = useRef(false);
  const practiceRecordedRef = useRef(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const boardShellRef = boardRef;
  const stageRef = useRef<HTMLElement>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);

  const lastDropTimeRef = useRef(performance.now());
  const cpuDropTimeRef = useRef(performance.now());
  const wasGameOverRef = useRef(false);
  const runStartRef = useRef(performance.now());
  const softDropRowsRef = useRef(0);
  const cpuSoftDropRef = useRef(0);
  const cpuPlanRef = useRef<{
    rotation: number;
    col: number;
    readyAt: number;
    hardDrop: boolean;
  } | null>(null);
  const versusSettledRef = useRef(false);

  const isVersus = isVersusMode(mode);
  const isDaily = isDailyMode(mode);
  const isPractice = isPracticeMode(mode);
  const [today, setRunDay] = useState(() => todayKeyUTC8());
  const suspended = screen !== 'play' || player.paused || drawerOpen || showLore || orbitOpen;
  const suspendedAt = useRef<number | null>(null);
  const releaseInputs = useCallback(() => {
    held.current = { left: false, right: false, down: false };
    shift.current.dir = 0;
    setPressedKeys(new Set());
  }, []);
  const todayDaily = getDayRecord(dailyMeta, today);
  const dailyKind: DailyKind | null =
    mode === 'dailySprint' ? 'sprint' : mode === 'dailyUltra' ? 'ultra' : null;
  const todayKindBest =
    dailyKind === 'sprint' ? todayDaily.sprint : dailyKind === 'ultra' ? todayDaily.ultra : null;
  const dailyStreak = computeDailyStreak(dailyMeta, today);
  const activePuzzle: TSpinPuzzle = TSPIN_PUZZLES[puzzleIndex] ?? TSPIN_PUZZLES[0];
  const preset = applyCpuStyle(difficulty, versusMeta.style);

  useEffect(() => {
    const timers = fxTimerRef.current;
    return () => {
      if (timers.trail) window.clearTimeout(timers.trail);
      if (timers.lock) window.clearTimeout(timers.lock);
      if (timers.burst) window.clearTimeout(timers.burst);
    };
  }, []);

  const triggerLockVisuals = useCallback(
    (
      landed: NonNullable<FieldState['active']>,
      origin?: NonNullable<FieldState['active']>,
    ) => {
      const nowKey = Date.now();
      const landedCells = getCellsForActive(landed);
      const cellSet = new Set(landedCells.map((p) => `${p.row},${p.col}`));
      setLockFlash({ key: nowKey, cells: cellSet });
      if (fxTimerRef.current.lock) window.clearTimeout(fxTimerRef.current.lock);
      fxTimerRef.current.lock = window.setTimeout(() => setLockFlash(null), 260);

      if (origin && landed.position.row > origin.position.row) {
        const originCells = getCellsForActive(origin);
        const minCol = Math.min(...landedCells.map((c) => c.col));
        const maxCol = Math.max(...landedCells.map((c) => c.col));
        const startRow = Math.min(...originCells.map((c) => c.row));
        const endRow = Math.max(...landedCells.map((c) => c.row));
        setDropTrail({
          key: nowKey,
          minCol,
          maxCol,
          startRow,
          endRow,
          type: landed.type,
        });
        if (fxTimerRef.current.trail) window.clearTimeout(fxTimerRef.current.trail);
        fxTimerRef.current.trail = window.setTimeout(() => setDropTrail(null), 240);
      }
    },
    [],
  );

  // Keep the timers independent of the frequent score and gravity renders.
  const dismissPlayerFlash = useCallback(() => setFlash(null), []);
  const dismissCpuFlash = useCallback(() => setCpuFlash(null), []);
  const showPlayerFlash = useCallback(
    (breakdown: ScoreBreakdown, clearedRows?: number[] | null) => {
      const callouts = formatClearCallouts(breakdown);
      if (callouts.length === 0 && breakdown.total <= 0) return;
      const text =
        callouts.length > 0 ? callouts.join(' · ') : `+${breakdown.total}`;
      const isTetris = breakdown.label.includes('TETRIS');
      const isTSpin = breakdown.label.includes('T-SPIN');
      const isPerfectClear = breakdown.perfectClearScore > 0;
      const tier: ClearBurstTier = isPerfectClear
        ? 'perfect'
        : breakdown.isBackToBack
          ? 'b2b'
          : isTetris
            ? 'tetris'
            : isTSpin
              ? 'tspin'
              : 'normal';
      const centerRow =
        clearedRows && clearedRows.length > 0
          ? clearedRows.reduce((acc, r) => acc + r, 0) / clearedRows.length
          : 14;

      queueMicrotask(() => {
        playClearFeedback(breakdown);
        const el = boardShellRef.current;
        const strength = clearJuiceStrength(breakdown);
        haptic('combo', strength);

        const cosmicColors = isTSpin
          ? ['#c084fc', '#e879f9', '#38f2ff', '#ffffff']
          : isTetris || breakdown.isBackToBack || isPerfectClear
            ? ['#ffd166', '#38f2ff', '#c084fc', '#fef08a', '#ffffff']
            : ['#38f2ff', '#7dd3fc', '#b77bff', '#e0f2fe'];

        particles('burst', {
          el,
          strength,
          colors: cosmicColors,
          count: Math.min(36, Math.round(14 + strength * 14)),
        });

        if (isTetris || isPerfectClear || breakdown.nextCombo >= 3) {
          particles('confetti', {
            el,
            strength: Math.max(1.05, strength),
            colors: ['#38f2ff', '#ffd166', '#c084fc', '#34f5c5', '#ffffff'],
          });
        }
        if (isFanfareClear(breakdown) || breakdown.isBackToBack || breakdown.nextCombo >= 2) {
          particles('sparkle', {
            el,
            strength: Math.max(1.2, strength * 1.25),
            colors: cosmicColors,
            count: isTetris || isPerfectClear ? 32 : 22,
          });
        }

        const key = Date.now();
        setClearBurst({ key, centerRow, tier });
        if (fxTimerRef.current.burst) window.clearTimeout(fxTimerRef.current.burst);
        fxTimerRef.current.burst = window.setTimeout(() => setClearBurst(null), 540);
        setFlash({ text, tone: flashTone(breakdown), key });
      });
    },
    [],
  );

  const showCpuFlash = useCallback((breakdown: ScoreBreakdown) => {
    const callouts = formatClearCallouts(breakdown);
    if (callouts.length === 0) return;
    queueMicrotask(() => {
      setCpuFlash({
        text: callouts.join(' · '),
        tone: flashTone(breakdown),
        key: Date.now(),
      });
    });
  }, []);

  const buildPlayerField = useCallback(
    (nextMode: Mode, puzzle: TSpinPuzzle, day: string): FieldState => {
      if (nextMode === 'dailySprint' || nextMode === 'dailyUltra') {
        const kind: DailyKind = nextMode === 'dailySprint' ? 'sprint' : 'ultra';
        const pieces = generateSeededPieces(dailySeed(day, kind));
        return createInitialField({ pieces, refillBags: false });
      }
      if (nextMode === 'cheese') {
        cheeseAttemptRef.current += 1;
        const seed = cheesePracticeSeed(cheeseAttemptRef.current);
        return createInitialField({
          board: createCheeseBoard(CHEESE_DEFAULT.garbageRows, seed),
        });
      }
      if (nextMode === 'tspin') {
        return createInitialField({
          board: puzzleBoardFromRows(puzzle.rows),
          pieces: puzzle.queue,
          puzzleGoal: puzzle.require,
          refillBags: false,
          allowHold: false,
        });
      }
      return createInitialField();
    },
    [],
  );

  const startRun = useCallback(
    (
      nextMode: Mode,
      nextDifficulty: Difficulty = difficulty,
      options: { puzzleIndex?: number; keepSeries?: boolean } = {},
    ) => {
      const nextPuzzleIndex =
        options.puzzleIndex !== undefined ? options.puzzleIndex : puzzleIndex;
      const puzzle = TSPIN_PUZZLES[nextPuzzleIndex] ?? TSPIN_PUZZLES[0];
      setPuzzleIndex(nextPuzzleIndex);
      setMode(nextMode);
      setDifficulty(nextDifficulty);
      setFlash(null);
      setCpuFlash(null);
      setDropTrail(null);
      setLockFlash(null);
      setClearBurst(null);
      setVersusWinner(null);
      setShareCopied(false);
      setLastStars(0);
      setClearStats(createInitialClearStats());
      versusSettledRef.current = false;
      dailyRecordedRef.current = false;
      practiceRecordedRef.current = false;
      wasGameOverRef.current = false;
      softDropRowsRef.current = 0;
      cpuSoftDropRef.current = 0;
      cpuPlanRef.current = null;
      const day = todayKeyUTC8();
      setRunDay(day);
      releaseInputs();
      lock.current = { groundedAt: null, resets: 0 };
      suspendedAt.current = drawerOpen ? performance.now() : null;
      if (!drawerOpen) boardRef.current?.focus({ preventScroll: true });
      setPlayer(buildPlayerField(nextMode, puzzle, day));
      setCpu(createInitialField());
      if (nextMode === 'versus' && !options.keepSeries) {
        setVersusMeta((prev) => {
          const next = resetSeries(prev);
          saveVersusMeta(next);
          return next;
        });
      }
      const now = performance.now();
      lastDropTimeRef.current = now;
      cpuDropTimeRef.current = now;
      runStartRef.current = now;
    },
    [difficulty, puzzleIndex, buildPlayerField, releaseInputs, drawerOpen],
  );

  const handleRestart = () => startRun(mode, difficulty, { keepSeries: true });

  const triggerRapidRetry = useCallback(() => {
    if (isVersus && versusMeta.bo3 && !seriesComplete(versusMeta)) {
      startRun('versus', difficulty, { keepSeries: true });
    } else if (isVersus && versusMeta.bo3 && seriesComplete(versusMeta)) {
      startRun('versus', difficulty);
    } else {
      handleRestart();
    }
  }, [isVersus, versusMeta, difficulty, handleRestart, startRun]);

  const isGameOver =
    player.gameOver || (isVersus && (cpu.gameOver || versusWinner !== null));
  const isGameOverRef = useRef(isGameOver);
  isGameOverRef.current = isGameOver;

  const triggerRapidRetryRef = useRef(triggerRapidRetry);
  triggerRapidRetryRef.current = triggerRapidRetry;

  useEffect(() => {
    const ended =
      player.gameOver || (isVersus && (cpu.gameOver || versusWinner !== null));
    if (ended && !wasGameOverRef.current) {
      if (isVersus) {
        if (versusWinner === 'player') {
          playWin();
          haptic('win');
          particles('confetti', { el: boardShellRef.current, strength: 1.1 });
        } else playLose();
      } else if (player.cleared) {
        playWin();
        haptic('win');
        particles('confetti', { el: boardShellRef.current, strength: 1.1 });
      } else {
        playLose();
      }
    }
    wasGameOverRef.current = ended;
  }, [player.gameOver, player.cleared, cpu.gameOver, isVersus, versusWinner]);

  // Freeze the remaining gravity, lock and CPU delays while reading a panel.
  useLayoutEffect(() => {
    const now = performance.now();
    if (suspended) {
      suspendedAt.current = now;
      releaseInputs();
    } else if (suspendedAt.current !== null) {
      const gap = now - suspendedAt.current;
      runStartRef.current += gap;
      lastDropTimeRef.current += gap;
      if (lock.current.groundedAt !== null) lock.current.groundedAt += gap;
      if (cpuPlanRef.current) cpuPlanRef.current.readyAt += gap;
      suspendedAt.current = null;
    }
  }, [suspended, releaseInputs]);

  // Solo run timer.
  useEffect(() => {
    if (isVersus || player.gameOver || suspended) return;
    const id = window.setInterval(() => {
      setPlayer((prev) => {
        if (prev.gameOver || prev.paused) return prev;
        const elapsedMs = performance.now() - runStartRef.current;
        if (isGoalMet(mode, prev.lines, elapsedMs)) {
          const limit = MODES[mode].timeLimitMs;
          return {
            ...prev,
            elapsedMs: limit ?? elapsedMs,
            active: null,
            cleared: true,
            gameOver: true,
          };
        }
        return { ...prev, elapsedMs };
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [player.gameOver, suspended, mode, isVersus]);

  // Solo personal bests (classic modes only — daily/practice use their own stores).
  useEffect(() => {
    if (isVersus || isDaily || isPractice || !player.gameOver) return;
    const soloMode = mode as 'marathon' | 'sprint' | 'ultra';
    const config = MODES[soloMode];
    const value = config.recordKind === 'time' ? player.elapsedMs : player.score;
    if (config.recordKind === 'time' && !player.cleared) return;
    setBest((prev) => {
      const current = prev[soloMode];
      const better =
        current === undefined ||
        (config.rank === 'fastest' ? value < current : value > current);
      if (!better) return prev;
      const next = { ...prev, [soloMode]: value };
      writeBest(next);
      return next;
    });
  }, [
    player.gameOver,
    player.cleared,
    player.elapsedMs,
    player.score,
    mode,
    isVersus,
    isDaily,
    isPractice,
  ]);

  // Daily challenge records.
  useEffect(() => {
    if (!isDaily || !player.gameOver || dailyRecordedRef.current) return;
    dailyRecordedRef.current = true;
    const kind: DailyKind = mode === 'dailySprint' ? 'sprint' : 'ultra';
    const value = kind === 'sprint' ? player.elapsedMs : player.score;
    const cleared = kind === 'sprint' ? player.cleared : true;
    setDailyMeta((prev) => {
      const next = mergeDailyResult(prev, today, kind, value, player.lines, cleared);
      saveDailyMeta(next);
      return next;
    });
  }, [isDaily, player.gameOver, player.cleared, player.elapsedMs, player.score, player.lines, mode, today]);

  // Practice stars.
  useEffect(() => {
    if (!isPractice || !player.gameOver || practiceRecordedRef.current) return;
    practiceRecordedRef.current = true;
    if (mode === 'cheese') {
      const stars = cheeseStars(player.elapsedMs, player.cleared);
      setLastStars(stars);
      setPracticeMeta((prev) => {
        const next = mergeCheeseResult(prev, stars, player.cleared);
        savePracticeMeta(next);
        return next;
      });
      return;
    }
    const stars = tspinStars(player.locks, player.cleared, activePuzzle);
    setLastStars(stars);
    setPracticeMeta((prev) => {
      const next = mergeTspinResult(prev, activePuzzle.id, stars);
      savePracticeMeta(next);
      return next;
    });
  }, [
    isPractice,
    player.gameOver,
    player.cleared,
    player.elapsedMs,
    player.locks,
    mode,
    activePuzzle,
  ]);

  // Versus win/loss + streak + optional BO3 series.
  useEffect(() => {
    if (!isVersus || versusSettledRef.current) return;
    let winner: 'player' | 'cpu' | null = null;
    if (cpu.gameOver && !player.gameOver) winner = 'player';
    else if (player.gameOver && !cpu.gameOver) winner = 'cpu';
    else if (player.gameOver && cpu.gameOver) winner = 'cpu';
    if (!winner) return;
    versusSettledRef.current = true;
    setVersusWinner(winner);
    setVersusStats((prev) => {
      const wins = prev.wins + (winner === 'player' ? 1 : 0);
      const losses = prev.losses + (winner === 'cpu' ? 1 : 0);
      const streak = winner === 'player' ? prev.streak + 1 : 0;
      const bestStreak = Math.max(prev.bestStreak, streak);
      const next = {
        wins,
        losses,
        streak,
        bestStreak,
        lastDifficulty: difficulty,
      };
      writeVersusStats(next);
      return next;
    });
    setVersusMeta((prev) => {
      const next = recordSeriesGame(prev, winner);
      saveVersusMeta(next);
      return next;
    });
  }, [isVersus, player.gameOver, cpu.gameOver, difficulty]);

  const held = useRef({ left: false, right: false, down: false });
  const shift = useRef<{ dir: -1 | 0 | 1; nextAt: number }>({ dir: 0, nextAt: 0 });
  const softDropAt = useRef(0);
  const lock = useRef<{ groundedAt: number | null; resets: number }>({
    groundedAt: null,
    resets: 0,
  });

  const isGrounded = (board: FieldState['board'], piece: NonNullable<FieldState['active']>) =>
    movePiece(board, piece, 1, 0) === null;

  const refreshLock = useCallback(
    (board: FieldState['board'], piece: NonNullable<FieldState['active']>, now: number) => {
      if (!isGrounded(board, piece)) {
        lock.current.groundedAt = null;
        return;
      }
      if (lock.current.resets < LOCK_RESET_LIMIT) {
        lock.current.groundedAt = now;
        lock.current.resets += 1;
      }
    },
    [],
  );

  const resetLock = useCallback(() => {
    lock.current.groundedAt = null;
    lock.current.resets = 0;
    softDropRowsRef.current = 0;
  }, []);

  const deliverAttack = useCallback(
    (
      attacker: 'player' | 'cpu',
      attack: number,
    ) => {
      if (attack <= 0 || !isVersus) return;
      if (attacker === 'player') {
        setPlayer((p) => {
          const cancelled = cancelGarbage(p.incomingGarbage, attack);
          if (cancelled.outgoing > 0) {
            setCpu((c) => ({
              ...c,
              incomingGarbage: c.incomingGarbage + cancelled.outgoing,
            }));
          }
          return { ...p, incomingGarbage: cancelled.incoming };
        });
      } else {
        setCpu((c) => {
          const cancelled = cancelGarbage(c.incomingGarbage, attack);
          if (cancelled.outgoing > 0) {
            setPlayer((p) => ({
              ...p,
              incomingGarbage: p.incomingGarbage + cancelled.outgoing,
            }));
          }
          return { ...c, incomingGarbage: cancelled.incoming };
        });
      }
    },
    [isVersus],
  );

  const maybeDropGarbage = useCallback(
    (field: FieldState, cap: number): FieldState => {
      if (field.incomingGarbage <= 0 || field.active === null) return field;
      const drop = Math.min(field.incomingGarbage, cap);
      const hole = Math.floor(Math.random() * BOARD_SIZE.cols);
      const nextBoard = applyGarbage(field.board, drop, hole);
      if (!nextBoard) {
        return { ...field, gameOver: true, active: null };
      }
      if (field.active && collides(nextBoard, field.active)) {
        const shifted = shiftPieceUpOnGarbage(nextBoard, field.active, drop);
        if (shifted) {
          return {
            ...field,
            board: nextBoard,
            active: shifted,
            incomingGarbage: field.incomingGarbage - drop,
          };
        }
        return {
          ...field,
          board: nextBoard,
          incomingGarbage: field.incomingGarbage - drop,
          gameOver: true,
          active: null,
        };
      }
      return {
        ...field,
        board: nextBoard,
        incomingGarbage: field.incomingGarbage - drop,
      };
    },
    [],
  );

  const applyMove = useCallback(
    (dRow: number, dCol: number) => {
      const now = performance.now();
      setPlayer((prev) => {
        if (!prev.active || prev.gameOver || prev.paused || prev.clearing) return prev;
        if (isVersus && versusWinner) return prev;
        const moved = movePiece(prev.board, prev.active, dRow, dCol);
        if (!moved) return prev;
        if (dRow > 0) softDropRowsRef.current += dRow;
        refreshLock(prev.board, moved, now);
        return { ...prev, active: moved, lastAction: 'move' };
      });
    },
    [refreshLock, isVersus, versusWinner],
  );

  const applyRotate = useCallback(
    (dir: 1 | -1) => {
      const now = performance.now();
      setPlayer((prev) => {
        if (!prev.active || prev.gameOver || prev.paused || prev.clearing) return prev;
        if (isVersus && versusWinner) return prev;
        const { piece: rotated, kickIndex } = tryRotateWithKick(
          prev.board,
          prev.active,
          dir,
        );
        if (kickIndex < 0) return prev;
        queueMicrotask(() => {
          playMove();
          haptic('tap');
        });
        refreshLock(prev.board, rotated, now);
        return {
          ...prev,
          active: rotated,
          lastAction: 'rotate',
          lastKickIndex: kickIndex,
        };
      });
    },
    [refreshLock, isVersus, versusWinner],
  );

  const hardDrop = useCallback(() => {
    if (suspended || isGameOver || player.clearing) return;
    playImpact(0.45);
    haptic('impact');
    shake(boardRef.current, 1.25);
    setDropFlashKey((k) => k + 1);
    setPlayer((prev) => {
      if (!prev.active || prev.gameOver || prev.paused || prev.clearing) return prev;
      if (isVersus && versusWinner) return prev;
      const origin = prev.active;
      let piece = prev.active;
      let rows = 0;
      for (;;) {
        const moved = movePiece(prev.board, piece, 1, 0);
        if (!moved) break;
        piece = moved;
        rows += 1;
      }
      const soft = softDropRowsRef.current;
      resetLock();
      const landedPiece = piece;
      queueMicrotask(() => triggerLockVisuals(landedPiece, origin));
      const outcome = lockPiece(
        { ...prev, active: piece, lastAction: 'drop' },
        mode,
        rows,
        soft,
      );
      if (isFanfareClear(outcome.breakdown)) {
        shake(boardRef.current, 2.2);
      }
      if (outcome.breakdown && outcome.linesCleared > 0) {
        showPlayerFlash(outcome.breakdown, outcome.field.clearing);
        setClearStats((prevStats) =>
          recordClearStats(
            prevStats,
            outcome.linesCleared,
            outcome.breakdown?.label.includes('T-SPIN') ?? false,
            outcome.attack,
          ),
        );
      }
      if (outcome.attack > 0) {
        queueMicrotask(() => deliverAttack('player', outcome.attack));
      }
      let field = outcome.field;
      if (isVersus && !field.clearing && field.active) {
        field = maybeDropGarbage(field, PLAYER_GARBAGE_DROP_CAP);
      }
      return field;
    });
    lastDropTimeRef.current = performance.now();
  }, [
    suspended,
    isGameOver,
    player.clearing,
    mode,
    resetLock,
    triggerLockVisuals,
    showPlayerFlash,
    deliverAttack,
    isVersus,
    versusWinner,
    maybeDropGarbage,
  ]);

  const holdPiece = useCallback(() => {
    setPlayer((prev) => {
      if (
        !prev.active ||
        prev.gameOver ||
        prev.paused ||
        prev.clearing ||
        !prev.holdEnabled ||
        !prev.canHold
      ) {
        return prev;
      }
      if (isVersus && versusWinner) return prev;
      const currentType = prev.active.type;
      resetLock();
      if (prev.hold === null) {
        const next = nextFromQueue(prev.queue, prev.refillBags);
        if (next.type === null) {
          return {
            ...prev,
            active: null,
            queue: next.remaining,
            hold: currentType,
            gameOver: true,
          };
        }
        const active = spawnPiece(next.type);
        if (collides(prev.board, active)) {
          return {
            ...prev,
            active: null,
            queue: next.remaining,
            hold: currentType,
            gameOver: true,
          };
        }
        return {
          ...prev,
          active,
          queue: next.remaining,
          hold: currentType,
          canHold: false,
          lastAction: 'spawn',
          lastKickIndex: -1,
        };
      }
      const active = spawnPiece(prev.hold);
      if (collides(prev.board, active)) {
        return { ...prev, active: null, hold: currentType, gameOver: true };
      }
      return {
        ...prev,
        active,
        hold: currentType,
        canHold: false,
        lastAction: 'spawn',
        lastKickIndex: -1,
      };
    });
  }, [resetLock, isVersus, versusWinner]);

  const startShift = useCallback(
    (dir: -1 | 1) => {
      shift.current = { dir, nextAt: performance.now() + DAS_MS };
      applyMove(0, dir);
    },
    [applyMove],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (screen !== 'play' || showLore || orbitOpen) return;
      if (drawerOpen) {
        if (event.key === 'Escape') {
          setDrawerOpen(false);
          boardRef.current?.focus({ preventScroll: true });
        }
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === ' ' && target?.closest('button, a, [role="button"]')) return;
      const key = event.key;

      if (event.repeat && isRapidRetryKey(event)) return;
      if (isGameOverRef.current && isRapidRetryKey(event)) {
        event.preventDefault();
        triggerRapidRetryRef.current();
        return;
      }

      if (isGameOverRef.current || (player.paused && key.toLowerCase() !== 'p')) return;
      if ((mode === 'sprint' || mode === 'dailySprint') && (key === 'r' || key === 'R')) {
        event.preventDefault();
        triggerRapidRetryRef.current();
        return;
      }

      const handled = [
        'ArrowLeft',
        'ArrowRight',
        'ArrowDown',
        'ArrowUp',
        ' ',
        'z',
        'Z',
        'x',
        'X',
        'c',
        'C',
        'Shift',
        'p',
        'P',
      ].includes(key);
      if (!handled) return;
      event.preventDefault();

      setPressedKeys((prev) => {
        if (prev.has(key)) return prev;
        const next = new Set(prev);
        next.add(key);
        return next;
      });

      if (key === 'p' || key === 'P') {
        if (event.repeat) return;
        setPlayer((prev) => (prev.gameOver ? prev : { ...prev, paused: !prev.paused }));
        return;
      }
      if (event.repeat) return;

      if (key === 'ArrowLeft') {
        held.current.left = true;
        startShift(-1);
      } else if (key === 'ArrowRight') {
        held.current.right = true;
        startShift(1);
      } else if (key === 'ArrowDown') {
        held.current.down = true;
        softDropAt.current = performance.now() + SOFT_DROP_MS;
        applyMove(1, 0);
      } else if (key === 'ArrowUp' || key === 'x' || key === 'X') {
        applyRotate(1);
      } else if (key === 'z' || key === 'Z') {
        applyRotate(-1);
      } else if (key === ' ') {
        hardDrop();
      } else if (key === 'c' || key === 'C' || key === 'Shift') {
        holdPiece();
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const key = event.key;
      setPressedKeys((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
      if (key === 'ArrowLeft') {
        held.current.left = false;
        if (shift.current.dir === -1) {
          if (held.current.right) startShift(1);
          else shift.current.dir = 0;
        }
      } else if (key === 'ArrowRight') {
        held.current.right = false;
        if (shift.current.dir === 1) {
          if (held.current.left) startShift(-1);
          else shift.current.dir = 0;
        }
      } else if (key === 'ArrowDown') {
        held.current.down = false;
      }
    };

    const pauseOnLeave = () => {
      releaseInputs();
      setPlayer((prev) => (prev.gameOver || prev.paused ? prev : { ...prev, paused: true }));
    };
    const onVisibilityChange = () => {
      if (document.hidden) pauseOnLeave();
    };
    // The result dialog handles Enter and Space locally and traps bubbling keys.
    const captureRetry = (event: KeyboardEvent) => {
      if (isGameOverRef.current && event.code === 'KeyR') handleKeyDown(event);
    };
    window.addEventListener('keydown', captureRetry, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', pauseOnLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', captureRetry, true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', pauseOnLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [startShift, applyMove, applyRotate, hardDrop, holdPiece, mode, screen, showLore, drawerOpen, orbitOpen, player.paused, releaseInputs]);

  // Player clear animation finish.
  useEffect(() => {
    if (!player.clearing || suspended) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => {
        setPlayer((prev) => {
          let next = finishClearing(prev, mode);
          if (isVersus && next.active && !next.gameOver) {
            next = maybeDropGarbage(next, PLAYER_GARBAGE_DROP_CAP);
          }
          return next;
        });
        lastDropTimeRef.current = performance.now();
      },
      reduceMotion ? 0 : CLEAR_ANIM_MS,
    );
    return () => window.clearTimeout(timer);
  }, [player.clearing, suspended, mode, isVersus, maybeDropGarbage]);

  // CPU clear animation finish.
  useEffect(() => {
    if (!isVersus || !cpu.clearing || suspended) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => {
        setCpu((prev) => {
          let next = finishClearing(prev, 'versus');
          if (next.active && !next.gameOver) {
            next = maybeDropGarbage(next, preset.garbageDropCap);
          }
          cpuPlanRef.current = null;
          return next;
        });
        cpuDropTimeRef.current = performance.now();
      },
      reduceMotion ? 0 : CLEAR_ANIM_MS,
    );
    return () => window.clearTimeout(timer);
  }, [cpu.clearing, suspended, isVersus, maybeDropGarbage, preset.garbageDropCap]);

  // Player frame loop.
  useEffect(() => {
    if (player.gameOver || suspended || (isVersus && versusWinner)) return;
    let frame = 0;

    const step = () => {
      frame = requestAnimationFrame(step);
      const now = performance.now();

      if (shift.current.dir !== 0 && now >= shift.current.nextAt) {
        applyMove(0, shift.current.dir);
        shift.current.nextAt = now + ARR_MS;
      }

      if (held.current.down && now >= softDropAt.current) {
        applyMove(1, 0);
        softDropAt.current = now + SOFT_DROP_MS;
      }

      setPlayer((prev) => {
        if (!prev.active || prev.gameOver || prev.paused || prev.clearing) return prev;
        if (isVersus && versusWinner) return prev;

        if (isGrounded(prev.board, prev.active)) {
          if (lock.current.groundedAt === null) {
            lock.current.groundedAt = now;
            return prev;
          }
          if (now - lock.current.groundedAt < LOCK_DELAY_MS) return prev;
          lock.current.groundedAt = null;
          lock.current.resets = 0;
          lastDropTimeRef.current = now;
          const soft = softDropRowsRef.current;
          softDropRowsRef.current = 0;
          const landedPiece = prev.active;
          queueMicrotask(() => triggerLockVisuals(landedPiece));
          const outcome = lockPiece(prev, mode, 0, soft);
          if (outcome.breakdown && outcome.linesCleared > 0) {
            showPlayerFlash(outcome.breakdown, outcome.field.clearing);
            setClearStats((prevStats) =>
              recordClearStats(
                prevStats,
                outcome.linesCleared,
                outcome.breakdown?.label.includes('T-SPIN') ?? false,
                outcome.attack,
              ),
            );
          }
          if (outcome.attack > 0) {
            queueMicrotask(() => deliverAttack('player', outcome.attack));
          }
          let field = outcome.field;
          if (isVersus && !field.clearing && field.active) {
            field = maybeDropGarbage(field, PLAYER_GARBAGE_DROP_CAP);
          }
          return field;
        }

        lock.current.groundedAt = null;
        const interval = Math.max(60, GRAVITY_LEVEL_INTERVAL - (prev.level - 1) * 60);
        if (now - lastDropTimeRef.current < interval) return prev;
        lastDropTimeRef.current = now;
        const moved = movePiece(prev.board, prev.active, 1, 0);
        return moved ? { ...prev, active: moved, lastAction: 'move' } : prev;
      });
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [
    player.gameOver,
    suspended,
    mode,
    applyMove,
    triggerLockVisuals,
    showPlayerFlash,
    deliverAttack,
    isVersus,
    versusWinner,
    maybeDropGarbage,
  ]);

  // CPU think + act loop (versus only).
  useEffect(() => {
    if (!isVersus || suspended || player.gameOver || cpu.gameOver || versusWinner) {
      return;
    }
    let frame = 0;

    const step = () => {
      frame = requestAnimationFrame(step);
      const now = performance.now();

      setCpu((prev) => {
        if (!prev.active || prev.gameOver || prev.clearing) return prev;

        if (!cpuPlanRef.current) {
          const evaluation = evaluateBestMove(
            prev.board,
            prev.active.type,
            prev.hold,
            prev.queue[0] ?? null,
            prev.queue[1] ?? null,
            prev.canHold && prev.holdEnabled,
            preset,
            {
              backToBackReady: prev.backToBackReady,
              combo: prev.combo,
              level: prev.level,
            },
          );
          if (evaluation.useHold && evaluation.plan) {
            const holdPieceType = prev.active.type;
            const nextActiveType = prev.hold ?? prev.queue[0] ?? null;
            if (nextActiveType) {
              const newQueue = prev.hold ? prev.queue : prev.queue.slice(1);
              const spawned = spawnPiece(nextActiveType);
              cpuPlanRef.current = {
                rotation: evaluation.plan.rotation,
                col: evaluation.plan.col,
                readyAt: now + thinkDelayMs(preset),
                hardDrop: false,
              };
              return {
                ...prev,
                active: spawned,
                hold: holdPieceType,
                canHold: false,
                queue: newQueue,
              };
            }
          }
          const plan = evaluation.plan;
          if (!plan) {
            // No legal placement — top out.
            return { ...prev, gameOver: true, active: null };
          }
          cpuPlanRef.current = {
            rotation: plan.rotation,
            col: plan.col,
            readyAt: now + thinkDelayMs(preset),
            hardDrop: false,
          };
          return prev;
        }

        const plan = cpuPlanRef.current;
        if (now < plan.readyAt) return prev;

        let piece = prev.active;
        let board = prev.board;
        let lastAction = prev.lastAction;
        let lastKickIndex = prev.lastKickIndex;

        // Rotate toward target.
        let rotGuard = 0;
        while (piece.rotation !== plan.rotation && rotGuard < 4) {
          const { piece: next, kickIndex } = tryRotateWithKick(board, piece, 1);
          if (kickIndex < 0) break;
          piece = next;
          lastAction = 'rotate';
          lastKickIndex = kickIndex;
          rotGuard += 1;
        }

        // Shift toward target column.
        const targetCol = plan.col;
        let shiftGuard = 0;
        while (piece.position.col !== targetCol && shiftGuard < 12) {
          const dir = targetCol > piece.position.col ? 1 : -1;
          const moved = movePiece(board, piece, 0, dir);
          if (!moved) break;
          piece = moved;
          lastAction = 'move';
          shiftGuard += 1;
        }

        // Hard drop.
        let rows = 0;
        for (;;) {
          const moved = movePiece(board, piece, 1, 0);
          if (!moved) break;
          piece = moved;
          rows += 1;
        }

        cpuPlanRef.current = null;
        cpuSoftDropRef.current = 0;
        const outcome = lockPiece(
          {
            ...prev,
            active: piece,
            lastAction: lastAction === 'rotate' ? 'rotate' : 'drop',
            lastKickIndex,
          },
          'versus',
          rows,
          0,
        );
        if (outcome.breakdown && outcome.linesCleared > 0) {
          showCpuFlash(outcome.breakdown);
        }
        if (outcome.attack > 0) {
          queueMicrotask(() => deliverAttack('cpu', outcome.attack));
        }
        let field = outcome.field;
        if (!field.clearing && field.active) {
          field = maybeDropGarbage(field, preset.garbageDropCap);
        }
        cpuDropTimeRef.current = now;
        return field;
      });
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [
    isVersus,
    suspended,
    player.gameOver,
    cpu.gameOver,
    versusWinner,
    preset,
    showCpuFlash,
    deliverAttack,
    maybeDropGarbage,
  ]);

  const handleTogglePause = () => {
    if (player.paused) boardRef.current?.focus({ preventScroll: true });
    setPlayer((prev) => ({ ...prev, paused: !prev.paused }));
  };

  const gameOver =
    player.gameOver || (isVersus && (cpu.gameOver || versusWinner !== null));

  const statusText = gameOver
    ? isVersus
      ? versusWinner === 'player'
        ? versusMeta.bo3 && seriesComplete(versusMeta)
          ? `系列賽勝利 ${versusMeta.seriesPlayer}–${versusMeta.seriesCpu}`
          : '勝利！'
        : versusMeta.bo3 && seriesComplete(versusMeta)
          ? `系列賽敗北 ${versusMeta.seriesPlayer}–${versusMeta.seriesCpu}`
          : '敗北…'
      : player.cleared
        ? isPractice
          ? `過關！${starsLabel(lastStars)}`
          : '完成！'
        : '遊戲結束'
    : player.paused
      ? '暫停中'
      : isVersus
        ? `對戰中（CPU：${preset.label}・${CPU_STYLES[versusMeta.style].label}${
            versusMeta.bo3
              ? `・BO3 ${versusMeta.seriesPlayer}–${versusMeta.seriesCpu}`
              : ''
          }）`
        : isDaily
          ? `每日挑戰 ${today}・連勝 ${dailyStreak} 天`
          : mode === 'tspin'
            ? `${activePuzzle.name}：${activePuzzle.blurb}`
            : mode === 'cheese'
              ? `挖掉 ${CHEESE_DEFAULT.lineGoal} 行垃圾`
              : narrow
                ? '按住左右／軟降可連續移動；下方有旋轉與暫存'
                : '使用方向鍵與空白鍵操作；C 暫存';

  useEffect(() => {
    if (!narrow || screen !== 'play') {
      setStageSize(null);
      return;
    }
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize((prev) =>
          prev &&
          Math.abs(prev.width - rect.width) < 1 &&
          Math.abs(prev.height - rect.height) < 1
            ? prev
            : { width: rect.width, height: rect.height },
        );
      }
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [narrow, screen, coachOpen, mode]);

  const wellWidth = (() => {
    if (!narrow) return isVersus ? 228 : 284;
    const fallbackH =
      typeof window !== 'undefined'
        ? Math.max(240, window.innerHeight - (coachOpen ? 316 : 268))
        : 360;
    const fallbackW =
      typeof window !== 'undefined' ? Math.max(280, window.innerWidth - 20) : 360;
    const availH = stageSize?.height ?? fallbackH;
    const availW = stageSize?.width ?? fallbackW;
    // Cabinet vertical chrome (~34px) + breathing room (12px) leaves 2 * wellWidth for the 10:20 well.
    const maxByHeight = Math.floor((availH - 46) / 2);
    const maxByWidth = isVersus
      ? Math.floor((availW - 52) / 2)
      : Math.floor(availW - 28);
    const mobileCap = isVersus ? 164 : 232;
    return Math.max(84, Math.min(mobileCap, maxByHeight, maxByWidth));
  })();
  const nextPreviewCount = isVersus || narrow ? 3 : 5;

  const playerTelemetry = computeStackTelemetry(player.board);
  const playerBagStatus = computeBagDistribution(
    player.active?.type ?? null,
    player.queue,
  );
  const playerCombat = computeCombatStats(
    clearStats,
    player.lines,
    player.locks,
    player.elapsedMs,
    player.combo,
  );
  const cpuTelemetry = computeStackTelemetry(cpu.board);

  const dailyBar =
    dailyKind === null
      ? null
      : dailyProgressRatio(
          dailyKind,
          player.lines,
          player.score,
          todayKindBest,
        );

  const handleShareDaily = async () => {
    if (!dailyKind) return;
    const value = dailyKind === 'sprint' ? player.elapsedMs : player.score;
    const text = buildDailyShareText({
      date: today,
      kind: dailyKind,
      value,
      lines: player.lines,
      cleared: dailyKind === 'sprint' ? player.cleared : true,
      streak: computeDailyStreak(dailyMeta, today),
    });
    const ok = await copyText(text);
    setShareCopied(ok);
  };

  const setBo3 = (bo3: boolean) => {
    setVersusMeta((prev) => {
      const next = resetSeries({ ...prev, bo3 });
      saveVersusMeta(next);
      return next;
    });
  };

  const setCpuStyle = (style: CpuStyleId) => {
    if (!isStyleUnlocked(style, versusStats.wins)) return;
    setVersusMeta((prev) => {
      const next = { ...prev, style };
      saveVersusMeta(next);
      return next;
    });
  };

  const classicBest =
    mode === 'marathon' || mode === 'sprint' || mode === 'ultra'
      ? best[mode]
      : undefined;

  const dismissCoach = () => {
    setCoachOpen(false);
    writeCoachDismissed(true);
  };

  const openCoach = () => {
    setCoachOpen(true);
    writeCoachDismissed(false);
  };

  const pressLeft = () => {
    if (suspended || gameOver) return;
    held.current.left = true;
    startShift(-1);
  };
  const releaseLeft = () => {
    held.current.left = false;
    if (shift.current.dir === -1) {
      if (held.current.right) startShift(1);
      else shift.current.dir = 0;
    }
  };
  const pressRight = () => {
    if (suspended || gameOver) return;
    held.current.right = true;
    startShift(1);
  };
  const releaseRight = () => {
    held.current.right = false;
    if (shift.current.dir === 1) {
      if (held.current.left) startShift(-1);
      else shift.current.dir = 0;
    }
  };
  const pressSoft = () => {
    if (suspended || gameOver) return;
    held.current.down = true;
    softDropAt.current = performance.now() + SOFT_DROP_MS;
    applyMove(1, 0);
  };
  const releaseSoft = () => {
    held.current.down = false;
  };

  const openDrawer = (tab: DrawerTab) => {
    setDrawerTab(tab);
    setDrawerOpen(true);
  };

  const orbitButton = (
    <button type="button" className="orbit-start" aria-haspopup="dialog" onClick={() => setOrbitOpen(true)}>
      <Orbit size={17} aria-hidden="true" />星軌全消
    </button>
  );
  const orbitGame = orbitOpen && (
    <OrbitPuzzles record={orbitRecord} onRecord={setOrbitRecord} effects={effects}
      onClose={() => {
        setOrbitOpen(false);
        if (screen === 'play' && !drawerOpen) boardRef.current?.focus({ preventScroll: true });
      }} />
  );
  if (screen === 'menu') {
    return (
      <>
        <TabletopMenu
          mode={mode}
          difficulty={difficulty}
          onSelectDifficulty={setDifficulty}
          orbitButton={orbitButton}
          onLaunchMode={(nextMode) => {
            setMode(nextMode);
            startRun(nextMode, difficulty);
            setScreen('play');
          }}
          onOpenLore={() => setShowLore(true)}
        />
        {orbitGame}
        {showLore && (
          <OriginLoreModal dossier={TETRIS_LORE} onClose={() => setShowLore(false)} />
        )}
      </>
    );
  }

  const timeDisplay = formatTime(
    MODES[mode].timeLimitMs !== null
      ? MODES[mode].timeLimitMs! - player.elapsedMs
      : player.elapsedMs,
  );
  const remainingLines =
    MODES[mode].lineGoal !== null
      ? Math.max(0, MODES[mode].lineGoal! - player.lines)
      : undefined;

  const isPlayerGoldenClear = Boolean(
    player.clearing &&
      (isFanfareClear(player.pendingBreakdown) || player.clearing.length === 4),
  );
  const isCpuGoldenClear = Boolean(
    cpu.clearing && (isFanfareClear(cpu.pendingBreakdown) || cpu.clearing.length === 4),
  );

  const playerEnergy = Math.min(
    1,
    Math.max(0, (player.level - 1) * 0.08) +
      Math.min(0.45, player.combo * 0.12) +
      (player.backToBackReady ? 0.22 : 0),
  );
  const playerEnergyTier: CosmicEnergyTier =
    player.combo >= 4 || (player.backToBackReady && player.combo >= 2) || playerEnergy >= 0.78
      ? 'overdrive'
      : player.combo >= 2 || player.backToBackReady || player.level >= 7
        ? 'surge'
        : player.level >= 3 || player.combo >= 1
          ? 'flow'
          : 'calm';

  const cpuEnergy = Math.min(
    1,
    Math.max(0, (cpu.level - 1) * 0.08) +
      Math.min(0.4, cpu.combo * 0.11) +
      (cpu.backToBackReady ? 0.2 : 0),
  );
  const cpuEnergyTier: CosmicEnergyTier =
    cpu.combo >= 3 || cpu.backToBackReady ? 'surge' : cpu.level >= 3 ? 'flow' : 'calm';

  return (
    <div
      data-effects={effects}
      data-chain={player.combo >= 2 || undefined}
      data-energy-tier={playerEnergyTier}
      className="tetris-studio orbital-play h-[100dvh] md:h-auto md:min-h-screen overflow-hidden md:overflow-visible flex flex-col items-center pt-3 pb-0 md:pb-4 min-w-0"
    >
      {!drawerOpen && !gameOver && <BackToMenu
        onBackToTitle={() => {
          setPlayer((p) => ({ ...p, paused: true }));
          setScreen('menu');
        }}
        titleLabel="回到主選單"
      />}

      {orbitGame}
      {!drawerOpen && !gameOver && <div className="orbit-launch">{orbitButton}</div>}
      <header className="orbital-header w-full max-w-[1280px] px-2.5 lg:pl-[264px] shrink-0 flex flex-col gap-1.5 mb-1.5 md:mb-3">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="hidden lg:inline">{!drawerOpen && !gameOver && orbitButton}</span>
            <h1 className="text-sm sm:text-lg font-extrabold tracking-wide whitespace-nowrap">
              俄羅斯方塊
            </h1>
            <button
              type="button"
              onClick={() => openDrawer('modes')}
              className="cosmic-pill-btn min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 transition-all touch-manipulation cursor-pointer whitespace-nowrap"
              aria-label={`切換模式（目前：${MODES[mode].label}）`}
              title={MODES[mode].blurb}
            >
              <span>{MODES[mode].label}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#7ef4ff]" />
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => openDrawer('stats')}
              aria-expanded={drawerOpen}
              aria-label="牌局統計"
              className="cosmic-pill-btn inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 py-1 rounded-xl font-semibold touch-manipulation cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#7ef4ff]" />
              <span className="hidden sm:inline">本局統計</span>
            </button>
            <button
              type="button"
              onClick={coachOpen ? dismissCoach : openCoach}
              aria-pressed={coachOpen}
              aria-label="技巧"
              className="cosmic-pill-btn inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 py-1 rounded-xl font-semibold touch-manipulation cursor-pointer transition-all"
            >
              <CircleHelp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">技巧</span>
            </button>
            <button
              type="button"
              onClick={handleTogglePause}
              aria-label={player.paused ? '繼續遊戲' : '暫停遊戲'}
              className="cosmic-pill-btn inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 py-1 rounded-xl font-semibold touch-manipulation cursor-pointer"
            >
              {player.paused ? <Play className="w-3.5 h-3.5 text-[#ffd479]" /> : <Pause className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{player.paused ? '繼續' : '暫停'}</span>
            </button>
            <button
              type="button"
              onClick={handleRestart}
              aria-label="重新開始"
              className="cosmic-pill-btn inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 py-1 rounded-xl font-semibold touch-manipulation cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">重新開始</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPlayer((p) => (p.paused ? p : { ...p, paused: true }));
                setShowLore(true);
              }}
              className="cosmic-pill-btn hidden lg:inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl font-semibold touch-manipulation cursor-pointer"
              aria-label="由來與決策心法"
              title="由來與決策心法"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#ffd479]" />
              <span>由來</span>
            </button>
          </div>
        </div>

        {/* Contextual sub-bar shown only for T-Spin drills or Versus config */}
        {mode === 'tspin' && (
          <div className="orbit-options flex flex-wrap items-center gap-1.5" role="group" aria-label="T-Spin 題目">
            {TSPIN_PUZZLES.map((puzzle, index) => {
              const selected = puzzleIndex === index;
              const bestStars = practiceMeta.tspinStars[puzzle.id] ?? 0;
              return (
                <button
                  key={puzzle.id}
                  type="button"
                  onClick={() => startRun('tspin', difficulty, { puzzleIndex: index })}
                  aria-pressed={selected}
                  title={puzzle.blurb}
                  className="text-[11px] min-h-[34px] px-2.5 py-1 rounded-full border transition-all touch-manipulation cursor-pointer"
                >
                  {puzzle.name}
                  {bestStars > 0 ? ` ${starsLabel(bestStars)}` : ''}
                </button>
              );
            })}
          </div>
        )}

        {isVersus && (
          <div className="orbit-options flex flex-wrap items-center gap-1.5">
            <div className="flex flex-wrap gap-1" role="group" aria-label="CPU 難度">
              {DIFFICULTY_ORDER.map((id) => {
                const selected = difficulty === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => startRun('versus', id)}
                    aria-pressed={selected}
                    className="text-[11px] min-h-[34px] px-2.5 py-1 rounded-full border transition-all touch-manipulation cursor-pointer"
                  >
                    {DIFFICULTY_PRESETS[id].label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setBo3(!versusMeta.bo3)}
              aria-pressed={versusMeta.bo3}
              className="text-[11px] min-h-[34px] px-2.5 py-1 rounded-full border transition-all touch-manipulation cursor-pointer"
            >
              BO3
            </button>
            <div className="flex flex-wrap gap-1" role="group" aria-label="CPU 打法">
              {CPU_STYLE_ORDER.map((id) => {
                const unlocked = isStyleUnlocked(id, versusStats.wins);
                const selected = versusMeta.style === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => {
                      setCpuStyle(id);
                      startRun('versus', difficulty);
                    }}
                    aria-pressed={selected}
                    title={
                      unlocked
                        ? CPU_STYLES[id].blurb
                        : `勝場 ${CPU_STYLES[id].unlockWins} 解鎖`
                    }
                    className={`text-[11px] min-h-[34px] px-2.5 py-1 rounded-full border transition-all touch-manipulation ${
                      unlocked ? 'cursor-pointer' : 'cursor-not-allowed'
                    }`}
                  >
                    {unlocked ? CPU_STYLES[id].label : `${CPU_STYLES[id].label}（鎖）`}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Centerpiece Cosmic Glass Cabinet Composition */}
      <div data-versus={isVersus || undefined} className="orbit-stage-layout w-full max-w-5xl px-2.5 sm:px-6 flex-1 min-h-0 md:flex-none flex flex-col md:flex-row items-center md:items-start justify-center gap-1.5 md:gap-5 md:my-auto">
        {/* Compact Mobile Hold / Score / Next Tray */}
        <MobileSummaryStrip
          hold={player.hold}
          holdEnabled={player.holdEnabled}
          canHold={player.canHold}
          score={player.score}
          level={player.level}
          lines={player.lines}
          queue={player.queue}
          combo={player.combo}
          backToBackReady={player.backToBackReady}
          remainingLines={remainingLines}
          timeDisplay={!isVersus && MODES[mode].timeLimitMs !== null ? timeDisplay : undefined}
        />

        {/* Desktop Left Pedestal (Hold + Score/Level/Lines) */}
        <LeftPedestal
          modeLabel={MODES[mode].label}
          score={player.score}
          lines={player.lines}
          level={player.level}
          combo={player.combo}
          backToBackReady={player.backToBackReady}
          hold={player.hold}
          canHold={player.canHold}
          holdEnabled={player.holdEnabled}
          isVersus={isVersus}
          timeDisplay={timeDisplay}
          timeLabel={MODES[mode].timeLimitMs !== null ? '剩餘時間' : '用時'}
          remainingLines={remainingLines}
          isDaily={isDaily}
          dailyBar={dailyBar}
          dailyStreak={dailyStreak}
          todayBestText={
            todayKindBest
              ? dailyKind === 'sprint'
                ? todayKindBest.cleared
                  ? formatShareTime(todayKindBest.value)
                  : `${todayKindBest.lines} 行`
                : `${todayKindBest.value} 分`
              : undefined
          }
          practiceStarsText={
            mode === 'cheese'
              ? starsLabel(practiceMeta.cheeseBestStars)
              : mode === 'tspin'
                ? starsLabel(practiceMeta.tspinStars[activePuzzle.id] ?? 0)
                : undefined
          }
          classicBestText={
            classicBest === undefined
              ? undefined
              : MODES[mode].recordKind === 'time'
                ? formatTime(classicBest)
                : String(classicBest)
          }
          versusStats={isVersus ? versusStats : undefined}
          versusMeta={isVersus ? versusMeta : undefined}
          incomingGarbage={player.incomingGarbage}
          className="hidden md:flex w-[196px] shrink-0"
        />

        {/* Central playfield */}
        <main
          ref={stageRef}
          className="w-full flex-1 min-h-0 md:w-auto md:flex-none flex flex-col items-center justify-center"
        >
          <div
            className={`flex justify-center gap-2 sm:gap-4 relative ${
              isVersus && narrow ? 'flex-nowrap' : 'flex-wrap'
            }`}
          >
            <div
              ref={boardRef}
              data-tetris-board="1"
              data-energy-tier={playerEnergyTier}
              tabIndex={-1}
              className={`tetris-cabinet-frame relative inline-block rounded-2xl p-1.5 sm:p-3 transition-all duration-300 ${
                isPlayerGoldenClear ? 'tetris-cabinet-frame--golden' : ''
              }`}
            >
              <div className="flex items-center justify-between px-1.5 mb-1 sm:mb-1.5 text-[10px] sm:text-[11px] leading-tight text-[#d4e7ff]">
                <span className="font-semibold tracking-wide truncate max-w-[210px] flex items-center gap-1.5">
                  <span
                    className={`inline-block w-1.5 h-1.5 rounded-full ${
                      player.combo >= 2 || player.backToBackReady
                        ? 'bg-[#ffd479] shadow-[0_0_8px_#ffd479]'
                        : 'bg-[#5ceeff] shadow-[0_0_8px_#5ceeff]'
                    }`}
                  />
                  {isVersus
                    ? '玩家陣地'
                    : player.paused
                      ? '暫停中'
                      : mode === 'tspin'
                        ? activePuzzle.name
                        : mode === 'cheese'
                          ? `挖掉 ${CHEESE_DEFAULT.lineGoal} 行垃圾`
                          : isDaily
                            ? `每日挑戰 · 連勝 ${dailyStreak} 天`
                            : player.combo >= 2
                              ? `連消共振 × ${player.combo}`
                              : player.backToBackReady
                                ? 'B2B 蓄能中'
                                : '星軌機台'}
                </span>
                {player.incomingGarbage > 0 ? (
                  <span className="text-[#ffd4dc] bg-[#ff476c]/35 border border-[#ff6b8b]/50 px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums">
                    ↓ 垃圾 {player.incomingGarbage}
                  </span>
                ) : (
                  <span className="text-[10px] font-mono tabular-nums text-[#8ceeff]/80 tracking-widest">
                    LV.{player.level} · 10×20
                  </span>
                )}
              </div>

              {flash && (
                <ScoreFlash
                  text={flash.text}
                  tone={flash.tone}
                  flashKey={flash.key}
                  onDone={dismissPlayerFlash}
                />
              )}

              <div className="tetris-brass-inlay rounded-[12px] p-[2px]">
                <BoardWell
                  board={player.board}
                  active={player.active}
                  clearing={player.clearing}
                  widthPx={wellWidth}
                  dangerZone={playerTelemetry.dangerZone}
                  showDangerLine={true}
                  isGoldenClear={isPlayerGoldenClear}
                  dropFlashKey={dropFlashKey}
                  targetGhost={mode === 'tspin' ? activePuzzle.targetGhost : null}
                  energy={playerEnergy}
                  energyTier={playerEnergyTier}
                  dropTrail={dropTrail}
                  lockFlash={lockFlash}
                  clearBurst={clearBurst}
                />
              </div>

              {player.paused && !gameOver && (
                <div className="absolute inset-0 rounded-2xl bg-[#050a1c]/78 backdrop-blur-md flex flex-col items-center justify-center gap-3 z-20 border border-[#6ceeff]/25">
                  <span className="text-base font-extrabold tracking-[0.22em] text-[#eef7ff] drop-shadow-[0_0_12px_rgba(110,231,255,0.45)]">
                    {statusText}
                  </span>
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="cosmic-cta-btn min-h-[42px] px-6 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    繼續遊玩
                  </button>
                </div>
              )}
            </div>

            {isVersus && (
              <div
                data-energy-tier={cpuEnergyTier}
                className={`tetris-cabinet-frame relative inline-block rounded-2xl p-1.5 sm:p-3 transition-all duration-300 ${
                  isCpuGoldenClear ? 'tetris-cabinet-frame--golden' : ''
                }`}
              >
                <div className="flex items-center justify-between px-1.5 mb-1 sm:mb-1.5 text-[10px] sm:text-[11px] leading-tight text-[#d4e7ff]">
                  <span className="font-semibold flex items-center gap-1.5">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#c084fc] shadow-[0_0_8px_#c084fc]" />
                    CPU · {preset.label}
                  </span>
                  {cpu.incomingGarbage > 0 ? (
                    <span className="text-[#ffd4dc] bg-[#ff476c]/35 border border-[#ff6b8b]/50 px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums">
                      ↓ 垃圾 {cpu.incomingGarbage}
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono tabular-nums text-[#d3a4ff]/85">
                      {cpu.lines} 行
                    </span>
                  )}
                </div>

                {cpuFlash && (
                  <ScoreFlash
                    text={cpuFlash.text}
                    tone={cpuFlash.tone}
                    flashKey={cpuFlash.key}
                    onDone={dismissCpuFlash}
                  />
                )}

                <div className="tetris-brass-inlay rounded-[12px] p-[2px]">
                  <BoardWell
                    board={cpu.board}
                    active={cpu.active}
                    clearing={cpu.clearing}
                    widthPx={wellWidth}
                    showGhost={false}
                    dangerZone={cpuTelemetry.dangerZone}
                    showDangerLine={true}
                    isGoldenClear={isCpuGoldenClear}
                    energy={cpuEnergy}
                    energyTier={cpuEnergyTier}
                  />
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Desktop Right Pedestal (Next Queue + Subtle Key Legend + Drawer Entry) */}
        <RightPedestal
          queue={player.queue}
          previewCount={nextPreviewCount}
          onOpenDrawer={() => openDrawer('stats')}
          drawerOpen={drawerOpen}
          className="hidden md:flex w-[196px] shrink-0"
        />
      </div>

      {/* Compact Collapsible Coach Note + Juice Settings (in-flow on mobile; desktop shows full scoring tips) */}
      {coachOpen && (
        <div className="orbit-coach w-full max-w-[740px] px-2.5 sm:px-6 md:px-0 shrink-0 mt-1 md:mt-3">
          <section
            className="w-full tetris-pedestal rounded-xl md:rounded-2xl px-2.5 py-1 md:px-4 md:py-2.5 text-xs text-[#c7daf5] relative"
            role="region"
            aria-label="技巧說明"
          >
            <button
              type="button"
              onClick={dismissCoach}
              className="absolute top-1 right-1 md:top-1.5 md:right-1.5 min-h-[32px] min-w-[32px] md:min-h-[38px] md:min-w-[38px] inline-flex items-center justify-center rounded-lg text-[#9bb8de] hover:text-white hover:bg-white/10 touch-manipulation cursor-pointer"
              aria-label="關閉技巧說明"
            >
              <X className="w-3.5 h-3.5 md:w-4 md:h-4" />
            </button>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 md:gap-2.5 pr-8 md:pr-9">
              <div className="hidden md:block space-y-0.5 leading-snug text-xs text-[#b2cae9]">
                <p className="font-bold text-[#ffd479]">計分與對戰要訣</p>
                <p>連續消行能累加共振分數。對戰時，攻擊會先抵消待落的垃圾，每次最多落下 {PLAYER_GARBAGE_DROP_CAP} 行。</p>
              </div>
              <div className="shrink-0">
                <JuiceSettingsPanel compact hideLegend />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* In-flow Mobile Touch Control Dock (never overlaps the 10x20 cabinet frame) */}
      <div
        data-tetris-touch-dock="1"
        className={`${touchControlsWrapClass} !mt-2 shrink-0 w-full backdrop-blur-xl px-3 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] !max-w-none !gap-1.5`}
      >
        <div className="flex gap-2 w-full max-w-sm justify-center">
          <TouchButton
            label={<ArrowLeft size={22} />}
            ariaLabel="向左"
            onPress={pressLeft}
            onRelease={releaseLeft}
            className="orbit-key"
          />
          <TouchButton
            label={<ArrowDown size={22} />}
            ariaLabel="軟降"
            onPress={pressSoft}
            onRelease={releaseSoft}
            className="orbit-key"
          />
          <TouchButton
            label={<ArrowRight size={22} />}
            ariaLabel="向右"
            onPress={pressRight}
            onRelease={releaseRight}
            className="orbit-key"
          />
        </div>
        <div className="flex gap-2 w-full max-w-sm justify-center">
          <TouchButton
            label={<><RotateCcw size={16} />左轉</>}
            ariaLabel="逆時針旋轉"
            onClick={() => applyRotate(-1)}
            className="orbit-key"
          />
          <TouchButton
            label={<><RotateCw size={16} />右轉</>}
            ariaLabel="順時針旋轉"
            onClick={() => applyRotate(1)}
            className="orbit-key"
          />
          <TouchButton
            label={<><ArrowDownToLine size={16} />落下</>}
            ariaLabel="瞬間落下"
            onClick={hardDrop}
            accent
            className="orbit-key orbit-drop"
          />
          <TouchButton
            label="暫存"
            ariaLabel="暫存方塊"
            onClick={holdPiece}
            className="orbit-key"
          />
        </div>
      </div>

      {/* Optional Slide-Over Drawer (Closed by Default) */}
      <TabletopDrawer
        key={drawerTab}
        open={drawerOpen}
        initialTab={drawerTab}
        onClose={() => {
          setDrawerOpen(false);
          boardRef.current?.focus({ preventScroll: true });
        }}
        mode={mode}
        difficulty={difficulty}
        versusWins={versusStats.wins}
        versusBo3={versusMeta.bo3}
        versusStyle={versusMeta.style}
        puzzleIndex={puzzleIndex}
        tspinStarsMap={practiceMeta.tspinStars}
        telemetry={playerTelemetry}
        bagStatus={playerBagStatus}
        combatStats={playerCombat}
        pressedKeys={pressedKeys}
        onSelectMode={(nextMode, nextDiff, opts) =>
          startRun(nextMode, nextDiff ?? difficulty, opts)
        }
        orbitButton={orbitButton}
        onSetBo3={setBo3}
        onSetCpuStyle={setCpuStyle}
      />

      {gameOver && (
        <ResultOverlay
          compactStats
          hubHref="../../"
          title={
            isVersus
              ? versusWinner === 'player'
                ? versusMeta.bo3 && seriesComplete(versusMeta)
                  ? '系列賽勝利！'
                  : '對戰勝利！'
                : versusMeta.bo3 && seriesComplete(versusMeta)
                  ? '系列賽敗北'
                  : '對戰敗北'
              : player.cleared
                ? mode === 'sprint' || mode === 'dailySprint'
                  ? `完成 40 行！${formatTime(player.elapsedMs)}`
                  : mode === 'cheese' || mode === 'tspin'
                    ? `過關 ${starsLabel(lastStars)}`
                    : mode === 'ultra' || mode === 'dailyUltra'
                      ? '時間到'
                      : '完成！'
                : '遊戲結束'
          }
          variant={
            isVersus
              ? versusWinner === 'player'
                ? 'win'
                : 'lose'
              : player.cleared
                ? 'win'
                : 'lose'
          }
          stats={
            isVersus
              ? [
                  { label: '你的分數', value: player.score },
                  { label: 'CPU 分數', value: cpu.score },
                  { label: '戰績', value: `${versusStats.wins}勝 ${versusStats.losses}敗` },
                  { label: '目前連勝', value: versusStats.streak },
                  ...(versusMeta.bo3
                    ? [
                        {
                          label: 'BO3',
                          value: `${versusMeta.seriesPlayer}–${versusMeta.seriesCpu}`,
                        },
                      ]
                    : []),
                ]
              : isDaily
                ? [
                    { label: '分數', value: player.score },
                    { label: '消除行數', value: player.lines },
                    dailyKind === 'sprint'
                      ? { label: '用時', value: formatTime(player.elapsedMs) }
                      : { label: '等級', value: player.level },
                    {
                      label: '今日最佳',
                      value: todayKindBest
                        ? dailyKind === 'sprint'
                          ? todayKindBest.cleared
                            ? formatShareTime(todayKindBest.value)
                            : `${todayKindBest.lines} 行`
                          : String(todayKindBest.value)
                        : '—',
                    },
                    { label: '連續天數', value: dailyStreak },
                  ]
                : isPractice
                  ? [
                      { label: '星級', value: starsLabel(lastStars) },
                      { label: '用時', value: formatTime(player.elapsedMs) },
                      { label: '鎖定次數', value: player.locks },
                      {
                        label: '最佳星級',
                        value:
                          mode === 'cheese'
                            ? starsLabel(practiceMeta.cheeseBestStars)
                            : starsLabel(practiceMeta.tspinStars[activePuzzle.id] ?? 0),
                      },
                    ]
                  : [
                      { label: '分數', value: player.score },
                      { label: '消除行數', value: player.lines },
                      MODES[mode].recordKind === 'time'
                        ? { label: '用時', value: formatTime(player.elapsedMs) }
                        : { label: '等級', value: player.level },
                      {
                        label: '最佳',
                        value:
                          classicBest === undefined
                            ? '—'
                            : MODES[mode].recordKind === 'time'
                              ? formatTime(classicBest)
                              : String(classicBest),
                      },
                    ]
          }
          onPrimary={triggerRapidRetry}
          primaryLabel={
            isVersus && versusMeta.bo3
              ? seriesComplete(versusMeta) ? '新系列賽' : '下一局'
              : undefined
          }
          onSecondary={() => setScreen('menu')}
          secondaryLabel="回到主選單"
          extraAction={isDaily && (
            <button
              type="button"
              className="min-h-[44px] rounded-xl border border-white/30 px-4 font-semibold text-white"
              onClick={() => void handleShareDaily()}
            >
              {shareCopied ? '已複製分享文字' : '複製分享'}
            </button>
          )}
        />
      )}
      {showLore && (
        <OriginLoreModal dossier={TETRIS_LORE} onClose={() => setShowLore(false)} />
      )}
    </div>
  );
}
