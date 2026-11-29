import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { CLOCKWORK_KEEP_LORE } from '@clubhouse/shared/lore/puzzleStrategy';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { TouchButton } from '@clubhouse/shared/TouchButton';
import {
  playCard,
  playError,
  playImpact,
  playLose,
  playMove,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { shake } from '@clubhouse/shared/juice';
import { Battlefield } from './components/Battlefield';
import {
  isRapidRetryKey,
  playBossAlertTone,
} from './components/battlefieldVfx';
import { ClockworkOverdriveGauge } from './components/ClockworkOverdriveGauge';
import { WaveThreatRadar } from './components/WaveThreatRadar';
import { EnemyCodexModal } from './components/EnemyCodexModal';
import { HotkeysCheatsheetModal } from './components/HotkeysCheatsheetModal';
import {
  FirstRunGuide,
  hasSeenFirstRunGuide,
} from './components/FirstRunGuide';
import {
  BEST_SCORE_KEY_PREFIX,
  BEST_TIME_KEY_PREFIX,
  BEST_WAVE_KEY_PREFIX,
  DIFFICULTIES,
  ENTRANCE,
  FIXED_DT,
  MAP_ROCKS,
  MAP_UNLOCK_CLEARS,
  TOTAL_WAVES,
  TOWER_DEFS,
  type BranchId,
  type Difficulty,
  type MapId,
  type TowerType,
} from './game/constants';
import { isBossWave } from './game/waves';
import {
  dailyChallengeFor,
  loadDailyBest,
  mergeDailyBest,
  saveDailyBest,
  todayKeyUTC8,
  type DailyBestRecord,
  type DailyChallenge,
} from './game/daily';
import {
  branchUpgradeCost,
  isBranchUnlocked,
  purchaseCost,
  sellRefund,
  sharedUpgradeCost,
} from './game/economy';
import {
  buildOccupancy,
  createInitialState,
  isCellFree,
  overlapOffer,
  placeTower,
  sellTower,
  startNextWave,
  step,
  triggerOverdrive,
  undoLast,
  upgradeTower,
  windMainspring,
  withRocks,
  type CommandResult,
  type RunModifiers,
} from './game/engine';
import { cloneOccupancy, pathLength, wouldSealExit } from './game/pathfinding';
import {
  MISSION_PACK,
  applyMissionResult,
  continueMissionIndex,
  evaluateMissionGoal,
  isMissionUnlocked,
  isTowerAllowed,
  loadMissionProgress,
  missionAt,
  missionById,
  missionCount,
  missionIndexOf,
  saveMissionProgress,
  type MissionDef,
  type MissionProgress,
} from './game/missions';
import {
  createAttractState,
  createAutoCommander,
  stepAutoCommander,
  type AutoCommander,
} from './game/autoCommander';
import type { Cell, GameState } from './game/types';

const TOWER_ORDER: TowerType[] = ['crossbow', 'grinder', 'frost', 'coil', 'hammer', 'mortar'];
const TOWER_HOTKEYS: Record<string, TowerType> = {
  '1': 'crossbow',
  '2': 'grinder',
  '3': 'frost',
  '4': 'coil',
  '5': 'hammer',
  '6': 'mortar',
};

const DIFFICULTY_LABELS: Record<Difficulty, string> = { relaxed: '悠閒', standard: '標準', harsh: '嚴苛' };
const MAP_LABELS: Record<MapId, string> = {
  open: '開闊',
  corridor: '窄廊',
  fork: '分岔',
  islands: '群島',
  dual: '雙口',
  gauntlet: '隘道',
};
const MAP_ORDER: MapId[] = ['open', 'corridor', 'fork', 'islands', 'dual', 'gauntlet'];

interface WaveBiomeInfo {
  name: string;
  badgeClass: string;
  dotClass: string;
}

const WAVE_BIOMES: readonly WaveBiomeInfo[] = [
  {
    name: '煤煙工坊',
    badgeClass: 'border-amber-700/45 bg-amber-950/55 text-amber-200/90',
    dotClass: 'bg-amber-400',
  },
  {
    name: '霜凍鐘樓',
    badgeClass: 'border-sky-600/45 bg-sky-950/55 text-sky-200/90',
    dotClass: 'bg-sky-400',
  },
  {
    name: '餘燼熔爐',
    badgeClass: 'border-orange-600/45 bg-orange-950/55 text-orange-200/90',
    dotClass: 'bg-orange-400',
  },
  {
    name: '虛空鑄廠',
    badgeClass: 'border-violet-600/45 bg-violet-950/55 text-violet-200/90',
    dotClass: 'bg-violet-400',
  },
];

function getWaveBiome(wave: number): WaveBiomeInfo {
  const tier = Math.floor(Math.max(0, wave - 1) / 5) % WAVE_BIOMES.length;
  return WAVE_BIOMES[tier];
}

const noopHover = (_cell: Cell | null): void => {};
const noopClick = (_x: number, _y: number): void => {};

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function readStoredNumber(key: string): number {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function writeStoredNumber(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* private mode / storage disabled */
  }
}

type Screen = 'setup' | 'playing';

export default function App(): ReactElement {
  const [screen, setScreen] = useState<Screen>('setup');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [mapId, setMapId] = useState<MapId>('open');
  const [endless, setEndless] = useState(false);

  const [state, setState] = useState<GameState | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const attractCommanderRef = useRef<AutoCommander | null>(null);
  const attractStateRef = useRef<GameState | null>(null);
  const [attractState, setAttractState] = useState<GameState | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [gameSpeed, setGameSpeed] = useState<1 | 2 | 3>(1);
  const speedRef = useRef<1 | 2 | 3>(1);
  speedRef.current = gameSpeed;
  const toggleSpeed = useCallback(() => {
    setGameSpeed((s) => (s === 1 ? 2 : s === 2 ? 3 : 1));
  }, []);

  const [selectedTowerType, setSelectedTowerType] = useState<TowerType | null>(null);
  const [selectedTowerId, setSelectedTowerId] = useState<number | null>(null);
  const [hoverCell, setHoverCell] = useState<Cell | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const messageTimer = useRef<number | null>(null);
  const [shakeClass, setShakeClass] = useState('');
  const shakeTimer = useRef<number | null>(null);

  const battlefieldRef = useRef<HTMLDivElement>(null);
  const [bossAlertActive, setBossAlertActive] = useState(false);
  const lastAlertedWaveRef = useRef<number>(-1);

  const recordedRef = useRef(false);

  const [bestWave, setBestWave] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [bestTime, setBestTime] = useState(0);
  const [showFirstRun, setShowFirstRun] = useState(() => !hasSeenFirstRunGuide());
  const [showCodex, setShowCodex] = useState(false);
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [showLore, setShowLore] = useState(false);

  const [showMissions, setShowMissions] = useState(false);
  const [missionProgress, setMissionProgress] = useState<MissionProgress>(() => loadMissionProgress());
  const missionProgressRef = useRef(missionProgress);
  missionProgressRef.current = missionProgress;
  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [lastMissionCleared, setLastMissionCleared] = useState<boolean | null>(null);

  const [dailyChallenge, setDailyChallenge] = useState<DailyChallenge>(() =>
    dailyChallengeFor(todayKeyUTC8()),
  );
  const [dailyBest, setDailyBest] = useState<DailyBestRecord | null>(() => loadDailyBest());

  const activeMission: MissionDef | null = activeMissionId ? (missionById(activeMissionId) ?? null) : null;
  const packContinue = continueMissionIndex(missionProgress.clearedCount);
  const packSubtitle = `${missionProgress.clearedCount}/${missionCount()} 通關`;

  useEffect(() => {
    setBestWave(readStoredNumber(BEST_WAVE_KEY_PREFIX + difficulty));
    setBestScore(readStoredNumber(BEST_SCORE_KEY_PREFIX + difficulty));
    setBestTime(readStoredNumber(BEST_TIME_KEY_PREFIX + difficulty));
  }, [difficulty]);

  const flashMessage = useCallback((text: string) => {
    setMessage(text);
    if (messageTimer.current) window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setMessage(null), 1800);
  }, []);

  const triggerShake = useCallback((kind: 'place' | 'upgrade' | 'wave' | 'boss') => {
    if (prefersReducedMotion()) return;
    const cls =
      kind === 'boss' ? 'ck-shake-boss' : kind === 'wave' ? 'ck-shake-wave' : 'ck-shake-soft';
    setShakeClass(cls);
    if (shakeTimer.current) window.clearTimeout(shakeTimer.current);
    shakeTimer.current = window.setTimeout(() => setShakeClass(''), 320);
  }, []);

  const applyResult = useCallback(
    (
      result: CommandResult,
      successSound?: () => void,
      juice?: 'place' | 'upgrade' | 'wave' | 'boss',
    ) => {
      if (!result.ok) {
        playError();
        if (result.reason) flashMessage(result.reason);
        return false;
      }
      stateRef.current = result.state;
      setState(result.state);
      successSound?.();
      if (juice) triggerShake(juice);
      return true;
    },
    [flashMessage, triggerShake],
  );

  const beginRun = useCallback(
    (opts: {
      difficulty: Difficulty;
      mapId: MapId;
      endless: boolean;
      mission: MissionDef | null;
      modifiers?: RunModifiers | null;
    }) => {
      const missionOpts = opts.mission
        ? {
            missionId: opts.mission.id,
            allowedTowers: opts.mission.run.allowedTowers,
            allowSell: opts.mission.run.allowSell,
            winAtWave: opts.mission.run.winAtWave,
          }
        : null;
      let fresh = createInitialState(
        opts.difficulty,
        opts.mapId,
        opts.endless,
        missionOpts,
        opts.modifiers ?? null,
      );
      fresh = withRocks(fresh, MAP_ROCKS[opts.mapId]);
      stateRef.current = fresh;
      setState(fresh);
      setSelectedTowerId(null);
      setSelectedTowerType(null);
      setHoverCell(null);
      setPaused(false);
      recordedRef.current = false;
      setLastMissionCleared(null);
      setActiveMissionId(opts.mission?.id ?? null);
      lastAlertedWaveRef.current = -1;
      setBossAlertActive(false);
      attractCommanderRef.current = null;
      attractStateRef.current = null;
      setAttractState(null);
      setScreen('playing');
    },
    [],
  );

  const startGame = useCallback(() => {
    beginRun({ difficulty, mapId, endless, mission: null });
  }, [beginRun, difficulty, mapId, endless]);

  const startDaily = useCallback(() => {
    const challenge = dailyChallengeFor(todayKeyUTC8());
    setDailyChallenge(challenge);
    beginRun({
      difficulty: challenge.difficulty,
      mapId: challenge.mapId,
      endless: false,
      mission: null,
      modifiers: challenge.modifiers,
    });
  }, [beginRun]);

  const startMission = useCallback(
    (mission: MissionDef) => {
      setShowMissions(false);
      beginRun({
        difficulty: mission.run.difficulty,
        mapId: mission.run.mapId,
        endless: mission.run.endless,
        mission,
      });
    },
    [beginRun],
  );

  const backToSetup = useCallback(() => {
    lastAlertedWaveRef.current = -1;
    setBossAlertActive(false);
    setScreen('setup');
    stateRef.current = null;
    setState(null);
    setActiveMissionId(null);
    setLastMissionCleared(null);
  }, []);

  // ── Title screen attract demo loop ──────────────────────────────────────
  useEffect(() => {
    if (screen !== 'setup') {
      attractCommanderRef.current = null;
      attractStateRef.current = null;
      setAttractState(null);
      return;
    }

    let commander = createAutoCommander({
      difficulty: 'relaxed',
      endless: true,
      actionIntervalSec: 0.65,
      postGameDelaySec: 1.5,
    });
    let demo = createAttractState(commander);
    // Pre-step ~3.5s so the menu opens straight into active maze combat.
    for (let i = 0; i < 210; i += 1) {
      const stepped = stepAutoCommander(commander, demo, FIXED_DT);
      commander = stepped.commander;
      demo = stepped.state;
    }
    attractCommanderRef.current = commander;
    attractStateRef.current = demo;
    setAttractState(demo);

    if (prefersReducedMotion()) return;

    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dtReal = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (document.hidden) return;
      let curCmd = attractCommanderRef.current;
      let curDemo = attractStateRef.current;
      if (!curCmd || !curDemo) return;
      acc += dtReal;
      let iterations = 0;
      while (acc >= FIXED_DT && iterations < 12) {
        const res = stepAutoCommander(curCmd, curDemo, FIXED_DT);
        curCmd = res.commander;
        curDemo = res.state;
        acc -= FIXED_DT;
        iterations += 1;
      }
      if (curDemo !== attractStateRef.current) {
        attractCommanderRef.current = curCmd;
        attractStateRef.current = curDemo;
        setAttractState(curDemo);
      }
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [screen]);

  // ── Fixed-timestep simulation loop ──────────────────────────────────────
  useEffect(() => {
    if (screen !== 'playing') return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dtReal = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (pausedRef.current) return;
      const cur = stateRef.current;
      if (!cur || cur.phase === 'won' || cur.phase === 'lost') return;
      acc += dtReal * speedRef.current;
      let next = cur;
      let iterations = 0;
      while (acc >= FIXED_DT && iterations < 36) {
        next = step(next, FIXED_DT);
        acc -= FIXED_DT;
        iterations += 1;
        if (next.phase === 'won' || next.phase === 'lost') break;
      }
      if (next !== cur) {
        stateRef.current = next;
        setState(next);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [screen]);

  useEffect(() => {
    if (screen !== 'playing') return;
    const pauseWhenHidden = () => {
      if (!document.hidden) return;
      pausedRef.current = true;
      setPaused(true);
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, [screen]);

  // ── Win/lose bookkeeping ─────────────────────────────────────────────────
  useEffect(() => {
    if (!state) return;
    if (state.phase !== 'won' && state.phase !== 'lost') return;
    if (recordedRef.current) return;
    recordedRef.current = true;

    if (state.phase === 'won') playWin();
    else playLose();

    // Free-play bests only — mission / daily progress is stored separately.
    if (!state.missionId && !state.dailyDate) {
      const waveKey = BEST_WAVE_KEY_PREFIX + state.difficulty;
      const scoreKey = BEST_SCORE_KEY_PREFIX + state.difficulty;
      const timeKey = BEST_TIME_KEY_PREFIX + state.difficulty;

      const reachedWave = state.phase === 'won' ? TOTAL_WAVES : state.wave;
      const prevWave = readStoredNumber(waveKey);
      if (reachedWave > prevWave) writeStoredNumber(waveKey, reachedWave);
      const prevScore = readStoredNumber(scoreKey);
      if (state.score > prevScore) writeStoredNumber(scoreKey, Math.round(state.score));
      if (state.phase === 'won') {
        const prevTime = readStoredNumber(timeKey);
        if (prevTime === 0 || state.elapsedTime < prevTime) writeStoredNumber(timeKey, Math.round(state.elapsedTime));
      }
      setBestWave(Math.max(prevWave, reachedWave));
      setBestScore(Math.max(prevScore, Math.round(state.score)));
    }

    if (state.dailyDate) {
      const reachedWave = state.phase === 'won' ? TOTAL_WAVES : state.wave;
      const nextBest = mergeDailyBest(
        dailyBest?.date === state.dailyDate ? dailyBest : loadDailyBest(),
        state.dailyDate,
        state.score,
        reachedWave,
        state.phase === 'won',
      );
      saveDailyBest(nextBest);
      setDailyBest(nextBest);
    }

    if (state.missionId) {
      const idx = missionIndexOf(state.missionId);
      if (idx >= 0) {
        const { progress, cleared } = applyMissionResult(missionProgressRef.current, idx, state);
        setMissionProgress(progress);
        saveMissionProgress(progress);
        setLastMissionCleared(cleared);
      }
    }
  }, [state]);

  // ── Boss wave alert & stress/release (Sakurai gameplay-core-002) ──────────
  useEffect(() => {
    if (!state) return;
    if (state.phase === 'wave' && isBossWave(state.wave)) {
      if (lastAlertedWaveRef.current !== state.wave) {
        lastAlertedWaveRef.current = state.wave;
        setBossAlertActive(true);
        if (battlefieldRef.current) {
          shake(battlefieldRef.current, 2.0);
        }
        playBossAlertTone();
        const timer = window.setTimeout(() => {
          setBossAlertActive(false);
        }, 4500);
        return () => window.clearTimeout(timer);
      }
    } else if (state.phase !== 'wave') {
      setBossAlertActive(false);
    }
  }, [state?.phase, state?.wave]);

  // ── Commands ─────────────────────────────────────────────────────────────
  const handleCellClick = useCallback(
    (x: number, y: number) => {
      const cur = stateRef.current;
      if (!cur || cur.phase === 'won' || cur.phase === 'lost' || paused) return;
      const tower = cur.towers.find((t) => t.x === x && t.y === y);
      if (tower) {
        setSelectedTowerId(tower.id);
        setSelectedTowerType(null);
        return;
      }
      if (!selectedTowerType) return;
      applyResult(placeTower(cur, x, y, selectedTowerType), playMove, 'place');
    },
    [applyResult, selectedTowerType, paused],
  );

  const handleUpgrade = useCallback(
    (branch?: BranchId) => {
      const cur = stateRef.current;
      if (!cur || selectedTowerId == null) return;
      const tower = cur.towers.find((t) => t.id === selectedTowerId);
      if (!tower) return;
      if (tower.level === 0) {
        applyResult(upgradeTower(cur, selectedTowerId), playMove, 'upgrade');
        return;
      }
      if (tower.level === 1 && branch) {
        if (!isBranchUnlocked(branch, missionProgress.clearedCount)) {
          flashMessage(branch === 'b' ? '分支 B 需通關更多任務解鎖' : '分支未解鎖');
          playError();
          return;
        }
        applyResult(upgradeTower(cur, selectedTowerId, branch), playMove, 'upgrade');
        playImpact(0.55);
      }
    },
    [applyResult, selectedTowerId, missionProgress.clearedCount, flashMessage],
  );

  const handleSell = useCallback(() => {
    const cur = stateRef.current;
    if (!cur || selectedTowerId == null) return;
    const ok = applyResult(sellTower(cur, selectedTowerId), playMove);
    if (ok) setSelectedTowerId(null);
  }, [applyResult, selectedTowerId]);

  const handleUndo = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    applyResult(undoLast(cur), playMove);
  }, [applyResult]);

  // One command for both meanings: during prep it just skips the countdown,
  // during a wave it stacks the next wave on top for a per-enemy gold bonus.
  const handleStartWave = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    const nextWave = cur.wave + 1;
    const boss = nextWave > 0 && nextWave % 10 === 0;
    applyResult(startNextWave(cur), playCard, boss ? 'boss' : 'wave');
    if (boss) playImpact(0.8);
  }, [applyResult]);

  const handleTriggerOverdrive = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    const ok = applyResult(
      triggerOverdrive(cur),
      () => {
        playImpact(0.85);
        playCard();
      },
      'boss',
    );
    if (ok) {
      flashMessage('🔥 全城發條超頻啟動！全塔攻速 +60%、得分 +50%！');
    }
  }, [applyResult, flashMessage]);

  const handleWindMainspring = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    const ok = applyResult(windMainspring(cur), playCard);
    if (ok) {
      if ((cur.steamPressure || 0) + 15 >= 100) {
        flashMessage('⚙️ 發條蒸氣蓄滿！按 F 鍵即可啟動超頻！');
      }
    }
  }, [applyResult, flashMessage]);

  const togglePause = useCallback(() => setPaused((p) => !p), []);

  const retryMission = useCallback(() => {
    if (!activeMission) return;
    startMission(activeMission);
  }, [activeMission, startMission]);

  const handleRapidRetry = useCallback(() => {
    lastAlertedWaveRef.current = -1;
    setBossAlertActive(false);
    if (activeMission) {
      retryMission();
    } else if (stateRef.current?.dailyDate) {
      startDaily();
    } else {
      startGame();
    }
  }, [activeMission, retryMission, startDaily, startGame]);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────
  useEffect(() => {
    if (screen !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const cur = stateRef.current;
      if (cur && (cur.phase === 'won' || cur.phase === 'lost')) {
        if (isRapidRetryKey(e)) {
          e.preventDefault();
          handleRapidRetry();
          return;
        }
      }
      if (TOWER_HOTKEYS[e.key]) {
        e.preventDefault();
        const type = TOWER_HOTKEYS[e.key];
        const cur = stateRef.current;
        if (cur && !isTowerAllowed(cur, type)) {
          flashMessage('此任務不開放該塔種');
          return;
        }
        setSelectedTowerType((t) => (t === type ? null : type));
        setSelectedTowerId(null);
        return;
      }
      if (e.code === 'Tab' || e.key === 't' || e.key === 'T') {
        e.preventDefault();
        toggleSpeed();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleStartWave();
        return;
      }
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleTriggerOverdrive();
        return;
      }
      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleWindMainspring();
        return;
      }
      if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        handleUpgrade();
        return;
      }
      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleUpgrade('a');
        return;
      }
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleUpgrade('b');
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleSell();
        return;
      }
      if (e.key === '?' || e.key === '/') {
        e.preventDefault();
        setShowHotkeys((s) => !s);
        return;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    screen,
    handleRapidRetry,
    handleStartWave,
    handleUndo,
    handleTriggerOverdrive,
    handleWindMainspring,
    handleUpgrade,
    handleSell,
    togglePause,
    toggleSpeed,
    flashMessage,
  ]);

  // ── Setup screen ─────────────────────────────────────────────────────────
  if (screen === 'setup' || !state) {
    const attractBiome = getWaveBiome(attractState?.wave ?? 1);
    return (
      <div
        className="relative min-h-screen overflow-x-hidden text-amber-50 flex flex-col items-center justify-center p-4 bg-cover bg-center"
        style={{
          backgroundColor: '#0b0804',
          backgroundImage: [
            'linear-gradient(rgba(18,12,6,0.72), rgba(18,12,6,0.88))',
            `url(${import.meta.env.BASE_URL}setup-bg.jpg)`,
          ].join(', '),
        }}
      >
        {attractState && (
          <div
            className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none"
            data-testid="attract-battlefield"
            aria-hidden="true"
          >
            <div className="ck-attract-backdrop">
              <div className="ck-attract-stage">
                <Battlefield
                  state={attractState}
                  hoverCell={null}
                  selectedTowerType={null}
                  selectedTowerId={null}
                  onCellHover={noopHover}
                  onCellClick={noopClick}
                />
              </div>
            </div>
            <div className="ck-attract-vignette" />
          </div>
        )}
        <BackToMenu />
        {showFirstRun && <FirstRunGuide onClose={() => setShowFirstRun(false)} />}
        {attractState && (
          <div
            className="relative z-10 mt-12 sm:mt-0 mb-2.5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/60 border border-amber-500/35 backdrop-blur-md text-[11px] text-amber-200/90 shadow-lg pointer-events-none"
            data-testid="attract-status-pill"
          >
            <span className={`w-2 h-2 rounded-full ${attractBiome.dotClass} ck-attract-dot`} />
            <span>自動演武展示中・第 {Math.max(1, attractState.wave)} 波</span>
            <span className="text-amber-500/50">|</span>
            <span>波次氛圍：{attractBiome.name}</span>
          </div>
        )}
        <div className="relative z-10 w-full max-w-md bg-[#160f07]/82 border border-amber-500/35 rounded-2xl p-6 shadow-[0_24px_64px_rgba(0,0,0,0.85)] backdrop-blur-md">
          <h1 className="text-2xl font-bold mb-1">發條守城</h1>
          <p className="text-amber-200/70 text-sm mb-4">
            塔就是牆：擺塔改寫敵人的最短路，但不得完全封死出口。
          </p>
          <button
            type="button"
            onClick={() => setShowFirstRun(true)}
            className="mb-2 w-full py-2 rounded-lg border border-amber-900/50 bg-black/20 text-sm font-medium text-amber-200/80 hover:bg-black/30 transition-colors min-h-[44px] touch-manipulation"
          >
            操作教學
          </button>
          <div className="flex gap-2 mb-3">
            <button
              type="button"
              onClick={() => setShowCodex(true)}
              className="flex-1 py-2 rounded-lg border border-amber-900/50 bg-black/20 text-xs font-semibold text-amber-200/85 hover:bg-black/30 transition-colors min-h-[44px] touch-manipulation flex items-center justify-center gap-1.5"
            >
              <span>📖</span>
              <span>敵軍圖鑑</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHotkeys(true)}
              className="flex-1 py-2 rounded-lg border border-amber-900/50 bg-black/20 text-xs font-semibold text-amber-200/85 hover:bg-black/30 transition-colors min-h-[44px] touch-manipulation flex items-center justify-center gap-1.5"
            >
              <span>⌨️</span>
              <span>快捷鍵指南</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowLore(true)}
            className="mb-3 w-full py-2 rounded-lg border border-amber-500/45 bg-amber-950/50 text-xs font-semibold text-amber-200 hover:bg-amber-900/60 transition-colors min-h-[44px] touch-manipulation flex items-center justify-center gap-1.5"
            aria-label="由來與決策心法"
          >
            <span>📜</span>
            <span>由來與決策心法</span>
          </button>
          <button
            type="button"
            onClick={() => setShowMissions(true)}
            className="mb-3 w-full py-2.5 rounded-lg border border-amber-500/50 bg-amber-600/25 text-sm font-semibold text-amber-100 hover:bg-amber-600/35 transition-colors min-h-[44px] touch-manipulation"
            aria-label={`開啟任務包。${packSubtitle}`}
          >
            任務包・{packSubtitle}
          </button>

          <button
            type="button"
            onClick={startDaily}
            className="mb-6 w-full py-2.5 rounded-lg border border-sky-500/45 bg-sky-900/35 text-sm font-semibold text-sky-100 hover:bg-sky-800/45 transition-colors min-h-[44px] touch-manipulation text-left px-3"
            aria-label={`開始每日挑戰 ${dailyChallenge.date}`}
          >
            <span className="block">每日挑戰・{dailyChallenge.date}</span>
            <span className="block text-[11px] font-normal text-sky-100/70 mt-0.5">
              {MAP_LABELS[dailyChallenge.mapId]}・{DIFFICULTY_LABELS[dailyChallenge.difficulty]}・
              {dailyChallenge.affixLabels.join('／')}
              {dailyBest?.date === dailyChallenge.date
                ? `・今日最佳 ${dailyBest.bestScore}`
                : '・尚未挑戰'}
            </span>
          </button>

          <div className="mb-4">
            <p className="text-xs text-amber-300/80 mb-2 font-semibold">難度</p>
            <div className="flex gap-2">
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                    difficulty === d
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-amber-900/50 bg-black/20 text-amber-200/70 hover:bg-black/30'
                  }`}
                >
                  {DIFFICULTY_LABELS[d]}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-4">
            <p className="text-xs text-amber-300/80 mb-2 font-semibold">地圖</p>
            <div className="grid grid-cols-3 gap-2">
              {MAP_ORDER.map((m) => {
                const unlocked = missionProgress.clearedCount >= MAP_UNLOCK_CLEARS[m];
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => setMapId(m)}
                    className={`py-2 rounded-lg border text-sm font-medium transition-colors min-h-[44px] ${
                      !unlocked
                        ? 'border-amber-900/30 bg-black/10 text-amber-200/30 cursor-not-allowed'
                        : mapId === m
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                          : 'border-amber-900/50 bg-black/20 text-amber-200/70 hover:bg-black/30'
                    }`}
                    title={
                      unlocked
                        ? MAP_LABELS[m]
                        : `通關 ${MAP_UNLOCK_CLEARS[m]} 則任務後解鎖`
                    }
                  >
                    {MAP_LABELS[m]}
                    {!unlocked ? ' 🔒' : ''}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-amber-200/50">
              分岔／群島／雙口／隘道依任務進度解鎖；分支 B 通關 2 則任務後開放。
            </p>
          </div>

          <div className="mb-6">
            <p className="text-xs text-amber-300/80 mb-2 font-semibold">模式</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEndless(false)}
                className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                  !endless
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-amber-900/50 bg-black/20 text-amber-200/70 hover:bg-black/30'
                }`}
              >
                20 波挑戰
              </button>
              <button
                type="button"
                onClick={() => setEndless(true)}
                className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                  endless
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-amber-900/50 bg-black/20 text-amber-200/70 hover:bg-black/30'
                }`}
              >
                無盡模式
              </button>
            </div>
          </div>

          <p className="text-xs text-amber-200/60 mb-4">
            最佳波次 {bestWave} ・ 最佳分數 {bestScore}
            {bestTime > 0 ? ` ・ 最短時間 ${bestTime}s` : ''}
          </p>

          <button
            type="button"
            onClick={startGame}
            className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-500 active:bg-amber-700 font-bold text-lg transition-colors"
          >
            開始遊戲
          </button>

          <details className="mt-4 text-xs text-amber-200/70">
            <summary className="cursor-pointer select-none">操作說明</summary>
            <ul className="mt-2 space-y-1 list-disc pl-4">
              <li>點擊底部塔欄選塔（或按 1–6），點擊格子放置</li>
              <li>點擊已放置的塔可升級或售出</li>
              <li>空白鍵：戰鬥中按下可「強行加壓」——把下一波直接疊上來，依場上未解決的敵人數換取金幣</li>
              <li>Z：撤銷本波尚未開始前的最後一次放置／升級</li>
              <li>Tab / T：切換 1x / 2x / 3x 倍速</li>
              <li>P／Esc：暫停</li>
            </ul>
          </details>
        </div>

        {showMissions && (
          <div
            className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ck-missions-title"
          >
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#1c1409] border border-amber-900/50 rounded-2xl p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <h2 id="ck-missions-title" className="text-xl font-bold text-amber-100">
                    任務包
                  </h2>
                  <p className="text-xs text-amber-200/70 mt-1">
                    固定約束、清晰通關目標。進度與自由遊玩紀錄分開保存。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMissions(false)}
                  className="min-h-[44px] min-w-[44px] rounded-lg hover:bg-white/10 text-amber-200/80"
                  aria-label="關閉任務包"
                >
                  ✕
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = missionAt(packContinue);
                  if (next) startMission(next);
                }}
                className="w-full mb-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 font-semibold text-sm min-h-[44px]"
                aria-label="繼續任務"
              >
                繼續・{missionAt(packContinue)?.name ?? '任務'}
              </button>

              <ul className="space-y-2">
                {MISSION_PACK.map((mission, index) => {
                  const unlocked = isMissionUnlocked(index, missionProgress.clearedCount);
                  const done = Boolean(missionProgress.cleared[mission.id]);
                  const best = missionProgress.bestScore[mission.id] ?? 0;
                  const waveBest = missionProgress.bestWave[mission.id] ?? 0;
                  return (
                    <li
                      key={mission.id}
                      className={`rounded-xl border p-3 ${
                        unlocked
                          ? 'border-amber-800/60 bg-black/25'
                          : 'border-amber-950/40 bg-black/10 opacity-55'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-amber-100">
                            {String(index + 1).padStart(2, '0')}・{mission.name}
                            {done ? (
                              <span className="ml-2 text-emerald-300/90 text-xs font-medium">已通關</span>
                            ) : !unlocked ? (
                              <span className="ml-2 text-amber-200/50 text-xs font-medium">未解鎖</span>
                            ) : null}
                          </p>
                          <p className="text-xs text-amber-200/65 mt-0.5">{mission.blurb}</p>
                          <p className="text-xs text-amber-300/80 mt-1">目標：{mission.goalLabel}</p>
                          {(best > 0 || waveBest > 0) && (
                            <p className="text-[11px] text-amber-200/50 mt-1 font-mono">
                              最佳分數 {best}
                              {waveBest > 0 ? ` ・ 波次 ${waveBest}` : ''}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => startMission(mission)}
                          className="shrink-0 px-3 py-2 rounded-lg bg-amber-700/80 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium min-h-[44px]"
                        >
                          {!unlocked ? '未解鎖' : done ? '再挑戰' : '挑戰'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
        {showCodex && <EnemyCodexModal onClose={() => setShowCodex(false)} />}
        {showHotkeys && <HotkeysCheatsheetModal onClose={() => setShowHotkeys(false)} />}
        {showLore && (
          <OriginLoreModal dossier={CLOCKWORK_KEEP_LORE} onClose={() => setShowLore(false)} />
        )}
      </div>
    );
  }

  // ── Playing screen ───────────────────────────────────────────────────────
  const selectedTower = selectedTowerId != null ? state.towers.find((t) => t.id === selectedTowerId) ?? null : null;
  const canUndo = state.phase === 'prep' && state.lastReversible != null;
  const overlap = overlapOffer(state);
  const biome = getWaveBiome(state.wave);
  const winWave = state.winAtWave ?? (state.endless ? null : TOTAL_WAVES);
  const waveLabel = state.endless
    ? winWave != null
      ? `第 ${state.wave} / ${winWave} 波（無盡任務）`
      : `第 ${state.wave} 波（無盡）`
    : `第 ${state.wave} / ${winWave ?? TOTAL_WAVES} 波`;
  const enemiesLeft = state.pendingSpawns.length + state.enemies.length;
  const isOver = state.phase === 'won' || state.phase === 'lost';
  const missionGoalMet =
    activeMission && state.phase === 'won' ? evaluateMissionGoal(activeMission, state) : false;
  const isDailyRun = Boolean(state.dailyDate);

  // ── Maze Path Telemetry ──────────────────────────────────────────────────
  const occupancy = state ? buildOccupancy(state) : null;
  const primaryEntrance = state?.entrances[0] ?? ENTRANCE;
  const currentPathLen =
    occupancy && state ? pathLength(occupancy, state.gridW, state.gridH, primaryEntrance, state.exit) : 0;
  let previewPathLen: number | null = null;
  let isSealed = false;
  let previewDelta: number | null = null;
  if (state && occupancy && hoverCell && selectedTowerType && isCellFree(state, hoverCell.x, hoverCell.y)) {
    isSealed = wouldSealExit(
      occupancy,
      hoverCell.x,
      hoverCell.y,
      state.gridW,
      state.gridH,
      state.entrances,
      state.exit,
    );
    if (!isSealed) {
      const trial = cloneOccupancy(occupancy);
      trial[hoverCell.y][hoverCell.x] = true;
      previewPathLen = pathLength(trial, state.gridW, state.gridH, primaryEntrance, state.exit);
      if (previewPathLen !== Infinity && currentPathLen !== Infinity) {
        previewDelta = previewPathLen - currentPathLen;
      }
    }
  }

  return (
    <div
      className={`min-h-screen bg-[#120c06] text-amber-50 flex flex-col items-center p-3 pb-8 min-w-0 ${shakeClass}`}
    >
      <BackToMenu onBackToTitle={backToSetup} />

      <header className="w-full max-w-3xl flex flex-wrap items-center justify-between gap-2 mb-3 mt-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-bold">
            發條守城
            <span className="ml-2 text-xs font-normal text-amber-200/60">
              {MAP_LABELS[state.mapId]}
              {isDailyRun ? '・每日' : ''}
            </span>
          </h1>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${biome.badgeClass}`}
            data-testid="wave-biome-indicator"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${biome.dotClass}`} aria-hidden="true" />
            <span>波次氛圍：{biome.name}</span>
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono tabular-nums">
          <span>{waveLabel}</span>
          <span className="text-rose-300">❤ {state.lives}</span>
          <span className="text-amber-300">⚙ {state.gold}</span>
          <span className="text-sky-300">★ {Math.round(state.score)}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleSpeed}
            className="min-h-[44px] px-2.5 rounded-lg bg-amber-950/40 border border-amber-700/50 hover:bg-amber-900/50 active:scale-95 text-amber-300 font-mono text-xs font-bold transition-all touch-manipulation inline-flex items-center justify-center gap-1 shadow-sm"
            aria-label={`切換遊戲速度（目前 ${gameSpeed}x）`}
            title="倍速 (Tab 或 T)"
          >
            ⚡ {gameSpeed}x
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 disabled:opacity-30 transition-colors touch-manipulation inline-flex items-center justify-center"
            aria-label="撤銷"
            title="撤銷 (Z)"
          >
            ↩
          </button>
          <button
            type="button"
            onClick={togglePause}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center"
            aria-label="暫停"
            title="暫停 (P)"
          >
            {paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            onClick={() => setShowHotkeys(true)}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center text-amber-300"
            aria-label="快捷鍵小抄"
            title="快捷鍵小抄 (?)"
          >
            ⌨️
          </button>
          <button
            type="button"
            onClick={() => setShowCodex(true)}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center text-amber-300"
            aria-label="敵軍圖鑑"
            title="敵軍圖鑑"
          >
            📖
          </button>
          <button
            type="button"
            onClick={() => setShowLore(true)}
            className="min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-lg border border-amber-500/40 bg-amber-950/50 hover:bg-amber-900/60 transition-colors touch-manipulation inline-flex items-center justify-center gap-1 text-xs font-semibold text-amber-200"
            aria-label="由來與決策心法"
            title="由來與決策心法"
          >
            <span>📜</span>
            <span className="hidden sm:inline">心法</span>
          </button>
        </div>
      </header>

      {activeMission && (
        <div className="w-full max-w-3xl mb-2 py-1.5 px-3 rounded-lg bg-amber-900/35 border border-amber-500/35 text-sm flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-amber-100">任務・{activeMission.name}</span>
          <span className="text-amber-200/75 text-xs">{activeMission.goalLabel}</span>
        </div>
      )}

      {isDailyRun && (
        <div className="w-full max-w-3xl mb-2 py-1.5 px-3 rounded-lg bg-sky-950/50 border border-sky-500/35 text-sm flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-sky-100">每日挑戰・{state.dailyDate}</span>
          <span className="text-sky-100/75 text-xs">{state.dailyAffixes.join('・')}</span>
        </div>
      )}

      {message && (
        <div className="w-full max-w-3xl mb-2 py-1.5 px-3 rounded-lg bg-rose-900/50 border border-rose-500/40 text-sm text-center">
          {message}
        </div>
      )}

      {/* Wave Threat Radar */}
      <WaveThreatRadar
        currentWave={state.wave}
        totalWaves={winWave}
        phase={state.phase}
        onOpenCodex={() => setShowCodex(true)}
        onOpenHotkeys={() => setShowHotkeys(true)}
      />

      {/* Clockwork Steam Overdrive Gauge */}
      <ClockworkOverdriveGauge
        phase={state.phase}
        steamPressure={state.steamPressure}
        overdriveRemaining={state.overdriveRemaining}
        mainspringCooldown={state.mainspringCooldown}
        currentCombo={state.currentCombo}
        onTriggerOverdrive={handleTriggerOverdrive}
        onWindMainspring={handleWindMainspring}
      />

      {/* Maze Path Telemetry Bar */}
      <div className="w-full max-w-3xl mb-2 py-1.5 px-3 rounded-xl bg-[#1c1409]/90 border border-amber-900/50 text-xs flex flex-wrap items-center justify-between gap-2 shadow-lg backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 font-semibold text-amber-200">
            <span className="text-amber-400">⚙</span> 迷宮步數：
            <span className="font-mono text-sm text-amber-100 font-bold">
              {currentPathLen === Infinity ? '—' : currentPathLen}
            </span> 格
          </span>
          {selectedTowerType && hoverCell && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono font-bold text-xs ${
                isSealed
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : previewDelta && previewDelta > 0
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse'
                  : previewDelta && previewDelta < 0
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-white/10 text-amber-200/70 border border-white/10'
              }`}
            >
              {isSealed ? (
                '⛔ 封路警告：無路可通'
              ) : previewDelta != null ? (
                <>
                  預覽 {previewPathLen} 格 ({previewDelta >= 0 ? `+${previewDelta}` : previewDelta} 步)
                </>
              ) : (
                '已佔用'
              )}
            </span>
          )}
        </div>
        <div className="text-[11px] text-amber-200/60 font-sans hidden sm:block">
          {isSealed
            ? '此放置將使入口無法到達出口，依規則無效'
            : previewDelta && previewDelta > 0
            ? '✨ 成功拉長行進路線，大幅增加防守射程！'
            : '擺塔改寫最短路，拉長步數最大化火力'}
        </div>
      </div>

      <div
        ref={battlefieldRef}
        className="w-full max-w-3xl mx-auto relative transition-transform"
        data-testid="battlefield-container"
      >
        <Battlefield
          state={state}
          hoverCell={hoverCell}
          selectedTowerType={selectedTowerType}
          selectedTowerId={selectedTowerId}
          onCellHover={setHoverCell}
          onCellClick={handleCellClick}
          previewDelta={previewDelta}
          isSealed={isSealed}
        />

        {/* Pulsing red alarm vignette border */}
        {bossAlertActive && (
          <div
            className="absolute inset-0 pointer-events-none rounded-xl border-4 border-red-600/90 shadow-[inset_0_0_50px_rgba(220,38,38,0.7)] animate-pulse z-20"
            aria-hidden="true"
          />
        )}

        {/* Boss Title announcement badge */}
        {bossAlertActive && (
          <div
            className="absolute top-4 left-1/2 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-2 px-5 py-2.5 rounded-full bg-red-950/95 border-2 border-red-500 shadow-[0_0_30px_rgba(239,68,68,0.85)] text-red-100 animate-bounce"
            role="alert"
            aria-live="assertive"
          >
            <span className="text-xl">⚠️</span>
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-black tracking-widest text-red-400 uppercase">
                BOSS ALERT · 首領進犯
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-white tracking-wider">
                【蒸氣泰坦·發條巨獸】現身！
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Prep / wave status bar */}
      <div className="w-full max-w-3xl mt-3 flex items-center justify-between gap-2 text-sm">
        {state.phase === 'prep' ? (
          <>
            <span className="text-amber-200/80">
              準備中… {Math.max(0, Math.ceil(state.prepTimer))}s
            </span>
            <TouchButton
              label="開始下一波"
              ariaLabel="開始下一波"
              accent
              onClick={handleStartWave}
            />
          </>
        ) : (
          <>
            <span className="text-amber-200/80">戰鬥中… 剩餘敵人 {enemiesLeft}</span>
            <TouchButton
              label={overlap.available ? `強行加壓（+${overlap.bonus} 金）` : '強行加壓'}
              ariaLabel="把下一波直接疊到這一波上面"
              title={overlap.reason}
              accent
              disabled={!overlap.available}
              onClick={handleStartWave}
            />
          </>
        )}
      </div>

      {/* Tower palette */}
      <div className="w-full max-w-3xl mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2">
        {TOWER_ORDER.map((type, i) => {
          const def = TOWER_DEFS[type];
          const cost = purchaseCost(type);
          const allowed = isTowerAllowed(state, type);
          const affordable = allowed && state.gold >= cost;
          const active = selectedTowerType === type;
          return (
            <button
              key={type}
              type="button"
              disabled={!affordable}
              onClick={() => {
                if (!allowed) {
                  flashMessage('此任務不開放該塔種');
                  return;
                }
                setSelectedTowerType((t) => (t === type ? null : type));
                setSelectedTowerId(null);
              }}
              className={`flex flex-col items-center gap-0.5 py-2 px-1 rounded-xl border text-xs transition-colors touch-manipulation min-h-[64px] ${
                !allowed
                  ? 'border-amber-900/20 bg-black/10 text-amber-200/20 cursor-not-allowed'
                  : active
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : affordable
                      ? 'border-amber-900/50 bg-black/20 text-amber-100 hover:bg-black/30'
                      : 'border-amber-900/30 bg-black/10 text-amber-200/30 cursor-not-allowed'
              }`}
              title={allowed ? `${def.name}（快捷鍵 ${i + 1}）` : `${def.name}（此任務不開放）`}
            >
              <img
                src={`${import.meta.env.BASE_URL}towers/${type}.jpg`}
                alt=""
                className={`w-9 h-9 rounded-lg object-cover border border-amber-900/40 mb-0.5 ${!allowed ? 'grayscale opacity-40' : ''}`}
                draggable={false}
              />
              <span className="font-semibold">{def.name}</span>
              <span className="font-mono">{allowed ? `${cost}G` : '—'}</span>
            </button>
          );
        })}
      </div>

      {/* Selected tower panel */}
      {selectedTower && (
        <div className="w-full max-w-3xl mt-3 p-3 rounded-xl bg-black/30 border border-amber-900/50 flex flex-col gap-2 text-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={`${import.meta.env.BASE_URL}towers/${selectedTower.type}.jpg`}
                alt=""
                className="w-12 h-12 rounded-xl object-cover border border-amber-600/60 shadow-md shrink-0"
              />
              <div>
                <p className="font-semibold text-amber-100">
                  {TOWER_DEFS[selectedTower.type].name} · Lv.{selectedTower.level + 1}
                  {selectedTower.branch
                    ? ` · ${TOWER_DEFS[selectedTower.type].branches.find((b) => b.id === selectedTower.branch)?.name ?? ''}`
                    : ''}
                </p>
                <p className="text-amber-200/60 text-xs">已投入 {selectedTower.investedGold}G</p>
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSell}
                disabled={!state.allowSell}
                title={state.allowSell ? undefined : '此任務禁止售出塔'}
                className="px-3 py-2 rounded-lg bg-rose-800 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed font-medium min-h-[44px]"
              >
                {state.allowSell ? `售出 +${sellRefund(selectedTower.investedGold)}G` : '禁售'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedTowerId(null)}
                className="px-3 py-2 rounded-lg bg-black/30 hover:bg-black/40 min-h-[44px]"
              >
                關閉
              </button>
            </div>
          </div>
          {selectedTower.level === 0 && (
            <button
              type="button"
              onClick={() => handleUpgrade()}
              disabled={
                state.gold < (sharedUpgradeCost(selectedTower.type, 0) ?? Infinity)
              }
              className="w-full px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed font-medium min-h-[44px]"
            >
              基礎升級 {sharedUpgradeCost(selectedTower.type, 0)}G
            </button>
          )}
          {selectedTower.level === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TOWER_DEFS[selectedTower.type].branches.map((br) => {
                const unlocked = isBranchUnlocked(br.id, missionProgress.clearedCount);
                const cost = branchUpgradeCost(selectedTower.type, br.id);
                return (
                  <button
                    key={br.id}
                    type="button"
                    disabled={!unlocked || state.gold < cost}
                    onClick={() => handleUpgrade(br.id)}
                    className="text-left px-3 py-2 rounded-lg border border-emerald-700/60 bg-emerald-900/40 hover:bg-emerald-800/50 disabled:opacity-40 disabled:cursor-not-allowed min-h-[44px]"
                    title={unlocked ? br.blurb : '通關更多任務後解鎖'}
                  >
                    <span className="font-semibold block">
                      {br.name} {cost}G{!unlocked ? ' 🔒' : ''}
                    </span>
                    <span className="text-[11px] text-amber-100/70 leading-snug">{br.blurb}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {paused && !isOver && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/70">
          <div className="bg-[#1c1409] border border-amber-900/50 rounded-2xl p-6 text-center">
            <h2 className="text-xl font-bold mb-2">已暫停</h2>
            <p className="text-amber-200/70 text-sm mb-4">按 P 或 Esc 繼續</p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="w-full px-6 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 font-bold text-white touch-manipulation"
              >
                繼續遊戲
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaused(false);
                  backToSetup();
                }}
                className="w-full px-6 py-2 rounded-xl border border-amber-500/40 bg-black/40 hover:bg-black/60 font-bold text-amber-200 touch-manipulation"
              >
                回到主選單
              </button>
            </div>
          </div>
        </div>
      )}

      {isOver && (
        <ResultOverlay
          title={
            activeMission
              ? lastMissionCleared || missionGoalMet
                ? '任務成功'
                : state.phase === 'won'
                  ? '任務未過'
                  : '城池失守'
              : isDailyRun
                ? state.phase === 'won'
                  ? '每日通關！'
                  : '每日挑戰失守'
                : state.phase === 'won'
                  ? '守城成功！'
                  : '城池失守'
          }
          variant={
            activeMission
              ? lastMissionCleared || missionGoalMet
                ? 'win'
                : 'lose'
              : state.phase === 'won'
                ? 'win'
                : 'lose'
          }
          subtitle={
            activeMission
              ? lastMissionCleared || missionGoalMet
                ? `「${activeMission.name}」達成：${activeMission.goalLabel}`
                : state.phase === 'won'
                  ? `未達成：${activeMission.goalLabel}`
                  : `倒在「${activeMission.name}」第 ${state.wave} 波。`
              : isDailyRun
                ? state.phase === 'won'
                  ? `${state.dailyDate} 詞綴：${state.dailyAffixes.join('・')}`
                  : `倒在第 ${state.wave} 波。${state.dailyAffixes.join('・')}`
                : state.phase === 'won'
                  ? '你撐過了全部波次。'
                  : `倒在第 ${state.wave} 波。`
          }
          stats={[
            ...(activeMission ? [{ label: '任務', value: activeMission.name }] : []),
            ...(isDailyRun ? [{ label: '日期', value: state.dailyDate ?? '' }] : []),
            {
              label: '工匠稱號',
              value:
                state.score >= 7500 || (state.phase === 'won' && (winWave == null || state.wave >= winWave))
                  ? '傳奇發條主宰 👑'
                  : state.score >= 5000
                    ? '皇家蒸氣工匠 🎖️'
                    : state.score >= 3000
                      ? '熟練機械守衛 ⚙️'
                      : '學徒機關手 🔧',
            },
            {
              label: '波次',
              value:
                state.phase === 'won'
                  ? `${state.wave}${winWave != null && state.wave >= winWave ? '（通關）' : ''}`
                  : state.wave,
            },
            { label: '擊殺數', value: state.kills },
            { label: '最高連擊', value: `${state.maxCombo || 0} 連殺` },
            { label: '超頻爆發', value: `${state.overdriveCount || 0} 次` },
            { label: '手動上發條', value: `${state.totalWindings || 0} 週` },
            { label: '剩餘生命', value: state.lives },
            { label: '未花費金幣', value: state.gold },
            { label: '分數', value: Math.round(state.score) },
            ...(activeMission
              ? [
                  {
                    label: '任務最佳分數',
                    value: missionProgress.bestScore[activeMission.id] ?? Math.round(state.score),
                  },
                ]
              : isDailyRun
                ? [
                    {
                      label: '今日最佳',
                      value: dailyBest?.date === state.dailyDate ? dailyBest.bestScore : Math.round(state.score),
                    },
                  ]
                : [
                    { label: '最佳波次', value: bestWave },
                    { label: '最佳分數', value: bestScore },
                  ]),
          ]}
          primaryLabel={activeMission ? '再挑戰' : isDailyRun ? '再挑戰今日' : '再玩一次'}
          onPrimary={activeMission ? retryMission : isDailyRun ? startDaily : startGame}
          secondaryLabel="回到主選單"
          onSecondary={backToSetup}
        />
      )}

      {showCodex && <EnemyCodexModal onClose={() => setShowCodex(false)} />}
      {showHotkeys && <HotkeysCheatsheetModal onClose={() => setShowHotkeys(false)} />}
      {showLore && (
        <OriginLoreModal dossier={CLOCKWORK_KEEP_LORE} onClose={() => setShowLore(false)} />
      )}
    </div>
  );
}
