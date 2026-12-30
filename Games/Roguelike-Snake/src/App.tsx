import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { haptic, shake } from '@clubhouse/shared/juice';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { ROGUELIKE_SNAKE_LORE } from '@clubhouse/shared/originLoreData';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { ScoreFlash } from '@clubhouse/shared/ScoreFlash';
import {
  playCapture,
  playCombo,
  playError,
  playGoal,
  playLose,
  playMove,
  playScore,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { TouchButton, touchControlsWrapClass } from '@clubhouse/shared/TouchButton';
import { Copy, Pause, Play, RefreshCw, Trophy, X } from 'lucide-react';
import { Arena, type ArenaHandle } from './components/Arena';
import { CockpitLeftWing } from './components/CockpitLeftWing';
import { CockpitRightWing } from './components/CockpitRightWing';
import { Hud, type HudSnapshot } from './components/Hud';
import { KeyboardHud } from './components/KeyboardHud';
import { RelicPicker } from './components/RelicPicker';
import { TacticalTicker } from './components/TacticalTicker';
import { Altar, LastSteps } from './components/Eclipse';
import { remember, eclipseKey, loadEclipseBest, altarChoice, paths } from './game/eclipse';
import { TitleScreen, type StartOptions } from './components/TitleScreen';
import { achievementById } from './game/achievements';
import { DEFAULT_BUILD_ID, buildById } from './game/builds';
import {
  applyChallengeResult,
  challengeById,
  challengeIndexById,
} from './game/challenges';
import type { ChallengeProgress, SeedChallenge } from './game/challenges';
import { MAX_FLOOR } from './game/config';
import {
  buildDailyShareText,
  computeDailyStreak,
  copyText,
  todaySeedKey,
} from './game/daily';
import {
  applyFloorPact,
  buyEnergyUpgrade,
  buyHeal,
  chooseRelic,
  continueEndless,
  createRun,
  dash,
  dashCostFor,
  isHeavyDashReady,
  lengthScoreBonusPct,
  pulseCostFor,
  queueDir,
  rerollCostFor,
  rerollRelics,
  skipFloorPact,
  tick,
  venomPulse,
} from './game/engine';
import { LAYOUT_NAME, type LayoutId } from './game/level';
import { getRadarTelemetry } from './game/radar';
import { parseSeed } from './game/rng';
import {
  loadChallengeProgress,
  loadMeta,
  saveChallengeProgress,
  selectBuild,
  settleRun,
  type MetaProgress,
} from './game/storage';
import type { Dir, GameState, RelicId } from './game/types';

type Screen = 'title' | 'run';

const KEY_TO_DIR: Record<string, Dir> = {
  arrowup: 'up',
  arrowdown: 'down',
  arrowleft: 'left',
  arrowright: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function snapshot(state: GameState): HudSnapshot {
  const build = buildById(state.buildId);
  const telemetry = getRadarTelemetry(state);
  return {
    phase: state.phase,
    floor: state.floor,
    layoutName: LAYOUT_NAME[state.layout as LayoutId] ?? state.layout,
    hp: state.hp,
    maxHp: state.maxHp,
    energy: Math.floor(state.energy),
    maxEnergy: state.maxEnergy,
    coins: state.coins,
    score: state.score,
    kills: state.kills,
    eaten: state.eaten,
    quota: state.quota,
    length: state.snake.length,
    growth: state.growth,
    relics: state.relics,
    bossHp: state.boss?.hp ?? 0,
    bossMaxHp: state.boss?.maxHp ?? 0,
    bossPhase2: Boolean(state.boss?.phase2),
    exitOpen: state.exit !== null,
    dashReady: state.time >= state.dashReadyAt && (state.energy >= dashCostFor(state) || state.relics.includes('blood')),
    pulseReady: state.time >= state.pulseReadyAt && state.energy >= pulseCostFor(state),
    combo: state.combo,
    maxCombo: state.maxCombo,
    lengthBonusPct: lengthScoreBonusPct(state),
    heavyDashReady: isHeavyDashReady(state),
    wallBreaks: state.wallBreaks,
    floorMutator: state.floorMutator,
    grazes: state.grazes,
    coilCrushes: state.coilCrushes,
    elitesSlain: state.elitesSlain,
    endless: state.endless,
    ironsnake: state.ironsnake,
    daily: state.daily,
    buildName: build?.name ?? state.buildId,
    speedMs: telemetry.speedMs,
    stepsPerSecond: telemetry.stepsPerSecond,
    evolutionTier: telemetry.evolutionTier,
    evolutionColor: telemetry.evolutionColor,
    riskLevel: telemetry.riskLevel,
    reachableTiles: telemetry.reachableTiles,
    clearance: telemetry.clearance,
    archetypeName: telemetry.archetypeName,
    archetypeBadge: telemetry.archetypeBadge,
    currentDir: state.dir,
  };
}

function signatureOf(hud: HudSnapshot): string {
  return [
    hud.phase,
    hud.floor,
    hud.hp,
    hud.maxHp,
    hud.energy,
    hud.maxEnergy,
    hud.coins,
    hud.score,
    hud.eaten,
    hud.quota,
    hud.length,
    hud.growth,
    hud.relics.length,
    hud.bossHp,
    hud.bossPhase2,
    hud.exitOpen,
    hud.dashReady,
    hud.pulseReady,
    hud.combo,
    hud.lengthBonusPct,
    hud.heavyDashReady,
    hud.wallBreaks,
    hud.floorMutator,
    hud.grazes,
    hud.coilCrushes,
    hud.elitesSlain,
    hud.endless,
    hud.ironsnake,
    hud.daily,
    hud.buildName,
    hud.riskLevel,
    hud.clearance.ahead,
    hud.clearance.left,
    hud.clearance.right,
    hud.currentDir,
  ].join('|');
}

export default function App() {
  const stateRef = useRef<GameState | null>(null);
  const arenaRef = useRef<ArenaHandle | null>(null);
  const pausedRef = useRef(false);
  const signatureRef = useRef('');
  const swipeRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const challengeSettledRef = useRef(false);
  const runSettledRef = useRef(false);
  const comboRef = useRef<{ count: number; lastEatAt: number }>({ count: 0, lastEatAt: 0 });
  const runOptsRef = useRef<{ ironsnake: boolean; daily: boolean; buildId: string }>({
    ironsnake: false,
    daily: false,
    buildId: DEFAULT_BUILD_ID,
  });

  const [screen, setScreen] = useState<Screen>('title');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [meta, setMeta] = useState<MetaProgress>(() => loadMeta());
  const [challengeProgress, setChallengeProgress] = useState<ChallengeProgress>(() =>
    loadChallengeProgress(),
  );
  const [activeChallenge, setActiveChallenge] = useState<SeedChallenge | null>(null);
  const [challengeCleared, setChallengeCleared] = useState<boolean | null>(null);
  const [seedLabel, setSeedLabel] = useState('');
  const [floorPulse, setFloorPulse] = useState(false);
  const [flash, setFlash] = useState<{ text: string; tone: 'good' | 'bad' | 'neutral'; key: number } | null>(
    null,
  );
  const [shareCopied, setShareCopied] = useState(false);
  const [mobileDossierOpen, setMobileDossierOpen] = useState(false);
  const [showLore, setShowLore] = useState(false);
  const [ready, setReady] = useState(true);
  const [confirm, setConfirm] = useState<'restart' | 'leave' | null>(null);
  const confirmRef = useRef<HTMLDialogElement>(null);
  const dossierRef = useRef<HTMLDialogElement>(null);
  const frames = useRef<GameState[]>([]);
  const [replay,setReplay] = useState(false);
  const [saveFailed,setSaveFailed] = useState(false);
  const reading = replay || showLore || mobileDossierOpen || !!confirm;
  const readyRef = useRef(true);

  useLayoutEffect(() => {
    if (!mobileDossierOpen) return;
    const dialog = dossierRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, [mobileDossierOpen]);

  useLayoutEffect(() => {
    if (!confirm) return;
    const dialog = confirmRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, [confirm]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  useLayoutEffect(() => {
    readyRef.current = ready;
    pausedRef.current = paused || reading;
    if (paused || reading) {
      swipeRef.current = null;
      lastTapRef.current = null;
      if (stateRef.current) stateRef.current.pendingDirs.length = 0;
    }
  }, [paused, reading, ready]);

  const steer = useCallback((state: GameState, dir: Dir) => {
    if (pausedRef.current || state.phase !== 'playing') return;
    queueDir(state, dir);
    // Ignore a reversal into the starting body until the player picks a valid direction.
    if (readyRef.current && (dir === state.dir || state.pendingDirs.length)) setReady(false);
  }, []);

  const boost = useCallback((state: GameState) => {
    if (pausedRef.current || state.phase !== 'playing') return;
    setReady(false);
    dash(state);
    remember(frames.current,state);
  }, []);

  const settleChallenge = useCallback((state: GameState) => {
    if (challengeSettledRef.current) return;
    if (!state.challengeId) {
      setChallengeCleared(null);
      return;
    }
    const challenge = challengeById(state.challengeId);
    if (!challenge) {
      setChallengeCleared(null);
      return;
    }
    challengeSettledRef.current = true;
    const index = challengeIndexById(challenge.id);
    const applied = applyChallengeResult(loadChallengeProgress(), index, state);
    saveChallengeProgress(applied.progress);
    setChallengeProgress(applied.progress);
    setChallengeCleared(applied.cleared);
  }, []);

  const settleMeta = useCallback((state: GameState, escaped: boolean) => {
    if (runSettledRef.current) return;
    runSettledRef.current = true;
    if (state.eclipse) {
      if (escaped && state.score > loadEclipseBest()) {
        try { localStorage.setItem(eclipseKey,String(state.score)); }
        catch { setSaveFailed(true); }
      }
      return;
    }
    const result = settleRun({
      score: state.score,
      floor: state.floor,
      escaped,
      ironsnake: state.ironsnake,
      daily: state.daily,
      dailyDate: state.daily ? state.seedInput || todaySeedKey() : undefined,
    });
    setMeta(result.meta);

    if (result.newBuilds.length > 0) {
      const names = result.newBuilds
        .map((id) => buildById(id)?.name)
        .filter(Boolean)
        .join('、');
      setFlash({ text: `解鎖身分：${names}`, tone: 'good', key: Date.now() });
    } else if (result.newAchievements.length > 0) {
      const first = achievementById(result.newAchievements[0]);
      setFlash({
        text: first ? `成就：${first.name}` : '成就解鎖',
        tone: 'good',
        key: Date.now(),
      });
    }
  }, []);

  const startRun = useCallback(
    (
      seedInput: string,
      challengeId: string | null = null,
      extras: Omit<StartOptions,'seedInput'> = {},
    ) => {
      const challenge = challengeId ? challengeById(challengeId) : undefined;
      const input = challenge?.seedInput ?? seedInput;
      const seed = parseSeed(input);
      const buildId = extras.eclipse ? DEFAULT_BUILD_ID : loadMeta().selectedBuildId || DEFAULT_BUILD_ID;
      const ironsnake = Boolean(extras.ironsnake) && !challenge;
      const daily = Boolean(extras.daily) && !challenge;
      const state = createRun(seed, {
        challengeId: challenge?.id ?? null,
        seedInput: input.trim(),
        ironsnake,
        daily,
        buildId,
        eclipse:extras.eclipse,
      });
      frames.current = [];
      remember(frames.current,state);
      setReplay(false);
      setSaveFailed(false);
      stateRef.current = state;
      signatureRef.current = '';
      challengeSettledRef.current = false;
      runSettledRef.current = false;
      comboRef.current = { count: 0, lastEatAt: 0 };
      runOptsRef.current = { ironsnake, daily, buildId };
      setActiveChallenge(challenge ?? null);
      setChallengeCleared(null);
      setSeedLabel(input.trim() || String(seed));
      setHud(snapshot(state));
      swipeRef.current = null;
      lastTapRef.current = null;
      setConfirm(null);
      setMobileDossierOpen(false);
      setShowLore(false);
      setReady(true);
      setPaused(false);
      setShareCopied(false);
      setFlash(
        ironsnake
          ? { text: 'Ironsnake・一擊即死', tone: 'bad', key: Date.now() }
          : daily
            ? { text: '今日挑戰開始', tone: 'neutral', key: Date.now() }
            : null,
      );
      setFloorPulse(false);
      setScreen('run');
    },
    [],
  );

  const handleTitleStart = useCallback(
    (options: StartOptions) => {
      startRun(options.daily ? todaySeedKey() : options.seedInput, null, {
        ironsnake: options.ironsnake,
        daily: options.daily,
        eclipse:options.eclipse,
      });
    },
    [startRun],
  );

  const startChallenge = useCallback(
    (challengeId: string) => {
      startRun('', challengeId);
    },
    [startRun],
  );

  const handleSelectBuild = useCallback((buildId: string) => {
    setMeta(selectBuild(buildId));
  }, []);

  const drainEvents = useCallback(
    (state: GameState) => {
      if (state.events.length === 0) return;
      const events = state.events.splice(0, state.events.length);

      for (const event of events) {
        switch (event.type) {
          case 'eat': {
            const now = performance.now();
            if (now - comboRef.current.lastEatAt < 2200) {
              comboRef.current.count = Math.min(8, comboRef.current.count + 1);
            } else {
              comboRef.current.count = 1;
            }
            comboRef.current.lastEatAt = now;
            playCombo(comboRef.current.count);
            break;
          }
          case 'golden': {
            const now = performance.now();
            if (now - comboRef.current.lastEatAt < 2200) {
              comboRef.current.count = Math.min(8, comboRef.current.count + 1);
            } else {
              comboRef.current.count = 1;
            }
            comboRef.current.lastEatAt = now;
            playScore();
            setFlash({ text: '金蘋果 +3 金幣', tone: 'neutral', key: Date.now() });
            break;
          }
          case 'cursed':
            playError();
            break;
          case 'kill':
            playCapture();
            if (event.text) setFlash({ text: event.text, tone: 'good', key: Date.now() });
            break;
          case 'combo':
            playCombo();
            if (event.text) setFlash({ text: event.text, tone: 'good', key: Date.now() });
            break;
          case 'graze':
            playScore();
            if (event.text) setFlash({ text: event.text, tone: 'neutral', key: Date.now() });
            break;
          case 'coilCrush':
            playGoal();
            shake(arenaRef.current, 1.35);
            haptic('win');
            setFlash({ text: event.text ?? '🐍 蛇陣絞殺！', tone: 'good', key: Date.now() });
            break;
          case 'eliteBreak':
            playCapture();
            shake(arenaRef.current, 0.9);
            haptic('impact');
            setFlash({ text: event.text ?? '🛡️ 菁英破甲！', tone: 'neutral', key: Date.now() });
            break;
          case 'wallBreak':
            playCapture();
            shake(arenaRef.current, 1.1);
            haptic('impact');
            setFlash({ text: event.text ?? '重鱗破壁！', tone: 'good', key: Date.now() });
            break;
          case 'pulse':
            playCapture();
            if (event.text) {
              setFlash({ text: event.text, tone: 'good', key: Date.now() });
            }
            break;
          case 'hurt':
            playError();
            shake(arenaRef.current, 1.4);
            haptic('impact');
            if (state.ironsnake) {
              setFlash({ text: '一擊！', tone: 'bad', key: Date.now() });
            }
            break;
          case 'bossHit':
            playCapture();
            if (event.text) setFlash({ text: event.text, tone: 'good', key: Date.now() });
            break;
          case 'bossPhase':
            playError();
            shake(arenaRef.current, 1.4);
            haptic('impact');
            setFlash({ text: event.text ?? '首領狂暴！', tone: 'bad', key: Date.now() });
            break;
          case 'pact':
            playGoal();
            if (event.text) setFlash({ text: event.text, tone: 'good', key: Date.now() });
            break;
          case 'bossDown':
            playGoal();
            shake(arenaRef.current, 1.6);
            haptic('win');
            setFlash({ text: '首領擊破！', tone: 'good', key: Date.now() });
            break;
          case 'exit':
            playGoal();
            break;
          case 'floor':
            playScore();
            if (!prefersReducedMotion()) {
              setFloorPulse(true);
              window.setTimeout(() => setFloorPulse(false), 420);
            }
            if (event.text) {
              setFlash({ text: event.text, tone: 'neutral', key: Date.now() });
            }
            break;
          case 'win':
            playWin();
            settleMeta(state, true);
            settleChallenge(state);
            if (!prefersReducedMotion()) {
              setFlash({
                text: state.ironsnake ? '鐵蛇脫殼！' : '逃出蛇窟！',
                tone: 'good',
                key: Date.now(),
              });
            }
            break;
          case 'die':
            playLose();
            shake(arenaRef.current, 1.2);
            haptic('error');
            settleMeta(state, false);
            settleChallenge(state);
            if (!prefersReducedMotion()) {
              setFlash({ text: '蛇窟吞噬了你', tone: 'bad', key: Date.now() });
            }
            break;
          default:
            break;
        }
      }
    },
    [settleChallenge, settleMeta],
  );

  // Leaving the game is a pause, never an invitation to spend a life offscreen.
  useEffect(() => {
    if (screen !== 'run') return;
    const pauseAway = () => {
      pausedRef.current = true;
      swipeRef.current = null;
      setPaused(true);
    };
    const onVisibility = () => {
      if (document.hidden) pauseAway();
    };
    window.addEventListener('blur', pauseAway);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', pauseAway);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [screen]);

  useEffect(() => {
    if (screen !== 'run') return;

    let frameId = 0;
    let last = performance.now();
    let accumulator = 0;

    const frame = (now: number) => {
      frameId = requestAnimationFrame(frame);
      const delta = Math.min(200, now - last);
      last = now;

      const state = stateRef.current;
      if (!state) return;

      if (!pausedRef.current && !readyRef.current && state.phase === 'playing') {
        accumulator += delta;
        let steps = 0;
        while (accumulator >= state.moveInterval && steps < 4) {
          tick(state);
          remember(frames.current,state);
          accumulator -= state.moveInterval;
          steps += 1;
          if (state.phase !== 'playing') {
            accumulator = 0;
            break;
          }
        }
      } else {
        accumulator = 0;
      }

      drainEvents(state);

      const alpha =
        state.phase === 'playing' && !pausedRef.current
          ? Math.min(1, accumulator / state.moveInterval)
          : 1;
      arenaRef.current?.draw(state, alpha);

      const next = snapshot(state);
      const signature = signatureOf(next);
      if (signature !== signatureRef.current) {
        signatureRef.current = signature;
        setHud(next);
      }
    };

    frameId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(frameId);
  }, [screen, drainEvents]);

  const retryRun = useCallback(() => {
    if (activeChallenge) startRun(activeChallenge.seedInput, activeChallenge.id);
    else {
      const previous = stateRef.current;
      if (!previous) return;
      startRun(previous.seedInput || String(previous.seed), null, {
        ironsnake: runOptsRef.current.ironsnake,
        daily: runOptsRef.current.daily,
        eclipse:previous.eclipse?.path,
      });
    }
  }, [activeChallenge, startRun]);

  useEffect(() => {
    if (screen !== 'run') return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (reading || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('button') && (event.code === 'Space' || event.code === 'Enter')) return;
      if (event.metaKey || event.ctrlKey || event.altKey || target?.isContentEditable ||
          (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const state = stateRef.current;
      if (!state) return;
      const key = event.key.toLowerCase();

      // Sakurai Rapid Retry (gameplay-ux-009): On death / ResultOverlay, Space / Enter / KeyR restarts instantly
      if (state.phase === 'dead' || state.phase === 'won') {
        if (event.repeat || event.isComposing) return;
        if (
          event.code === 'Space' ||
          event.code === 'Enter' ||
          event.code === 'KeyR' ||
          key === ' ' ||
          key === 'enter' ||
          key === 'r'
        ) {
          event.preventDefault();
          retryRun();
          return;
        }
      }

      if (KEY_TO_DIR[key]) {
        event.preventDefault();
        if (!event.repeat) steer(state, KEY_TO_DIR[key]);
        return;
      }
      if (key === ' ' || event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) boost(state);
        return;
      }
      if (key === 'e') {
        event.preventDefault();
        if (!event.repeat && !pausedRef.current && !readyRef.current) venomPulse(state);
        return;
      }
      if (key === 'p' || key === 'escape') {
        event.preventDefault();
        if (!event.repeat && state.phase === 'playing') setPaused((value) => !value);
        return;
      }
    };

    const capture = hud?.phase === 'dead';
    window.addEventListener('keydown', onKeyDown, capture);
    return () => window.removeEventListener('keydown', onKeyDown, capture);
  }, [screen, hud?.phase, retryRun, reading, steer, boost]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || pausedRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    swipeRef.current = { x: event.clientX, y: event.clientY, time: performance.now() };
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return;
    const start = swipeRef.current;
    const state = stateRef.current;
    swipeRef.current = null;
    if (!start || !state || pausedRef.current) return;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;

    if (Math.abs(dx) < 20 && Math.abs(dy) < 20) {
      // Guard canvas pointer clicks against accidental Dash misinputs: require deliberate double-tap
      const now = performance.now();
      const lastTap = lastTapRef.current;
      if (
        lastTap &&
        now - lastTap.time < 320 &&
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 30
      ) {
        lastTapRef.current = null;
        boost(state);
      } else {
        lastTapRef.current = { x: event.clientX, y: event.clientY, time: now };
      }
      return;
    }
    lastTapRef.current = null;
    if (Math.abs(dx) > Math.abs(dy)) steer(state, dx > 0 ? 'right' : 'left');
    else steer(state, dy > 0 ? 'down' : 'up');
  };

  const withState = (action: (state: GameState) => void) => () => {
    const state = stateRef.current;
    if (state && !(pausedRef.current && state.phase === 'playing')) action(state);
  };

  const pulse = withState((s) => { if (!ready) venomPulse(s); });

  const handleChoose = (id: RelicId) => {
    const state = stateRef.current;
    if (!state) return;
    chooseRelic(state, id);
    if (state.eclipse && state.phase === 'playing') {
      readyRef.current = true;
      setReady(true);
      remember(frames.current,state);
    }
    playScore();
  };


  const returnToTitle = () => {
    setConfirm(null);
    setShowLore(false);
    setMobileDossierOpen(false);
    stateRef.current = null;
    setHud(null);
    setActiveChallenge(null);
    setChallengeCleared(null);
    setChallengeProgress(loadChallengeProgress());
    setMeta(loadMeta());
    setScreen('title');
  };

  const leave = () => {
    const phase = stateRef.current?.phase;
    if ((phase === 'playing' && !ready) || phase === 'relic') setConfirm('leave');
    else returnToTitle();
  };

  const copyDailyShare = async (cleared: boolean) => {
    if (!hud || !runOptsRef.current.daily) return;
    const date = seedLabel || todaySeedKey();
    const streak = computeDailyStreak(meta.dailyRecords, date);
    const text = buildDailyShareText({
      date,
      cleared,
      score: hud.score,
      floor: hud.floor,
      streak,
      buildName: hud.buildName,
    });
    const ok = await copyText(text);
    setShareCopied(ok);
    if (ok) {
      setFlash({ text: '已複製分享文案', tone: 'good', key: Date.now() });
      window.setTimeout(() => setShareCopied(false), 1800);
    } else {
      setFlash({ text: '無法複製', tone: 'bad', key: Date.now() });
    }
  };

  if (screen === 'title' || !hud) {
    return (
      <div
        className="min-h-screen text-slate-50 flex flex-col items-center justify-center p-4 pt-16 bg-center"
        style={{
          backgroundColor: '#020617',
          backgroundSize: 'cover, cover, 420px',
          backgroundImage: [
            'radial-gradient(ellipse 75% 420px at 50% 0%, rgba(16, 185, 129, 0.22), rgba(2, 6, 23, 0.88))',
            'radial-gradient(circle at 50% 100%, rgba(217, 119, 6, 0.14), rgba(2, 6, 23, 0.72) 65%)',
            `url(${import.meta.env.BASE_URL}dungeon-floor.jpg)`,
          ].join(', '),
        }}
      >
        <BackToMenu />
        <TitleScreen
          meta={meta}
          challengeProgress={challengeProgress}
          onStart={handleTitleStart}
          onStartChallenge={startChallenge}
          onSelectBuild={handleSelectBuild}
          onOpenLore={() => setShowLore(true)}
        />
        {showLore && (
          <OriginLoreModal dossier={ROGUELIKE_SNAKE_LORE} onClose={() => setShowLore(false)} />
        )}
      </div>
    );
  }

  const state = stateRef.current;
  const isLowHealth =
    hud.phase === 'playing' &&
    hud.hp > 0 &&
    (hud.hp / hud.maxHp <= 0.25 || (hud.hp === 1 && hud.maxHp <= 4));

  const challengeBanner = state?.eclipse
    ? (state.boss ? '蝕月之眼 · 脈衝破盾後衝刺，最後一滴血改為四向攻擊'
      : `月蝕秘境 · ${paths[state.eclipse.path].name}流 · ${hud.floor} / 3 層 · 月印 ${state.eclipse.seals} / 2`)
    : activeChallenge
    ? `挑戰・${activeChallenge.name}｜目標：${activeChallenge.goalLabel}`
    : hud.ironsnake
      ? 'Ironsnake 硬派・HP=1・遺物四選一'
      : hud.daily
        ? `每日挑戰・種子 ${seedLabel || todaySeedKey()}`
        : null;

  const dailyRecord = hud.daily && hud.phase === 'dead'
    ? meta.dailyRecords.find((r) => r.date === seedLabel)
    : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex flex-col items-center p-3 pt-14 sm:pt-4">
      <BackToMenu onBackToTitle={leave} />
      {confirm && (
        <dialog ref={confirmRef} aria-label="確認結束探索" onCancel={() => setConfirm(null)}
          className="m-auto rounded-2xl border border-cyan-800 bg-slate-950 p-5 text-slate-100 backdrop:bg-black/80">
          <p className="font-bold">{confirm === 'restart' ? '重開這次探索？' : '離開這次探索？'}</p>
          <p className="my-3 text-sm">第 {hud.floor} 層 · {hud.score} 分。本局進度將不會保留。</p>
          <div className="flex gap-2">
            <button className="min-h-11 flex-1 rounded-lg bg-slate-700" onClick={() => setConfirm(null)}>取消</button>
            <button className="min-h-11 flex-1 rounded-lg bg-cyan-800"
              onClick={confirm === 'restart' ? retryRun : returnToTitle}>
              {confirm === 'restart' ? '確定重開' : '確定離開'}
            </button>
          </div>
        </dialog>
      )}

      {/* Low-Health Tension (Sakurai gameplay-core-002 Stress & Release) */}
      {isLowHealth && (
        <div
          className="pointer-events-none fixed inset-0 z-30 snake-low-health-vignette"
          aria-hidden="true"
          data-low-health="true"
        />
      )}

      {/* Dual-wing Cockpit Layout: Left Wing (lg) + Center Bay + Right Wing (lg) */}
      <div className="w-full max-w-7xl flex justify-center items-start gap-4">
        {/* Left Wing (Tactical Bio-Telemetry & Danger Radar) */}
        <div className="hidden lg:block shrink-0">
          <CockpitLeftWing
            length={hud.length}
            growth={hud.growth}
            speedMs={hud.speedMs}
            stepsPerSecond={hud.stepsPerSecond}
            evolutionTier={hud.evolutionTier}
            evolutionColor={hud.evolutionColor}
            riskLevel={hud.riskLevel}
            reachableTiles={hud.reachableTiles}
            clearance={hud.clearance}
            dashReady={!paused && hud.dashReady}
            pulseReady={!ready && !paused && hud.pulseReady}
            energy={hud.energy}
            maxEnergy={hud.maxEnergy}
            onDash={withState(boost)}
            onPulse={pulse}
          />
        </div>

        {/* Center Cockpit Column */}
        <div className="w-full max-w-xl flex flex-col items-center">
          <header className="w-full flex items-center justify-between gap-2 mb-2">
            <h1 className="text-lg font-bold tracking-tight">
              蛇窟迴廊
              <span className="hidden sm:inline ml-2 text-xs font-normal text-slate-400">Roguelike Snake</span>
            </h1>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setPaused((value) => !value)}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2 py-1 hover:bg-slate-700"
              >
                {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                {paused ? '繼續' : '暫停'}
              </button>
              <button
                type="button"
                onClick={() => ready ? retryRun() : setConfirm('restart')}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2 py-1 hover:bg-slate-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                重開
              </button>
              <button type="button" onClick={() => setShowLore(true)}
                className="lg:hidden min-h-11 rounded-lg border border-slate-600 bg-slate-800 px-2">圖鑑</button>
            </div>
          </header>

          {challengeBanner && (
            <p
              className={`mb-2 w-full rounded-xl border px-3 py-2 text-center text-xs ${
                hud.ironsnake && !activeChallenge
                  ? 'border-rose-700/50 bg-rose-950/50 text-rose-100'
                  : hud.daily && !activeChallenge
                    ? 'border-emerald-700/50 bg-emerald-950/50 text-emerald-100'
                    : 'border-sky-700/50 bg-sky-950/50 text-sky-100'
              }`}
            >
              {challengeBanner}
            </p>
          )}

          {/* Mobile Top Tactical Ticker */}
          <div className="w-full mb-2 lg:hidden">
            <TacticalTicker
              score={hud.score}
              energy={hud.energy}
              riskLevel={hud.riskLevel}
              objective={hud.bossMaxHp > 0 ? `首領 ${hud.bossHp}/${hud.bossMaxHp}` :
                hud.exitOpen ? '出口開啟' : `果實 ${Math.min(hud.eaten, hud.quota)}/${hud.quota}`}
              onOpenDossier={() => setMobileDossierOpen(true)}
            />
          </div>

          <Hud hud={hud} seedLabel={seedLabel} onOpenLore={() => setShowLore(true)} />

          <div
            data-seed={seedLabel}
            className={`relative mt-3 w-full ${floorPulse ? 'snake-floor-pulse' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => { swipeRef.current = null; lastTapRef.current = null; }}
          >
            <Arena ref={arenaRef} />
            {ready && !paused && hud.phase === 'playing' && (
              <div className="pointer-events-none absolute inset-x-0 bottom-[12%] flex justify-center">
                <p className="rounded-xl border border-teal-400/60 bg-slate-950/95 px-4 py-2 text-sm font-bold text-teal-100">
                  滑動或按 ↑ → ↓ 出發
                </p>
              </div>
            )}
            {flash && (
              <ScoreFlash
                text={flash.text}
                tone={flash.tone}
                flashKey={flash.key}
                onDone={() => setFlash(null)}
              />
            )}
            {paused && hud.phase === 'playing' && (
              <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-slate-950/80">
                <div className="text-center">
                  <p className="text-xl font-bold">暫停中（P 繼續）</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => setPaused(false)}
                      className="rounded-xl border border-cyan-400/60 bg-slate-900 px-6 py-3 text-base font-bold text-cyan-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
                    >
                      繼續遊戲
                    </button>
                    <button
                      type="button"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => {
                        leave();
                      }}
                      className="rounded-xl border border-slate-700 bg-slate-800/80 px-6 py-3 text-base font-bold text-slate-300 hover:bg-slate-700 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-400"
                    >
                      回到主選單
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* eSports Keyboard & Telemetry HUD */}
          <KeyboardHud
            currentDir={hud.currentDir}
            energy={hud.energy}
            maxEnergy={hud.maxEnergy}
            dashReady={!paused && hud.dashReady}
            pulseReady={!ready && !paused && hud.pulseReady}
            onDash={withState(boost)}
            onPulse={pulse}
          />

          {/* Mobile touch controls */}
          <div className={touchControlsWrapClass}>
            <div className="flex w-full justify-center">
              <TouchButton label="↑" ariaLabel="向上" onClick={withState((s) => steer(s, 'up'))} />
            </div>
            <div className="flex w-full justify-center gap-2">
              <TouchButton label="←" ariaLabel="向左" onClick={withState((s) => steer(s, 'left'))} />
              <TouchButton label="衝刺" ariaLabel="衝刺" disabled={paused || !hud.dashReady} accent onClick={withState(boost)} />
              <TouchButton label="脈衝" ariaLabel="猛毒脈衝" disabled={ready || paused || !hud.pulseReady} onClick={pulse} />
              <TouchButton label="→" ariaLabel="向右" onClick={withState((s) => steer(s, 'right'))} />
            </div>
            <div className="flex w-full justify-center">
              <TouchButton label="↓" ariaLabel="向下" onClick={withState((s) => steer(s, 'down'))} />
            </div>
          </div>

          <p className="mt-3 text-center text-xs text-slate-500">
            方向鍵／WASD 轉向 · Space 衝刺 · E 猛毒脈衝 · P 暫停 ·{' '}
            <span className="md:hidden">畫面滑動轉向、快速連點兩下衝刺</span>
            <span className="hidden md:inline">
              {activeChallenge
                ? `目標：${activeChallenge.goalLabel}`
                : hud.ironsnake
                  ? '硬派：一擊即死'
                  : hud.daily
                    ? '今日挑戰・同種子可比'
                    : `目標：抵達第 ${MAX_FLOOR} 層並擊敗首領`}
            </span>
          </p>
        </div>

        {/* Right Wing (Relic Matrix & Boss Dossier) */}
        <div className="hidden lg:block shrink-0">
          <CockpitRightWing
            floor={hud.floor}
            relics={hud.relics}
            bossHp={hud.bossHp}
            bossMaxHp={hud.bossMaxHp}
            exitOpen={hud.exitOpen}
            archetypeName={hud.archetypeName}
            archetypeBadge={hud.archetypeBadge}
            energy={hud.energy}
            hp={hud.hp}
            isBossActive={hud.bossMaxHp > 0}
            floorMutator={hud.floorMutator}
          />
        </div>
      </div>

      {/* Mobile Dossier & Telemetry Modal */}
      {mobileDossierOpen && (
        <dialog
          ref={dossierRef}
          onCancel={() => setMobileDossierOpen(false)}
          className="m-auto w-[min(28rem,92vw)] rounded-2xl bg-slate-900 text-slate-100 backdrop:bg-black/80"
          aria-label="戰術生體情報儀"
        >
          <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 pb-2 mb-3 bg-slate-900">
              <h3 className="font-bold text-slate-100 text-sm">戰術生體情報儀</h3>
              <button
                type="button"
                onClick={() => setMobileDossierOpen(false)}
                aria-label="關閉情報"
                className="min-w-11 min-h-11 flex items-center justify-center rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <p className="text-xs text-slate-300 break-all">{hud.layoutName} · 種子 {seedLabel} · 長度 {hud.length}</p>
              <CockpitLeftWing
                length={hud.length}
                growth={hud.growth}
                speedMs={hud.speedMs}
                stepsPerSecond={hud.stepsPerSecond}
                evolutionTier={hud.evolutionTier}
                evolutionColor={hud.evolutionColor}
                riskLevel={hud.riskLevel}
                reachableTiles={hud.reachableTiles}
                clearance={hud.clearance}
                dashReady={!paused && hud.dashReady}
                pulseReady={!ready && !paused && hud.pulseReady}
                energy={hud.energy}
                maxEnergy={hud.maxEnergy}
                onDash={() => {
                  if (!state || paused) return;
                  setMobileDossierOpen(false);
                  setReady(false);
                  dash(state);
                }}
                onPulse={() => {
                  if (!state || paused || ready) return;
                  setMobileDossierOpen(false);
                  venomPulse(state);
                }}
              />
              <CockpitRightWing
                floor={hud.floor}
                relics={hud.relics}
                bossHp={hud.bossHp}
                bossMaxHp={hud.bossMaxHp}
                exitOpen={hud.exitOpen}
                archetypeName={hud.archetypeName}
                archetypeBadge={hud.archetypeBadge}
                energy={hud.energy}
                hp={hud.hp}
                isBossActive={hud.bossMaxHp > 0}
                floorMutator={hud.floorMutator}
              />
            </div>
          </div>
        </dialog>
      )}

      {hud.phase === 'relic' && state?.eclipse?.altar && <Altar state={state} choose={accept => {
        altarChoice(state,accept);
        setHud(snapshot(state));
      }}/>}
      {hud.phase === 'relic' && state && !state.eclipse?.altar && (
        <RelicPicker
          floor={state.floor}
          choices={state.relicChoices}
          ownedRelics={state.relics}
          coins={state.coins}
          hp={state.hp}
          maxHp={state.maxHp}
          picksLeft={state.pendingPicks}
          rerollCost={rerollCostFor(state)}
          floorEvent={state.floorEvent}
          floorEventResolved={state.floorEventResolved}
          ironsnake={state.ironsnake}
          onChoose={handleChoose}
          onReroll={withState(rerollRelics)}
          onHeal={withState(buyHeal)}
          onEnergyUpgrade={withState(buyEnergyUpgrade)}
          onPact={(pact) => {
            const current = stateRef.current;
            if (!current) return;
            if (applyFloorPact(current, pact)) {
              const ev = current.events.pop();
              if (ev?.text) setFlash({ text: ev.text, tone: 'good', key: Date.now() });
              playGoal();
              setHud(snapshot(current));
            }
          }}
          onSkipPact={() => {
            const current = stateRef.current;
            if (!current) return;
            skipFloorPact(current);
            setHud(snapshot(current));
          }}
        />
      )}

      {replay && <LastSteps frames={frames.current} close={() => setReplay(false)} />}
      {hud.phase === 'dead' && (
        <ResultOverlay
          title={
            activeChallenge
              ? challengeCleared
                ? '挑戰通關！'
                : '挑戰未達成'
              : hud.ironsnake
                ? '鐵蛇折斷'
                : hud.daily
                  ? '今日挑戰結束'
                  : '蛇窟吞噬了你'
          }
          variant={activeChallenge && challengeCleared ? 'win' : 'lose'}
          badge={
            activeChallenge
              ? challengeCleared
                ? activeChallenge.name
                : `目標：${activeChallenge.goalLabel}`
              : `第 ${hud.floor} 層${hud.ironsnake ? ' · 鐵蛇' : ''}${hud.daily ? ' · 每日' : ''}`
          }
          subtitle={
            state?.eclipse ? state.deathTip :
            activeChallenge
              ? challengeCleared
                ? `已記入通關・最佳分數可重刷`
                : `再試一次・${activeChallenge.goalLabel}`
              : hud.daily
                ? `${seedLabel} 最佳 ${dailyRecord?.score ?? hud.score} 分・連勝 ${computeDailyStreak(meta.dailyRecords, seedLabel)} 天`
                : `最佳紀錄：${meta.score} 分 · 第 ${meta.floor} 層`
          }
          stats={[
            { label: '分數', value: hud.score },
            { label: '抵達樓層', value: hud.floor },
            { label: '擊殺', value: hud.kills },
            { label: '遺物', value: hud.relics.length },
            ...(hud.coilCrushes > 0 ? [{ label: '蛇陣絞殺', value: hud.coilCrushes }] : []),
            ...(hud.grazes > 0 ? [{ label: '擦彈', value: hud.grazes }] : []),
            ...(hud.elitesSlain > 0 ? [{ label: '菁英', value: hud.elitesSlain }] : []),
          ]}
          primaryLabel={activeChallenge ? '再挑戰一次' : '原地圖再試'}
          onPrimary={retryRun}
          secondaryLabel="回到主選單"
          onSecondary={returnToTitle}
          extraAction={<>
            <button className="result-overlay__btn result-overlay__tertiary min-h-[44px]" onClick={() => setReplay(true)}>最後足跡 · 死亡回放</button>
            {hud.daily && (
            <button
              type="button"
              className="result-overlay__btn result-overlay__tertiary min-h-[48px] w-full rounded-xl font-bold"
              onClick={() => void copyDailyShare(false)}
            >
              {shareCopied ? '已複製' : '複製分享結果'}
            </button>
          )}</>}
        />
      )}

      {hud.phase === 'won' && state && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="逃出蛇窟"
        >
          <div
            className={`w-full max-w-sm rounded-2xl border bg-slate-900/95 p-6 text-center shadow-2xl ${
              hud.ironsnake ? 'border-rose-500/40 snake-clear-glow' : 'border-amber-500/40 snake-clear-glow'
            }`}
          >
            <Trophy
              className={`mx-auto mb-2 h-10 w-10 ${hud.ironsnake ? 'text-rose-300' : 'text-amber-300'}`}
            />
            <h2
              className={`mb-1 text-2xl font-bold ${hud.ironsnake ? 'text-rose-200' : 'text-amber-200'}`}
            >
              {state.eclipse ? (state.eclipse.seals===2 ? '蝕月之眼已消滅！' : '月蝕秘境通關！') : activeChallenge && challengeCleared
                ? '挑戰通關！'
                : hud.ironsnake
                  ? '鐵蛇脫殼！'
                  : '逃出蛇窟！'}
            </h2>
            <p className="mb-4 text-sm text-slate-300">
              {state.eclipse ? (saveFailed ? '未能保存通關紀錄' : '獲得 ' + state.eclipse.seals + ' 枚月印 · 秘境最佳 ' + Math.max(state.score,loadEclipseBest())) : activeChallenge
                ? challengeCleared
                  ? `「${activeChallenge.name}」達成・${activeChallenge.goalLabel}`
                  : `逃出了，但挑戰目標未達成：${activeChallenge.goalLabel}`
                : hud.ironsnake
                  ? `以一命撐過第 ${MAX_FLOOR} 層，帶著 ${hud.relics.length} 件遺物脫殼而出。`
                  : `你帶著 ${hud.relics.length} 件遺物走出第 ${MAX_FLOOR} 層。`}
            </p>
            <dl className="mb-5 grid gap-2 text-sm">
              {[
                ['分數', hud.score],
                ['剩餘 HP', hud.hp],
                ['擊殺', hud.kills],
                ...(hud.coilCrushes > 0 ? [['蛇陣絞殺', hud.coilCrushes]] : []),
                ...(hud.grazes > 0 ? [['擦彈', hud.grazes]] : []),
                ...(hud.elitesSlain > 0 ? [['擊殺菁英', hud.elitesSlain]] : []),
                ...(hud.ironsnake ? [['鐵蛇通關', meta.ironsnakeClears]] : []),
              ].map(([label, value]) => (
                <div
                  key={String(label)}
                  className="flex justify-between rounded-lg border border-white/5 bg-slate-800/80 px-3 py-2"
                >
                  <dt className="text-slate-400">{label}</dt>
                  <dd className="font-mono font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col gap-2">
              {!state.eclipse && !activeChallenge && !hud.daily && (
                <button
                  type="button"
                  onClick={withState(continueEndless)}
                  className="w-full rounded-xl bg-amber-600 px-6 py-3 font-semibold hover:bg-amber-500"
                >
                  繼續深入（無盡模式）
                </button>
              )}
              {hud.daily && (
                <button
                  type="button"
                  onClick={() => void copyDailyShare(true)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600/60 bg-emerald-950/50 px-6 py-3 font-semibold text-emerald-100 hover:bg-emerald-900/60"
                >
                  <Copy className="h-4 w-4" />
                  {shareCopied ? '已複製分享文案' : '複製分享結果'}
                </button>
              )}
              <button
                type="button"
                onClick={retryRun}
                className="w-full rounded-xl bg-slate-800 px-6 py-3 font-semibold hover:bg-slate-700"
              >
                {activeChallenge ? '再挑戰一次' : '重新開始'}
              </button>
              <button
                type="button"
                onClick={returnToTitle}
                className="w-full rounded-xl border border-slate-600 bg-slate-900 px-6 py-3 font-semibold hover:bg-slate-800"
              >
                回到主選單
              </button>
            </div>
          </div>
        </div>
      )}

      {showLore && (
        <OriginLoreModal dossier={ROGUELIKE_SNAKE_LORE} onClose={() => setShowLore(false)} />
      )}
    </div>
  );
}
