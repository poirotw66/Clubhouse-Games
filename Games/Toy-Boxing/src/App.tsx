import { BeltRing } from './BeltRing';
import React, { useEffect, useRef, useState } from 'react';
import { ReadingRing } from './ReadingRing';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { fxMultiplier, haptic } from '@clubhouse/shared/juice';
import { TOY_BOXING_LORE } from '@clubhouse/shared/lore/sportsArcade';
import { playGoal, playLose, playWin } from '@clubhouse/shared/synthAudio';
import { TouchButton, touchControlsWrapClass } from '@clubhouse/shared/TouchButton';
import { AnimatePresence, motion } from 'motion/react';
import { Heart, Play, Shield, Trophy, Timer, Zap } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import {
  CHARACTERS,
  characterPortraitUrl,
  getCharacter,
  preloadFighterBodies,
  ringFloorImage,
  ringSkyImage,
  type CharacterDef,
  type CharacterId,
} from './characters';
import {
  GUARD_CANCEL_DODGE_STAMINA,
  GUARD_CANCEL_DODGE_TIMER,
  GUARD_CANCEL_PARRY_STAMINA,
  GUARD_CANCEL_PARRY_TIMER,
  INPUT_BUFFER_WINDOW,
  NEUTRAL_DODGE_STAMINA,
  NEUTRAL_DODGE_TIMER,
  NEUTRAL_PARRY_STAMINA,
  NEUTRAL_PARRY_TIMER,
  applyStun,
  effectiveStaminaRegen,
  emptyHabit,
  isStunKo,
  recordPlayerHeight,
  resolveBoxerSeparation,
  resolveHit,
  startAttack,
  tickAttack,
  tickBodyFatigue,
  tickStun,
  type ActiveAttack,
  type AttackOverrides,
  type HabitMemory,
  type Height,
} from './combat';
import {
  DIFFICULTY,
  DIFFICULTY_BLURBS,
  DIFFICULTY_LABELS,
  decideCpuIntent,
  nextThinkDelay,
  resolveStyle,
  type Difficulty,
} from './cpuAi';
import { BOXER_HEIGHT, BOXER_WIDTH, drawCounterSparkLines, drawToyBoxer } from './drawBoxer';
import {
  FirstRunGuide,
  hasSeenFirstRunGuide,
} from './components/FirstRunGuide';
import {
  applyLeagueLoss,
  applyLeagueWin,
  continueLeagueIndex,
  isLeagueComplete,
  isOpponentUnlocked,
  leagueTitle,
  loadLeague,
  saveLeague,
  type LeagueProgress,
} from './league';
import { OPPONENTS, getOpponent, type OpponentId } from './opponents';
import {
  playBlock,
  playCounterCrunch,
  playDodge,
  playImpact,
  playParry,
  playRingBell,
  playStunWarn,
  playWhoosh,
  playWrongBlock,
} from './boxingAudio';
import {
  loadStats,
  modeStats,
  recordResult,
  saveStats,
  withDifficulty,
  type CareerStats,
  type FightOutcome,
} from './stats';
import { RedCornerTelemetry } from './components/RedCornerTelemetry';
import { BlueCornerDossier } from './components/BlueCornerDossier';
import { EsportsKeypadHud } from './components/EsportsKeypadHud';
import { MobileTacticalTicker } from './components/MobileTacticalTicker';
import { RingCockpit } from './components/RingCockpit';
import {
  calculatePunchGForce,
  getLiveMasterCoachHint,
  getOpponentTacticalIntel,
  type GForceTelemetry,
  type StrikeRecord,
} from './telemetry';

preloadFighterBodies();

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 400;
const GROUND_Y = 350;
const MOVE_SPEED = 4;
const ROUND_TIME = 60;
const HIT_STOP_LIGHT = 0.045;
const HIT_STOP_HEAVY = 0.09;
const HIT_STOP_KO = 0.18;

enum Action {
  IDLE = 'IDLE',
  JAB = 'JAB',
  HOOK = 'HOOK',
  SIGNATURE = 'SIGNATURE',
  BLOCK = 'BLOCK',
  DODGE = 'DODGE',
  HIT = 'HIT',
  KO = 'KO',
  PARRY = 'PARRY',
  STAGGER = 'STAGGER',
}

type PlayMode = 'free' | 'league';

interface Boxer {
  id: 'player' | 'cpu';
  x: number;
  y: number;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  superMeter: number;
  maxSuperMeter: number;
  stunMeter: number;
  bodyFatigue: number;
  score: number;
  action: Action;
  actionTimer: number;
  facing: 1 | -1;
  characterId: CharacterId;
  power: number;
  speed: number;
  staminaRegen: number;
  name: string;
  thinkTimer: number;
  height: Height;
  attack: ActiveAttack | null;
  guardHeight: Height | null;
  lastHitTaken: Height | null;
  feintLeft: number;
  whooshPlayed: boolean;
  bufferTimer: number;
  bufferedKey: string | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  kind?: 'debris' | 'spark';
  lineLength?: number;
  lineWidth?: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
  vy?: number;
}

interface ImpactRing {
  x: number;
  y: number;
  life: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
}

function updateImpactRings(rings: ImpactRing[], dt: number): ImpactRing[] {
  const decay = dt * 3.4;
  return rings
    .map((r) => ({ ...r, life: r.life - decay }))
    .filter((r) => r.life > 0);
}

function updateParticlePhysics(particles: Particle[], dt: number): Particle[] {
  const dtRatio = dt * 60;
  return particles
    .map((p) => {
      const isSpark = p.kind === 'spark';
      return {
        ...p,
        x: p.x + p.vx * dtRatio,
        y: p.y + p.vy * dtRatio,
        vx: isSpark ? p.vx * (1 - 0.03 * dtRatio) : p.vx * (1 - 0.05 * dtRatio),
        vy: isSpark ? p.vy * (1 - 0.03 * dtRatio) : p.vy + 0.2 * dtRatio,
        life: p.life - (isSpark ? 0.028 : 0.02) * dtRatio,
      };
    })
    .filter((p) => p.life > 0);
}

function updateFloatTexts(texts: FloatText[], dt: number): FloatText[] {
  const dtRatio = dt * 60;
  return texts
    .map((t) => ({
      ...t,
      y: t.y + (t.vy ?? -0.6) * dtRatio,
      vy: t.vy !== undefined ? t.vy * (1 - 0.04 * dtRatio) : undefined,
      life: t.life - 0.02 * dtRatio,
    }))
    .filter((t) => t.life > 0);
}

function createBoxer(
  id: 'player' | 'cpu',
  characterId: CharacterId,
  overrides?: Partial<Pick<Boxer, 'name' | 'power' | 'speed' | 'health' | 'maxHealth' | 'staminaRegen'>>,
): Boxer {
  const c = getCharacter(characterId);
  const health = overrides?.health ?? c.health;
  return {
    id,
    x: id === 'player' ? 200 : 600,
    y: GROUND_Y - BOXER_HEIGHT,
    health,
    maxHealth: overrides?.maxHealth ?? health,
    stamina: 100,
    maxStamina: 100,
    superMeter: 0,
    maxSuperMeter: 100,
    stunMeter: 0,
    bodyFatigue: 0,
    score: 0,
    action: Action.IDLE,
    actionTimer: 0,
    facing: id === 'player' ? 1 : -1,
    characterId,
    power: overrides?.power ?? c.power,
    speed: overrides?.speed ?? c.speed,
    staminaRegen: overrides?.staminaRegen ?? c.staminaRegen,
    name: overrides?.name ?? c.name,
    thinkTimer: 0.15,
    height: 'high',
    attack: null,
    guardHeight: null,
    lastHitTaken: null,
    feintLeft: 0,
    whooshPlayed: false,
    bufferTimer: 0,
    bufferedKey: null,
  };
}

function createCpuFromOpponent(opponentId: OpponentId): Boxer {
  const opp = getOpponent(opponentId);
  return createBoxer('cpu', opp.visual, {
    name: opp.name,
    power: opp.power,
    speed: opp.speed,
    health: opp.health,
    maxHealth: opp.health,
    staminaRegen: opp.staminaRegen,
  });
}

function lowHeld(keys: Set<string>): boolean {
  return keys.has('ArrowDown') || keys.has('KeyC') || keys.has('ShiftLeft') || keys.has('ShiftRight');
}

const CharCard = ({
  c,
  selected,
  onSelect,
}: {
  c: CharacterDef;
  selected: boolean;
  onSelect: () => void;
}) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onSelect}
    className={cn(
      'rounded-2xl border p-3 text-left transition-all',
      selected
        ? 'border-blue-400 bg-blue-500/20 shadow-[0_0_0_1px_rgba(96,165,250,0.5)]'
        : 'border-white/10 bg-neutral-900/80 hover:border-white/25',
    )}
  >
    <div
      className="mb-2 h-20 rounded-xl overflow-hidden bg-neutral-950"
      style={{ background: `linear-gradient(180deg, ${c.accent}33, #0a0a0a)` }}
    >
      <img
        src={characterPortraitUrl(c.id)}
        alt=""
        className="w-full h-full object-cover object-top"
        draggable={false}
      />
    </div>
    <div className="text-sm font-black tracking-tight">{c.name}</div>
    <div className="text-[11px] text-neutral-400 mt-0.5">{c.tagline}</div>
    <div className="text-[10px] text-fuchsia-300/90 mt-1">{c.signatureName}</div>
  </button>
);

export default function ToyBoxing() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'round_end' | 'game_over'>('menu');
  const [winner, setWinner] = useState<string | null>(null);
  const [winRoute, setWinRoute] = useState<'health' | 'stun' | 'decision' | null>(null);
  const prevGameStateRef = useRef(gameState);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [playerCharId, setPlayerCharId] = useState<CharacterId>('bot');
  const [cpuCharId, setCpuCharId] = useState<CharacterId>('bear');
  const [careerStats, setCareerStats] = useState<CareerStats>(() => loadStats());
  const [difficulty, setDifficulty] = useState<Difficulty>(() => loadStats().lastDifficulty);
  const [showFirstRun, setShowFirstRun] = useState(() => !hasSeenFirstRunGuide());
  const [paused, setPaused] = useState(false);
  const pauseDialog = useRef<HTMLDialogElement>(null);
  const [showLore, setShowLore] = useState(false);
  const showLoreRef = useRef(false);
  showLoreRef.current = showLore;
  const [playMode, setPlayMode] = useState<PlayMode>('league');
  const [league, setLeague] = useState<LeagueProgress>(() => loadLeague());
  const [leagueIndex, setLeagueIndex] = useState(() => continueLeagueIndex(loadLeague().clearedCount));
  const [beltOpen, setBeltOpen] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<'league' | 'free'>('league');
  /** Brief on-ring coaching line at fight start (opponent style / height tip). */
  const [fightTip, setFightTip] = useState<string | null>(null);

  const settingsRef = useRef({
    difficulty,
    playerCharId,
    cpuCharId,
    playMode,
    leagueIndex,
  });
  settingsRef.current = { difficulty, playerCharId, cpuCharId, playMode, leagueIndex };
  const careerMode = modeStats(careerStats, difficulty);
  const activeOpponent = OPPONENTS[leagueIndex] ?? OPPONENTS[0];

  const chooseDifficulty = (d: Difficulty) => {
    setDifficulty(d);
    setCareerStats((prev) => {
      const next = withDifficulty(prev, d);
      saveStats(next);
      return next;
    });
  };

  const engineRef = useRef({
    player: createBoxer('player', 'bot'),
    cpu: createBoxer('cpu', 'bear'),
    timeLeft: ROUND_TIME,
    round: 1,
    particles: [] as Particle[],
    impactRings: [] as ImpactRing[],
    screenShake: 0,
    timeScale: 1.0,
    hitStop: 0,
    isKO: false,
    koFlash: 0,
    parryEffect: null as { x: number; y: number; life: number; text: string } | null,
    habit: emptyHabit() as HabitMemory,
    floatTexts: [] as FloatText[],
    combo: { side: null as 'player' | 'cpu' | null, count: 0, timer: 0 },
    koReason: null as 'health' | 'stun' | null,
  });

  const [uiState, setUiState] = useState({
    playerHealth: 100,
    playerMaxHealth: 100,
    playerStamina: 100,
    playerSuper: 0,
    playerStun: 0,
    playerScore: 0,
    playerName: '藍拳機器人',
    playerHeight: 'high' as Height,
    cpuHealth: 100,
    cpuMaxHealth: 100,
    cpuStamina: 100,
    cpuSuper: 0,
    cpuStun: 0,
    cpuScore: 0,
    cpuName: '紅絨熊仔',
    cpuHeight: 'high' as Height,
    timeLeft: ROUND_TIME,
    round: 1,
  });

  const [telemetryState, setTelemetryState] = useState<GForceTelemetry>({
    currentGForce: 0,
    peakGForce: 0,
    strikeSpeedMs: 0,
    lastPunchKind: null,
    lastPunchHeight: null,
    kineticRating: '-',
  });
  const telemetryRef = useRef<GForceTelemetry>({ ...telemetryState });
  const [recentStrikes, setRecentStrikes] = useState<StrikeRecord[]>([]);
  const [counterWindowActive, setCounterWindowActive] = useState(false);
  const [activeKeySet, setActiveKeySet] = useState<Set<string>>(new Set());

  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const koRemaining = useRef(0);
  const taps = useRef(new Set<string>());
  const keysPressed = useRef<Set<string>>(new Set());
  const gameStateRef = useRef(gameState);
  const countdownRef = useRef(countdown);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    countdownRef.current = countdown;
  }, [countdown]);

  const pressControl = (code: string) => {
    if (pausedRef.current || showLoreRef.current || engineRef.current.isKO) return;
    if (['KeyJ', 'KeyK', 'KeyL', 'KeyW', 'ArrowUp', 'KeyI'].includes(code)) {
      if (countdownRef.current !== null) return;
      taps.current.add(code);
    }
    keysPressed.current.add(code);
    setActiveKeySet(new Set(keysPressed.current));
  };

  useEffect(() => {
    if (paused) pauseDialog.current?.showModal();
    else pauseDialog.current?.close();
    if (paused || showLore || gameState !== 'playing') {
      keysPressed.current.clear();
      taps.current.clear();
      setActiveKeySet(new Set());
      engineRef.current.player.bufferedKey = null;
      engineRef.current.player.bufferTimer = 0;
    }
  }, [paused, showLore, gameState]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      if (showLoreRef.current || gameStateRef.current !== 'playing') return;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) setPaused(value => !value);
        return;
      }
      if (pausedRef.current || e.repeat || (e.code === 'Space' && e.target instanceof Element && e.target.closest('button'))) return;
      if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      pressControl(e.code);
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.code);
      setActiveKeySet(new Set(keysPressed.current));
    };
    const releaseControls = () => {
      if (gameStateRef.current === 'playing' && !showLoreRef.current) setPaused(true);
      taps.current.clear();
      keysPressed.current.clear();
      setActiveKeySet(new Set());
    };
    const handleVisibility = () => { if (document.hidden) releaseControls(); };
    window.addEventListener('blur', releaseControls);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('blur', releaseControls);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  useEffect(() => {
    let animationFrameId: number;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const syncUi = (force = false) => {
      const now = performance.now();
      if (!force && now - lastUiSync < 80) return;
      lastUiSync = now;
      const eng = engineRef.current;
      const isCpuWindup = eng.cpu.attack !== null && eng.cpu.attack.phase === 'windup';
      setCounterWindowActive(isCpuWindup);
      setTelemetryState({ ...telemetryRef.current });
      setUiState({
        playerHealth: eng.player.health,
        playerMaxHealth: eng.player.maxHealth,
        playerStamina: eng.player.stamina,
        playerSuper: eng.player.superMeter,
        playerStun: eng.player.stunMeter,
        playerScore: eng.player.score,
        playerName: eng.player.name,
        playerHeight: eng.player.height,
        cpuHealth: eng.cpu.health,
        cpuMaxHealth: eng.cpu.maxHealth,
        cpuStamina: eng.cpu.stamina,
        cpuSuper: eng.cpu.superMeter,
        cpuStun: eng.cpu.stunMeter,
        cpuScore: eng.cpu.score,
        cpuName: eng.cpu.name,
        cpuHeight: eng.cpu.height,
        timeLeft: eng.timeLeft,
        round: eng.round,
      });
    };

    const update = (time: number) => {
      const rawDt = Math.max(0, Math.min((time - lastTime) / 1000, 0.1));
      lastTime = time;

      if (pausedRef.current || showLoreRef.current) {
        animationFrameId = requestAnimationFrame(update);
        return;
      }
      if (gameStateRef.current === 'playing' && countdownRef.current === null) {
        const eng = engineRef.current;

        if (eng.hitStop > 0) {
          eng.hitStop -= rawDt;
          // Freeze sim during hit-stop; still allow shake decay visually.
          if (eng.screenShake > 0) eng.screenShake -= rawDt * 8;
          if (eng.koFlash > 0) eng.koFlash = Math.max(0, eng.koFlash - rawDt * 2.4);
          // Update particles & shockwaves even during hitStop using unscaled dt (rawDt) (Sakurai fx-005)
          eng.particles = updateParticlePhysics(eng.particles, rawDt);
          eng.impactRings = updateImpactRings(eng.impactRings, rawDt);
          eng.floatTexts = updateFloatTexts(eng.floatTexts, rawDt);
          render(rawDt);
          animationFrameId = requestAnimationFrame(update);
          return;
        }

        const deltaTime = rawDt * eng.timeScale;
        if (eng.isKO) koRemaining.current -= rawDt;
        else eng.timeLeft = Math.max(0, eng.timeLeft - deltaTime);
        if (eng.isKO ? koRemaining.current <= 0 : eng.timeLeft <= 0) {
          syncUi(true);
          handleRoundEnd();
          animationFrameId = requestAnimationFrame(update);
          return;
        }

        if (eng.screenShake > 0) eng.screenShake -= deltaTime * 5;
        if (eng.koFlash > 0) eng.koFlash = Math.max(0, eng.koFlash - rawDt * 2.2);
        if (eng.combo.timer > 0) {
          eng.combo.timer = Math.max(0, eng.combo.timer - deltaTime);
          if (eng.combo.timer === 0) {
            eng.combo.side = null;
            eng.combo.count = 0;
          }
        }
        if (telemetryRef.current.currentGForce > 0) {
          telemetryRef.current.currentGForce = Math.max(
            0,
            telemetryRef.current.currentGForce - deltaTime * 24,
          );
        }

        // The knockout is final. Let the effects play without draining stun or accepting new attacks.
        if (!eng.isKO) {
          for (const code of taps.current) keysPressed.current.add(code);
          eng.player = updateBoxerLogic(eng.player, eng.cpu, keysPressed.current, deltaTime);
          for (const code of taps.current) keysPressed.current.delete(code);
          taps.current.clear();
          eng.cpu = updateCpuLogic(
            eng.cpu,
            eng.player,
            deltaTime,
            settingsRef.current.difficulty,
            settingsRef.current.playMode === 'league'
              ? (OPPONENTS[settingsRef.current.leagueIndex]?.id ?? null)
              : null,
          );

          // Prevent fighters from walking through / overlapping each other while staying in strike range.
          const [sepPlayerX, sepCpuX] = resolveBoxerSeparation(
            eng.player.x,
            eng.cpu.x,
            CANVAS_WIDTH - BOXER_WIDTH,
          );
          eng.player.x = sepPlayerX;
          eng.cpu.x = sepCpuX;
          eng.player.facing = eng.player.x < eng.cpu.x ? 1 : -1;
          eng.cpu.facing = eng.cpu.x < eng.player.x ? 1 : -1;

          checkCollisions();
        }

        eng.particles = updateParticlePhysics(eng.particles, rawDt);
        eng.impactRings = updateImpactRings(eng.impactRings, rawDt);
        eng.floatTexts = updateFloatTexts(eng.floatTexts, rawDt);

        syncUi();
      }

      render(rawDt);
      animationFrameId = requestAnimationFrame(update);
    };

    animationFrameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  useEffect(() => {
    render();
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [gameState]);

  useEffect(() => {
    if (gameState === 'game_over' && prevGameStateRef.current !== 'game_over') {
      if (winner === 'player') {
        playWin();
        haptic('win');
      } else if (winner === 'cpu') {
        playLose();
        haptic('error');
      }

      if (winner === 'player' || winner === 'cpu' || winner === 'draw') {
        const outcome: FightOutcome =
          winner === 'player' ? 'win' : winner === 'cpu' ? 'loss' : 'draw';
        setCareerStats((prev) => {
          const next = recordResult(prev, outcome, difficulty);
          saveStats(next);
          return next;
        });

        if (settingsRef.current.playMode === 'league') {
          const idx = settingsRef.current.leagueIndex;
          setLeague((prev) => {
            if (winner === 'player') {
              const { progress } = applyLeagueWin(prev, idx, engineRef.current.player.score);
              saveLeague(progress);
              return progress;
            }
            const progress = applyLeagueLoss(prev, idx);
            saveLeague(progress);
            return progress;
          });
        }
      }
    }
    prevGameStateRef.current = gameState;
  }, [gameState, winner, difficulty]);

  useEffect(() => {
    if (gameState !== 'game_over') return;

    const handleGameOverKeyDown = (e: KeyboardEvent) => {
      if (showLoreRef.current || e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code !== 'KeyR' && e.target instanceof Element && e.target.closest('button')) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR') {
        e.preventDefault();
        keysPressed.current.clear();
        setActiveKeySet(new Set());
        startFight(playMode, leagueIndex);
      }
    };

    window.addEventListener('keydown', handleGameOverKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleGameOverKeyDown, true);
    };
  }, [gameState, playMode, leagueIndex]);

  const handleRoundEnd = () => {
    if (
      engineRef.current.round >= 3
      || engineRef.current.player.health <= 0
      || engineRef.current.cpu.health <= 0
      || isStunKo(engineRef.current.player.stunMeter)
      || isStunKo(engineRef.current.cpu.stunMeter)
    ) {
      setGameState('game_over');
      determineWinner();
    } else {
      setGameState('round_end');
    }
  };

  const determineWinner = () => {
    const { player, cpu, koReason } = engineRef.current;
    if (player.health <= 0 || isStunKo(player.stunMeter)) {
      setWinner('cpu');
      setWinRoute(isStunKo(player.stunMeter) && player.health > 0 ? 'stun' : 'health');
    } else if (cpu.health <= 0 || isStunKo(cpu.stunMeter)) {
      setWinner('player');
      setWinRoute(
        koReason === 'stun' || (isStunKo(cpu.stunMeter) && cpu.health > 0) ? 'stun' : 'health',
      );
    } else if (player.score > cpu.score) {
      setWinner('player');
      setWinRoute('decision');
    } else if (cpu.score > player.score) {
      setWinner('cpu');
      setWinRoute('decision');
    } else {
      setWinner('draw');
      setWinRoute(null);
    }
  };

  const startFight = (mode: PlayMode, oppIndex?: number) => {
    keysPressed.current.clear();
    setActiveKeySet(new Set());
    setPlayMode(mode);
    setWinRoute(null);
    const idx = oppIndex ?? leagueIndex;
    if (mode === 'league') setLeagueIndex(idx);

    let cpu: Boxer;
    let cpuVisual: CharacterId;
    let tip: string;
    if (mode === 'league') {
      const opp = OPPONENTS[idx] ?? OPPONENTS[0];
      cpu = createCpuFromOpponent(opp.id);
      cpuVisual = opp.visual;
      setCpuCharId(cpuVisual);
      tip = `${opp.name}：${opp.tagline}　「${opp.catchphrases.intro}」`;
    } else {
      const id = cpuCharId === playerCharId ? (playerCharId === 'bear' ? 'bot' : 'bear') : cpuCharId;
      cpu = createBoxer('cpu', id);
      cpuVisual = id;
      setCpuCharId(id);
      tip = '記住：擋對大幅減傷，擋錯幾乎白擋。讀拳套後拉的上／下角標！';
    }

    const player = createBoxer('player', playerCharId);
    engineRef.current = {
      player,
      cpu,
      timeLeft: ROUND_TIME,
      round: 1,
      particles: [],
      impactRings: [],
      screenShake: 0,
      timeScale: 1.0,
      hitStop: 0,
      isKO: false,
      koFlash: 0,
      parryEffect: null,
      habit: emptyHabit(),
      floatTexts: [],
      combo: { side: null, count: 0, timer: 0 },
      koReason: null,
    };
    // Sync HUD immediately — otherwise countdown still shows the previous bout's names/bars.
    setUiState({
      playerHealth: player.health,
      playerMaxHealth: player.maxHealth,
      playerStamina: player.stamina,
      playerSuper: player.superMeter,
      playerStun: player.stunMeter,
      playerScore: 0,
      playerName: player.name,
      playerHeight: 'high',
      cpuHealth: cpu.health,
      cpuMaxHealth: cpu.maxHealth,
      cpuStamina: cpu.stamina,
      cpuSuper: cpu.superMeter,
      cpuStun: cpu.stunMeter,
      cpuScore: 0,
      cpuName: cpu.name,
      cpuHeight: 'high',
      timeLeft: ROUND_TIME,
      round: 1,
    });
    telemetryRef.current = {
      currentGForce: 0,
      peakGForce: 0,
      strikeSpeedMs: 0,
      lastPunchKind: null,
      lastPunchHeight: null,
      kineticRating: '-',
    };
    setTelemetryState({ ...telemetryRef.current });
    setRecentStrikes([]);
    setCounterWindowActive(false);
    setWinner(null);
    setFightTip(tip);
    startCountdown();
  };

  const nextRound = () => {
    const heal = (b: Boxer): Boxer => ({
      ...b,
      health: Math.min(b.health + b.maxHealth * 0.3, b.maxHealth),
      stunMeter: Math.max(0, b.stunMeter * 0.45),
      bodyFatigue: Math.max(0, b.bodyFatigue * 0.5),
      x: b.id === 'player' ? 200 : 600,
      action: Action.IDLE,
      actionTimer: 0,
      thinkTimer: 0.2,
      bufferedKey: null,
      bufferTimer: 0,
      height: 'high',
      facing: b.id === 'player' ? 1 : -1,
      attack: null,
      guardHeight: null,
      feintLeft: 0,
      whooshPlayed: false,
    });
    engineRef.current.player = heal(engineRef.current.player);
    engineRef.current.cpu = heal(engineRef.current.cpu);
    engineRef.current.timeLeft = ROUND_TIME;
    engineRef.current.round += 1;
    engineRef.current.floatTexts = [];
    engineRef.current.parryEffect = null;
    engineRef.current.particles = [];
    engineRef.current.impactRings = [];
    engineRef.current.combo = { side: null, count: 0, timer: 0 };
    engineRef.current.screenShake = 0;
    engineRef.current.timeScale = 1.0;
    engineRef.current.hitStop = 0;
    engineRef.current.isKO = false;
    engineRef.current.koFlash = 0;
    engineRef.current.koReason = null;
    const { player, cpu, round, timeLeft } = engineRef.current;
    setUiState((prev) => ({
      ...prev,
      playerHeight: player.height,
      cpuHeight: cpu.height,
      playerHealth: player.health,
      playerStamina: player.stamina,
      playerStun: player.stunMeter,
      playerName: player.name,
      cpuHealth: cpu.health,
      cpuStamina: cpu.stamina,
      cpuStun: cpu.stunMeter,
      cpuName: cpu.name,
      timeLeft,
      round,
    }));
    startCountdown();
  };

  const startCountdown = () => {
    setGameState('playing');
    setCountdown(3);
  };

  useEffect(() => {
    if (paused || showLore || gameState !== 'playing' || countdown === null) return;
    if (countdown <= 0) {
      playRingBell(1);
      const timer = setTimeout(() => setCountdown(null), 1000);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown, paused, showLore, gameState]);

  useEffect(() => {
    if (paused || showLore || !fightTip || gameState !== 'playing' || countdown !== null) return;
    const timer = setTimeout(() => setFightTip(null), 4200);
    return () => clearTimeout(timer);
  }, [fightTip, gameState, countdown, paused, showLore]);

  const beginAttack = (
    boxer: Boxer,
    kind: 'jab' | 'hook' | 'signature',
    height: Height,
    isSuper = false,
    overrides?: AttackOverrides,
    announce?: string,
  ): Boxer => {
    const attack = startAttack(kind, height, isSuper, overrides);
    const action =
      kind === 'jab' ? Action.JAB : kind === 'hook' ? Action.HOOK : Action.SIGNATURE;
    if (boxer.id === 'player') {
      engineRef.current.habit = recordPlayerHeight(engineRef.current.habit, height);
    }
    playWhoosh();
    if (announce) {
      engineRef.current.floatTexts.push({
        x: boxer.x + BOXER_WIDTH / 2,
        y: boxer.y - 8,
        text: announce,
        life: 1.15,
        color: '#e879f9',
      });
    }
    return {
      ...boxer,
      action,
      actionTimer: attack.profile.windup + attack.profile.active + attack.profile.recovery,
      attack,
      height: attack.height,
      stamina: Math.max(0, boxer.stamina - attack.profile.staminaCost),
      superMeter: isSuper || kind === 'signature' ? 0 : boxer.superMeter,
      whooshPlayed: true,
      guardHeight: null,
    };
  };

  const updateBoxerLogic = (
    boxer: Boxer,
    opponent: Boxer,
    keys: Set<string>,
    dt: number,
  ): Boxer => {
    let next = { ...boxer };
    const move = MOVE_SPEED * next.speed * (dt * 60);
    const stanceLow = lowHeld(keys);
    if (next.action === Action.IDLE || next.action === Action.BLOCK) {
      next.height = stanceLow ? 'low' : 'high';
    }

    if (next.action === Action.IDLE || next.action === Action.BLOCK) {
      const regen = effectiveStaminaRegen(next.staminaRegen, next.bodyFatigue);
      next.stamina = Math.min(next.maxStamina, next.stamina + dt * 35 * regen);
    }
    next.bodyFatigue = tickBodyFatigue(next.bodyFatigue, dt);
    next.stunMeter = tickStun(next.stunMeter, dt, false);

    // Buffer action inputs during recovery or hitstun (~100-120ms window)
    const inHitstun =
      next.action === Action.HIT || next.action === Action.STAGGER;
    const inAttackRecovery =
      next.attack !== null && next.attack.phase === 'recovery';
    const inActionRecovery =
      (next.action === Action.DODGE || next.action === Action.PARRY) &&
      next.actionTimer > 0;

    if (inHitstun || inAttackRecovery || inActionRecovery) {
      // Guard is held, so never consume or replay it as a buffered tap.
      const actionKeys = ['KeyJ', 'KeyK', 'KeyL', 'KeyW', 'ArrowUp', 'KeyI'];
      for (const k of actionKeys) {
        if (keys.has(k)) {
          next.bufferedKey = k === 'ArrowUp' ? 'KeyW' : k;
          next.bufferTimer = INPUT_BUFFER_WINDOW;
          keys.delete(k);
          break;
        }
      }
    }

    if (next.bufferTimer > 0) {
      next.bufferTimer -= dt;
      if (next.bufferTimer <= 0) {
        next.bufferedKey = null;
        next.bufferTimer = 0;
      }
    }

    if (next.attack) {
      const stepped = tickAttack(next.attack, dt);
      next.attack = stepped;
      if (!stepped) {
        next.action = Action.IDLE;
        next.actionTimer = 0;
        next.whooshPlayed = false;
      } else {
        next.actionTimer = Math.max(0.01, next.actionTimer - dt);
      }
      return next;
    }

    if (next.actionTimer > 0) {
      next.actionTimer -= dt;
      if (next.actionTimer <= 0) {
        next.action = Action.IDLE;
        next.guardHeight = null;
      }
    }

    if (next.action === Action.KO || next.action === Action.HIT || next.action === Action.STAGGER) {
      return next;
    }

    if (next.action === Action.IDLE || next.action === Action.BLOCK) {
      if (keys.has('KeyA') || keys.has('ArrowLeft')) next.x -= move;
      if (keys.has('KeyD') || keys.has('ArrowRight')) next.x += move;
      next.x = Math.max(0, Math.min(CANVAS_WIDTH - BOXER_WIDTH, next.x));
      next.facing = next.x < opponent.x ? 1 : -1;
    }

    const buffered = next.bufferedKey;
    const wantsKey = (k: string) => keys.has(k) || buffered === k;
    const wantsDodge = () => wantsKey('KeyW') || keys.has('ArrowUp');

    // Resolve guard release before consuming a punch tapped in the same frame.
    if (next.action === Action.BLOCK && !keys.has('KeyS')) {
      next.action = Action.IDLE;
      next.guardHeight = null;
    }

    if (next.action === Action.IDLE) {
      const height: Height = stanceLow ? 'low' : 'high';
      // Consume discrete action keys so holding does not turbo-fire (feel + anti jab-spam).
      if (wantsKey('KeyJ') && next.stamina >= 10) {
        keys.delete('KeyJ');
        next.bufferedKey = null;
        next.bufferTimer = 0;
        next = beginAttack(next, 'jab', height);
      } else if (wantsKey('KeyK') && next.stamina >= 25) {
        keys.delete('KeyK');
        next.bufferedKey = null;
        next.bufferTimer = 0;
        next = beginAttack(next, 'hook', height);
      } else if (wantsKey('KeyL') && next.superMeter >= 100) {
        keys.delete('KeyL');
        next.bufferedKey = null;
        next.bufferTimer = 0;
        playGoal();
        const sig = getCharacter(next.characterId);
        next = beginAttack(next, 'signature', height, true, undefined, sig.signatureName);
      } else if (wantsKey('KeyS')) {
        next.bufferedKey = null;
        next.bufferTimer = 0;
        next.action = Action.BLOCK;
        next.guardHeight = height;
        next.height = height;
      } else if (wantsDodge() && next.stamina >= NEUTRAL_DODGE_STAMINA) {
        keys.delete('KeyW');
        keys.delete('ArrowUp');
        next.bufferedKey = null;
        next.bufferTimer = 0;
        next.action = Action.DODGE;
        next.actionTimer = NEUTRAL_DODGE_TIMER;
        next.stamina -= NEUTRAL_DODGE_STAMINA;
        playDodge();
      } else if (wantsKey('KeyI') && next.stamina >= NEUTRAL_PARRY_STAMINA) {
        keys.delete('KeyI');
        next.bufferedKey = null;
        next.bufferTimer = 0;
        next.action = Action.PARRY;
        next.actionTimer = NEUTRAL_PARRY_TIMER;
        next.stamina -= NEUTRAL_PARRY_STAMINA;
        next.guardHeight = height;
        next.height = height;
      }
    } else if (next.action === Action.BLOCK) {
      if (wantsDodge() && next.stamina >= GUARD_CANCEL_DODGE_STAMINA) {
        // Guard-to-Dodge cancel cleanly with small stamina/startup tradeoff
        keys.delete('KeyW');
        keys.delete('ArrowUp');
        next.bufferedKey = null;
        next.bufferTimer = 0;
        next.action = Action.DODGE;
        next.actionTimer = GUARD_CANCEL_DODGE_TIMER;
        next.stamina -= GUARD_CANCEL_DODGE_STAMINA;
        next.guardHeight = null;
        playDodge();
      } else if (wantsKey('KeyI') && next.stamina >= GUARD_CANCEL_PARRY_STAMINA) {
        // Guard-to-Parry cancel cleanly with small stamina tradeoff
        keys.delete('KeyI');
        next.bufferedKey = null;
        next.bufferTimer = 0;
        const height: Height = stanceLow ? 'low' : 'high';
        next.action = Action.PARRY;
        next.actionTimer = GUARD_CANCEL_PARRY_TIMER;
        next.stamina -= GUARD_CANCEL_PARRY_STAMINA;
        next.guardHeight = height;
        next.height = height;
      } else {
        next.guardHeight = stanceLow ? 'low' : 'high';
        next.height = next.guardHeight;
      }
    }

    return next;
  };

  const updateCpuLogic = (
    boxer: Boxer,
    opponent: Boxer,
    dt: number,
    diff: Difficulty,
    opponentId: OpponentId | null,
  ): Boxer => {
    let next = { ...boxer };
    const style = resolveStyle(diff, opponentId);

    if (next.action === Action.IDLE || next.action === Action.BLOCK) {
      const regen = effectiveStaminaRegen(next.staminaRegen, next.bodyFatigue);
      next.stamina = Math.min(next.maxStamina, next.stamina + dt * 30 * regen);
    }
    next.bodyFatigue = tickBodyFatigue(next.bodyFatigue, dt);
    next.stunMeter = tickStun(next.stunMeter, dt, false);

    // Feint: cancel jab wind-up into block mid-tell.
    if (next.feintLeft > 0 && next.attack && next.attack.phase === 'windup') {
      next.feintLeft -= dt;
      if (next.feintLeft <= 0) {
        next.attack = null;
        next.action = Action.BLOCK;
        next.actionTimer = 0.4;
        next.guardHeight = preferredCpuGuard(next, opponent);
        next.height = next.guardHeight;
        next.whooshPlayed = false;
        return next;
      }
    }

    if (next.attack) {
      const stepped = tickAttack(next.attack, dt);
      next.attack = stepped;
      if (!stepped) {
        next.action = Action.IDLE;
        next.actionTimer = 0;
        next.whooshPlayed = false;
      } else {
        next.actionTimer = Math.max(0.01, next.actionTimer - dt);
      }
      next.x = Math.max(0, Math.min(CANVAS_WIDTH - BOXER_WIDTH, next.x));
      return next;
    }

    if (next.actionTimer > 0) {
      next.actionTimer -= dt;
      if (next.actionTimer <= 0) {
        next.action = Action.IDLE;
        next.guardHeight = null;
      }
    }
    if (next.action === Action.KO || next.action === Action.HIT || next.action === Action.STAGGER) {
      return next;
    }

    const dist = Math.abs(next.x - opponent.x);
    next.facing = next.x < opponent.x ? 1 : -1;

    const oppInWindup = Boolean(opponent.attack && opponent.attack.phase === 'windup');
    const oppAttacking =
      opponent.action === Action.JAB
      || opponent.action === Action.HOOK
      || opponent.action === Action.SIGNATURE
      || oppInWindup;
    const urgent = oppAttacking && dist < 130 && next.action === Action.IDLE;

    next.thinkTimer -= dt;
    if (!urgent && next.thinkTimer > 0 && next.action !== Action.IDLE) {
      next.x = Math.max(0, Math.min(CANVAS_WIDTH - BOXER_WIDTH, next.x));
      return next;
    }
    if (!urgent && next.thinkTimer > 0 && next.action === Action.IDLE) {
      if (dist > style.preferredDist + 40) {
        next.x +=
          (opponent.x > next.x ? 1 : -1) *
          MOVE_SPEED *
          next.speed *
          style.moveSpeed *
          0.6 *
          (dt * 60);
      }
      next.x = Math.max(0, Math.min(CANVAS_WIDTH - BOXER_WIDTH, next.x));
      return next;
    }

    if (next.action === Action.IDLE || urgent) {
      const intent = decideCpuIntent({
        dist,
        stamina: next.stamina,
        superMeter: next.superMeter,
        opponentAction: oppInWindup ? 'WINDUP' : opponent.action,
        opponentHeight: opponent.attack?.height ?? opponent.height,
        opponentInWindup: oppInWindup,
        lastHitHeight: next.lastHitTaken,
        habit: engineRef.current.habit,
        difficulty: diff,
        opponentId,
      });

      if (intent.type === 'move') {
        const toward = opponent.x > next.x ? 1 : -1;
        next.x +=
          toward *
          intent.dir *
          MOVE_SPEED *
          next.speed *
          intent.speed *
          (dt * 60);
        next.thinkTimer = nextThinkDelay(style, Math.random) * 0.45;
      } else if (intent.type === 'act') {
        if (intent.clearSuper) playGoal();
        if (intent.action === 'JAB' || intent.action === 'HOOK' || intent.action === 'SIGNATURE') {
          const kind =
            intent.action === 'JAB' ? 'jab' : intent.action === 'HOOK' ? 'hook' : 'signature';
          let overrides: AttackOverrides | undefined;
          let announce: string | undefined;
          if (kind === 'signature' && opponentId) {
            const sig = getOpponent(opponentId).signature;
            overrides = {
              windup: sig.windup,
              height: sig.height,
              unblockable: sig.unblockable,
              bodyFatigue: sig.height === 'low' ? 0.28 : 0.08,
              stunBuild: sig.height === 'high' ? 40 : 8,
            };
            announce = sig.name;
          }
          next = beginAttack(
            next,
            kind,
            overrides?.height ?? intent.height,
            Boolean(intent.clearSuper) || kind === 'signature',
            overrides,
            announce,
          );
          // Longer cancel window so feints are readable, not a blink.
          if (intent.feint) next.feintLeft = 0.16 + Math.random() * 0.14;
        } else if (intent.action === 'BLOCK') {
          next.action = Action.BLOCK;
          next.actionTimer = 0.4 + Math.random() * 0.25;
          next.guardHeight = intent.height;
          next.height = intent.height;
        } else if (intent.action === 'DODGE') {
          next.action = Action.DODGE;
          next.actionTimer = 0.3;
          next.stamina = Math.max(0, next.stamina - intent.staminaCost);
          playDodge();
        } else if (intent.action === 'PARRY') {
          next.action = Action.PARRY;
          next.actionTimer = 0.2;
          next.stamina = Math.max(0, next.stamina - intent.staminaCost);
          next.guardHeight = intent.height;
          next.height = intent.height;
        }
        next.thinkTimer = nextThinkDelay(style, Math.random);
      } else {
        next.thinkTimer = nextThinkDelay(style, Math.random);
      }
    }

    next.x = Math.max(0, Math.min(CANVAS_WIDTH - BOXER_WIDTH, next.x));
    return next;
  };

  const preferredCpuGuard = (cpu: Boxer, player: Boxer): Height => {
    if (player.attack) return player.attack.height;
    return cpu.lastHitTaken ?? 'high';
  };

  const pushFloat = (x: number, y: number, text: string, color: string, vy = -0.6) => {
    engineRef.current.floatTexts.push({ x, y, text, life: 1, color, vy });
  };

  const checkCollisions = () => {
    if (engineRef.current.isKO) return;
    const { player, cpu } = engineRef.current;

    const spawnParticles = (x: number, y: number, color: string, isSuper = false) => {
      const count = isSuper ? 20 : 8;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * (isSuper ? 15 : 8) + 2;
        engineRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1.0 + Math.random() * 0.5,
          color,
          kind: 'debris',
        });
      }
    };

    const spawnCounterSparks = (x: number, y: number) => {
      // Radiant golden/red counter impact spark lines radiating outward (Sakurai gameplay-core-001)
      const sparkCount = 18;
      const colors = ['#f59e0b', '#fbbf24', '#ef4444', '#f87171', '#fde047', '#dc2626'];
      for (let i = 0; i < sparkCount; i++) {
        const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const speed = Math.random() * 10 + 12;
        engineRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.7 + Math.random() * 0.4,
          color: colors[i % colors.length]!,
          kind: 'spark',
          lineLength: Math.random() * 12 + 14,
          lineWidth: Math.random() * 1.5 + 2.5,
        });
      }
      for (let i = 0; i < 10; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 7 + 3;
        engineRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.8 + Math.random() * 0.4,
          color: Math.random() > 0.5 ? '#f59e0b' : '#ef4444',
          kind: 'debris',
        });
      }
    };

    const processHit = (attacker: Boxer, defender: Boxer) => {
      if (!attacker.attack || attacker.attack.phase !== 'active' || attacker.attack.resolved) {
        return null;
      }

      const reach = attacker.attack.kind === 'jab' ? 80 : 70;
      const attackerHandX = attacker.facing === 1 ? attacker.x + BOXER_WIDTH : attacker.x;
      const inRange =
        attacker.facing === 1
          ? attackerHandX + reach >= defender.x && attackerHandX <= defender.x + BOXER_WIDTH
          : attackerHandX - reach <= defender.x + BOXER_WIDTH && attackerHandX >= defender.x;

      if (!inRange) return null;

      const outcome = resolveHit({
        attack: attacker.attack,
        attackerPower: attacker.power,
        defenderGuarding: defender.action === Action.BLOCK,
        defenderGuardHeight: defender.guardHeight ?? defender.height,
        defenderDodging: defender.action === Action.DODGE,
        defenderParrying: defender.action === Action.PARRY,
        defenderParryHeight: defender.guardHeight ?? defender.height,
        defenderAttacking: Boolean(defender.attack && defender.attack.phase !== 'recovery'),
      });

      const markedAttack = { ...attacker.attack, resolved: true };
      const hitY =
        attacker.attack.height === 'high' ? defender.y + 20 : defender.y + BOXER_HEIGHT * 0.55;

      if (outcome.type === 'dodged') {
        playDodge();
        pushFloat(defender.x + BOXER_WIDTH / 2, hitY, '閃！', '#86efac');
        if (defender.id === 'player') {
          setRecentStrikes((prev) => [
            {
              id: `${Date.now()}-${Math.random()}`,
              timestamp: Date.now(),
              kind: attacker.attack?.kind ?? 'jab',
              height: attacker.attack?.height ?? 'high',
              outcome: 'dodged',
              gForce: 0,
              damage: 0,
            },
            ...prev.slice(0, 3),
          ]);
        }
        return {
          attackerUpdate: { attack: markedAttack },
          defenderUpdate: {},
        };
      }

      if (outcome.type === 'parry') {
        playParry();
        haptic('success', 0.85);
        spawnParticles(attackerHandX, hitY, '#60a5fa', true);
        engineRef.current.impactRings.push({
          x: defender.x + BOXER_WIDTH / 2,
          y: hitY,
          life: 1,
          maxRadius: 72,
          color: '#60a5fa',
          lineWidth: 4.5,
        });
        engineRef.current.screenShake = 0.85;
        engineRef.current.hitStop = HIT_STOP_LIGHT;
        engineRef.current.parryEffect = {
          x: defender.x + BOXER_WIDTH / 2,
          y: defender.y - 20,
          life: 1.0,
          text: '撥招！',
        };
        pushFloat(defender.x + BOXER_WIDTH / 2, hitY - 12, '撥招！', '#93c5fd');
        if (defender.id === 'player') {
          setRecentStrikes((prev) => [
            {
              id: `${Date.now()}-${Math.random()}`,
              timestamp: Date.now(),
              kind: attacker.attack?.kind ?? 'jab',
              height: attacker.attack?.height ?? 'high',
              outcome: 'parry',
              gForce: 0,
              damage: 0,
            },
            ...prev.slice(0, 3),
          ]);
        }
        return {
          attackerUpdate: {
            attack: null,
            action: Action.STAGGER,
            actionTimer: outcome.staggerTime,
            whooshPlayed: false,
          },
          defenderUpdate: {
            stamina: Math.min(defender.maxStamina, defender.stamina + outcome.staminaBonus),
            superMeter: Math.min(100, defender.superMeter + outcome.superBonus),
            action: Action.IDLE,
            actionTimer: 0,
            attack: null,
          },
        };
      }

      if (outcome.type === 'hit') {
        const gResult = calculatePunchGForce(
          attacker.attack.kind,
          attacker.power,
          attacker.attack.isSuper,
          outcome.isCounter,
        );

        if (attacker.id === 'player') {
          telemetryRef.current = {
            currentGForce: gResult.gForce,
            peakGForce: Math.max(telemetryRef.current.peakGForce, gResult.gForce),
            strikeSpeedMs: gResult.speedMs,
            lastPunchKind: attacker.attack.kind,
            lastPunchHeight: attacker.attack.height,
            kineticRating: gResult.rating,
          };
          setRecentStrikes((prev) => [
            {
              id: `${Date.now()}-${Math.random()}`,
              timestamp: Date.now(),
              kind: attacker.attack?.kind ?? 'jab',
              height: attacker.attack?.height ?? 'high',
              outcome: outcome.isCounter
                ? 'counter'
                : outcome.blocked
                  ? outcome.guardCorrect === false
                    ? 'wrong_guard'
                    : 'blocked'
                  : 'hit',
              gForce: gResult.gForce,
              damage: outcome.damage,
            },
            ...prev.slice(0, 3),
          ]);
        }

        const strength = Math.min(1, outcome.damage / 18);
        if (outcome.isCounter) playCounterCrunch();
        else if (outcome.blocked && outcome.guardCorrect) playBlock();
        else if (outcome.blocked && outcome.guardCorrect === false) playWrongBlock();
        else playImpact(outcome.isSuper ? 1 : 0.35 + strength);

        if (outcome.isCounter) haptic('impact', 1.25);
        else if (outcome.isSuper) haptic('impact', 1.15);
        else if (outcome.blocked) haptic('tap', 0.4);
        else haptic('impact', 0.55 + strength * 0.35);

        const newHealth = Math.max(0, defender.health - outcome.damage);
        const newStun = applyStun(defender.stunMeter, outcome.stunGain);
        const newFatigue = Math.min(0.7, defender.bodyFatigue + outcome.bodyFatigue);
        const stunKo = isStunKo(newStun);
        const dead = newHealth <= 0 || stunKo;

        if (newStun >= 70 && defender.stunMeter < 70) playStunWarn();

        // Update combo streak on unblocked hits
        if (!outcome.blocked) {
          const c = engineRef.current.combo;
          if (c.side === attacker.id && c.timer > 0) {
            c.count += 1;
          } else {
            c.side = attacker.id;
            c.count = 1;
          }
          c.timer = 2.4;
        }

        const hitX = (attackerHandX + (defender.x + BOXER_WIDTH / 2)) / 2;
        if (outcome.isCounter) {
          spawnCounterSparks(hitX, hitY);
          engineRef.current.impactRings.push({
            x: hitX,
            y: hitY,
            life: 1,
            maxRadius: 84,
            color: '#fbbf24',
            lineWidth: 5,
          });
          engineRef.current.screenShake = 1.4;
        } else {
          spawnParticles(
            hitX,
            hitY,
            outcome.blocked ? '#94a3b8' : outcome.isSuper ? '#f0abfc' : '#ffffff',
            outcome.isSuper,
          );
          engineRef.current.impactRings.push({
            x: hitX,
            y: hitY,
            life: 1,
            maxRadius: outcome.isSuper ? 78 : outcome.blocked ? 34 : 52,
            color: outcome.isSuper
              ? '#e879f9'
              : outcome.blocked
                ? (outcome.guardCorrect === false ? '#fb923c' : '#94a3b8')
                : '#fef08a',
            lineWidth: outcome.isSuper ? 4.5 : outcome.blocked ? 2.5 : 3.5,
          });
          engineRef.current.screenShake = outcome.isSuper ? 1.15 : outcome.blocked ? 0.25 : 0.55;
        }

        let hitStopDuration = outcome.isSuper
          ? HIT_STOP_HEAVY
          : outcome.blocked
            ? HIT_STOP_LIGHT * 0.5
            : HIT_STOP_LIGHT + strength * 0.04;
        if (outcome.isCounter) {
          hitStopDuration += 0.06; // extra +60ms hitstop (Sakurai fx-005 / gameplay-core-001)
        }
        engineRef.current.hitStop = hitStopDuration;

        const dmgInt = Math.max(1, Math.round(outcome.damage));
        const defCx = defender.x + BOXER_WIDTH / 2;
        if (outcome.isCounter) {
          pushFloat(defCx, hitY - 30, `💥 COUNTER -${dmgInt}`, '#fbbf24', -2.2);
        } else if (outcome.blocked && outcome.guardCorrect === false) {
          pushFloat(defCx, hitY - 12, `擋錯 -${dmgInt}`, '#fb923c', -1.2);
        } else if (outcome.blocked && outcome.guardCorrect) {
          pushFloat(defCx, hitY - 8, `擋 -${dmgInt}`, '#cbd5e1', -0.9);
        } else if (!outcome.blocked && attacker.attack.height === 'high') {
          pushFloat(defCx, hitY - 14, `-${dmgInt} 暈+`, '#fde047', -1.3);
        } else if (!outcome.blocked && attacker.attack.height === 'low') {
          pushFloat(defCx, hitY - 10, `-${dmgInt} 耗氣`, '#fdba74', -1.2);
        }

        // Tactile hit knockback (modest so fighters stay in crisp strike range)
        const knockback = outcome.blocked
          ? (outcome.guardCorrect ? 2 : 4)
          : outcome.isCounter || outcome.isSuper
            ? 14
            : attacker.attack.kind === 'hook'
              ? 8
              : 4;
        const pushedX = Math.max(
          0,
          Math.min(CANVAS_WIDTH - BOXER_WIDTH, defender.x + attacker.facing * knockback),
        );

        return {
          attackerUpdate: {
            attack: markedAttack,
            score: attacker.score + outcome.score,
            superMeter: Math.min(100, attacker.superMeter + (outcome.blocked ? 2 : 10)),
          },
          defenderUpdate: {
            x: pushedX,
            health: newHealth,
            stunMeter: newStun,
            bodyFatigue: newFatigue,
            lastHitTaken: attacker.attack.height,
            action: dead ? Action.KO : outcome.blocked ? defender.action : Action.HIT,
            actionTimer: dead ? 2.0 : 0.22,
            attack: dead || !outcome.blocked ? null : defender.attack,
            superMeter: Math.min(100, defender.superMeter + outcome.damage * 0.5),
          },
          koReason: stunKo && newHealth > 0 ? ('stun' as const) : ('health' as const),
        };
      }

      return {
        attackerUpdate: { attack: markedAttack },
        defenderUpdate: {},
      };
    };

    const playerHit = processHit(player, cpu);
    if (playerHit) {
      engineRef.current.cpu = { ...cpu, ...playerHit.defenderUpdate };
      engineRef.current.player = { ...player, ...playerHit.attackerUpdate };
      if (
        (engineRef.current.cpu.health <= 0 || isStunKo(engineRef.current.cpu.stunMeter))
        && !engineRef.current.isKO
      ) {
        engineRef.current.koReason = playerHit.koReason ?? 'health';
        triggerKO();
      }
    }

    const cpuHit = processHit(engineRef.current.cpu, engineRef.current.player);
    if (cpuHit) {
      engineRef.current.player = { ...engineRef.current.player, ...cpuHit.defenderUpdate };
      engineRef.current.cpu = { ...engineRef.current.cpu, ...cpuHit.attackerUpdate };
      if (
        (engineRef.current.player.health <= 0 || isStunKo(engineRef.current.player.stunMeter))
        && !engineRef.current.isKO
      ) {
        engineRef.current.koReason = cpuHit.koReason ?? 'health';
        triggerKO();
      }
    }
  };

  const triggerKO = () => {
    engineRef.current.isKO = true;
    engineRef.current.koFlash = 1.0;
    keysPressed.current.clear();
    taps.current.clear();
    setActiveKeySet(new Set());
    engineRef.current.timeScale = 0.28;
    engineRef.current.screenShake = 2.0;
    engineRef.current.hitStop = HIT_STOP_KO;
    playImpact(1);
    playRingBell(2);
    haptic('impact', 1.25);

    const { player, cpu } = engineRef.current;
    const koVictim =
      player.health <= 0 || isStunKo(player.stunMeter) ? player : cpu;
    engineRef.current.impactRings.push({
      x: koVictim.x + BOXER_WIDTH / 2,
      y: koVictim.y + BOXER_HEIGHT * 0.4,
      life: 1,
      maxRadius: 150,
      color: '#ef4444',
      lineWidth: 6,
    });
    for (let i = 0; i < 50; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 20 + 5;
      engineRef.current.particles.push({
        x: koVictim.x + BOXER_WIDTH / 2,
        y: koVictim.y + BOXER_HEIGHT / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 2.0,
        color: i % 3 === 0 ? '#fde047' : '#ef4444',
      });
    }

    koRemaining.current = 3.5 - HIT_STOP_KO;
  };

  const render = (dt = 1 / 60) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fx = fxMultiplier();
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.save();
    if (engineRef.current.screenShake > 0 && fx > 0) {
      const amt = engineRef.current.screenShake * 12 * fx;
      ctx.translate(Math.random() * amt - amt / 2, Math.random() * amt - amt / 2);
    }

    const RING_HORIZON_Y = 268;
    const skyImg = ringSkyImage();
    if (skyImg.complete && skyImg.naturalWidth > 0) {
      ctx.drawImage(skyImg, 0, 0, CANVAS_WIDTH, RING_HORIZON_Y + 4);
      const skyTint = ctx.createLinearGradient(0, 0, 0, RING_HORIZON_Y);
      skyTint.addColorStop(0, 'rgba(8, 13, 28, 0.16)');
      skyTint.addColorStop(0.65, 'rgba(10, 18, 36, 0.28)');
      skyTint.addColorStop(1, 'rgba(8, 14, 28, 0.42)');
      ctx.fillStyle = skyTint;
      ctx.fillRect(0, 0, CANVAS_WIDTH, RING_HORIZON_Y + 4);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, CANVAS_WIDTH, RING_HORIZON_Y + 4);
    }

    const floorImg = ringFloorImage();
    if (floorImg.complete && floorImg.naturalWidth > 0) {
      ctx.drawImage(floorImg, 0, RING_HORIZON_Y, CANVAS_WIDTH, CANVAS_HEIGHT - RING_HORIZON_Y);
      const matGlow = ctx.createLinearGradient(0, RING_HORIZON_Y, 0, CANVAS_HEIGHT);
      matGlow.addColorStop(0, 'rgba(15, 23, 42, 0.25)');
      matGlow.addColorStop(0.4, 'rgba(15, 23, 42, 0.04)');
      matGlow.addColorStop(1, 'rgba(2, 6, 23, 0.32)');
      ctx.fillStyle = matGlow;
      ctx.fillRect(0, RING_HORIZON_Y, CANVAS_WIDTH, CANVAS_HEIGHT - RING_HORIZON_Y);
    } else {
      const floor = ctx.createLinearGradient(0, RING_HORIZON_Y, 0, CANVAS_HEIGHT);
      floor.addColorStop(0, '#334155');
      floor.addColorStop(1, '#1e293b');
      ctx.fillStyle = floor;
      ctx.fillRect(0, RING_HORIZON_Y, CANVAS_WIDTH, CANVAS_HEIGHT - RING_HORIZON_Y);
    }

    // Back ring ropes with underside shadow & crisp highlight
    const ropeYs = [174, 212, 250];
    for (const ry of ropeYs) {
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.65)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, ry + 2);
      ctx.lineTo(CANVAS_WIDTH, ry + 2);
      ctx.stroke();

      const ropeGrad = ctx.createLinearGradient(0, ry - 2, 0, ry + 2);
      ropeGrad.addColorStop(0, '#f8fafc');
      ropeGrad.addColorStop(0.55, '#cbd5e1');
      ropeGrad.addColorStop(1, '#64748b');
      ctx.strokeStyle = ropeGrad;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(CANVAS_WIDTH, ry);
      ctx.stroke();
    }

    // Left red corner post & right blue corner post turnbuckles
    const drawCornerPost = (px: number, primary: string, highlight: string) => {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.fillRect(px - 2, 152, 22, 128);
      const postGrad = ctx.createLinearGradient(px, 152, px + 18, 152);
      postGrad.addColorStop(0, highlight);
      postGrad.addColorStop(0.45, primary);
      postGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = postGrad;
      ctx.fillRect(px, 152, 18, 126);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(px - 2, 148, 22, 6);
      ctx.restore();
    };
    drawCornerPost(8, '#e11d48', '#fb7185');
    drawCornerPost(CANVAS_WIDTH - 26, '#2563eb', '#60a5fa');

    // Subtle strike-range engagement bracket on the mat when fighters are within punch reach
    const pCenterX = engineRef.current.player.x + BOXER_WIDTH / 2;
    const cCenterX = engineRef.current.cpu.x + BOXER_WIDTH / 2;
    const boxerDist = Math.abs(engineRef.current.player.x - engineRef.current.cpu.x);
    if (!engineRef.current.isKO && boxerDist <= 136) {
      const intensity = Math.max(0.25, 1 - boxerDist / 160);
      ctx.save();
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.42 * intensity})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(pCenterX, GROUND_Y + 3);
      ctx.lineTo(cCenterX, GROUND_Y + 3);
      ctx.stroke();
      ctx.restore();
    }

    const paint = (b: Boxer, corner: 'red' | 'blue', opponentId?: string) => {
      drawToyBoxer(ctx, {
        x: b.x,
        y: b.y,
        facing: b.facing,
        action: b.action,
        actionTimer: b.actionTimer,
        character: getCharacter(b.characterId),
        height: b.attack?.height ?? b.height,
        attack: b.attack,
        stunRatio: b.stunMeter / 100,
        opponentId,
        corner,
      });
    };

    const liveOpponentId =
      settingsRef.current.playMode === 'league'
        ? OPPONENTS[settingsRef.current.leagueIndex]?.id
        : undefined;
    paint(engineRef.current.player, 'red');
    paint(engineRef.current.cpu, 'blue', liveOpponentId);

    // Expanding radial impact shockwave rings at exact punch collision points
    for (const ring of engineRef.current.impactRings) {
      const prog = 1 - Math.max(0, Math.min(1, ring.life));
      const r = 10 + prog * ring.maxRadius;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ring.life));
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1, ring.lineWidth * ring.life);
      ctx.shadowColor = ring.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
      ctx.stroke();
      if (ring.life > 0.65) {
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = (ring.life - 0.65) * 1.8;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, 8 + prog * 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (engineRef.current.parryEffect) {
      const p = engineRef.current.parryEffect;
      ctx.save();
      ctx.strokeStyle = `rgba(96, 165, 250, ${p.life})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 50, (1 - p.life) * 120, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '900 38px "Anton", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#60a5fa';
      const s = 1 + (1 - p.life) * 0.45;
      ctx.scale(s, s);
      ctx.lineWidth = 5;
      ctx.strokeStyle = `rgba(15, 23, 42, ${p.life * 0.9})`;
      ctx.strokeText(p.text, p.x / s, (p.y - (1.0 - p.life) * 80) / s);
      ctx.fillStyle = `rgba(255, 255, 255, ${p.life})`;
      ctx.fillText(p.text, p.x / s, (p.y - (1.0 - p.life) * 80) / s);
      ctx.restore();
      p.life -= 0.03 * (dt * 60);
      if (p.life <= 0) engineRef.current.parryEffect = null;
    }

    drawCounterSparkLines(ctx, engineRef.current.particles);
    engineRef.current.particles.forEach((p) => {
      if (p.kind !== 'spark') {
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.min(1, Math.max(0, p.life));
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });

    // High-contrast dark-outlined floating damage & combat callouts
    engineRef.current.floatTexts.forEach((t) => {
      ctx.save();
      ctx.globalAlpha = Math.min(1, Math.max(0, t.life));
      if (t.text.includes('COUNTER')) {
        ctx.font = '900 22px "Anton", sans-serif';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 12;
      } else {
        ctx.font = '900 18px sans-serif';
      }
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    });

    // Arcade combo counter banner when 2+ consecutive clean strikes connect
    const combo = engineRef.current.combo;
    if (combo.side && combo.count >= 2 && combo.timer > 0) {
      const isPlayerCombo = combo.side === 'player';
      const cx = isPlayerCombo ? 94 : CANVAS_WIDTH - 94;
      const cy = 62;
      const alpha = Math.min(1, combo.timer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'italic 900 26px "Anton", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
      const comboText = `${combo.count} HIT!`;
      ctx.strokeText(comboText, cx, cy);
      ctx.fillStyle = isPlayerCombo ? '#fbbf24' : '#fb7185';
      ctx.fillText(comboText, cx, cy);
      ctx.font = 'bold 11px sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeText(isPlayerCombo ? '連擊壓制' : '對手連擊', cx, cy + 16);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(isPlayerCombo ? '連擊壓制' : '對手連擊', cx, cy + 16);
      ctx.restore();
    }

    ctx.restore();

    // Subtle critical-stun / low-HP pulsing danger vignette around canvas edges
    const playerHpRatio = engineRef.current.player.health / Math.max(1, engineRef.current.player.maxHealth);
    const danger =
      !engineRef.current.isKO
      && gameStateRef.current === 'playing'
      && (engineRef.current.player.stunMeter >= 70 || playerHpRatio <= 0.25);
    if (danger && fx > 0) {
      const pulse = 0.16 + 0.1 * Math.sin(performance.now() / 160);
      const vig = ctx.createRadialGradient(
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2,
        CANVAS_WIDTH * 0.28,
        CANVAS_WIDTH / 2,
        CANVAS_HEIGHT / 2,
        CANVAS_WIDTH * 0.62,
      );
      vig.addColorStop(0, 'rgba(225, 29, 72, 0)');
      vig.addColorStop(1, `rgba(225, 29, 72, ${pulse * fx})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // Crisp white/gold KO impact flash
    if (engineRef.current.koFlash > 0 && fx > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 250, 235, ${engineRef.current.koFlash * 0.45 * fx})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.restore();
    }

    if (engineRef.current.isKO) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.font = 'bold 96px "Anton", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
      ctx.shadowBlur = 24;
      ctx.shadowColor = '#ef4444';
      const label = engineRef.current.koReason === 'stun' ? '頭擊ＫＯ！' : 'K.O.!';
      ctx.strokeText(label, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
      ctx.fillStyle = '#ef4444';
      ctx.fillText(label, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
      ctx.restore();
    }
  };

  const playerHpPct = (uiState.playerHealth / Math.max(1, uiState.playerMaxHealth)) * 100;
  const cpuHpPct = (uiState.cpuHealth / Math.max(1, uiState.cpuMaxHealth)) * 100;

  const winRouteLabel =
    winRoute === 'stun'
      ? '頭擊ＫＯ'
      : winRoute === 'health'
        ? '體力擊倒'
        : winRoute === 'decision'
          ? '判定勝'
          : null;

  const opponentIntel = getOpponentTacticalIntel(
    playMode === 'league' ? activeOpponent.id : null,
    cpuCharId,
  );

  const coachHint = getLiveMasterCoachHint({
    playerHealth: uiState.playerHealth,
    playerMaxHealth: uiState.playerMaxHealth,
    playerStamina: uiState.playerStamina,
    playerStun: uiState.playerStun,
    playerSuper: uiState.playerSuper,
    playerBodyFatigue: engineRef.current.player.bodyFatigue,
    cpuHealth: uiState.cpuHealth,
    cpuMaxHealth: uiState.cpuMaxHealth,
    cpuStamina: uiState.cpuStamina,
    cpuStun: uiState.cpuStun,
    cpuSuper: uiState.cpuSuper,
    cpuIsWindup: counterWindowActive,
    cpuIsSignature: Boolean(
      engineRef.current.cpu.attack &&
        engineRef.current.cpu.attack.isSuper &&
        engineRef.current.cpu.attack.phase === 'windup',
    ),
    cpuHeight: uiState.cpuHeight,
    cpuStaggered: engineRef.current.cpu.action === Action.STAGGER,
    opponentIntel,
  });

  return (
    <div data-menu={gameState === 'menu'} className="boxing-shell min-h-screen bg-neutral-950 text-white font-sans selection:bg-blue-500/30 overflow-x-hidden">
      <dialog ref={pauseDialog} aria-labelledby="boxing-pause" onCancel={() => setPaused(false)}
        className="m-auto w-72 rounded-2xl border border-white/20 bg-slate-900 p-6 text-center text-white backdrop:bg-black/75">
        <h2 id="boxing-pause" className="mb-4 text-xl font-black">比賽暫停</h2>
        <button className="mb-2 w-full rounded-xl bg-amber-300 py-3 font-bold text-black" onClick={() => setPaused(false)}>繼續比賽</button>
        <button className="w-full rounded-xl bg-slate-700 py-3" onClick={() => {
          setPaused(false);
          setFightTip(null);
          setCountdown(null);
          setGameState('menu');
        }}>返回選單</button>
      </dialog>
      <BackToMenu onBackToTitle={gameState !== 'menu' ? () => { setPaused(false); setCountdown(null); setFightTip(null); setGameState('menu'); } : undefined} />
      {beltOpen && <BeltRing characterId={playerCharId} onClose={() => setBeltOpen(false)} />}
      {practiceOpen && <ReadingRing characterId={playerCharId} onClose={() => setPracticeOpen(false)} />}
      {showFirstRun && <FirstRunGuide onClose={() => setShowFirstRun(false)} />}
      {showLore && (
        <OriginLoreModal dossier={TOY_BOXING_LORE} onClose={() => setShowLore(false)} />
      )}
      <header aria-label="比賽計分板" className="boxing-hud max-w-7xl mx-auto p-4 sm:p-6 flex flex-col gap-4 md:flex-row md:justify-between md:items-center border-b border-white/10">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
          <img
            src={characterPortraitUrl(playerCharId)}
            alt=""
            className="rounded-xl shadow-lg shrink-0 w-11 h-11 object-cover border border-white/10"
            draggable={false}
          />
          <div className="flex flex-col gap-1 min-w-0 flex-1">
            <h2 className="text-sm font-bold uppercase tracking-widest text-blue-400 truncate">
              {uiState.playerName}
              <span className="ml-2 text-[10px] text-neutral-400 normal-case tracking-normal">
                {uiState.playerHeight === 'high' ? '上段' : '下段'}
              </span>
            </h2>
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-full max-w-48 h-3 bg-neutral-800 rounded-full overflow-hidden border border-white/5">
                <motion.div className="h-full bg-emerald-500" animate={{ width: `${playerHpPct}%` }} />
              </div>
              <span className="text-xs font-mono w-8 shrink-0">{Math.ceil(uiState.playerHealth)}</span>
            </div>
            <div className="flex gap-2 max-w-48" aria-label="耐力、暈眩、必殺">
              <div className="flex-1 min-w-0">
                <p className="text-[9px] leading-none text-amber-200/80 mb-0.5">耐力</p>
                <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden" title="耐力">
                  <motion.div className="h-full bg-amber-400" animate={{ width: `${uiState.playerStamina}%` }} />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[9px] leading-none text-yellow-200/80 mb-0.5">暈眩</p>
                <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden" title="暈眩">
                  <motion.div
                    className="h-full bg-yellow-400"
                    animate={{ width: `${uiState.playerStun}%` }}
                  />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[9px] leading-none text-fuchsia-200/80 mb-0.5">必殺</p>
                <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden" title="必殺">
                  <motion.div
                    className={`h-full ${uiState.playerSuper >= 100 ? 'bg-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.8)]' : 'bg-fuchsia-800'}`}
                    animate={{ width: `${uiState.playerSuper}%` }}
                  />
                </div>
              </div>
            </div>
            <p className="text-lg sm:text-xl font-black mt-1 tracking-tighter italic">
              分數：{uiState.playerScore}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-center shrink-0 self-center">
          <div className="flex items-center gap-2 text-amber-400 mb-1">
            <Trophy className="w-4 h-4" />
            <span className="text-xs font-bold tracking-widest">第 {uiState.round} 回合</span>
          </div>
          <div className="text-[10px] text-neutral-500 mb-1 uppercase tracking-widest">
            {playMode === 'league' ? leagueTitle() : DIFFICULTY_LABELS[difficulty]}
          </div>
          <div className="bg-neutral-900 px-4 sm:px-6 py-2 rounded-2xl border border-white/10 flex items-center gap-3 shadow-inner">
            <Timer className="w-5 h-5 text-neutral-500" />
            <span className="text-2xl sm:text-3xl font-black font-mono tabular-nums">
              {Math.floor(uiState.timeLeft / 60)}:
              {String(Math.min(59, Math.max(0, Math.floor(uiState.timeLeft % 60)))).padStart(2, '0')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowLore(true)}
            className="mt-2 inline-flex min-w-[44px] justify-center min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-900/60 touch-manipulation"
            aria-label="文化源流與玩法圖鑑"
            title="文化源流與玩法圖鑑"
          >
            <span>📜</span>
            <span className="hidden sm:inline">文化與玩法圖鑑</span>
          </button>
          {gameState === 'playing' && (
            <button type="button" className="mt-2 min-h-[44px] min-w-[44px] rounded-xl bg-amber-300 px-3 text-sm font-bold text-black"
              onClick={() => setPaused(true)} title="暫停 (P / Esc)">暫停</button>
          )}
        </div>

        <div className="flex items-center gap-3 sm:gap-4 text-right min-w-0 flex-1 md:justify-end">
          <div className="flex flex-col gap-1 text-right items-end min-w-0 flex-1">
            <h2 className="text-sm font-bold uppercase tracking-widest text-red-400 truncate max-w-full">
              {uiState.cpuName}
              <span className="ml-2 text-[10px] text-neutral-400 normal-case tracking-normal">
                {uiState.cpuHeight === 'high' ? '上段' : '下段'}
              </span>
            </h2>
            <div className="flex items-center gap-2 flex-row-reverse min-w-0 w-full justify-start">
              <div className="w-full max-w-48 h-3 bg-neutral-800 rounded-full overflow-hidden border border-white/5">
                <motion.div className="h-full bg-rose-500" animate={{ width: `${cpuHpPct}%` }} />
              </div>
              <span className="text-xs font-mono w-8 shrink-0">{Math.ceil(uiState.cpuHealth)}</span>
            </div>
            <div className="flex gap-2 flex-row-reverse max-w-48 ml-auto" aria-label="耐力、暈眩、必殺">
              <div className="flex-1 min-w-0">
                <p className="text-[9px] leading-none text-amber-200/80 mb-0.5 text-right">耐力</p>
                <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                  <motion.div className="h-full bg-amber-400" animate={{ width: `${uiState.cpuStamina}%` }} />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[9px] leading-none text-yellow-200/80 mb-0.5 text-right">暈眩</p>
                <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                  <motion.div className="h-full bg-yellow-400" animate={{ width: `${uiState.cpuStun}%` }} />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[9px] leading-none text-fuchsia-200/80 mb-0.5 text-right">必殺</p>
                <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                  <motion.div
                    className={`h-full ${uiState.cpuSuper >= 100 ? 'bg-fuchsia-400 shadow-[0_0_8px_rgba(232,121,249,0.8)]' : 'bg-fuchsia-800'}`}
                    animate={{ width: `${uiState.cpuSuper}%` }}
                  />
                </div>
              </div>
            </div>
            <p className="text-lg sm:text-xl font-black mt-1 tracking-tighter italic">
              分數：{uiState.cpuScore}
            </p>
          </div>
          <img
            src={characterPortraitUrl(playMode === 'league' ? activeOpponent.id : cpuCharId)}
            alt=""
            className="rounded-xl shadow-lg shrink-0 w-11 h-11 object-cover border border-white/10"
            draggable={false}
          />
        </div>
      </header>

      <main className="w-full mt-4 sm:mt-6 px-1 sm:px-4 relative">
        <RingCockpit
          inBout={gameState === 'playing'}
          leftWing={
            <RedCornerTelemetry
              telemetry={telemetryState}
              stamina={uiState.playerStamina}
              bodyFatigue={engineRef.current.player.bodyFatigue}
              stun={uiState.playerStun}
              counterWindowActive={counterWindowActive}
              recentStrikes={recentStrikes}
              playerCharId={playerCharId}
            />
          }
          rightWing={
            <BlueCornerDossier
              intel={opponentIntel}
              coachHint={coachHint}
              leagueCount={league.clearedCount}
              totalOpponents={OPPONENTS.length}
              playMode={playMode}
            />
          }
          mobileTicker={
            <MobileTacticalTicker
              telemetry={telemetryState}
              counterWindowActive={counterWindowActive}
              coachHint={coachHint}
            />
          }
          keypadHud={<EsportsKeypadHud activeKeys={activeKeySet} />}
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            aria-label="玩具拳擊擂台" className="w-full max-w-full h-auto block"
          />

          <AnimatePresence>
            {countdown !== null && (
              <motion.div
                key="countdown"
                initial={{ scale: 2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
              >
                <span className="text-[clamp(3rem,13vw,8rem)] font-black italic text-amber-500 drop-shadow-[0_0_20px_rgba(245,158,11,0.5)]">
                  {countdown > 0 ? countdown : 'FIGHT!'}
                </span>
              </motion.div>
            )}

            {fightTip && gameState === 'playing' && countdown === null && (
              <motion.div
                key="fight-tip"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="absolute top-3 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:max-w-lg pointer-events-none z-10"
              >
                <p className="rounded-xl border border-amber-400/40 bg-black/75 px-3 py-2 text-center text-xs sm:text-sm text-amber-100 shadow-lg">
                  {fightTip}
                </p>
              </motion.div>
            )}

            {gameState === 'menu' && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="boxing-menu flex flex-col items-center p-4 sm:p-8"
              >
                <h1 className="text-4xl sm:text-6xl font-black italic tracking-tighter mb-2 uppercase text-center">
                  玩具<span className="text-amber-400">拳擊</span>
                </h1>
                <p className="text-neutral-400 max-w-lg mb-3 text-center text-sm">
                  觀察拳套的位置，選擇上段或下段。
                </p>

                <button className="belt-gate" type="button" aria-haspopup="dialog" onClick={() => setBeltOpen(true)}>
                  <b>拳王生涯</b><span>三座擂台　慢動作反擊　→</span>
                </button>
                <div className="boxing-mode-switch flex gap-2 mb-4">
                  <button
                    type="button"
                    aria-pressed={menuTab === 'league'} onClick={() => setMenuTab('league')}
                    className={cn(
                      'px-4 py-2 rounded-xl text-sm font-black tracking-wider border min-h-[44px]',
                      menuTab === 'league'
                        ? 'bg-amber-500 text-black border-amber-300'
                        : 'bg-neutral-900 border-white/10 text-neutral-300',
                    )}
                  >
                    聯賽階梯
                  </button>
                  <button
                    type="button"
                    aria-pressed={menuTab === 'free'} onClick={() => setMenuTab('free')}
                    className={cn(
                      'px-4 py-2 rounded-xl text-sm font-black tracking-wider border min-h-[44px]',
                      menuTab === 'free'
                        ? 'bg-blue-600 text-white border-blue-400'
                        : 'bg-neutral-900 border-white/10 text-neutral-300',
                    )}
                  >
                    自由對戰
                  </button>
                  <button type="button" onClick={() => setPracticeOpen(true)} className="rounded-xl border border-cyan-400/60 bg-cyan-950 px-3 py-2 text-sm font-black text-cyan-100 min-h-[44px]">讀招短擂台</button>
                </div>

                <section aria-label="本場對陣" className="boxing-matchup">
                  <div className="boxing-faceoff">
                    <div><img alt="" src={characterPortraitUrl(playerCharId)} /><strong>{getCharacter(playerCharId).name}</strong></div>
                    <span aria-label="對上">VS</span>
                    <div><img alt="" src={characterPortraitUrl(menuTab === 'league' ? activeOpponent.id : cpuCharId)} /><strong>{menuTab === 'league' ? activeOpponent.name : getCharacter(cpuCharId).name}</strong></div>
                  </div>
                  <button type="button" className="boxing-start" onClick={() => startFight(menuTab, leagueIndex)}>
                    <Play aria-hidden="true" size={18} fill="currentColor" />{menuTab === 'league' ? '挑戰聯賽' : '開始對戰'}
                  </button>
                </section>

                <div className="w-full max-w-2xl mb-4">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-2">
                    你的玩具
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CHARACTERS.map((c) => (
                      <CharCard
                        key={c.id}
                        c={c}
                        selected={playerCharId === c.id}
                        onSelect={() => {
                          setPlayerCharId(c.id);
                          if (cpuCharId === c.id) setCpuCharId(c.id === 'bot' ? 'bear' : 'bot');
                        }}
                      />
                    ))}
                  </div>
                </div>

                {menuTab === 'league' ? (
                  <div className="w-full max-w-2xl mb-4">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500">
                        {leagueTitle()}
                      </h3>
                      <p className="text-xs text-amber-300/90">
                        進度 {league.clearedCount}/{OPPONENTS.length}
                        {isLeagueComplete(league) ? ' · 全數通關！' : ''}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {OPPONENTS.map((opp, index) => {
                        const unlocked = isOpponentUnlocked(index, league.clearedCount);
                        const cleared = Boolean(league.cleared[opp.id]);
                        const selected = leagueIndex === index;
                        return (
                          <button
                            key={opp.id}
                            type="button"
                            aria-pressed={selected} disabled={!unlocked}
                            onClick={() => unlocked && setLeagueIndex(index)}
                            className={cn(
                              'rounded-2xl border p-3 text-left transition-all min-h-[44px]',
                              !unlocked && 'opacity-45 cursor-not-allowed',
                              selected && unlocked
                                ? 'border-amber-400 bg-amber-500/15'
                                : 'border-white/10 bg-neutral-900/80',
                            )}
                          >
                            <div className="flex gap-3 items-start">
                              <img
                                src={characterPortraitUrl(opp.id)}
                                alt=""
                                className="w-12 h-12 rounded-lg object-cover border border-white/10"
                                draggable={false}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-black">
                                    {unlocked ? opp.name : '？？？'}
                                  </span>
                                  {cleared && (
                                    <span className="text-[10px] text-emerald-400 font-bold">已擊敗</span>
                                  )}
                                </div>
                                <p className="text-[11px] text-neutral-400 mt-0.5">
                                  {unlocked ? opp.tagline : '打贏前一位解鎖'}
                                </p>
                                {unlocked && (
                                  <p className="text-[10px] text-fuchsia-300/90 mt-1">
                                    招牌：{opp.signature.name} · {opp.signature.blurb}
                                  </p>
                                )}
                                {unlocked && (
                                  <p className="text-[10px] text-neutral-500 mt-0.5 italic">
                                    「{opp.catchphrases.taunt}」
                                  </p>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="w-full max-w-2xl mb-4">
                      <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-2">
                        對手造型
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {CHARACTERS.map((c) => (
                          <CharCard
                            key={`cpu-${c.id}`}
                            c={c}
                            selected={cpuCharId === c.id}
                            onSelect={() => {
                              if (c.id === playerCharId) return;
                              setCpuCharId(c.id);
                            }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="w-full max-w-md mb-4">
                      <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-2 text-center">
                        難度
                      </h3>
                      <div className="flex gap-2 justify-center">
                        {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={difficulty === d} onClick={() => chooseDifficulty(d)}
                            className={cn(
                              'px-4 py-2 rounded-xl text-sm font-black uppercase tracking-wider border transition-all min-h-[44px]',
                              difficulty === d
                                ? 'bg-amber-500 text-black border-amber-300'
                                : 'bg-neutral-900 border-white/10 text-neutral-300 hover:border-white/30',
                            )}
                          >
                            {DIFFICULTY_LABELS[d]}
                          </button>
                        ))}
                      </div>
                      <p className="mt-2 text-center text-sm text-amber-300/90 font-medium">
                        {DIFFICULTY_BLURBS[difficulty]}
                      </p>
                      <p className="text-center text-xs text-neutral-500 mt-1">
                        連勝 {careerMode.winStreak} · 最佳 {careerMode.bestWinStreak} · 勝{' '}
                        {careerMode.wins} · 負 {careerMode.losses}
                      </p>
                    </div>

                  </>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowFirstRun(true)}
                    className="px-4 py-3 rounded-2xl text-sm font-bold tracking-wider border border-white/15 text-neutral-300 hover:border-blue-400/50 hover:text-blue-200 transition-all min-h-[44px] touch-manipulation"
                  >
                    操作教學
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLore(true)}
                    className="px-4 py-3 rounded-2xl text-sm font-bold tracking-wider border border-rose-400/40 bg-rose-950/60 text-rose-200 hover:border-rose-400/70 hover:bg-rose-900/60 transition-all min-h-[44px] touch-manipulation"
                    aria-label="文化源流與玩法圖鑑"
                  >
                    📜 文化源流與圖鑑
                  </button>
                </div>
              </motion.div>
            )}

            {gameState === 'round_end' && (
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="absolute inset-0 bg-black/60 backdrop-blur-md flex flex-col items-center justify-center"
              >
                <h2 className="text-5xl font-black italic mb-2">第 {uiState.round} 回合結束</h2>
                <p className="text-neutral-300 mb-8">準備下一回合…</p>
                <button
                  type="button"
                  onClick={nextRound}
                  className="px-8 py-4 bg-amber-500 text-black rounded-2xl font-black tracking-widest hover:bg-amber-400 transition-all min-h-[44px]"
                >
                  下一回合
                </button>
              </motion.div>
            )}

            {gameState === 'game_over' && (
              <ResultOverlay
                title={
                  winner === 'player'
                    ? `${uiState.playerName} 獲勝！`
                    : winner === 'cpu'
                      ? `${uiState.cpuName} 獲勝`
                      : '平手'
                }
                variant={winner === 'player' ? 'win' : winner === 'cpu' ? 'lose' : 'neutral'}
                stats={[
                  { label: uiState.playerName, value: uiState.playerScore },
                  { label: uiState.cpuName, value: uiState.cpuScore },
                  ...(winRouteLabel ? [{ label: '勝利方式', value: winRouteLabel }] : []),
                  {
                    label: playMode === 'league' ? '聯賽進度' : '難度',
                    value:
                      playMode === 'league'
                        ? `${league.clearedCount}/${OPPONENTS.length}`
                        : DIFFICULTY_LABELS[difficulty],
                  },
                  { label: '連勝', value: careerMode.winStreak },
                  { label: '最佳連勝', value: careerMode.bestWinStreak },
                ]}
                onPrimary={() => {
                  keysPressed.current.clear();
                  setActiveKeySet(new Set());
                  startFight(playMode, leagueIndex);
                }}
                primaryLabel="再來一局 (Space)"
                onSecondary={() => {
                  setFightTip(null);
                  setGameState('menu');
                }}
                secondaryLabel="回到主選單"
              />
            )}
          </AnimatePresence>
        </RingCockpit>

        {gameState === 'playing' && (
          <div className={`boxing-controls ${touchControlsWrapClass} mt-4`}>
            <div className="flex gap-2 justify-center w-full">
              <TouchButton
                className="boxing-pad"
                label="←"
                ariaLabel="向左"
                onPress={() => pressControl('KeyA')}
                onRelease={() => {
                  keysPressed.current.delete('KeyA');
                  setActiveKeySet(new Set(keysPressed.current));
                }}
              />
              <TouchButton
                className="boxing-pad"
                label="→"
                ariaLabel="向右"
                onPress={() => pressControl('KeyD')}
                onRelease={() => {
                  keysPressed.current.delete('KeyD');
                  setActiveKeySet(new Set(keysPressed.current));
                }}
              />
              <TouchButton
                className="boxing-pad"
                label="下段"
                ariaLabel="下段（按住）"
                onPress={() => pressControl('ArrowDown')}
                onRelease={() => {
                  keysPressed.current.delete('ArrowDown');
                  setActiveKeySet(new Set(keysPressed.current));
                }}
                accent
              />
            </div>
            <div className="flex flex-wrap gap-2 justify-center w-full">
              <TouchButton
                className="boxing-pad"
                label="刺拳"
                ariaLabel="刺拳"
                onPress={() => pressControl('KeyJ')}
                onRelease={() => {
                  keysPressed.current.delete('KeyJ');
                  setActiveKeySet(new Set(keysPressed.current));
                }}
              />
              <TouchButton
                className="boxing-pad"
                label="勾拳"
                ariaLabel="勾拳"
                onPress={() => pressControl('KeyK')}
                onRelease={() => {
                  keysPressed.current.delete('KeyK');
                  setActiveKeySet(new Set(keysPressed.current));
                }}
              />
              <TouchButton
                className="boxing-pad"
                label="格擋"
                ariaLabel="格擋（依段）"
                onPress={() => pressControl('KeyS')}
                onRelease={() => {
                  keysPressed.current.delete('KeyS');
                  setActiveKeySet(new Set(keysPressed.current));
                }}
              />
              <TouchButton
                className="boxing-pad"
                label="閃避"
                ariaLabel="閃避"
                onPress={() => pressControl('KeyW')}
                onRelease={() => {
                  keysPressed.current.delete('KeyW');
                  setActiveKeySet(new Set(keysPressed.current));
                }}
              />
              <TouchButton
                className="boxing-pad"
                label="撥招"
                ariaLabel="撥招（須對段）"
                onPress={() => pressControl('KeyI')}
                onRelease={() => {
                  keysPressed.current.delete('KeyI');
                  setActiveKeySet(new Set(keysPressed.current));
                }}
              />
              <TouchButton
                className="boxing-pad"
                label="招牌"
                ariaLabel="招牌拳"
                onPress={() => pressControl('KeyL')}
                onRelease={() => {
                  keysPressed.current.delete('KeyL');
                  setActiveKeySet(new Set(keysPressed.current));
                }}
                accent
              />
            </div>
          </div>
        )}
      </main>

      <footer className="max-w-5xl mx-auto mt-12 pb-12 text-center text-neutral-600 text-xs tracking-[0.2em]">
        玩具拳擊 · 雙翼冠軍拳擊環場座艙 · 聯賽金腰帶天梯
      </footer>
    </div>
  );
}
