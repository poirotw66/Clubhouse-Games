import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playCard,
  playError,
  playImpact,
  playLose,
  playMove,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { playBossAlertTone } from '../components/battlefieldVfx';
import {
  BEST_SCORE_KEY_PREFIX,
  BEST_TIME_KEY_PREFIX,
  BEST_WAVE_KEY_PREFIX,
  FIXED_DT,
  MAP_ROCKS,
  TOTAL_WAVES,
  type BranchId,
  type Difficulty,
  type MapId,
  type TowerType,
} from '../game/constants';
import {
  dailyChallengeFor,
  loadDailyBest,
  mergeDailyBest,
  saveDailyBest,
  todayKeyUTC8,
  type DailyBestRecord,
  type DailyChallenge,
} from '../game/daily';
import { isBranchUnlocked } from '../game/economy';
import {
  campaignState,
  createInitialState,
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
} from '../game/engine';
import {
  applyMissionResult,
  loadMissionProgress,
  missionById,
  missionIndexOf,
  saveMissionProgress,
  type MissionDef,
  type MissionProgress,
} from '../game/missions';
import { prefersReducedMotion, readStoredNumber, writeStoredNumber } from '../game/storage';
import type { Cell, GameState } from '../game/types';

import { chapters, type Campaign } from '../game/campaign';

export interface GameStateSessionProps {
  onClear: (state: GameState) => void;
  reading: boolean;
  difficulty: Difficulty;
  mapId: MapId;
  endless: boolean;
  screen: 'setup' | 'playing';
  setScreen: (screen: 'setup' | 'playing') => void;
  setShowMissions: (show: boolean) => void;
  setBestWave: (w: number) => void;
  setBestScore: (s: number) => void;
  setBestTime: (t: number) => void;
}

export function useGameStateSession({
  reading,
  onClear,
  difficulty,
  mapId,
  endless,
  screen,
  setScreen,
  setShowMissions,
  setBestWave,
  setBestScore,
  setBestTime,
}: GameStateSessionProps) {
  const [state, setState] = useState<GameState | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused || reading;

  useEffect(() => {
    if (screen !== 'playing') return;
    const pauseAway = () => {
      const current = stateRef.current;
      if (!current || current.phase === 'won' || current.phase === 'lost') return;
      pausedRef.current = true;
      setPaused(true);
    };
    const visibility = () => { if (document.hidden) pauseAway(); };
    window.addEventListener('blur', pauseAway);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', pauseAway);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [screen]);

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

  const [missionProgress, setMissionProgress] = useState<MissionProgress>(() => loadMissionProgress());
  const missionProgressRef = useRef(missionProgress);
  missionProgressRef.current = missionProgress;

  const [activeMissionId, setActiveMissionId] = useState<string | null>(null);
  const [lastMissionCleared, setLastMissionCleared] = useState<boolean | null>(null);

  const [dailyChallenge, setDailyChallenge] = useState<DailyChallenge>(() =>
    dailyChallengeFor(todayKeyUTC8()),
  );
  const [dailyBest, setDailyBest] = useState<DailyBestRecord | null>(() => loadDailyBest());

  useEffect(() => {
    const today = todayKeyUTC8();
    setDailyChallenge(dailyChallengeFor(today));
    setDailyBest(loadDailyBest());
  }, []);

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

  useEffect(() => {
    const waveKey = BEST_WAVE_KEY_PREFIX + difficulty;
    const scoreKey = BEST_SCORE_KEY_PREFIX + difficulty;
    const timeKey = BEST_TIME_KEY_PREFIX + difficulty;
    setBestWave(readStoredNumber(waveKey));
    setBestScore(readStoredNumber(scoreKey));
    setBestTime(readStoredNumber(timeKey));
  }, [difficulty, setBestWave, setBestScore, setBestTime]);

  const beginRun = useCallback(
    (opts: {
      difficulty: Difficulty;
      mapId: MapId;
      endless: boolean;
      mission: MissionDef | null;
      campaign?: Campaign;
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
      const fresh = opts.campaign ? campaignState(opts.campaign) : withRocks(
        createInitialState(opts.difficulty, opts.mapId, opts.endless, missionOpts, opts.modifiers ?? null),
        MAP_ROCKS[opts.mapId],
      );
      if (opts.campaign) setGameSpeed(1);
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
      setScreen('playing');
    },
    [setScreen],
  );

  const startGame = useCallback(() => {
    beginRun({ difficulty, mapId, endless, mission: null });
  }, [beginRun, difficulty, mapId, endless]);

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
    [beginRun, setShowMissions],
  );

  const startCampaign = useCallback((campaign: Campaign) => {
    beginRun({ campaign, difficulty:'relaxed', mapId:chapters[campaign.chapter].map, endless:false, mission:null });
  }, [beginRun]);

  const retryMission = useCallback(() => {
    if (stateRef.current?.campaign) return startCampaign(stateRef.current.campaign);
    if (!activeMissionId) return;
    const mission = missionById(activeMissionId);
    if (mission) startMission(mission);
  }, [activeMissionId, startMission, startCampaign]);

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

  const backToSetup = useCallback(() => {
    lastAlertedWaveRef.current = -1;
    setBossAlertActive(false);
    setScreen('setup');
    stateRef.current = null;
    setState(null);
    setActiveMissionId(null);
    setLastMissionCleared(null);
  }, [setScreen]);

  const togglePause = useCallback(() => {
    const current = stateRef.current;
    if (screen !== 'playing' || !current || current.phase === 'won' || current.phase === 'lost') return;
    setPaused((p) => {
      const next = !p;
      pausedRef.current = next;
      return next;
    });
  }, [screen]);

  // Main gameplay tick loop
  useEffect(() => {
    if (screen !== 'playing') return;

    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dtReal = Math.min(0.25, (now - last) / 1000);
      last = now;

      if (pausedRef.current || document.hidden) return;
      const cur = stateRef.current;
      if (!cur) return;
      if (cur.phase === 'won' || cur.phase === 'lost') return;

      const simDt = dtReal * speedRef.current;
      acc += simDt;
      let iterations = 0;
      let s = cur;
      while (acc >= FIXED_DT && iterations < 10) {
        s = step(s, FIXED_DT);
        acc -= FIXED_DT;
        iterations += 1;
      }
      if (s !== cur) {
        stateRef.current = s;
        setState(s);
      }
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [screen]);

  // End of game result handling
  useEffect(() => {
    if (!state) return;
    if (screen !== 'playing') return;
    if (state.phase !== 'won' && state.phase !== 'lost') return;
    if (recordedRef.current) return;
    recordedRef.current = true;

    if (state.phase === 'won') playWin();
    else playLose();

    if (state.campaign) {
      if (state.phase === 'won') onClear(state);
      return;
    }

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
  }, [state, screen, dailyBest, onClear, setBestWave, setBestScore]);

  // Boss wave alert
  useEffect(() => {
    if (!state || screen !== 'playing') return;
    const isBoss = state.campaign
      ? state.campaign.chapter === 5 && state.wave === 3
      : state.wave % 5 === 0 && state.wave > 0;
    if (isBoss && state.wave !== lastAlertedWaveRef.current) {
      lastAlertedWaveRef.current = state.wave;
      setBossAlertActive(true);
      playBossAlertTone();
      const timer = window.setTimeout(() => setBossAlertActive(false), 3800);
      return () => window.clearTimeout(timer);
    }
    if (!isBoss && bossAlertActive) {
      setBossAlertActive(false);
    }
  }, [state?.wave, screen, bossAlertActive]);

  const handleCellClick = useCallback(
    (x: number, y: number) => {
      const cur = stateRef.current;
      if (!cur) return;
      if (cur.phase === 'won' || cur.phase === 'lost') return;

      const clickedTower = cur.towers.find((t) => t.x === x && t.y === y);
      if (clickedTower) {
        setSelectedTowerId(clickedTower.id);
        setSelectedTowerType(null);
        return;
      }

      if (selectedTowerType) {
        applyResult(placeTower(cur, x, y, selectedTowerType), playMove, 'place');
      } else {
        setSelectedTowerId(null);
      }
    },
    [selectedTowerType, applyResult],
  );

  const handleUpgrade = useCallback(
    (branch?: BranchId) => {
      const cur = stateRef.current;
      if (!cur || selectedTowerId == null) return;
      if (branch === undefined) {
        applyResult(upgradeTower(cur, selectedTowerId), playMove, 'upgrade');
        return;
      }
      if (!cur.campaign && !isBranchUnlocked(branch, missionProgress.clearedCount)) {
        flashMessage('此分支尚未解鎖，通關更多任務後開放');
        playError();
        return;
      }
      applyResult(upgradeTower(cur, selectedTowerId, branch), playMove, 'upgrade');
      playImpact(0.55);
    },
    [selectedTowerId, missionProgress.clearedCount, applyResult, flashMessage],
  );

  const handleSell = useCallback(() => {
    const cur = stateRef.current;
    if (!cur || selectedTowerId == null) return;
    const ok = applyResult(sellTower(cur, selectedTowerId), playMove);
    if (ok) setSelectedTowerId(null);
  }, [selectedTowerId, applyResult]);

  const handleUndo = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    applyResult(undoLast(cur), playMove);
  }, [applyResult]);

  const handleStartWave = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    const boss = (cur.wave + 1) % 5 === 0;
    applyResult(startNextWave(cur), playCard, boss ? 'boss' : 'wave');
    if (boss) playImpact(0.8);
  }, [applyResult]);

  const handleTriggerOverdrive = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    const ok = applyResult(triggerOverdrive(cur));
    if (ok) {
      playImpact(0.85);
      playCard();
    }
  }, [applyResult]);

  const handleWindMainspring = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    applyResult(windMainspring(cur), playCard);
  }, [applyResult]);

  return {
    state,
    stateRef,
    paused,
    gameSpeed,
    selectedTowerType,
    setSelectedTowerType,
    selectedTowerId,
    setSelectedTowerId,
    hoverCell,
    setHoverCell,
    message,
    shakeClass,
    battlefieldRef,
    bossAlertActive,
    missionProgress,
    activeMissionId,
    lastMissionCleared,
    dailyChallenge,
    dailyBest,
    toggleSpeed,
    togglePause,
    handleCellClick,
    handleUpgrade,
    handleSell,
    handleUndo,
    handleStartWave,
    handleTriggerOverdrive,
    handleWindMainspring,
    flashMessage,
    startGame,
    startCampaign,
    startDaily,
    startMission,
    retryMission,
    backToSetup,
  };
}
