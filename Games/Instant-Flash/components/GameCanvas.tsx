import React, { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  PlayerStance,
  EnemyState,
  CounterResult,
  GameStats,
  ProjectileType,
  PlayMode,
  ReactionRecord,
  emptyStats,
} from '../types';
import {
  DURATION_SHURIKEN,
  DURATION_KUNAI,
  DURATION_BOMB,
  DURATION_SICKLE,
  HIT_STOP_DURATION,
  DAMAGE_PLAYER_HIT,
  DAMAGE_PLAYER_BLOCK,
  DAMAGE_GUARD,
  DAMAGE_EARLY,
  DAMAGE_FEINT,
  DAMAGE_WRONG_SIDE,
  DAMAGE_ENEMY_PERFECT,
  DAMAGE_ENEMY_GOOD,
  HEAL_PERFECT,
  SCORE_PERFECT,
  SCORE_GOOD,
  SCORE_GUARD,
  SCORE_FEINT_PATIENCE,
  MAX_HP,
  FEINT_VANISH_AT,
  VERSUS_POINTS_TO_WIN,
  INTENSITY_LABELS,
  SIDE_LABELS,
  getTimingWindows,
  getAttackDelayRange,
  getEffectiveProjectileDurationMs,
  type PracticeIntensity,
  type PracticeScenario,
} from '../constants';
import {
  createPatternState,
  nextAttackEvent,
  nextEndlessEvent,
  noteEventResolved,
  type AttackEvent,
  type ParryInput,
  type ParrySide,
  type PatternState,
} from '../patterns';
import { opponentSprite, type OpponentDef } from '../opponents';
import { resolveCounter, resolveVersusRelease } from '../resolveCounter';
import { computeReactionRank } from '../ranks';
import { createRng } from '../rng';
import { loadBest, loadLadder } from '../storage';
import { computeDanRankStatus } from '../danRank';
import { ZenFlowWaveform } from './ZenFlowWaveform';
import { ReactionSpectrumRadar } from './ReactionSpectrumRadar';
import { DanRankBadge } from './DanRankBadge';
import { OpponentDossierCard } from './OpponentDossierCard';
import { BushidoScrolls } from './BushidoScrolls';
import { KeyboardHud } from './KeyboardHud';
import { TacticalTicker } from './TacticalTicker';
import { SumieVfxCanvas, type SumieVfxHandle } from './SumieVfxCanvas';
import { X } from 'lucide-react';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import {
  playCapture,
  playCombo,
  playError,
  playGoal,
  playImpact,
  playMove,
  playScore,
  playTone,
} from '@clubhouse/shared/synthAudio';

const PROJECTILE_DURATION: Record<
  'SHURIKEN' | 'KUNAI' | 'BOMB' | 'SICKLE',
  number
> = {
  SHURIKEN: DURATION_SHURIKEN,
  KUNAI: DURATION_KUNAI,
  BOMB: DURATION_BOMB,
  SICKLE: DURATION_SICKLE,
};

const COUNTER_FEEDBACK_LABEL: Record<CounterResult, string> = {
  [CounterResult.NONE]: '',
  [CounterResult.PERFECT]: '完美',
  [CounterResult.GOOD]: '不錯',
  [CounterResult.GUARD]: '格擋',
  [CounterResult.EARLY]: '太早',
  [CounterResult.LATE]: '太晚',
  [CounterResult.MISS]: '失誤',
  [CounterResult.FEINT]: '佯攻！',
  [CounterResult.WRONG_SIDE]: '錯邊',
};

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

interface GameCanvasProps {
  onGameOver: (stats: GameStats) => void;
  gameActive: boolean;
  playMode: PlayMode;
  baseTier?: PracticeIntensity;
  scenario?: PracticeScenario;
  opponent?: OpponentDef | null;
  /** Seeded RNG for daily / deterministic duels. */
  seed?: number | null;
  onRestart?: () => void;
  onBackToMenu?: () => void;
  paused?: boolean;
  onOpenLore?: () => void;
}

function finalizeRank(stats: GameStats): void {
  const scored = stats.history.filter(
    (h) => h.result === CounterResult.PERFECT || h.result === CounterResult.GOOD,
  );
  const attempts = stats.history.length;
  if (scored.length === 0) {
    stats.avgReactionMs = null;
    stats.bestReactionMs = null;
    stats.rank = computeReactionRank({
      avgAbsTimingMs: 999,
      accuracy: 0,
      sampleSize: 0,
    });
    return;
  }
  const sum = scored.reduce((acc, h) => acc + Math.abs(h.timing), 0);
  stats.avgReactionMs = Math.round(sum / scored.length);
  stats.bestReactionMs = Math.round(
    Math.min(...scored.map((h) => Math.abs(h.timing))),
  );
  const accuracy = scored.length / Math.max(1, attempts);
  stats.rank = computeReactionRank({
    avgAbsTimingMs: stats.avgReactionMs,
    accuracy,
    sampleSize: scored.length,
  });
}

const GameCanvas: React.FC<GameCanvasProps> = ({
  onGameOver,
  gameActive,
  playMode,
  baseTier = 0,
  scenario = 'mixed',
  opponent = null,
  seed = null,
  onRestart,
  onBackToMenu,
  paused = false,
  onOpenLore,
}) => {
  const lastFrameTime = useRef<number>(0);
  const nextAttackTime = useRef<number>(0);
  const warningStartTime = useRef<number>(0);
  const impactTime = useRef<number>(0);
  const enemyState = useRef<EnemyState>(EnemyState.IDLE);
  const playerStance = useRef<PlayerStance>(PlayerStance.IDLE);
  const sheathedSide = useRef<ParryInput | null>(null);
  const activePointer = useRef<{ pointerId: number; side: ParrySide } | null>(null);
  const versusPointers = useRef<{ left: number | null; right: number | null }>({
    left: null,
    right: null,
  });
  const hitStopTimer = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastHeartbeat = useRef<number>(0);
  const hp = useRef<number>(MAX_HP);
  const enemyHp = useRef<number>(opponent?.enemyHp ?? MAX_HP);
  const patternState = useRef<PatternState>(createPatternState());
  const currentEvent = useRef<AttackEvent | null>(null);
  const feintResolved = useRef(false);
  const rngRef = useRef<() => number>(Math.random);
  const versusSheathed = useRef<{ p1: boolean; p2: boolean }>({ p1: false, p2: false });
  const versusFouled = useRef<{ p1: boolean; p2: boolean }>({ p1: false, p2: false });
  const currentProjectileType = useRef<ProjectileType>(ProjectileType.SHURIKEN);
  const currentProjectileDuration = useRef<number>(DURATION_SHURIKEN);
  const projectileProgress = useRef<number>(0);

  const baseTierRef = useRef<PracticeIntensity>(baseTier);
  baseTierRef.current = baseTier;
  const pausedRef = useRef(paused);

  const scenarioRef = useRef<PracticeScenario>(scenario);
  scenarioRef.current =
    playMode === 'practice'
      ? scenario
      : opponent
        ? opponent.scenario
        : 'mixed';
  const playModeRef = useRef(playMode);
  playModeRef.current = playMode;
  const opponentRef = useRef(opponent);
  opponentRef.current = opponent;

  const isPractice = playMode === 'practice';
  const isDuel = playMode === 'duel' || playMode === 'daily';
  const isVersus = playMode === 'versus';
  const effectiveBaseTier: PracticeIntensity = isDuel
    ? ((opponent?.baseTier ?? 0) as PracticeIntensity)
    : baseTier;

  const [feedback, setFeedback] = useState<{ text: string; type: CounterResult } | null>(
    null,
  );
  const [screenShake, setScreenShake] = useState(false);
  const [bgInvert, setBgInvert] = useState(false);
  const [slashBurst, setSlashBurst] = useState(false);
  const [perfectShockwave, setPerfectShockwave] = useState(false);
  const [iaiFlash, setIaiFlash] = useState<{
    key: number;
    side: ParrySide;
    isFeint: boolean;
  } | null>(null);
  const vfxRef = useRef<SumieVfxHandle | null>(null);
  const lastSlashSide = useRef<ParryInput>('left');
  const iaiFlashTimerRef = useRef<number | null>(null);
  const [latestRecord, setLatestRecord] = useState<ReactionRecord | null>(null);
  const [mobileDrawer, setMobileDrawer] = useState<'left' | 'right' | null>(null);
  const [away, setAway] = useState(false);
  const suspended = paused || away || mobileDrawer !== null;
  const pauseStart = useRef<number | null>(null);

  useLayoutEffect(() => {
    pausedRef.current = suspended;
    if (suspended) {
      pauseStart.current = performance.now();
      activePointer.current = null;
      versusPointers.current = { left: null, right: null };
      versusSheathed.current = { p1: false, p2: false };
      if (playerStance.current === PlayerStance.SHEATHED) playerStance.current = PlayerStance.IDLE;
      sheathedSide.current = null;
    } else if (pauseStart.current !== null) {
      // Background tabs may receive no animation frames for the entire pause.
      const now = performance.now();
      const elapsed = now - pauseStart.current;
      nextAttackTime.current += elapsed;
      warningStartTime.current += elapsed;
      impactTime.current += elapsed;
      lastFrameTime.current = now;
      pauseStart.current = null;
    }
  }, [suspended]);

  useEffect(() => {
    const pause = () => setAway(true);
    const check = () => { if (document.hidden) pause(); };
    check();
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  const [ladder] = useState(() => loadLadder());
  const [best] = useState(() => loadBest());
  const [, setRenderTrigger] = useState(0);

  const stats = useRef<GameStats>(emptyStats());

  const triggerIaiFlash = useCallback((side: ParrySide, isFeint: boolean) => {
    vfxRef.current?.triggerFlashCue({ side, isFeint });
    setIaiFlash((prev) => ({ key: (prev?.key ?? 0) + 1, side, isFeint }));
    if (iaiFlashTimerRef.current !== null) {
      window.clearTimeout(iaiFlashTimerRef.current);
    }
    iaiFlashTimerRef.current = window.setTimeout(() => {
      setIaiFlash(null);
      iaiFlashTimerRef.current = null;
    }, 380);
  }, []);

  useEffect(() => {
    return () => {
      if (iaiFlashTimerRef.current !== null) {
        window.clearTimeout(iaiFlashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    rngRef.current =
      seed != null && Number.isFinite(seed) ? createRng(seed >>> 0) : Math.random;
    patternState.current = createPatternState();
    hp.current = MAX_HP;
    enemyHp.current = opponent?.enemyHp ?? MAX_HP;
    stats.current = emptyStats();
    versusSheathed.current = { p1: false, p2: false };
    versusFouled.current = { p1: false, p2: false };
    setLatestRecord(null);
    setPerfectShockwave(false);
    setIaiFlash(null);
    setMobileDrawer(null);
  }, [seed, opponent, playMode, gameActive]);

  const showFeedback = useCallback((result: CounterResult, extra?: string) => {
    const text = extra ?? COUNTER_FEEDBACK_LABEL[result];
    setFeedback({ text, type: result });
    setTimeout(() => setFeedback(null), 800);
  }, []);

  const endRun = useCallback(
    (partial?: Partial<GameStats>) => {
      if (partial) Object.assign(stats.current, partial);
      finalizeRank(stats.current);
      if (isDuel) {
        stats.current.enemyHpLeft = enemyHp.current;
        if (stats.current.duelWon == null) {
          stats.current.duelWon = enemyHp.current <= 0 && hp.current > 0;
        }
      }
      onGameOver({ ...stats.current });
    },
    [onGameOver, isDuel],
  );

  const takePlayerDamage = useCallback(
    (amount: number) => {
      hp.current = Math.max(0, hp.current - amount);
      if (hp.current <= 0 && isPractice) hp.current = MAX_HP;
    },
    [isPractice],
  );

  const damageEnemy = useCallback(
    (amount: number) => {
      if (!isDuel) return;
      enemyHp.current = Math.max(0, enemyHp.current - amount);
    },
    [isDuel],
  );

  const triggerHitAnimation = useCallback(() => {
    playerStance.current = PlayerStance.HIT;
    setTimeout(() => {
      if (hp.current > 0 && playerStance.current === PlayerStance.HIT) {
        playerStance.current = PlayerStance.IDLE;
      }
    }, 500);
  }, []);

  const scheduleNextAttack = useCallback(() => {
    const now = performance.now();
    const mode = playModeRef.current;
    const opp = opponentRef.current;
    const tier = effectiveBaseTier;
    let event: AttackEvent;

    if ((mode === 'duel' || mode === 'daily') && opp) {
      event = nextAttackEvent(opp, patternState.current, rngRef.current);
    } else {
      const delayRange = getAttackDelayRange(stats.current.score, tier);
      const endless = nextEndlessEvent(
        scenarioRef.current,
        patternState.current,
        rngRef.current,
        mode === 'challenge' ? 0.12 : 0.08,
      );
      // Blend score-based delay with pattern delay for challenge/practice.
      const scoreDelay =
        Math.random() * (delayRange.max - delayRange.min) + delayRange.min;
      endless.preDelayMs = Math.min(endless.preDelayMs, scoreDelay);
      event = endless;
    }

    currentEvent.current = event;
    feintResolved.current = false;
    nextAttackTime.current = now + event.preDelayMs;
    enemyState.current = EnemyState.IDLE;
    projectileProgress.current = 0;

    currentProjectileType.current = ProjectileType[event.projectile];
    currentProjectileDuration.current = getEffectiveProjectileDurationMs(
      PROJECTILE_DURATION[event.projectile],
      event.durationScale,
      stats.current.score,
      tier,
      event.projectile,
    );
    versusFouled.current = { p1: false, p2: false };
  }, [effectiveBaseTier]);

  const recordHistory = useCallback(
    (timing: number, result: CounterResult, side?: ParryInput) => {
      const rec: ReactionRecord = {
        id: Date.now() + stats.current.history.length,
        timing,
        result,
        side: side === 'left' || side === 'right' ? side : undefined,
      };
      stats.current.history.push(rec);
      setLatestRecord(rec);
    },
    [],
  );

  const applyCounterResult = useCallback(
    (result: CounterResult, timingDiff: number, side: ParryInput | null) => {
      const abs = Math.abs(timingDiff);

      if (result === CounterResult.PERFECT) {
        playGoal();
        playCombo(stats.current.combo + 1);
        playTone(920, 'triangle', 0.08, 0, 0.35);
        if (containerRef.current) {
          shake(containerRef.current, 1.8);
          particles('confetti', { el: containerRef.current, count: 45, strength: 1.5 });
        }
        vfxRef.current?.triggerSlash({ side: side ?? lastSlashSide.current, tier: 'perfect' });
        haptic('combo', Math.min(1.2, 0.55 + stats.current.combo * 0.06));
        stats.current.score += SCORE_PERFECT + stats.current.combo * 100;
        stats.current.combo++;
        stats.current.perfects++;
        hp.current = Math.min(MAX_HP, hp.current + HEAL_PERFECT);
        damageEnemy(DAMAGE_ENEMY_PERFECT);
        setBgInvert(true);
        setTimeout(() => setBgInvert(false), 180);
        setSlashBurst(true);
        setTimeout(() => setSlashBurst(false), 240);
        setPerfectShockwave(true);
        setTimeout(() => setPerfectShockwave(false), 480);
        hitStopTimer.current = HIT_STOP_DURATION;
      } else if (result === CounterResult.GOOD) {
        playScore();
        playImpact(0.45);
        if (containerRef.current) {
          shake(containerRef.current, 0.9);
          particles('sparkle', { el: containerRef.current, count: 20 });
        }
        vfxRef.current?.triggerSlash({ side: side ?? lastSlashSide.current, tier: 'good' });
        haptic('success', 0.55);
        stats.current.score += SCORE_GOOD + stats.current.combo * 10;
        stats.current.combo++;
        stats.current.goods++;
        takePlayerDamage(DAMAGE_PLAYER_BLOCK);
        damageEnemy(DAMAGE_ENEMY_GOOD);
        setSlashBurst(true);
        setTimeout(() => setSlashBurst(false), 180);
        hitStopTimer.current = HIT_STOP_DURATION / 2;
      } else if (result === CounterResult.GUARD) {
        playImpact(0.3);
        haptic('tap', 0.5);
        vfxRef.current?.triggerSlash({ side: 'guard', tier: 'guard' });
        stats.current.score += SCORE_GUARD;
        stats.current.combo = 0;
        stats.current.guards = (stats.current.guards ?? 0) + 1;
        takePlayerDamage(DAMAGE_GUARD);
      } else if (result === CounterResult.EARLY) {
        playError();
        playTone(180, 'sawtooth', 0.15, 0, 0.35);
        if (containerRef.current) shake(containerRef.current, 1.1);
        vfxRef.current?.triggerHitSplatter();
        haptic('error', 0.7);
        stats.current.combo = 0;
        stats.current.earlies++;
        stats.current.misses++;
        takePlayerDamage(DAMAGE_EARLY);
        setScreenShake(true);
        setTimeout(() => setScreenShake(false), 300);
        triggerHitAnimation();
      } else if (result === CounterResult.FEINT) {
        playError();
        playImpact(0.7);
        vfxRef.current?.triggerHitSplatter();
        haptic('impact', 0.85);
        stats.current.combo = 0;
        stats.current.feints++;
        stats.current.misses++;
        takePlayerDamage(DAMAGE_FEINT);
        setScreenShake(true);
        setTimeout(() => setScreenShake(false), 300);
        triggerHitAnimation();
      } else if (result === CounterResult.WRONG_SIDE) {
        playError();
        vfxRef.current?.triggerHitSplatter();
        haptic('error', 0.75);
        stats.current.combo = 0;
        stats.current.wrongSides++;
        stats.current.misses++;
        takePlayerDamage(DAMAGE_WRONG_SIDE);
        setScreenShake(true);
        setTimeout(() => setScreenShake(false), 300);
        triggerHitAnimation();
      } else {
        // LATE / MISS
        playError();
        vfxRef.current?.triggerHitSplatter();
        haptic('impact');
        stats.current.combo = 0;
        stats.current.misses++;
        takePlayerDamage(DAMAGE_PLAYER_HIT);
        setScreenShake(true);
        setTimeout(() => setScreenShake(false), 300);
        triggerHitAnimation();
      }

      stats.current.maxCombo = Math.max(stats.current.maxCombo, stats.current.combo);
      recordHistory(timingDiff, result, side ?? undefined);
      showFeedback(result);
      if (currentEvent.current) {
        noteEventResolved(patternState.current, currentEvent.current);
      }
      // Settle once, after both health changes and the final reaction are recorded.
      if (hp.current <= 0 || (isDuel && enemyHp.current <= 0)) {
        endRun();
      } else {
        scheduleNextAttack();
      }
      void abs;
    },
    [
      endRun,
      damageEnemy,
      takePlayerDamage,
      triggerHitAnimation,
      recordHistory,
      showFeedback,
      scheduleNextAttack,
      isDuel,
    ],
  );

  const handleParryRelease = useCallback(
    (side: ParryInput) => {
      if (!gameActive || hp.current <= 0) return;
      if (isVersus) return;
      if (
        playerStance.current === PlayerStance.HIT ||
        playerStance.current === PlayerStance.RECOVERING
      ) {
        return;
      }
      if (playerStance.current !== PlayerStance.SHEATHED) return;
      if (sheathedSide.current !== side) return;

      lastSlashSide.current = side;
      playerStance.current = PlayerStance.SLASHING;
      playCapture();
      setSlashBurst(true);
      setTimeout(() => setSlashBurst(false), 180);

      const now = performance.now();
      const evt = currentEvent.current;
      const attacking =
        enemyState.current === EnemyState.WARNING ||
        enemyState.current === EnemyState.ATTACKING;

      const { result, absTimingMs } = resolveCounter({
        timingDiffMs: attacking ? now - impactTime.current : -9999,
        playerSide: side,
        attackSide: evt?.side ?? 'left',
        isFeint: Boolean(evt && evt.kind === 'feint' && attacking),
        noAttack: !attacking,
        score: stats.current.score,
        combo: stats.current.combo,
        baseTier: effectiveBaseTier,
      });
      void absTimingMs;

      applyCounterResult(result, attacking ? now - impactTime.current : -9999, side);

      setTimeout(() => {
        if (hp.current > 0 && playerStance.current !== PlayerStance.HIT) {
          playerStance.current = PlayerStance.IDLE;
          sheathedSide.current = null;
        }
      }, 300);
    },
    [gameActive, isVersus, applyCounterResult, effectiveBaseTier],
  );

  const handleParryDown = useCallback(
    (side: ParryInput) => {
      if (!gameActive || hp.current <= 0 || isVersus) return;
      if (
        playerStance.current === PlayerStance.HIT ||
        playerStance.current === PlayerStance.RECOVERING ||
        playerStance.current === PlayerStance.SLASHING
      ) {
        return;
      }
      playerStance.current = PlayerStance.SHEATHED;
      sheathedSide.current = side;
      playMove();
    },
    [gameActive, isVersus],
  );

  const cancelParry = useCallback(
    (side: ParrySide) => {
      if (isVersus) {
        if (side === 'left') versusSheathed.current.p1 = false;
        else versusSheathed.current.p2 = false;
        return;
      }
      if (playerStance.current === PlayerStance.SHEATHED && sheathedSide.current === side) {
        playerStance.current = PlayerStance.IDLE;
        sheathedSide.current = null;
      }
    },
    [isVersus],
  );

  // --- Versus (same-device quick-draw) ---
  const resolveVersusPoint = useCallback(
    (winner: 1 | 2 | 'foul-both' | 'miss') => {
      if (winner === 1) {
        stats.current.versusP1 += 1;
        playGoal();
        haptic('success');
        showFeedback(CounterResult.PERFECT, 'P1 得分');
      } else if (winner === 2) {
        stats.current.versusP2 += 1;
        playGoal();
        haptic('success');
        showFeedback(CounterResult.GOOD, 'P2 得分');
      } else if (winner === 'foul-both') {
        playError();
        haptic('error');
        showFeedback(CounterResult.EARLY, '雙雙犯規');
      } else {
        playError();
        haptic('tap', 0.5);
        showFeedback(CounterResult.MISS, '無人出刀');
      }

      if (stats.current.versusP1 >= VERSUS_POINTS_TO_WIN) {
        stats.current.versusWinner = 1;
        endRun();
        return;
      }
      if (stats.current.versusP2 >= VERSUS_POINTS_TO_WIN) {
        stats.current.versusWinner = 2;
        endRun();
        return;
      }
      scheduleNextAttack();
    },
    [endRun, scheduleNextAttack, showFeedback],
  );

  const handleVersusDown = useCallback(
    (player: 1 | 2) => {
      if (!gameActive || !isVersus) return;
      const alreadyFouled =
        player === 1 ? versusFouled.current.p1 : versusFouled.current.p2;
      if (alreadyFouled) return;
      if (player === 1) versusSheathed.current.p1 = true;
      else versusSheathed.current.p2 = true;
      playMove();
    },
    [gameActive, isVersus],
  );

  const handleVersusUp = useCallback(
    (player: 1 | 2) => {
      if (!gameActive || !isVersus) return;
      const sheathed =
        player === 1 ? versusSheathed.current.p1 : versusSheathed.current.p2;
      if (!sheathed) return;
      if (player === 1) versusSheathed.current.p1 = false;
      else versusSheathed.current.p2 = false;

      const now = performance.now();
      const attacking =
        enemyState.current === EnemyState.WARNING ||
        enemyState.current === EnemyState.ATTACKING;
      const windows = getTimingWindows(0, 0, 0);
      const evt = currentEvent.current;
      const resolution = resolveVersusRelease({
        attacking,
        isFeint: Boolean(evt && evt.kind === 'feint' && attacking),
        timingDiffMs: attacking ? now - impactTime.current : -9999,
        goodWindowMs: windows.good,
        alreadyFouled: player === 1 ? versusFouled.current.p1 : versusFouled.current.p2,
      });

      if (resolution.outcome === 'ignore') return;

      if (resolution.outcome === 'foul') {
        if (player === 1) versusFouled.current.p1 = true;
        else versusFouled.current.p2 = true;
        playError();
        if (versusFouled.current.p1 && versusFouled.current.p2) {
          resolveVersusPoint('foul-both');
        }
        return;
      }

      // First valid release in window wins the point.
      resolveVersusPoint(player);
    },
    [gameActive, isVersus, resolveVersusPoint],
  );

  const handleQuickDown = useCallback(() => {
    if (!gameActive || hp.current <= 0) return;
    if (isVersus) {
      handleVersusDown(1);
      return;
    }
    handleParryDown('guard');
  }, [gameActive, isVersus, handleVersusDown, handleParryDown]);

  const handleQuickUp = useCallback(() => {
    if (!gameActive) return;
    if (isVersus) {
      handleVersusUp(1);
      return;
    }
    if (sheathedSide.current) {
      handleParryRelease(sheathedSide.current);
    }
  }, [gameActive, isVersus, handleVersusUp, handleParryRelease]);

  // Keyboard
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.code === 'Space' && e.target instanceof HTMLElement && e.target.closest('button')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (['ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'KeyR') {
        e.preventDefault();
        onRestart?.();
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        onBackToMenu?.();
        return;
      }
      if (e.code === 'Space' || e.code === 'KeyJ') {
        e.preventDefault();
        handleQuickDown();
        return;
      }
      if (isVersus) {
        if (e.code === 'KeyA' || e.code === 'KeyS') handleVersusDown(1);
        if (e.code === 'KeyL' || e.code === 'ArrowRight') handleVersusDown(2);
        return;
      }
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') handleParryDown('left');
      if (e.code === 'KeyD' || e.code === 'ArrowRight') handleParryDown('right');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (e.code === 'Space' || e.code === 'KeyJ') {
        e.preventDefault();
        handleQuickUp();
        return;
      }
      if (isVersus) {
        if (e.code === 'KeyA' || e.code === 'KeyS') handleVersusUp(1);
        if (e.code === 'KeyL' || e.code === 'ArrowRight') handleVersusUp(2);
        return;
      }
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') handleParryRelease('left');
      if (e.code === 'KeyD' || e.code === 'ArrowRight') handleParryRelease('right');
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    isVersus,
    handleParryDown,
    handleParryRelease,
    handleVersusDown,
    handleVersusUp,
    handleQuickDown,
    handleQuickUp,
    onRestart,
    onBackToMenu,
  ]);

  // Game loop
  useEffect(() => {
    if (!gameActive) return;
    scheduleNextAttack();
    lastFrameTime.current = performance.now();
    let raf = 0;

    const loop = (time: number) => {
      const deltaTime = Math.max(0, time - lastFrameTime.current);
      lastFrameTime.current = time;

      if (pausedRef.current) {
        raf = requestAnimationFrame(loop);
        return;
      }

      if (hitStopTimer.current > 0) {
        hitStopTimer.current -= deltaTime;
        raf = requestAnimationFrame(loop);
        return;
      }

      if (enemyState.current === EnemyState.IDLE) {
        projectileProgress.current = 0;
        if (time >= nextAttackTime.current) {
          enemyState.current = EnemyState.WARNING;
          warningStartTime.current = time;
          impactTime.current = time + currentProjectileDuration.current;
          const evt = currentEvent.current;
          triggerIaiFlash(evt?.side ?? 'left', evt?.kind === 'feint');
        }
      } else if (
        enemyState.current === EnemyState.WARNING ||
        enemyState.current === EnemyState.ATTACKING
      ) {
        if (time - lastHeartbeat.current > 550) {
          lastHeartbeat.current = time;
          playTone(60, 'sine', 0.07, 0, 0.12);
        }
        const evt = currentEvent.current;
        const progress =
          (time - warningStartTime.current) / currentProjectileDuration.current;
        projectileProgress.current = Math.min(progress, 1.2);

        // Feint: vanish mid-flight — patience scores; no release needed.
        if (
          evt?.kind === 'feint' &&
          !feintResolved.current &&
          progress >= FEINT_VANISH_AT
        ) {
          feintResolved.current = true;
          vfxRef.current?.triggerFeintRead();
          if (isVersus) {
            if (versusFouled.current.p1 && !versusFouled.current.p2) {
              resolveVersusPoint(2);
            } else if (versusFouled.current.p2 && !versusFouled.current.p1) {
              resolveVersusPoint(1);
            } else {
              playScore();
              showFeedback(CounterResult.PERFECT, '看破');
              scheduleNextAttack();
            }
          } else {
            stats.current.score += SCORE_FEINT_PATIENCE;
            playScore();
            haptic('success', 0.5);
            showFeedback(CounterResult.PERFECT, '看破');
            noteEventResolved(patternState.current, evt);
            scheduleNextAttack();
          }
          raf = requestAnimationFrame(loop);
          return;
        }

        if (time >= impactTime.current) {
          enemyState.current = EnemyState.ATTACKING;
        }

        const missWindow = getTimingWindows(
          stats.current.score,
          stats.current.combo,
          effectiveBaseTier,
        ).good;

        if (evt?.kind !== 'feint' && time > impactTime.current + missWindow) {
          if (isVersus) {
            resolveVersusPoint('miss');
          } else {
            takePlayerDamage(DAMAGE_PLAYER_HIT);
            stats.current.combo = 0;
            stats.current.misses++;
            recordHistory(missWindow + 1, CounterResult.MISS);
            showFeedback(CounterResult.MISS, '命中');
            vfxRef.current?.triggerHitSplatter();
            setScreenShake(true);
            setTimeout(() => setScreenShake(false), 300);
            playError();
            haptic('impact');
            triggerHitAnimation();
            if (currentEvent.current) {
              noteEventResolved(patternState.current, currentEvent.current);
            }
            if (hp.current > 0) scheduleNextAttack();
            else endRun();
          }
        }
      }

      setRenderTrigger((n) => n + 1);
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [
    gameActive,
    endRun,
    scheduleNextAttack,
    takePlayerDamage,
    triggerHitAnimation,
    triggerIaiFlash,
    showFeedback,
    recordHistory,
    effectiveBaseTier,
    isVersus,
    resolveVersusPoint,
  ]);

  const isSheathed = playerStance.current === PlayerStance.SHEATHED;
  const isSlashing = playerStance.current === PlayerStance.SLASHING;
  const isHit = playerStance.current === PlayerStance.HIT;
  const isEnemyAttacking =
    enemyState.current === EnemyState.WARNING ||
    enemyState.current === EnemyState.ATTACKING;
  const activeSide = currentEvent.current?.side;

  const renderProjectile = () => {
    if (!isEnemyAttacking || !currentEvent.current) return null;
    if (
      currentEvent.current.kind === 'feint' &&
      projectileProgress.current >= FEINT_VANISH_AT
    ) {
      return null;
    }

    const progress = projectileProgress.current;
    const type = currentProjectileType.current;
    const side = currentEvent.current.side;
    const isFeint = currentEvent.current.kind === 'feint';
    const leftPos = 90 - progress * 80;
    let topOffset = side === 'left' ? -36 : 36;
    let rotation = progress * 1000;

    if (type === ProjectileType.BOMB) {
      topOffset += -Math.sin(progress * Math.PI) * 80;
      rotation = progress * 360;
    } else if (type === ProjectileType.SICKLE) {
      topOffset += Math.sin(progress * 15) * 28;
    }

    const spriteTransform =
      type === ProjectileType.KUNAI ? 'rotate(-45deg)' : `rotate(${rotation}deg)`;

    const trailGradient =
      side === 'left'
        ? 'linear-gradient(90deg, rgba(103,232,249,0.9) 0%, rgba(56,189,248,0.45) 45%, rgba(12,10,9,0) 100%)'
        : 'linear-gradient(90deg, rgba(253,224,71,0.92) 0%, rgba(239,68,68,0.5) 45%, rgba(12,10,9,0) 100%)';

    const glowFilter = isFeint
      ? 'drop-shadow(0 0 12px rgba(244,63,94,0.85))'
      : side === 'left'
        ? 'drop-shadow(0 0 10px rgba(56,189,248,0.75)) drop-shadow(0 2px 4px rgba(0,0,0,0.65))'
        : 'drop-shadow(0 0 10px rgba(251,191,36,0.78)) drop-shadow(0 2px 4px rgba(0,0,0,0.65))';

    return (
      <div
        className="absolute z-30 pointer-events-none -translate-x-1/2 -translate-y-1/2"
        style={{
          left: `${leftPos}%`,
          top: `calc(50% + ${topOffset}px)`,
        }}
      >
        {/* Calligraphic directional wind-streak tail */}
        <div
          className="absolute left-1/2 top-1/2 -translate-y-1/2 h-2.5 w-24 md:w-32 rounded-full blur-[1px] opacity-85"
          style={{ background: trailGradient }}
        />
        <div
          className="absolute left-1/2 top-1/2 -translate-y-1/2 h-[2px] w-16 md:w-24 rounded-full bg-gradient-to-r from-white/90 to-transparent"
        />

        {/* Forged Ukiyo-e transparent weapon sprite */}
        <div style={{ transform: spriteTransform }}>
          {type === ProjectileType.SHURIKEN && (
            <div className="w-12 h-12 relative">
              <img
                src={`${import.meta.env.BASE_URL}projectiles/shuriken-sprite.png`}
                alt=""
                className="w-full h-full object-contain"
                style={{ filter: glowFilter }}
                draggable={false}
              />
            </div>
          )}
          {type === ProjectileType.KUNAI && (
            <div className="w-14 h-14 relative">
              <img
                src={`${import.meta.env.BASE_URL}projectiles/kunai-sprite.png`}
                alt=""
                className="w-full h-full object-contain"
                style={{ filter: glowFilter }}
                draggable={false}
              />
            </div>
          )}
          {type === ProjectileType.BOMB && (
            <div className="w-12 h-12 relative">
              <img
                src={`${import.meta.env.BASE_URL}projectiles/bomb-sprite.png`}
                alt=""
                className="w-full h-full object-contain"
                style={{ filter: glowFilter }}
                draggable={false}
              />
              <div className="absolute -top-0.5 right-0.5 w-3 h-3 bg-amber-300 rounded-full animate-ping opacity-80" />
            </div>
          )}
          {type === ProjectileType.SICKLE && (
            <div className="w-16 h-16 relative">
              <img
                src={`${import.meta.env.BASE_URL}projectiles/sickle-sprite.png`}
                alt=""
                className="w-full h-full object-contain"
                style={{ filter: glowFilter }}
                draggable={false}
              />
            </div>
          )}
        </div>
      </div>
    );
  };

  const onSidePointerDown = (side: ParrySide, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (pausedRef.current || (!isVersus && activePointer.current)) return;
    if (isVersus && versusPointers.current[side] !== null) return;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* ignore synthetic pointer capture failure */
    }
    if (isVersus) {
      versusPointers.current[side] = e.pointerId;
      handleVersusDown(side === 'left' ? 1 : 2);
    } else {
      activePointer.current = { pointerId: e.pointerId, side };
      handleParryDown(side);
    }
  };

  const onSidePointerUp = (side: ParrySide, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }
    if (pausedRef.current) return;
    if (isVersus) {
      if (versusPointers.current[side] !== e.pointerId) {
        return;
      }
      versusPointers.current[side] = null;
      handleVersusUp(side === 'left' ? 1 : 2);
    } else {
      if (
        !activePointer.current ||
        (activePointer.current.pointerId !== e.pointerId || activePointer.current.side !== side)
      ) {
        return;
      }
      activePointer.current = null;
      handleParryRelease(side);
    }
  };

  const onSidePointerCancel = (side: ParrySide, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isVersus) {
      if (versusPointers.current[side] === e.pointerId) {
        versusPointers.current[side] = null;
        cancelParry(side);
      }
    } else if (activePointer.current?.pointerId === e.pointerId) {
      activePointer.current = null;
      cancelParry(side);
    }
  };

  const danRankStatus = useMemo(
    () => computeDanRankStatus(best, ladder, stats.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [best, ladder, stats.current.score, stats.current.combo, stats.current.history.length],
  );

  const timingWindows = getTimingWindows(
    stats.current.score,
    stats.current.combo,
    effectiveBaseTier,
  );

  const scoredRecords = stats.current.history.filter(
    (h) => h.result === CounterResult.PERFECT || h.result === CounterResult.GOOD,
  );
  const currentBestReactionMs =
    scoredRecords.length > 0
      ? Math.round(Math.min(...scoredRecords.map((h) => Math.abs(h.timing))))
      : null;
  const currentAvgReactionMs =
    scoredRecords.length > 0
      ? Math.round(
          scoredRecords.reduce((acc, h) => acc + Math.abs(h.timing), 0) /
            scoredRecords.length,
        )
      : null;

  const containerClass = `relative w-full h-full overflow-hidden flex flex-col justify-between transition-transform duration-100 touch-none bg-[#120d0a] ${
    bgInvert ? 'animate-perfect-punch contrast-125' : ''
  } ${screenShake ? 'animate-shake' : ''}`;

  const modeLabel = (() => {
    if (isVersus) return '雙人拔刀';
    if (playMode === 'daily') return '每日對決';
    if (playMode === 'duel' && opponent) return `對決 · ${opponent.name}`;
    if (isPractice) return `練習 · ${INTENSITY_LABELS[baseTier]} · 無限生命`;
    return '挑戰 · HP';
  })();

  const enemySeal = opponent ? OPPONENT_SEALS[opponent.id] ?? '刃' : '鬼';
  const slashSide = sheathedSide.current ?? lastSlashSide.current;

  const feedbackSeal = (() => {
    if (!feedback) return '';
    if (feedback.text === '看破') return '破';
    if (feedback.type === CounterResult.PERFECT) return '極';
    if (feedback.type === CounterResult.GOOD) return '斬';
    if (feedback.type === CounterResult.GUARD) return '防';
    return '隙';
  })();

  return (
    <div ref={containerRef} className={containerClass}>
      {/* Background Dojo Scenery & Warm Shoji Lighting */}
      <div className="absolute inset-0 pointer-events-none">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-95 transition-transform duration-300"
          style={{
            backgroundImage: `url(${import.meta.env.BASE_URL}dojo.webp)`,
            transform: isSheathed ? 'scale(1.02)' : 'scale(1)',
          }}
        />
        {/* Diagonal warm shoji sunbeams */}
        <div className="absolute inset-0 shoji-sunbeam opacity-90" />
        {/* Warm lantern glow & gentle sumi edge vignette (preserves crisp dojo art) */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(251,191,36,0.08)_0%,rgba(17,12,10,0.22)_56%,rgba(10,7,6,0.78)_100%)]" />
        <div className="absolute bottom-0 w-full h-1/3 bg-gradient-to-t from-[#0d0907]/90 via-[#0d0907]/35 to-transparent" />
        <div className="absolute top-8 left-1/2 -translate-x-1/2 w-80 h-56 bg-amber-300/12 rounded-full blur-3xl" />
      </div>

      {/* Subtle Kurosawa-style Duel Letterbox Bars during Zanshin focus / Iai flash */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 right-0 z-[26] bg-[#090605]/85 transition-all duration-200 ${
          isSheathed || iaiFlash || bgInvert ? 'h-2.5 md:h-3.5 opacity-95' : 'h-0 opacity-0'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-0 left-0 right-0 z-[26] bg-[#090605]/85 transition-all duration-200 ${
          isSheathed || iaiFlash || bgInvert ? 'h-2.5 md:h-3.5 opacity-95' : 'h-0 opacity-0'
        }`}
      />

      {/* Live 60fps Ukiyo-e Sumi-e Ink Splatter, Golden Katana Arc & Drifting Sakura Canvas */}
      <SumieVfxCanvas
        ref={vfxRef}
        intensity={stats.current.combo + (isSheathed ? 2 : 0)}
        className="absolute inset-0 w-full h-full z-[28]"
      />

      {/* Dramatic Sumi-e Iai Flash Signal (閃！) when Strike Cue Triggers */}
      {iaiFlash && (
        <div
          key={iaiFlash.key}
          aria-hidden="true"
          className="absolute inset-0 z-[36] pointer-events-none overflow-hidden"
        >
          {/* Brief dramatic contrast tension vignette */}
          <div
            className="absolute inset-0 animate-iai-tension"
            style={{
              background:
                'radial-gradient(ellipse at 50% 50%, transparent 32%, rgba(10, 6, 5, 0.72) 100%)',
            }}
          />
          {/* Razor-sharp golden-crimson horizontal ink-slash flare across screen */}
          <div
            className="absolute left-0 right-0 animate-iai-beam"
            style={{ top: iaiFlash.side === 'left' ? '44%' : '56%' }}
          >
            <div className="w-full h-6 bg-[#090605]/70 blur-[3px]" />
            <div
              className="w-full h-2.5 -mt-4 blur-[1px]"
              style={{
                background: iaiFlash.isFeint
                  ? 'linear-gradient(90deg, transparent 0%, #e11d48 25%, #fb7185 52%, #fef08a 82%, transparent 100%)'
                  : 'linear-gradient(90deg, transparent 0%, #dc2626 20%, #f59e0b 52%, #fffbeb 84%, transparent 100%)',
                boxShadow: iaiFlash.isFeint
                  ? '0 0 24px rgba(244,63,94,0.9)'
                  : '0 0 26px rgba(251,191,36,0.9)',
              }}
            />
            <div className="w-full h-[2px] -mt-1.5 bg-gradient-to-r from-transparent via-white to-transparent" />
          </div>

          {/* Calligraphic 閃！ Seal Flare (positioned cleanly above flight path) */}
          <div className="absolute left-1/2 top-[24%] animate-iai-kanji flex items-center gap-1.5">
            <span
              className="font-calligraphy font-black text-5xl md:text-6xl tracking-tight select-none"
              style={{
                color: '#fffbeb',
                textShadow: iaiFlash.isFeint
                  ? '0 0 18px rgba(244,63,94,0.95), 0 0 36px rgba(220,38,38,0.85), 3px 3px 0 #1c0c0a'
                  : '0 0 18px rgba(251,191,36,0.95), 0 0 34px rgba(220,38,38,0.85), 3px 3px 0 #1c0c0a',
              }}
            >
              閃！
            </span>
          </div>
        </div>
      )}

      {/* Sumi-e Perfect Counter High-Contrast Crimson-Gold Cut-In Flash */}
      {bgInvert && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[37] pointer-events-none animate-sumi-cutin"
          style={{
            background:
              'radial-gradient(circle at 46% 52%, rgba(254, 243, 199, 0.52) 0%, rgba(220, 38, 38, 0.28) 42%, rgba(12, 8, 7, 0.72) 100%)',
          }}
        />
      )}

      {/* Top Tactical Ticker */}
      <TacticalTicker
        danRank={danRankStatus}
        onPause={() => setAway(true)}
        bestReactionMs={currentBestReactionMs}
        combo={stats.current.combo}
        onToggleLeftWing={() => setMobileDrawer((d) => (d === 'left' ? null : 'left'))}
        onToggleRightWing={() => setMobileDrawer((d) => (d === 'right' ? null : 'right'))}
        onOpenLore={onOpenLore}
      />

      {away && !paused && !mobileDrawer && (
        <div
          role="dialog"
          aria-label="已暫停"
          className="absolute inset-0 z-[80] grid place-content-center text-center gap-4 bg-[#0d0907]/92 backdrop-blur-sm text-amber-50"
        >
          <div className="ukiyo-scroll-card rounded-2xl px-8 py-6 space-y-4 max-w-xs mx-auto">
            <div className="flex items-center justify-center gap-2">
              <span className="hanko-seal w-6 h-6 rounded-[3px] text-xs">靜</span>
              <h2 className="text-xl font-bold font-calligraphy tracking-widest">已暫停</h2>
            </div>
            <p className="text-sm text-stone-300">繼續後請重新按住左側或右側。</p>
            <button
              type="button"
              autoFocus
              onClick={() => setAway(false)}
              className="w-full min-h-[44px] rounded-lg bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-yellow-200 font-bold text-stone-950 transition-colors"
            >
              繼續遊戲
            </button>
          </div>
        </div>
      )}

      {/* Touch / mouse side zones (pointer capture prevents drift from firing premature releases) */}
      <button
        type="button"
        aria-label={isVersus ? '玩家一待機／出刀' : SIDE_LABELS.left}
        className={`absolute left-0 top-10 w-1/2 h-[calc(100%-2.5rem)] z-10 border-r border-amber-200/5 transition-colors duration-100 ${
          sheathedSide.current === 'left' || versusSheathed.current.p1
            ? 'bg-cyan-400/10'
            : 'bg-transparent'
        }`}
        onPointerDown={(e) => onSidePointerDown('left', e)}
        onPointerUp={(e) => onSidePointerUp('left', e)}
        onPointerCancel={(e) => onSidePointerCancel('left', e)}
      />
      <button
        type="button"
        aria-label={isVersus ? '玩家二待機／出刀' : SIDE_LABELS.right}
        className={`absolute right-0 top-10 w-1/2 h-[calc(100%-2.5rem)] z-10 transition-colors duration-100 ${
          sheathedSide.current === 'right' || versusSheathed.current.p2
            ? 'bg-amber-400/10'
            : 'bg-transparent'
        }`}
        onPointerDown={(e) => onSidePointerDown('right', e)}
        onPointerUp={(e) => onSidePointerUp('right', e)}
        onPointerCancel={(e) => onSidePointerCancel('right', e)}
      />

      {/* Central Cockpit Layout (Left Wing, Battlefield Center, Right Wing) */}
      <div className="relative flex-1 min-h-0 w-full flex items-center justify-between px-3 md:px-6 z-20 pointer-events-none">
        {/* Left Wing (Desktop xl) */}
        <div className="hidden xl:flex flex-col w-72 gap-2.5 z-30 pointer-events-auto max-h-[82vh] overflow-y-auto cockpit-scroll my-auto">
          <ReactionSpectrumRadar
            history={stats.current.history}
            perfectWindowMs={timingWindows.perfect}
            goodWindowMs={timingWindows.good}
            bestReactionMs={currentBestReactionMs}
            avgReactionMs={currentAvgReactionMs}
            latestRecord={latestRecord}
          />
          <ZenFlowWaveform
            combo={stats.current.combo}
            isSheathed={isSheathed}
            isSlashing={isSlashing}
            reactionRank={stats.current.rank}
          />
        </div>

        {/* Center Arena */}
        <div className="relative flex-1 max-w-4xl h-full flex flex-col justify-between items-center py-2">
          {/* Top In-Arena Ukiyo-e Duel Banner HUD */}
          <div className="w-full flex justify-between items-start pointer-events-none px-2 md:px-6">
            <div className="flex flex-col gap-1.5 bg-[#120d0a]/72 border border-amber-500/25 rounded-xl px-3 py-2 backdrop-blur-sm shadow-lg">
              <div className="flex items-center gap-2">
                <div className="w-36 md:w-56 h-5 md:h-5 bg-[#1c1410] border border-amber-500/45 skew-x-[-10deg] relative overflow-hidden shadow-inner">
                  <div
                    className={`h-full transition-all duration-300 ease-out ${
                      hp.current < 30
                        ? 'bg-gradient-to-r from-red-700 to-rose-500 animate-pulse'
                        : 'bg-gradient-to-r from-emerald-600 via-emerald-400 to-amber-200'
                    }`}
                    style={{ width: `${(hp.current / MAX_HP) * 100}%` }}
                  />
                </div>
                <span
                  aria-label="剩餘體力"
                  className={`font-display font-bold text-lg md:text-xl tabular-nums ${
                    hp.current < 30 ? 'text-rose-400' : 'text-amber-100'
                  }`}
                >
                  {Math.ceil(hp.current)}
                </span>
              </div>
              {isDuel && opponent && (
                <div className="flex items-center gap-2">
                  <div className="w-36 md:w-56 h-3.5 bg-[#1c1410] border border-red-600/50 skew-x-[-10deg] overflow-hidden shadow-inner">
                    <div
                      className="h-full bg-gradient-to-r from-red-700 via-red-500 to-amber-400 transition-all duration-300"
                      style={{
                        width: `${(enemyHp.current / Math.max(1, opponent.enemyHp)) * 100}%`,
                      }}
                    />
                  </div>
                  <span className="hanko-seal w-4 h-4 rounded-[2px] text-[9px]" aria-hidden="true">
                    {enemySeal}
                  </span>
                  <span className="text-amber-200 text-xs font-calligraphy font-bold tracking-wider">
                    {opponent.name}
                  </span>
                </div>
              )}
              {isVersus && (
                <div className="text-sm font-display tracking-wider text-stone-300">
                  <span className="text-cyan-300">P1 {stats.current.versusP1}</span>
                  <span className="text-amber-500/50"> — </span>
                  <span className="text-amber-300">P2 {stats.current.versusP2}</span>
                  <span className="text-stone-400 text-xs ml-2">
                    先得 {VERSUS_POINTS_TO_WIN}
                  </span>
                </div>
              )}
              <div className="text-amber-200/75 text-[10px] md:text-xs font-display tracking-widest">
                {modeLabel}
              </div>
            </div>

            <div className="text-right">
              {!isVersus && (
                <div className="inline-flex flex-col items-end bg-[#120d0a]/65 border border-amber-500/25 rounded-xl px-3.5 py-1.5 backdrop-blur-sm shadow-lg">
                  <div className="font-display text-3xl md:text-5xl font-black italic text-transparent bg-clip-text bg-gradient-to-b from-amber-50 via-amber-200 to-amber-500 drop-shadow-[0_2px_10px_rgba(245,158,11,0.3)] tabular-nums">
                    {stats.current.score.toLocaleString()}
                  </div>
                  {stats.current.combo > 1 && (
                    <div className="flex items-center gap-1.5 text-amber-300 font-calligraphy font-black text-lg md:text-2xl animate-bounce">
                      <span className="hanko-seal text-[10px] px-1 py-0.5 rounded-[2px]">連</span>
                      <span>{stats.current.combo} 連段</span>
                    </div>
                  )}
                </div>
              )}
              {isEnemyAttacking && activeSide && !isVersus && (
                <div className="mt-1.5 flex justify-end">
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs md:text-sm font-calligraphy font-black tracking-widest shadow-lg backdrop-blur-sm ${
                      activeSide === 'left'
                        ? 'bg-cyan-950/80 border-cyan-400/70 text-cyan-200 shadow-cyan-900/50'
                        : 'bg-amber-950/80 border-amber-400/70 text-amber-200 shadow-amber-900/50'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-ping" />
                    {SIDE_LABELS[activeSide]}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Duel Stage Characters */}
          <div className="flash-stage relative w-full max-w-2xl h-[380px] md:h-[420px] flex items-end justify-between px-6 md:px-12 pb-16 pointer-events-none">
            {/* Subtle Dojo Horizon Strike Line when Sheathed */}
            {isSheathed && (
              <div
                aria-hidden="true"
                className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-[1px] bg-gradient-to-r from-transparent via-amber-300/45 to-transparent"
              />
            )}

            {/* Player */}
            <div
              className={`relative group transition-all duration-75 ${
                isSlashing
                  ? slashSide === 'right'
                    ? 'translate-x-32 -translate-y-4 md:translate-x-44'
                    : 'translate-x-36 translate-y-2 md:translate-x-52'
                  : ''
              } ${isHit ? 'animate-hit grayscale sepia text-red-500' : ''}`}
            >
              {isHit && (
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-red-600/50 blur-3xl rounded-full z-0 animate-ping" />
              )}
              {/* Zanshin aura when sheathed */}
              {isSheathed && (
                <div
                  className={`absolute inset-0 -m-6 rounded-full blur-xl animate-zanshin pointer-events-none ${
                    sheathedSide.current === 'right'
                      ? 'bg-gradient-to-t from-amber-500/30 via-red-500/20 to-transparent'
                      : 'bg-gradient-to-t from-cyan-400/28 via-amber-300/18 to-transparent'
                  }`}
                />
              )}
              {/* Perfect shockwave ring */}
              {perfectShockwave && (
                <div className="absolute top-1/2 left-1/2 w-48 h-48 border-4 border-amber-300 rounded-full animate-shockwave pointer-events-none z-50 shadow-[0_0_30px_#fbbf24]" />
              )}

              <div
                className={`flash-actor relative w-[min(36vw,10rem)] h-56 md:h-64 flex flex-col items-center transition-all duration-200 origin-bottom ${
                  isSheathed ? 'scale-y-[0.92] translate-y-3 rotate-2' : ''
                } ${isHit ? 'opacity-80' : ''}`}
              >
                <img
                  src={`${import.meta.env.BASE_URL}player.webp`}
                  alt=""
                  draggable={false}
                  className={`w-full h-full object-contain drop-shadow-[0_10px_22px_rgba(0,0,0,0.65)] select-none ${
                    isSheathed ? 'brightness-110 contrast-110' : ''
                  }`}
                />

                {/* Katana tsuba gleam when holding Iai stance */}
                {isSheathed && (
                  <div className="absolute top-20 left-1/2 -translate-x-1/2 flex items-center justify-center">
                    <div className="w-2.5 h-2.5 bg-amber-100 rounded-full shadow-[0_0_12px_#fde047] animate-ping" />
                    <div className="absolute w-10 h-[1.5px] bg-gradient-to-r from-transparent via-amber-200 to-transparent" />
                  </div>
                )}

                {/* Ukiyo-e Sumi-e Ink & Golden Katana Slash Arcs */}
                {(isSlashing || slashBurst) && (
                  <div className="absolute top-0 left-0 w-[420px] h-[320px] -translate-y-32 -translate-x-12 z-50 pointer-events-none">
                    <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
                      <defs>
                        <linearGradient id="sumi-blade-left" x1="0%" y1="100%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#fffbeb" />
                          <stop offset="45%" stopColor="#fde047" />
                          <stop offset="100%" stopColor="#38bdf8" />
                        </linearGradient>
                        <linearGradient id="sumi-blade-right" x1="0%" y1="100%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#fffbeb" />
                          <stop offset="45%" stopColor="#fbbf24" />
                          <stop offset="100%" stopColor="#dc2626" />
                        </linearGradient>
                      </defs>

                      {/* Sumi-e black brush shadow stroke */}
                      <path
                        d={slashSide === 'right' ? 'M 8 14 Q 58 46 92 86' : 'M 8 90 Q 48 10 92 18'}
                        stroke="#090605"
                        strokeWidth="13"
                        strokeLinecap="round"
                        fill="none"
                        opacity="0.65"
                        className="animate-slash-path"
                      />
                      {/* Crimson-gold outer glow */}
                      <path
                        d={slashSide === 'right' ? 'M 10 15 Q 60 45 90 85' : 'M 10 90 Q 50 10 90 20'}
                        stroke={slashSide === 'right' ? '#dc2626' : '#0ea5e9'}
                        strokeWidth="8"
                        strokeLinecap="round"
                        fill="none"
                        opacity="0.55"
                        className="animate-slash-path"
                      />
                      {/* Blazing gold katana core */}
                      <path
                        d={slashSide === 'right' ? 'M 10 15 Q 60 45 90 85' : 'M 10 90 Q 50 10 90 20'}
                        stroke={slashSide === 'right' ? 'url(#sumi-blade-right)' : 'url(#sumi-blade-left)'}
                        strokeWidth="4.2"
                        strokeLinecap="round"
                        fill="none"
                        className="animate-slash-path"
                      />
                      {/* White-hot razor edge */}
                      <path
                        d={slashSide === 'right' ? 'M 10 15 Q 60 45 90 85' : 'M 10 90 Q 50 10 90 20'}
                        stroke="#ffffff"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        fill="none"
                        className="animate-slash-path"
                      />
                    </svg>

                    {/* Gold-crimson spark cross */}
                    <div className="absolute top-1/3 left-2/3 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
                      <div className="w-3.5 h-3.5 bg-amber-100 rounded-full animate-ping" />
                      <div className="w-12 h-0.5 bg-amber-300 absolute top-1/2 left-0 -translate-y-1/2 rotate-45 shadow-[0_0_10px_#fbbf24]" />
                      <div className="w-12 h-0.5 bg-red-400 absolute top-1/2 left-0 -translate-y-1/2 -rotate-45 shadow-[0_0_10px_#ef4444]" />
                    </div>
                  </div>
                )}
              </div>

              {/* Ground contact shadow on polished cypress floorboards */}
              <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-32 h-4 bg-black/65 blur-md rounded-full scale-y-50" />

              {/* Traditional Ukiyo-e Player Stance Nameplate */}
              <div className="absolute -bottom-11 left-1/2 -translate-x-1/2 whitespace-nowrap">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#140e0b]/85 border border-amber-500/35 shadow-lg backdrop-blur-sm">
                  <span className="hanko-seal w-4 h-4 rounded-[2px] text-[9px]" aria-hidden="true">
                    斬
                  </span>
                  {isSheathed && sheathedSide.current ? (
                    <span
                      className={`font-display text-xs md:text-sm tracking-widest animate-pulse drop-shadow-md font-bold ${
                        sheathedSide.current === 'left'
                          ? 'text-cyan-300'
                          : sheathedSide.current === 'right'
                            ? 'text-amber-300'
                            : 'text-stone-200'
                      }`}
                    >
                      集中·{sheathedSide.current === 'guard' ? '中立格擋' : SIDE_LABELS[sheathedSide.current]}
                    </span>
                  ) : (
                    <span className="text-amber-100/90 text-xs font-display tracking-widest">
                      長按左／右待機
                    </span>
                  )}
                </div>
              </div>
            </div>

            {renderProjectile()}

            {/* Enemy */}
            <div className="relative">
              {/* Traditional Vertical Calligraphy Opponent Scroll Banner (desktop/tablet) */}
              {opponent && (
                <div
                  aria-hidden="true"
                  className="hidden sm:flex flex-col items-center gap-1.5 absolute -right-10 md:-right-12 top-4 px-1.5 py-2.5 rounded bg-[#140e0b]/85 border border-amber-500/35 shadow-xl backdrop-blur-sm"
                  style={{ borderColor: `${opponent.accent}66` }}
                >
                  <span className="hanko-seal w-5 h-5 rounded-[2px] text-[10px]">
                    {enemySeal}
                  </span>
                  <span
                    className="writing-vertical-rl font-calligraphy font-black text-xs tracking-[0.22em]"
                    style={{ color: opponent.accent }}
                  >
                    {opponent.name}
                  </span>
                </div>
              )}

              <div
                className={`flash-actor relative w-[min(36vw,10rem)] h-56 md:h-64 flex flex-col items-center transition-all duration-200 ${
                  isEnemyAttacking ? '-translate-x-2' : ''
                }`}
              >
                <img
                  src={`${import.meta.env.BASE_URL}${opponentSprite(opponent)}`}
                  alt={opponent ? opponent.name : '對手'}
                  draggable={false}
                  className={`w-full h-full object-contain select-none transition-all duration-200 ${
                    isEnemyAttacking ? 'brightness-125 saturate-125 scale-105' : ''
                  }`}
                  style={{
                    filter: opponent?.accent
                      ? `drop-shadow(0 10px 22px rgba(0,0,0,0.65)) drop-shadow(0 0 18px ${opponent.accent}55)`
                      : 'drop-shadow(0 10px 22px rgba(0,0,0,0.65)) drop-shadow(0 0 18px rgba(220,38,38,0.4))',
                  }}
                />
                {isEnemyAttacking && (
                  <div
                    className={`absolute top-7 flex items-center justify-center ${
                      activeSide === 'left' ? 'left-[30%]' : 'right-[30%]'
                    }`}
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full animate-ping ${
                        activeSide === 'left'
                          ? 'bg-cyan-300 shadow-[0_0_14px_#22d3ee]'
                          : 'bg-amber-300 shadow-[0_0_14px_#fbbf24]'
                      }`}
                    />
                    <div
                      className={`absolute w-14 h-[2px] ${
                        activeSide === 'left'
                          ? 'bg-gradient-to-r from-transparent via-cyan-200 to-transparent'
                          : 'bg-gradient-to-r from-transparent via-amber-200 to-transparent'
                      }`}
                    />
                  </div>
                )}
              </div>

              <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-28 h-4 bg-black/65 blur-md rounded-full scale-y-50" />
              {opponent && (
                <div className="absolute -bottom-11 left-1/2 -translate-x-1/2 whitespace-nowrap">
                  <div
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#140e0b]/85 border shadow-lg backdrop-blur-sm"
                    style={{ borderColor: `${opponent.accent}66` }}
                  >
                    <span className="hanko-seal w-4 h-4 rounded-[2px] text-[9px]" aria-hidden="true">
                      {enemySeal}
                    </span>
                    <span
                      className="text-xs font-calligraphy font-bold tracking-wider"
                      style={{ color: opponent.accent }}
                    >
                      {opponent.name}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Calligraphic Brush-Stamp Feedback Banner */}
            {feedback && (
              <div className="absolute top-[22%] left-1/2 -translate-x-1/2 text-center pointer-events-none z-50">
                <div className="relative inline-flex items-center gap-3 px-6 py-2 animate-ink-stamp">
                  {/* Sumi-e ink brush backdrop behind text */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 -skew-x-12 rounded-sm opacity-90"
                    style={{
                      background:
                        feedback.type === CounterResult.PERFECT
                          ? 'linear-gradient(90deg, transparent, rgba(16,10,8,0.92) 18%, rgba(16,10,8,0.92) 82%, transparent)'
                          : 'linear-gradient(90deg, transparent, rgba(14,10,9,0.85) 20%, rgba(14,10,9,0.85) 80%, transparent)',
                    }}
                  />
                  <span
                    className="hanko-seal relative z-10 w-8 h-8 md:w-10 md:h-10 rounded-[4px] text-sm md:text-lg shrink-0"
                    aria-hidden="true"
                  >
                    {feedbackSeal}
                  </span>
                  <h2
                    className={`relative z-10 font-calligraphy text-5xl md:text-7xl font-black tracking-tight transition-all duration-75 ${
                      feedback.type === CounterResult.PERFECT
                        ? 'text-amber-50 drop-shadow-[0_0_22px_rgba(251,191,36,0.95)]'
                        : ''
                    } ${
                      feedback.type === CounterResult.GOOD
                        ? 'text-amber-300 drop-shadow-[0_0_14px_rgba(245,158,11,0.8)]'
                        : ''
                    } ${
                      feedback.type === CounterResult.GUARD
                        ? 'text-stone-200 drop-shadow-[0_0_10px_rgba(214,211,209,0.6)]'
                        : ''
                    } ${
                      feedback.type === CounterResult.FEINT ||
                      feedback.type === CounterResult.WRONG_SIDE ||
                      feedback.type === CounterResult.EARLY ||
                      feedback.type === CounterResult.MISS ||
                      feedback.type === CounterResult.LATE
                        ? 'text-rose-500 drop-shadow-[0_0_16px_rgba(225,29,72,0.8)] shake'
                        : ''
                    }`}
                  >
                    {feedback.text}
                  </h2>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Center: Practice / Versus exit button + Keyboard HUD */}
          <div className="w-full flex flex-col items-center gap-2 pointer-events-auto">
            {(isPractice || isVersus) && gameActive && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  finalizeRank(stats.current);
                  if (isVersus && stats.current.versusWinner == null) {
                    if (stats.current.versusP1 > stats.current.versusP2) {
                      stats.current.versusWinner = 1;
                    } else if (stats.current.versusP2 > stats.current.versusP1) {
                      stats.current.versusWinner = 2;
                    }
                  }
                  onGameOver({ ...stats.current });
                }}
                className="px-5 py-1.5 rounded-lg bg-[#1a130f]/90 border border-amber-500/50 text-amber-200 font-display text-xs tracking-wider hover:bg-[#2a1f18] transition-colors shadow-md"
              >
                {isVersus ? '結束對戰' : '結束練習'}
              </button>
            )}

            <div className="flash-keys hidden md:block">
              <KeyboardHud isVersus={isVersus} />
            </div>
            <p className="md:hidden text-xs text-amber-100/90 py-2 drop-shadow">
              {isVersus ? '左側 P1 · 右側 P2 · 看到信號後放開' : '按住左側或右側，抓準時機放開'}
            </p>
          </div>
        </div>

        {/* Right Wing (Desktop xl) */}
        <div className="hidden xl:flex flex-col w-72 gap-2.5 z-30 pointer-events-auto max-h-[82vh] overflow-y-auto cockpit-scroll my-auto">
          <DanRankBadge status={danRankStatus} />
          <OpponentDossierCard
            opponent={opponent}
            playMode={playMode}
            stats={opponent ? ladder.opponentBests[opponent.id] : undefined}
            difficultyTier={effectiveBaseTier}
          />
          <BushidoScrolls />
        </div>
      </div>

      {/* Mobile / Tablet Slide-in Drawers */}
      {mobileDrawer === 'left' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b0706]/82 backdrop-blur-sm animate-fade-in pointer-events-auto">
          <div className="ukiyo-scroll-card relative w-full max-w-sm rounded-2xl p-4 shadow-2xl space-y-3 max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-amber-500/20">
              <span className="font-display text-sm font-bold text-amber-200">
                居合反應神經光譜儀
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawer(null)}
                className="p-1 rounded text-stone-400 hover:text-amber-100 hover:bg-amber-950/50"
                aria-label="關閉"
              >
                <X size={18} />
              </button>
            </div>
            <ReactionSpectrumRadar
              history={stats.current.history}
              perfectWindowMs={timingWindows.perfect}
              goodWindowMs={timingWindows.good}
              bestReactionMs={currentBestReactionMs}
              avgReactionMs={currentAvgReactionMs}
              latestRecord={latestRecord}
            />
            <ZenFlowWaveform
              combo={stats.current.combo}
              isSheathed={isSheathed}
              isSlashing={isSlashing}
              reactionRank={stats.current.rank}
            />
          </div>
        </div>
      )}

      {mobileDrawer === 'right' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b0706]/82 backdrop-blur-sm animate-fade-in pointer-events-auto">
          <div className="ukiyo-scroll-card relative w-full max-w-sm rounded-2xl p-4 shadow-2xl space-y-3 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-amber-500/20">
              <span className="font-display text-sm font-bold text-amber-200">
                天下劍豪錄與武士心法
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawer(null)}
                className="p-1 rounded text-stone-400 hover:text-amber-100 hover:bg-amber-950/50"
                aria-label="關閉"
              >
                <X size={18} />
              </button>
            </div>
            <DanRankBadge status={danRankStatus} />
            <OpponentDossierCard
              opponent={opponent}
              playMode={playMode}
              stats={opponent ? ladder.opponentBests[opponent.id] : undefined}
              difficultyTier={effectiveBaseTier}
            />
            <BushidoScrolls />
          </div>
        </div>
      )}
    </div>
  );
};

export default GameCanvas;
