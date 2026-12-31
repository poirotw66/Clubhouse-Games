import { Festival, FestivalGate } from './components/Festival';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { COIN_CASCADE_LORE } from '@clubhouse/shared/lore/puzzleStrategy';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { shake } from '@clubhouse/shared/juice';
import { GameCanvas } from './components/GameCanvas';
import {
  CASCADE_MIN,
  COST,
  DROP_COOLDOWN_TICKS,
  FIXED_DT,
  SHELF_LEN,
  SHELF_W,
  TIMING_WAVE_MAX,
  WALL_X0,
  WALL_X1,
} from './game/constants';
import {
  createRun,
  dropTimingQuality,
  isWindingDown,
  pusherDirection,
  step,
  triangleWave,
} from './game/engine';
import {
  dailyChallengeFor,
  dailyStreak,
  evaluateDailyClear,
  loadDailyProgress,
  recordDailyAttempt,
  saveDailyProgress,
  todayDateKey,
  type DailyChallenge,
  type DailyProgress,
} from './game/daily';
import {
  MODE_PACK,
  applyModeResult,
  continueModeIndex,
  evaluateModeGoal,
  isModeUnlocked,
  loadModeProgress,
  modeAt,
  modeById,
  modeCount,
  modeCreateOptions,
  modeIndexOf,
  saveModeProgress,
  type ModeProgress,
} from './game/modes';
import {
  COIN_SETS,
  SPECIAL_UNLOCKS,
  applyRunToMeta,
  coinSetById,
  isCoinSetUnlocked,
  isSpecialUnlocked,
  loadMetaProgress,
  milestoneDefs,
  saveMetaProgress,
  setActiveCoinSet,
  type CoinSetId,
  type MetaProgress,
} from './game/progress';
import { randomSeedCode } from './game/rng';
import {
  TABLE_PACK,
  isTableUnlocked,
  tableById,
  type TableId,
} from './game/tables';
import type { PlayerInput, RunState } from './game/types';
import * as audio from './audio';
import {
  INITIAL_FEVER_STATE,
  FEVER_DURATION_SEC,
  addFeverCharge,
  activateFever,
  stepFeverState,
  computeCliffDanger,
  type FeverState,
} from './game/fever';
import * as feverAudio from './feverAudio';

type Screen = 'menu' | 'playing' | 'festival';
type Special = PlayerInput['special'];
type MenuPanel = null | 'modes' | 'tables' | 'collection' | 'daily';

const BEST_KEY = 'coin-cascade:best';
const BEST_CASCADE_KEY = 'coin-cascade:best-cascade';

const SPECIAL_LABEL: Record<Special, string> = {
  normal: '一般幣',
  heavy: '重幣',
  ball: '滾珠',
  vibrate: '震動',
  magnet: '磁吸',
};

function cascadeLabel(size: number): string {
  if (size >= 8) return `雪崩 x${size}！`;
  if (size >= 5) return `大連鎖 x${size}！`;
  return `連鎖 x${size}！`;
}

function timingHint(tick: number, physics: RunState['config']['physics']): string {
  const q = dropTimingQuality(tick, physics);
  if (q === 'perfect') return '完美時機';
  if (q === 'good') return '尚可';
  return '推程中';
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (): void => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function readBestScore(): number {
  try {
    const n = Number(localStorage.getItem(BEST_KEY) ?? 0);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function readBestCascade(): number {
  try {
    const n = Number(localStorage.getItem(BEST_CASCADE_KEY) ?? 0);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export default function App(): React.ReactElement {
  const [screen, setScreen] = useState<Screen>('menu');
  const [paused, setPaused] = useState(false);
  const [best, setBest] = useState(0);
  const [newRecord, setNewRecord] = useState(false);
  const [bestCascade, setBestCascade] = useState(0);
  const [modeProgress, setModeProgress] = useState<ModeProgress>(() => loadModeProgress());
  const [meta, setMeta] = useState<MetaProgress>(() => loadMetaProgress());
  const [dailyProgress, setDailyProgress] = useState<DailyProgress>(() => loadDailyProgress());
  const [menuPanel, setMenuPanel] = useState<MenuPanel>(null);
  const [showLore, setShowLore] = useState(false);
  const [selectedTable, setSelectedTable] = useState<TableId>('classic');
  const [special, setSpecial] = useState<Special>('normal');
  const [hud, setHud] = useState<RunState | null>(null);
  const [fever, setFever] = useState<FeverState>(INITIAL_FEVER_STATE);
  const [banner, setBanner] = useState<{
    text: string;
    key: number;
    tone: 'fever' | 'jackpot' | 'avalanche' | 'cascade' | 'perfect';
  } | null>(null);
  const [rimPulseKey, setRimPulseKey] = useState(0);
  const [earnToast, setEarnToast] = useState<string | null>(null);
  const [fiendPush, setFiendPush] = useState(false);
  const fiendPushRef = useRef(false);

  const toggleFiendsPush = useCallback(() => {
    const currentBalance = stateRef.current?.creditsRemaining ?? 0;
    if (currentBalance < 20) return;
    const next = !fiendPushRef.current;
    fiendPushRef.current = next;
    setFiendPush(next);
    if (next) {
      audio.playHeavyCascadeRumble(1.2);
    }
  }, []);

  useEffect(() => {
    if (fiendPush && hud && hud.creditsRemaining < 20) {
      fiendPushRef.current = false;
      setFiendPush(false);
    }
  }, [fiendPush, hud]);

  const reducedMotion = useReducedMotion();
  useEffect(() => {
    audio.setAudioReducedMotion(reducedMotion);
  }, [reducedMotion]);

  const stateRef = useRef<RunState | null>(null);
  const activeModeIdRef = useRef<string | null>(null);
  const activeDailyRef = useRef<DailyChallenge | null>(null);
  const modeResultAppliedRef = useRef<string | null>(null);
  const specialRef = useRef<Special>('normal');
  const feverRef = useRef<FeverState>(INITIAL_FEVER_STATE);
  const lastDangerTeeterRef = useRef(0);
  const chuteXRef = useRef<number>(SHELF_W / 2);
  const dropRequestRef = useRef(false);
  const isPointerAimingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const rafRef = useRef(0);
  const accRef = useRef(0);
  const lastRef = useRef(0);
  const teeterSlowRef = useRef(0);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = surfaceRef;

  const today = todayDateKey();
  const todayChallenge = useMemo(() => dailyChallengeFor(today), [today]);
  const todayRecord = dailyProgress.records.find((r) => r.dateKey === today);
  const streak = dailyStreak(dailyProgress, today);

  const triggerFeverManually = useCallback(() => {
    if (paused) return;
    if (feverRef.current.charge >= 100 && !feverRef.current.active) {
      feverRef.current = activateFever(feverRef.current);
      feverAudio.playFeverFanfare();
      feverAudio.startFeverMusic();
      setBanner({ text: '⚡ 狂熱超頻啟動！2X 雙倍狂潮 ⚡', key: performance.now(), tone: 'fever' });
      setRimPulseKey((k) => k + 1);
      setFever({ ...feverRef.current });
    }
  }, [paused]);

  useEffect(() => {
    if (paused) {
      feverAudio.stopFeverMusic();
    } else if (feverRef.current.active && screen === 'playing') {
      feverAudio.startFeverMusic();
    }
  }, [paused, screen]);

  useEffect(() => {
    setBest(readBestScore());
    setBestCascade(readBestCascade());
  }, []);

  // Keep selected table on an unlocked one.
  useEffect(() => {
    const table = tableById(selectedTable);
    if (
      table &&
      !isTableUnlocked(table, meta.tokens, modeProgress.clearedCount, meta.unlockedTables)
    ) {
      setSelectedTable('classic');
    }
  }, [meta, modeProgress.clearedCount, selectedTable]);

  const activeCoinSet = coinSetById(meta.activeCoinSet) ?? COIN_SETS[0]!;
  const selectedTableDef = tableById(selectedTable) ?? TABLE_PACK[0]!;

  const beginRun = useCallback((state: RunState, modeId: string | null, daily: DailyChallenge | null) => {
    activeModeIdRef.current = modeId;
    activeDailyRef.current = daily;
    modeResultAppliedRef.current = null;
    setNewRecord(false);
    dropRequestRef.current = false;
    isPointerAimingRef.current = false;
    activePointerIdRef.current = null;
    teeterSlowRef.current = 0;
    stateRef.current = state;
    setHud(state);
    feverRef.current = INITIAL_FEVER_STATE;
    setFever(INITIAL_FEVER_STATE);
    feverAudio.stopFeverMusic();
    lastDangerTeeterRef.current = 0;
    setSpecial('normal');
    specialRef.current = 'normal';
    fiendPushRef.current = false;
    setFiendPush(false);
    chuteXRef.current = SHELF_W / 2;
    accRef.current = 0;
    lastRef.current = performance.now();
    setPaused(false);
    setBanner(null);
    setRimPulseKey(0);
    setEarnToast(null);
    setMenuPanel(null);
    setScreen('playing');
  }, []);

  const startRun = useCallback(() => {
    beginRun(createRun(randomSeedCode(), { tableId: selectedTable }), null, null);
  }, [beginRun, selectedTable]);

  const startMode = useCallback(
    (modeId: string) => {
      const mode = modeById(modeId);
      if (!mode) return;
      beginRun(
        createRun(mode.seedCode, { ...modeCreateOptions(mode), tableId: 'classic' }),
        mode.id,
        null,
      );
    },
    [beginRun],
  );

  const startDaily = useCallback(() => {
    const challenge = dailyChallengeFor(todayDateKey());
    beginRun(
      createRun(challenge.seedCode, {
        tableId: challenge.tableId,
        startingCredits: challenge.startingCredits,
        clearScore: challenge.targetScore,
        isDaily: true,
        modeId: null,
      }),
      null,
      challenge,
    );
  }, [beginRun]);

  const retryCurrent = useCallback(() => {
    const modeId = activeModeIdRef.current;
    const daily = activeDailyRef.current;
    if (modeId) startMode(modeId);
    else if (daily) startDaily();
    else startRun();
  }, [startMode, startDaily, startRun]);

  const packTotal = modeCount();
  const packContinue = continueModeIndex(modeProgress.clearedCount);
  const packSubtitle = useMemo(() => {
    if (modeProgress.clearedCount >= packTotal) return `已完成 ${packTotal}/${packTotal}`;
    if (modeProgress.clearedCount > 0) {
      const next = MODE_PACK[packContinue];
      return `進度 ${modeProgress.clearedCount}/${packTotal}・下一關 ${next?.name ?? ''}`;
    }
    return `六關可刷・進度 0/${packTotal}`;
  }, [modeProgress.clearedCount, packContinue, packTotal]);

  // ── Keyboard ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (!paused) return;
    dropRequestRef.current = false;
    isPointerAimingRef.current = false;
    activePointerIdRef.current = null;
  }, [paused]);

  // Leaving the game is a pause, never an invitation to spend a life offscreen.
  useEffect(() => {
    if (screen !== 'playing') return;
    const pauseAway = () => {
      if (stateRef.current?.phase !== 'playing') return;
      dropRequestRef.current = false;
      isPointerAimingRef.current = false;
      activePointerIdRef.current = null;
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
    if (screen !== 'playing') return;
    const toggleSpecial = (s: Special): void => {
      if (s === 'magnet' && !isSpecialUnlocked('magnet', meta)) return;
      const costMultiplier = fiendPushRef.current ? 2 : 1;
      if (COST[s] * costMultiplier > (stateRef.current?.creditsRemaining ?? 0)) return;
      const next = specialRef.current === s ? 'normal' : s;
      specialRef.current = next;
      setSpecial(next);
    };
    const down = (e: KeyboardEvent): void => {
      if (stateRef.current?.phase !== 'playing') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      if (e.metaKey || e.ctrlKey || e.altKey || target?.isContentEditable ||
          (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) setPaused((p) => !p);
        return;
      }
      if (paused) return;
      if (e.code === 'KeyM') {
        e.preventDefault();
        const nextMute = !audio.isMuted();
        audio.setMuted(nextMute);
        feverAudio.setFeverAudioMuted(nextMute);
        return;
      }
      if (e.code === 'KeyF') {
        e.preventDefault();
        triggerFeverManually();
        return;
      }
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        chuteXRef.current = Math.max(WALL_X0, chuteXRef.current - 14);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        chuteXRef.current = Math.min(WALL_X1, chuteXRef.current + 14);
      } else if (e.code === 'Space') {
        e.preventDefault();
        dropRequestRef.current = true;
      } else if (e.code === 'Digit1') {
        toggleSpecial('heavy');
      } else if (e.code === 'Digit2') {
        toggleSpecial('ball');
      } else if (e.code === 'Digit3') {
        toggleSpecial('vibrate');
      } else if (e.code === 'Digit4') {
        toggleSpecial('magnet');
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [screen, meta, triggerFeverManually, paused]);

  // ── Fixed-timestep loop ───────────────────────────────────────────────────

  useEffect(() => {
    if (screen !== 'playing') return;

    let hudClock = 0;
    const frame = (now: number): void => {
      rafRef.current = requestAnimationFrame(frame);
      const s = stateRef.current;
      if (!s) return;

      let dtReal = Math.min(0.25, (now - lastRef.current) / 1000);
      lastRef.current = now;
      if (paused || s.phase !== 'playing') return;

      const anyTeetering = s.coins.some((c) => c.teeterSince >= 0);
      if (anyTeetering && !reducedMotion) {
        teeterSlowRef.current = Math.min(18, teeterSlowRef.current + 1);
      } else {
        teeterSlowRef.current = Math.max(0, teeterSlowRef.current - 1);
      }
      if (teeterSlowRef.current > 0) dtReal *= 0.45;

      accRef.current += dtReal;
      let next = s;
      let budget = 8;
      while (accRef.current >= FIXED_DT && budget-- > 0) {
        accRef.current -= FIXED_DT;
        const wantedDrop = dropRequestRef.current;
        const isFiendActive = fiendPushRef.current && next.creditsRemaining >= 20;
        const input: PlayerInput = {
          dropX: chuteXRef.current,
          drop: wantedDrop,
          special: specialRef.current,
          fiendPush: isFiendActive,
          feverActive: feverRef.current.active,
        };
        dropRequestRef.current = false;
        next = step(next, input, FIXED_DT);

        const ev = next.events;
        const chargeMult = isFiendActive ? 2 : 1;
        if (wantedDrop && !ev.rejectedDrop && !ev.shook) {
          audio.playDrop();
          const q = dropTimingQuality(next.pusherTick ?? next.tick, next.config.physics);
          if (q === 'perfect') {
            feverRef.current = addFeverCharge(feverRef.current, 15 * chargeMult);
          } else if (q === 'good') {
            feverRef.current = addFeverCharge(feverRef.current, 5 * chargeMult);
          }
        }
        if (ev.fallen.length > 0) {
          const simultaneous = ev.fallen.filter((f) => f.kind !== 'trigger').length;
          if (simultaneous > 0) audio.playCoinFall(simultaneous);
        }
        if (ev.cascadeFinalized >= CASCADE_MIN) {
          audio.playCascade(ev.cascadeFinalized);
          if (ev.cascadeFinalized >= 4) audio.playAvalancheRoar(ev.cascadeFinalized / 4);
          if (ev.cascadeFinalized >= 6) {
            const shakeIntensity = Math.min(2.4, 1.6 + (ev.cascadeFinalized - 6) * 0.4);
            shake(canvasRef.current, shakeIntensity);
            audio.playHeavyCascadeRumble(shakeIntensity);
          }
          feverRef.current = addFeverCharge(
            feverRef.current,
            (16 + (ev.cascadeFinalized - 3) * 6) * chargeMult,
          );
          if (feverRef.current.active) {
            feverRef.current = {
              ...feverRef.current,
              feverCascades: feverRef.current.feverCascades + 1,
            };
          }
          setBanner({
            text: feverRef.current.active
              ? `${cascadeLabel(ev.cascadeFinalized)} (狂熱 2X)`
              : cascadeLabel(ev.cascadeFinalized),
            key: next.tick,
            tone: ev.cascadeFinalized >= 5 ? 'avalanche' : 'cascade',
          });
          if (ev.cascadeFinalized >= 4) {
            setRimPulseKey((k) => k + 1);
          }
        }
        if (ev.jackpotBurst > 0) {
          audio.playJackpot(ev.jackpotTideBonus);
          feverRef.current = addFeverCharge(feverRef.current, 100);
          setBanner({
            text: ev.jackpotTideBonus
              ? `潮湧彩池！+${Math.round(ev.jackpotBurst)}`
              : `彩池爆開！+${Math.round(ev.jackpotBurst)}`,
            key: next.tick + 0.5,
            tone: 'jackpot',
          });
          setRimPulseKey((k) => k + 1);
        }
        if (ev.timingBonuses > 0) {
          audio.playBonus();
          feverRef.current = addFeverCharge(feverRef.current, 10 * chargeMult);
          setBanner({
            text: `完美時機 ${ev.timingBonuses} 枚`,
            key: next.tick + 0.25,
            tone: 'perfect',
          });
        }
        if (ev.shook) audio.playShake();
        if (ev.rejectedDrop) audio.playReject();

        if (next.coins.some((coin) => coin.teeterSince >= 0)) {
          feverRef.current = addFeverCharge(feverRef.current, 0.15 * chargeMult);
        }

        // Auto-trigger Fever when full
        if (feverRef.current.charge >= 100 && !feverRef.current.active) {
          feverRef.current = activateFever(feverRef.current);
          feverAudio.playFeverFanfare();
          feverAudio.startFeverMusic();
          setBanner({
            text: '⚡ 狂熱超頻啟動！2X 雙倍狂潮 ⚡',
            key: next.tick + 0.75,
            tone: 'fever',
          });
          setRimPulseKey((k) => k + 1);
        }

        if (feverRef.current.active) {
          const wasActive = feverRef.current.active;
          feverRef.current = stepFeverState(feverRef.current, FIXED_DT);
          if (wasActive && !feverRef.current.active) {
            feverAudio.stopFeverMusic();
          }
        }

        if (next.phase !== 'playing') {
          feverAudio.stopFeverMusic();
          break;
        }
      }
      stateRef.current = next;

      hudClock += dtReal;
      if (hudClock > 0.1 || next.phase !== 'playing') {
        hudClock = 0;
        setHud(next);
        setFever({ ...feverRef.current });
      }
    };
    rafRef.current = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafRef.current);
      feverAudio.stopFeverMusic();
    };
  }, [screen, paused, reducedMotion]);

  useEffect(() => {
    const costMult = fiendPush ? 2 : 1;
    if (special !== 'normal' && hud && COST[special] * costMult > hud.creditsRemaining) {
      specialRef.current = 'normal';
      setSpecial('normal');
    }
  }, [hud, special, fiendPush]);

  // Record free-play bests, mode progress, meta tokens, daily — once a run ends.
  useEffect(() => {
    if (!hud || hud.phase !== 'ended') return;

    const resultKey = `${hud.modeId ?? 'free'}:${hud.config.isDaily ? 'daily' : 'x'}:${hud.tableId}:${hud.score}:${hud.longestCascade}:${hud.creditsSpent}`;
    if (modeResultAppliedRef.current === resultKey) return;
    modeResultAppliedRef.current = resultKey;

    // Free-play global best (never written by modes / other keys).
    if (!hud.modeId && !hud.config.isDaily) {
      if (hud.score > best) {
        setNewRecord(true);
        setBest(hud.score);
        try {
          localStorage.setItem(BEST_KEY, String(hud.score));
        } catch {
          /* ignore */
        }
      }
      if (hud.longestCascade > bestCascade) {
        setBestCascade(hud.longestCascade);
        try {
          localStorage.setItem(BEST_CASCADE_KEY, String(hud.longestCascade));
        } catch {
          /* ignore */
        }
      }
    }

    let clears = modeProgress.clearedCount;
    if (hud.modeId) {
      const index = modeIndexOf(hud.modeId);
      if (index >= 0) {
        setNewRecord(hud.score > (modeProgress.bestScore[hud.modeId] ?? 0));
        const next = applyModeResult(modeProgress, index, hud);
        clears = next.clearedCount;
        setModeProgress(next);
        saveModeProgress(next);
      }
    }

    if (hud.config.isDaily && activeDailyRef.current) {
      // A run that crosses Taipei midnight still belongs to its original seed.
      const challenge = activeDailyRef.current;
      const prior = dailyProgress.records.find((r) => r.dateKey === challenge.dateKey);
      setNewRecord(hud.score > (prior?.bestScore ?? 0));
      const next = recordDailyAttempt(dailyProgress, challenge, hud);
      setDailyProgress(next);
      saveDailyProgress(next);
    }

    // Apply this run's clears and all Fever awards before evaluating unlocks.
    const feverCascades = feverRef.current.feverCascades;
    const { meta: next, earned, newlyUnlocked } = applyRunToMeta(meta, hud, clears, feverCascades);
    setMeta(next);
    saveMetaProgress(next);
    const bits = [feverCascades > 0
      ? `+${earned} 潮幣（含狂熱 +${feverCascades * 3}）`
      : `+${earned} 潮幣`];
    if (newlyUnlocked.length > 0) {
      bits.push(`解鎖 ${newlyUnlocked.slice(0, 3).join('、')}`);
      audio.playUnlock();
    }
    setEarnToast(bits.join('・'));
  }, [hud, best, bestCascade, modeProgress, dailyProgress, meta]);

  const toShelfX = useCallback((clientX: number): number => {
    const el = surfaceRef.current;
    if (!el) return SHELF_W / 2;
    const r = el.getBoundingClientRect();
    const fieldH = SHELF_LEN + 70;
    const scale = Math.min(r.width / SHELF_W, r.height / fieldH);
    const ox = (r.width - SHELF_W * scale) / 2;
    const x = (clientX - r.left - ox) / scale;
    return Math.max(WALL_X0, Math.min(WALL_X1, x));
  }, []);

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (paused) return;
      if (
        isPointerAimingRef.current &&
        activePointerIdRef.current !== null &&
        activePointerIdRef.current !== e.pointerId
      ) {
        return;
      }
      chuteXRef.current = toShelfX(e.clientX);
    },
    [toShelfX, paused],
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (paused || e.button !== 0 || isPointerAimingRef.current || stateRef.current?.phase !== 'playing') return;
      isPointerAimingRef.current = true;
      activePointerIdRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        /* ignore synthetic pointer capture failure */
      }
      chuteXRef.current = toShelfX(e.clientX);
    },
    [toShelfX, paused],
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isPointerAimingRef.current) return;
      if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
        return;
      }
      isPointerAimingRef.current = false;
      activePointerIdRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* ignore */
      }
      if (paused || stateRef.current?.phase !== 'playing') return;
      chuteXRef.current = toShelfX(e.clientX);
      dropRequestRef.current = true;
    },
    [toShelfX, paused],
  );

  const onPointerCancel = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current === e.pointerId) {
      isPointerAimingRef.current = false;
      activePointerIdRef.current = null;
    }
  }, []);

  const specialButtons: Special[] = isSpecialUnlocked('magnet', meta)
    ? ['heavy', 'ball', 'vibrate', 'magnet']
    : ['heavy', 'ball', 'vibrate'];

  // Hooks must run on both the menu and playing screens.
  const cliffDanger = useMemo(() => computeCliffDanger(hud?.coins ?? []), [hud?.coins]);

  useEffect(() => {
    if (cliffDanger.teeterCount > lastDangerTeeterRef.current && cliffDanger.teeterCount >= 2) {
      audio.playEdgeDangerAlert();
    }
    lastDangerTeeterRef.current = cliffDanger.teeterCount;
  }, [cliffDanger.teeterCount]);

  // ── Screens ────────────────────────────────────────────────────────────

  if (screen === 'festival') return <Festival exit={() => setScreen('menu')} />;
  if (screen === 'menu') {
    const stickerSrc = `${import.meta.env.BASE_URL}title-bg.jpg`;
    const marqueeBits = [
      '沒掉下去的幣就是地形',
      '連鎖推潮',
      '完美時機加分',
      '彩池爆開',
      '三張主題台面',
      '潮幣解鎖收藏',
      '每日種子挑戰',
    ];
    return (
      <div
        className="cc-title-shell min-h-screen flex flex-col items-center justify-center py-6 text-left"
        style={{
          backgroundImage: `url(${stickerSrc})`,
        }}
      >
        <BackToMenu />
        <div className="cc-title-inner flex w-full flex-col">
          <header className="cc-hero">
            <div className="cc-hero__type">
              <div className="cc-hero__eyebrow">
                <span className="cc-hero__eyebrow-dot" aria-hidden="true" />
                <span>NEON ARCADE · COIN CASCADE</span>
              </div>
              <h1 className="cc-display cc-glow-title cc-hero__title">幣潮</h1>
              <p className="cc-hero__sub">點擊檯面瞄準投幣・←→／空白鍵・特殊幣 1–4</p>
            </div>
            <div className="cc-hero__sticker" aria-hidden="true">
              <img src={stickerSrc} alt="" />
              <span className="cc-hero__sticker-glow" />
            </div>
          </header>

          <div className="cc-claim">
            <p>沒掉下去的幣，就是你自己蓋的地形。</p>
            <span>經典／釘陣／潮汐三廳・機制不同，不只換皮</span>
          </div>

          <div className="cc-stats">
            {best > 0 && (
              <span className="cc-stat">
                自由最佳 <b className="cc-mono text-amber-200">{best.toLocaleString('zh-Hant')}</b>・連鎖{' '}
                <b className="cc-mono text-sky-300">{bestCascade}</b>
              </span>
            )}
            <span className="cc-stat">
              潮幣 <b className="cc-mono text-amber-200">{meta.tokens}</b>
            </span>
            {streak > 0 && (
              <span className="cc-stat cc-stat--teal">
                每日連勝 <b className="cc-mono">{streak}</b>
              </span>
            )}
            <span className="cc-stat cc-stat--pink">
              {selectedTableDef.name}・{selectedTableDef.mechanicLabel}
            </span>
          </div>

          <div className="flex w-full flex-col gap-2.5">
            <button
              type="button"
              onClick={startRun}
              className="cc-cta min-h-[54px] w-full px-8 py-3.5 text-lg font-black tracking-wide"
            >
              投幣開始
            </button>
            <FestivalGate open={() => setScreen('festival')} />
            <div className="cc-action-grid">
              <button type="button" onClick={() => setMenuPanel('tables')} className="cc-sheet cc-sheet--amber">
                主題台面
                <small>三廳機制</small>
              </button>
              <button type="button" onClick={() => setMenuPanel('daily')} className="cc-sheet cc-sheet--teal">
                每日挑戰
                <small>固定種子</small>
              </button>
              <button
                type="button"
                onClick={() => setMenuPanel('modes')}
                aria-label={`挑戰／模式包。${packSubtitle}`}
                className="cc-sheet cc-sheet--rose"
              >
                挑戰／模式包
                <small>{packSubtitle}</small>
              </button>
              <button type="button" onClick={() => setMenuPanel('collection')} className="cc-sheet cc-sheet--cyan">
                收藏櫃
                <small>幣面與特殊幣</small>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowLore(true)}
              className="cc-lore-btn min-h-[44px] w-full rounded-xl px-4 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 touch-manipulation cursor-pointer"
              aria-label="由來與決策心法"
            >
              <span>📜</span>
              <span>由來與決策心法</span>
            </button>
          </div>
        </div>

        <div className="cc-marquee" aria-hidden="true">
          <div className="cc-marquee__track">
            <div className="cc-marquee__chunk">
              {marqueeBits.map((bit) => (
                <span key={`a-${bit}`}>{bit}</span>
              ))}
            </div>
            <div className="cc-marquee__chunk">
              {marqueeBits.map((bit) => (
                <span key={`b-${bit}`}>{bit}</span>
              ))}
            </div>
          </div>
        </div>

        {menuPanel === 'modes' && (
          <MenuDialog title="挑戰／模式包" subtitle="分數門檻・連鎖目標・限時衝刺・進度獨立於自由遊玩" onClose={() => setMenuPanel(null)}>
            <button
              type="button"
              onClick={() => {
                const mode = modeAt(packContinue);
                if (!mode) return;
                startMode(mode.id);
              }}
              className="cc-cta mt-2 min-h-[44px] w-full rounded-xl px-4 text-sm font-black"
            >
              {modeProgress.clearedCount >= packTotal
                ? '重玩最終關'
                : modeProgress.clearedCount > 0
                  ? `繼續・${MODE_PACK[packContinue]?.name}`
                  : '開始第一關'}
            </button>
            <ul className="mt-3 space-y-2 overflow-y-auto pr-1">
              {MODE_PACK.map((mode, index) => {
                const unlocked = isModeUnlocked(index, modeProgress.clearedCount);
                const done = Boolean(modeProgress.cleared[mode.id]);
                const modeBest = modeProgress.bestScore[mode.id];
                const modeCasc = modeProgress.bestCascade[mode.id];
                return (
                  <li key={mode.id}>
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => startMode(mode.id)}
                      className="cc-row-btn flex min-h-16 w-full flex-col px-3 py-3 text-left disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-amber-50">
                          {index + 1}. {mode.name}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {!unlocked ? '未解鎖' : done ? '已通關' : '挑戰'}
                        </span>
                      </span>
                      {unlocked && (
                        <>
                          <span className="mt-1 text-xs text-slate-400">{mode.blurb}</span>
                          <span className="mt-1 text-[11px] text-amber-300/90">
                            目標：{mode.goalLabel}
                            {typeof modeBest === 'number' ? `・最佳 ${modeBest.toLocaleString('zh-Hant')}` : ''}
                            {typeof modeCasc === 'number' ? `・連鎖 ${modeCasc}` : ''}
                          </span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </MenuDialog>
        )}

        {menuPanel === 'tables' && (
          <MenuDialog title="主題台面" subtitle="機制不同・各自量測 RTP・潮幣或模式通關解鎖" onClose={() => setMenuPanel(null)}>
            <ul className="mt-3 space-y-2 overflow-y-auto pr-1">
              {TABLE_PACK.map((table) => {
                const unlocked = isTableUnlocked(
                  table,
                  meta.tokens,
                  modeProgress.clearedCount,
                  meta.unlockedTables,
                );
                const tableBest = meta.tableBest[table.id];
                const selected = selectedTable === table.id;
                return (
                  <li key={table.id}>
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => {
                        setSelectedTable(table.id);
                        setMenuPanel(null);
                      }}
                      className={`cc-row-btn flex min-h-16 w-full flex-col px-3 py-3 text-left disabled:cursor-not-allowed disabled:opacity-45 ${
                        selected ? 'is-selected' : ''
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-amber-50">{table.name}</span>
                        <span className="text-[11px] text-slate-400">
                          {!unlocked
                            ? `潮幣 ${table.unlockTokens} 或通關 ${table.unlockModeClears}`
                            : selected
                              ? '使用中'
                              : '選擇'}
                        </span>
                      </span>
                      {unlocked && (
                        <>
                          <span className="mt-1 text-xs text-slate-400">{table.blurb}</span>
                          <span className="mt-1 text-[11px] text-amber-300/90">
                            {table.mechanicLabel}
                            {typeof tableBest === 'number'
                              ? `・本廳最佳 ${tableBest.toLocaleString('zh-Hant')}`
                              : ''}
                          </span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </MenuDialog>
        )}

        {menuPanel === 'daily' && (
          <MenuDialog
            title="每日挑戰"
            subtitle={`${todayChallenge.dateKey}・種子 ${todayChallenge.seedCode}`}
            onClose={() => setMenuPanel(null)}
          >
            <div className="mt-3 space-y-2 text-left text-sm text-amber-50">
              <p>
                台面：{tableById(todayChallenge.tableId)?.name ?? todayChallenge.tableId}
              </p>
              <p>投幣 {todayChallenge.startingCredits}・{todayChallenge.goalLabel}</p>
              <p className="text-xs text-slate-400">
                {todayRecord?.cleared
                  ? `今日已達標・最佳 ${todayRecord.bestScore.toLocaleString('zh-Hant')}・嘗試 ${todayRecord.attempts}`
                  : todayRecord
                    ? `尚未達標・最佳 ${todayRecord.bestScore.toLocaleString('zh-Hant')}・嘗試 ${todayRecord.attempts}`
                    : '尚未挑戰'}
                {streak > 0 ? `・連勝 ${streak}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={startDaily}
              className="cc-cta mt-4 min-h-[44px] w-full rounded-xl px-4 text-sm font-black"
            >
              {todayRecord?.cleared ? '再刷今日' : '開始每日挑戰'}
            </button>
          </MenuDialog>
        )}

        {menuPanel === 'collection' && (
          <MenuDialog title="收藏櫃" subtitle={`潮幣 ${meta.tokens}・累計 ${meta.lifetimeTokens}`} onClose={() => setMenuPanel(null)}>
            <section className="mt-3 text-left">
              <h3 className="text-sm font-bold text-amber-100">幣面</h3>
              <ul className="mt-2 space-y-2">
                {COIN_SETS.map((set) => {
                  const unlocked = isCoinSetUnlocked(set.id, meta);
                  const active = meta.activeCoinSet === set.id;
                  return (
                    <li key={set.id}>
                      <button
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          const next = setActiveCoinSet(meta, set.id as CoinSetId);
                          setMeta(next);
                          saveMetaProgress(next);
                        }}
                        className={`cc-row-btn is-collection flex w-full flex-col px-3 py-2 text-left disabled:opacity-45 ${
                          active ? 'is-selected' : ''
                        }`}
                      >
                        <span className="font-semibold text-amber-50">
                          {set.name}
                          {active ? ' ・使用中' : unlocked ? '' : ` ・潮幣 ${set.unlockTokens}`}
                        </span>
                        <span className="text-xs text-slate-400">{set.blurb}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className="mt-4 text-left">
              <h3 className="text-sm font-bold text-amber-100">特殊幣</h3>
              <ul className="mt-2 space-y-2">
                {SPECIAL_UNLOCKS.map((sp) => {
                  const unlocked = isSpecialUnlocked(sp.id, meta);
                  return (
                    <li
                      key={sp.id}
                      className={`rounded-xl border px-3 py-2 ${
                        unlocked ? 'border-indigo-400/50 bg-indigo-500/10' : 'border-white/10 bg-slate-900/60 opacity-70'
                      }`}
                    >
                      <p className="font-semibold text-amber-50">
                        {sp.name}
                        {unlocked ? ' ・已解鎖' : ` ・潮幣 ${sp.unlockTokens}`}
                      </p>
                      <p className="text-xs text-slate-400">{sp.blurb}</p>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section className="mt-4 text-left">
              <h3 className="text-sm font-bold text-amber-100">里程碑</h3>
              <ul className="mt-2 grid grid-cols-2 gap-1.5 text-xs">
                {milestoneDefs().map((m) => (
                  <li
                    key={m.id}
                    className={`rounded-lg border px-2 py-1.5 ${
                      meta.milestones[m.id]
                        ? 'border-emerald-500/40 text-emerald-200'
                        : 'border-white/10 text-slate-500'
                    }`}
                  >
                    {meta.milestones[m.id] ? '✓ ' : ''}
                    {m.name}
                  </li>
                ))}
              </ul>
            </section>
            <section className="mt-4 text-left">
              <h3 className="text-sm font-bold text-amber-100">台面紀錄</h3>
              <ul className="mt-2 space-y-1 text-xs text-slate-300">
                {TABLE_PACK.map((t) => (
                  <li key={t.id}>
                    {t.name}：
                    {typeof meta.tableBest[t.id] === 'number'
                      ? meta.tableBest[t.id]!.toLocaleString('zh-Hant')
                      : '—'}
                  </li>
                ))}
              </ul>
            </section>
          </MenuDialog>
        )}
        {showLore && (
          <OriginLoreModal dossier={COIN_CASCADE_LORE} onClose={() => setShowLore(false)} />
        )}
      </div>
    );
  }

  const s = hud;
  const ended = s?.phase === 'ended';
  const activeMode = s?.modeId ? modeById(s.modeId) : undefined;
  const activeDaily = activeDailyRef.current;
  const isDaily = Boolean(s?.config.isDaily && activeDaily);
  const modeCleared = s && activeMode ? evaluateModeGoal(activeMode, s) : false;
  const dailyCleared = s && activeDaily && isDaily ? evaluateDailyClear(activeDaily, s) : false;
  const physics = s?.config.physics;
  const currentPusherTick = s ? (s.pusherTick ?? s.tick) : 0;
  const pusherWave = s && physics ? triangleWave(currentPusherTick, physics.pusherPeriodTicks) : 0;
  const pusherFwd = s && physics ? pusherDirection(currentPusherTick, physics) === 1 : true;
  const timing = s && physics ? dropTimingQuality(currentPusherTick, physics) : 'late';
  const cooldownPct = s ? 1 - s.cooldown / DROP_COOLDOWN_TICKS : 1;
  const strokeActive = s?.strokeWasForward && (s.strokeFallen > 0 || pusherFwd);
  const deadline = s?.config.deadlineTick ?? null;
  const timeLeftSec =
    s && deadline !== null ? Math.max(0, (deadline - s.tick) * FIXED_DT) : null;
  const winding = s ? isWindingDown(s) && s.phase === 'playing' : false;
  const tableDef = s ? tableById(s.tableId) : selectedTableDef;

  const totalCoins = s?.coins.length ?? 0;
  const leftCoins = s ? s.coins.filter((c) => c.x < SHELF_W / 3).length : 0;
  const midCoins = s ? s.coins.filter((c) => c.x >= SHELF_W / 3 && c.x <= (SHELF_W * 2) / 3).length : 0;
  const rightCoins = s ? s.coins.filter((c) => c.x > (SHELF_W * 2) / 3).length : 0;
  const teeterCount = s ? s.coins.filter((c) => c.teeterSince >= 0).length : 0;
  const triggerCoin = s ? s.coins.find((c) => c.kind === 'trigger') : undefined;
  const triggerDist = triggerCoin ? Math.max(0, SHELF_LEN - triggerCoin.y) : null;
  const liveRtp = s && s.creditsSpent > 0 ? ((s.coinsRecovered / s.creditsSpent) * 100).toFixed(0) : '100';

  return (
    <div
      className={`cc-play h-screen w-screen flex flex-col ${
        fever.active ? 'is-fever' : fiendPush ? 'is-fiend' : ''
      }`}
    >
      {!ended && <BackToMenu onBackToTitle={() => setScreen('menu')} />}

      <div className="cc-hud shrink-0 px-3 pt-14 xl:pt-2.5 xl:pl-[252px] pb-2 flex items-center justify-between text-xs sm:text-sm text-amber-50 flex-wrap gap-1.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {tableDef && (
            <span className="cc-hud-chip text-amber-100/95">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(253,224,71,0.9)]" />
              {tableDef.name}
            </span>
          )}
          {activeMode && <span className="cc-hud-chip text-amber-100">{activeMode.name}</span>}
          {isDaily && <span className="cc-hud-chip text-cyan-200 border-cyan-400/40">每日</span>}
          <span className="cc-hud-chip">
            <span className="cc-hud-chip__label">投幣</span>
            <b className="cc-hud-chip__val text-amber-200">{s?.creditsRemaining ?? 0}</b>
          </span>
          <span className="cc-hud-chip cc-hud-chip--pot">
            <span className="cc-hud-chip__label">彩池</span>
            <b className="cc-hud-chip__val text-fuchsia-300">{Math.round(s?.pot ?? 0)}</b>
          </span>
          <span className="cc-hud-chip cc-hud-chip--cascade">
            <span className="cc-hud-chip__label">連鎖</span>
            <b className="cc-hud-chip__val text-sky-300">{s?.longestCascade ?? 0}</b>
            {activeMode?.goal.kind === 'cascade' ? (
              <span className="cc-mono text-[11px] opacity-70">/{activeMode.goal.min}</span>
            ) : null}
          </span>
          {/* Fever Chip */}
          <button
            type="button"
            className={`cc-hud-chip cc-fever-chip flex items-center gap-1.5 cursor-pointer select-none transition-all ${
              fever.active ? 'is-active animate-pulse' : ''
            }`}
            onClick={triggerFeverManually}
            title={
              fever.charge >= 100 && !fever.active
                ? '點擊或按 F 鍵啟動狂熱超頻！'
                : '狂熱能量槽：蓄滿觸發 2X 狂潮'
            }
          >
            <span className="text-[10px] font-bold text-amber-200">⚡ 狂熱</span>
            <div className="w-12 h-2 rounded-full bg-slate-900/90 border border-white/10 overflow-hidden relative">
              <div
                className={`h-full transition-all duration-150 ${
                  fever.active
                    ? 'bg-gradient-to-r from-amber-300 via-pink-400 to-cyan-300'
                    : 'bg-gradient-to-r from-amber-500 to-yellow-300'
                }`}
                style={{
                  width: `${
                    fever.active ? (fever.remainingSec / FEVER_DURATION_SEC) * 100 : fever.charge
                  }%`,
                }}
              />
            </div>
            <span className="cc-hud-chip__val text-[11px] text-amber-200">
              {fever.active
                ? `${fever.remainingSec.toFixed(1)}s`
                : `${Math.round(fever.charge)}%`}
            </span>
          </button>
          {/* Fiend's Push High-Stakes Double Bet Mode */}
          <button
            type="button"
            disabled={(s?.creditsRemaining ?? 0) < 20}
            onClick={toggleFiendsPush}
            aria-label="雙倍激進推板 (Fiend's Push)"
            className={`cc-hud-chip cc-fiend-chip flex items-center gap-1.5 transition-all select-none cursor-pointer ${
              fiendPush
                ? 'is-active bg-rose-950/85 border-rose-400/85 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.45)] animate-pulse'
                : 'text-slate-200/90 border-slate-600/45 hover:border-amber-400/50'
            } disabled:opacity-40 disabled:cursor-not-allowed`}
            title={
              (s?.creditsRemaining ?? 0) < 20
                ? '潮幣餘額不足 20，無法啟動雙倍激進推板（惡魔之釜守衛）'
                : fiendPush
                  ? '雙倍激進推板已啟動：每次投幣消耗 2X、推板速度 1.35X、落幣得分與狂熱充能 2X、側溝掉落風險增加'
                  : '點擊切換雙倍激進推板（惡魔之釜高額下注雙倍收益與激進推板）'
            }
          >
            <span className="text-[11px] font-extrabold text-rose-200 flex items-center gap-1">
              <span>🔥</span>
              <span>2X 激進</span>
            </span>
            <span
              className={`cc-mono text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                fiendPush
                  ? 'bg-rose-500/35 text-rose-200 border border-rose-400/50'
                  : 'bg-slate-800/90 text-slate-400'
              }`}
            >
              {fiendPush ? 'ON' : 'OFF'}
            </span>
          </button>
          {timeLeftSec !== null && (
            <span className={`cc-hud-chip ${timeLeftSec <= 10 ? 'text-rose-300 border-rose-400/55' : ''}`}>
              <span className="cc-hud-chip__label">剩餘</span>
              <b className="cc-hud-chip__val">{formatClock(timeLeftSec)}</b>
            </span>
          )}
          {strokeActive && (
            <span className="cc-hud-chip cc-stroke-meter">
              <span className="cc-hud-chip__label">本推程</span>
              <b className="cc-hud-chip__val text-emerald-300">+{s?.strokeFallen ?? 0}</b>
            </span>
          )}
          {winding && <span className="cc-hud-chip text-emerald-200 border-emerald-400/45">結算中…</span>}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLore(true)}
            className="cc-lore-btn min-h-[38px] px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 touch-manipulation cursor-pointer"
            aria-label="由來與決策心法"
            title="由來與決策心法"
          >
            <span>📜</span>
            <span className="hidden sm:inline">心法圖鑑</span>
          </button>
          <div className="cc-hud-chip cc-hud-chip--score cc-mono text-base sm:text-lg font-extrabold text-amber-200">
            <span>{(s?.score ?? 0).toLocaleString('zh-Hant')}</span>
            {activeMode?.goal.kind === 'score' ? (
              <span className="ml-0.5 text-xs font-normal opacity-70">/{activeMode.goal.min}</span>
            ) : null}
            {isDaily && activeDaily ? (
              <span className="ml-0.5 text-xs font-normal opacity-70">/{activeDaily.targetScore}</span>
            ) : null}
          </div>
        </div>
      </div>

      {(activeMode || isDaily) && !ended && (
        <div className="shrink-0 px-3 py-0.5 text-[11px] text-amber-200/85 text-center bg-slate-950/40">
          目標：{activeMode ? activeMode.goalLabel : activeDaily?.goalLabel}
        </div>
      )}

      {s && !ended && physics && (
        <div className="cc-cycle-row shrink-0 px-3 py-1 flex items-center justify-center">
          <div className="w-full max-w-lg flex items-center gap-2.5 text-[10px] sm:text-xs text-amber-100/90">
            <span className="shrink-0 text-[10px] font-bold tracking-wider text-cyan-200/80">推板節奏</span>
            <div className="cc-cycle-track flex-1 relative h-2 rounded-full overflow-hidden">
              <div
                className="cc-cycle-sweet"
                style={{ width: `${(TIMING_WAVE_MAX * 100).toFixed(1)}%` }}
                aria-hidden
              />
              <div
                className={`cc-cycle-marker ${timing === 'perfect' ? 'is-perfect' : ''}`}
                style={{ left: `${(pusherWave * 100).toFixed(1)}%` }}
                aria-hidden
              />
            </div>
            <span
              className={`cc-timing-label shrink-0 min-w-[3.4rem] text-right ${timing === 'perfect' ? 'is-perfect' : timing === 'good' ? 'is-good' : ''}`}
            >
              {timingHint(currentPusherTick, physics)}
            </span>
            <span
              className={`cc-cooldown-dot shrink-0 ${cooldownPct >= 1 ? 'is-ready' : ''}`}
              title={cooldownPct >= 1 ? '可投幣' : '冷卻中'}
            />
          </div>
        </div>
      )}

      <div className="cc-cabinet-shell flex-1 min-h-0 flex items-stretch justify-center gap-3 sm:gap-5 px-2 sm:px-4 py-1 overflow-hidden relative">
        {/* Left Wing: 機台動態儀 (Desktop Only) */}
        <aside className="cc-wing cc-wing--left hidden lg:flex flex-col justify-between w-64 xl:w-72 p-3.5 rounded-2xl border border-amber-500/25 bg-slate-950/85 backdrop-blur-md shadow-2xl shrink-0 select-none overflow-y-auto">
          <div>
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-amber-500/20">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-bold text-amber-300 tracking-wider">機台動態儀</span>
              </div>
              <span className="text-[10px] text-amber-200/60 font-mono">TELEMETRY</span>
            </div>

            {/* Pusher Rhythm Oscilloscope */}
            <div className="mb-3.5 p-2.5 rounded-xl bg-slate-900/80 border border-amber-500/15">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="text-amber-200/80 font-medium">推板動能波形</span>
                <span className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${
                  timing === 'perfect'
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                    : timing === 'good'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/30'
                    : 'bg-slate-800 text-slate-400'
                }`}>
                  {timing === 'perfect' ? '✨ 完美時機' : timing === 'good' ? '尚可' : '推程中'}
                </span>
              </div>
              <div className="relative h-7 rounded-lg bg-slate-950/90 border border-slate-800 overflow-hidden flex items-center px-2">
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-500/30 to-amber-500/20 transition-all duration-75"
                  style={{ width: `${(pusherWave * 100).toFixed(0)}%` }}
                />
                <div
                  className="absolute top-1 bottom-1 w-1 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)] transition-all duration-75"
                  style={{ left: `calc(${(pusherWave * 100).toFixed(0)}% - 2px)` }}
                />
                <div className="relative z-10 w-full flex justify-between text-[9px] font-mono text-amber-200/50">
                  <span>後退蓄力 (0%)</span>
                  <span className="text-emerald-400/80 font-bold">甜蜜點</span>
                  <span>前進推擠 (100%)</span>
                </div>
              </div>
              <p className="text-[10px] text-amber-200/60 mt-1.5 leading-relaxed">
                推板至最深處時投幣，金幣順著推板全行程推進，爆發最大推力！
              </p>
            </div>

            {/* Shelf Terrain Heatmap */}
            <div className="mb-3.5 p-2.5 rounded-xl bg-slate-900/80 border border-amber-500/15">
              <div className="flex items-center justify-between text-[11px] mb-2">
                <span className="text-amber-200/80 font-medium">台面三道地形密度</span>
                <span className="font-mono text-[10px] text-amber-300 font-bold">
                  共 {totalCoins} 枚
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-800/80">
                  <div className="text-[10px] text-slate-400 mb-0.5">左道</div>
                  <div className="font-bold text-amber-200 text-xs font-mono">{leftCoins}</div>
                  <div className="h-1.5 w-full bg-slate-800 rounded-full mt-1 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-200"
                      style={{ width: totalCoins > 0 ? `${(leftCoins / totalCoins) * 100}%` : '0%' }}
                    />
                  </div>
                </div>
                <div className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-800/80">
                  <div className="text-[10px] text-slate-400 mb-0.5">中道 (熱區)</div>
                  <div className="font-bold text-amber-200 text-xs font-mono">{midCoins}</div>
                  <div className="h-1.5 w-full bg-slate-800 rounded-full mt-1 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-200"
                      style={{ width: totalCoins > 0 ? `${(midCoins / totalCoins) * 100}%` : '0%' }}
                    />
                  </div>
                </div>
                <div className="p-1.5 rounded-lg bg-slate-950/80 border border-slate-800/80">
                  <div className="text-[10px] text-slate-400 mb-0.5">右道</div>
                  <div className="font-bold text-amber-200 text-xs font-mono">{rightCoins}</div>
                  <div className="h-1.5 w-full bg-slate-800 rounded-full mt-1 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-200"
                      style={{ width: totalCoins > 0 ? `${(rightCoins / totalCoins) * 100}%` : '0%' }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Cliff Edge Danger Radar */}
            <div className="mb-3.5 p-2.5 rounded-xl bg-slate-900/80 border border-amber-500/15">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
                  <span className="text-amber-200/90 font-bold">懸崖落崖動態聲納</span>
                </div>
                <span
                  className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    cliffDanger.dangerIndex >= 65
                      ? 'bg-rose-500/25 text-rose-300 border border-rose-500/40 animate-pulse'
                      : cliffDanger.dangerIndex >= 35
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {cliffDanger.dangerIndex}% 崩落指數
                </span>
              </div>

              {/* Realtime Cliff Sonar Visualizer */}
              <div className="relative h-9 rounded-lg bg-slate-950/90 border border-slate-800/80 p-1 flex items-end overflow-hidden">
                <div className="absolute inset-y-0 w-1 bg-cyan-400/50 blur-[1px] animate-[cc-sonar-sweep_2s_linear_infinite]" />
                <div className="absolute bottom-1 inset-x-2 h-0.5 bg-gradient-to-r from-emerald-500/40 via-amber-400/60 to-emerald-500/40" />

                {cliffDanger.cliffCoins.slice(0, 16).map((cc) => {
                  const leftPct = ((cc.x - WALL_X0) / (WALL_X1 - WALL_X0)) * 100;
                  const bottomPx = 4 + (1 - cc.distToCliff / 35) * 20;
                  return (
                    <div
                      key={`cliff-${cc.id}`}
                      className={`absolute w-2 h-2 rounded-full transition-all duration-100 ${
                        cc.isTeeter
                          ? 'bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.9)] animate-ping'
                          : 'bg-amber-300 shadow-[0_0_4px_rgba(251,191,36,0.6)]'
                      }`}
                      style={{
                        left: `calc(${Math.max(4, Math.min(94, leftPct))}% - 4px)`,
                        bottom: `${bottomPx}px`,
                      }}
                      title={cc.isTeeter ? '危急懸垂！' : '接近落崖'}
                    />
                  );
                })}
                <div className="relative z-10 w-full flex justify-between text-[8px] font-mono text-slate-500 px-1">
                  <span>左</span>
                  <span className={cliffDanger.hottestLane === 'mid' ? 'text-amber-400 font-bold' : ''}>
                    中道熱區
                  </span>
                  <span>右</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] text-amber-200/70 mt-1.5">
                <span>
                  臨崖: <b className="text-amber-300 font-mono">{cliffDanger.nearEdgeCount}</b> 枚
                </span>
                <span>
                  懸垂: <b className="text-rose-400 font-mono">{cliffDanger.teeterCount}</b> 枚
                </span>
              </div>
            </div>

            {/* Special Coin Tactics */}
            <div className="p-2.5 rounded-xl bg-slate-900/80 border border-amber-500/15">
              <div className="text-[11px] font-medium text-amber-200/80 mb-1.5">特殊幣戰術指引</div>
              <div className="space-y-1.5 text-[10px] text-amber-100/70">
                <div className="flex items-start gap-1.5">
                  <span className="text-amber-400 font-bold shrink-0">🪙 重幣:</span>
                  <span>2x質量穿透硬幣堆，破除前端卡死瓶頸</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <span className="text-sky-400 font-bold shrink-0">🔮 滾珠:</span>
                  <span>高彈性穿透力，引發混亂斜向推擠</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <span className="text-indigo-400 font-bold shrink-0">⚡ 磁吸:</span>
                  <span>聚集分散硬幣形成緻密波浪，集中傾洩</span>
                </div>
                <div className="flex items-start gap-1.5">
                  <span className="text-rose-400 font-bold shrink-0">📳 震動:</span>
                  <span>機台微震促使懸垂硬幣突破靜摩擦力落下</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-amber-500/15 text-[10px] text-amber-200/50 flex items-center justify-between">
            <span>操作: 左右鍵・空白鍵・F 狂熱</span>
            <span>數字 1-4 選幣</span>
          </div>
        </aside>

        {/* Center Cabinet Playfield */}
        <div
          ref={surfaceRef}
          className={`cc-cabinet-stage flex-1 h-full max-w-lg min-w-0 relative flex items-center justify-center touch-none overflow-hidden ${
            fever.active ? 'is-fever' : fiendPush ? 'is-fiend' : ''
          }`}
          onPointerMove={onPointerMove}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          {rimPulseKey > 0 && (
            <div
              key={rimPulseKey}
              className="cc-cabinet-stage is-pulse pointer-events-none absolute inset-0 rounded-[1.15rem] z-10"
              aria-hidden="true"
            />
          )}

          {banner && (
            <div
              key={banner.key}
              className={`cc-combo-banner is-${banner.tone}`}
              aria-live="polite"
            >
              {banner.text}
            </div>
          )}

          <GameCanvas
            stateRef={stateRef}
            chuteXRef={chuteXRef}
            paused={paused}
            reducedMotion={reducedMotion}
            coinSet={activeCoinSet}
            cabinetHue={tableDef?.cabinetHue ?? 38}
            special={special}
            feverActive={fever.active}
            feverRemainingSec={fever.remainingSec}
            feverRatio={fever.charge / 100}
            fiendPush={fiendPush}
          />

          {paused && (
            <div className="cc-pause-scrim absolute inset-0 flex items-center justify-center">
              <div className="cc-pause-card text-center">
                <p className="cc-display cc-glow-title mb-1 text-2xl text-amber-200">暫停</p>
                <p className="text-sm font-semibold text-amber-100/75">按 P 或 Esc 繼續</p>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onPointerDown={(event) => event.stopPropagation()}
                    onPointerUp={(event) => event.stopPropagation()}
                    onClick={() => setPaused(false)}
                    className="rounded-xl border border-cyan-400/60 bg-slate-900 px-6 py-3 text-base font-bold text-cyan-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 touch-manipulation"
                  >
                    繼續遊戲
                  </button>
                  <button
                    type="button"
                    onPointerDown={(event) => event.stopPropagation()}
                    onPointerUp={(event) => event.stopPropagation()}
                    onClick={() => {
                      setPaused(false);
                      setScreen('menu');
                    }}
                    className="rounded-xl border border-amber-500/40 bg-black/40 px-6 py-2.5 text-sm font-bold text-amber-200 hover:bg-black/60 touch-manipulation"
                  >
                    回到主選單
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Wing: 彩池與金流 (Desktop Only) */}
        <aside className="cc-wing cc-wing--right hidden lg:flex flex-col justify-between w-64 xl:w-72 p-3.5 rounded-2xl border border-amber-500/25 bg-slate-950/85 backdrop-blur-md shadow-2xl shrink-0 select-none overflow-y-auto">
          <div>
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-amber-500/20">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-pulse" />
                <span className="text-xs font-bold text-amber-300 tracking-wider">彩池與金流</span>
              </div>
              <span className="text-[10px] text-amber-200/60 font-mono">JACKPOT VAULT</span>
            </div>

            {/* Glowing Fever Overdrive Engine Card */}
            <div
              className={`mb-3.5 p-3 rounded-xl border text-center transition-all ${
                fever.active
                  ? 'bg-gradient-to-b from-amber-950/60 via-purple-950/60 to-slate-900/90 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.35)]'
                  : fever.charge >= 100
                  ? 'bg-gradient-to-b from-amber-950/50 to-slate-900/90 border-amber-400/80 animate-pulse'
                  : 'bg-gradient-to-b from-slate-900/90 to-slate-950/90 border-amber-500/20'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                <span className="text-amber-300 tracking-wider">狂熱超頻引擎</span>
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[9px] border border-amber-500/30">
                  2X 狂潮
                </span>
              </div>
              <div className="font-extrabold text-2xl font-mono text-amber-200 drop-shadow-[0_0_12px_rgba(251,191,36,0.7)]">
                {fever.active ? `${fever.remainingSec.toFixed(1)}s` : `${Math.round(fever.charge)}%`}
              </div>
              <div className="h-1.5 w-full bg-slate-800 rounded-full mt-2 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    fever.active
                      ? 'bg-gradient-to-r from-amber-400 via-pink-500 to-cyan-400'
                      : 'bg-amber-400'
                  }`}
                  style={{
                    width: `${
                      fever.active ? (fever.remainingSec / FEVER_DURATION_SEC) * 100 : fever.charge
                    }%`,
                  }}
                />
              </div>
              {fever.charge >= 100 && !fever.active ? (
                <button
                  type="button"
                  onClick={triggerFeverManually}
                  className="mt-2 w-full py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs shadow-[0_0_12px_rgba(251,191,36,0.8)] cursor-pointer"
                >
                  ⚡ 立即引爆狂熱 (按 F 鍵)
                </button>
              ) : (
                <div className="mt-2 text-[9px] text-amber-200/60 text-left space-y-0.5">
                  <div>• 完美時機投幣: +15% 能量</div>
                  <div>• 連鎖雪崩: +25% 能量</div>
                </div>
              )}
            </div>

            {/* Glowing Jackpot Vault Card */}
            <div className="mb-3.5 p-3 rounded-xl bg-gradient-to-b from-fuchsia-950/40 to-slate-900/90 border border-fuchsia-500/30 text-center relative overflow-hidden">
              <div className="text-[10px] font-bold text-fuchsia-300 tracking-wider mb-0.5">
                大獎彩池累積額
              </div>
              <div className="font-extrabold text-2xl font-mono text-fuchsia-200 drop-shadow-[0_0_12px_rgba(217,70,239,0.7)]">
                {Math.round(s?.pot ?? 0)}
              </div>
              <div className="mt-2 pt-2 border-t border-fuchsia-500/20 flex items-center justify-between text-[10px]">
                <span className="text-fuchsia-200/70">觸發幣狀態:</span>
                {triggerDist !== null ? (
                  <span className="font-bold text-fuchsia-300 animate-pulse">
                    ⚡ 距落崖 {Math.round(triggerDist)}
                  </span>
                ) : (
                  <span className="text-slate-400">尚未在台面</span>
                )}
              </div>
            </div>

            {/* Near-Miss Alert Banner */}
            {teeterCount > 0 && (
              <div className="mb-3.5 p-2 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-center animate-pulse">
                <div className="text-[11px] font-bold flex items-center justify-center gap-1.5">
                  <span>⚠️</span>
                  <span>邊緣懸垂危機</span>
                </div>
                <div className="text-[10px] text-amber-100/80 mt-0.5">
                  已有 <b className="text-amber-300 font-mono">{teeterCount}</b> 枚硬幣懸於落崖邊緣！
                </div>
              </div>
            )}

            {/* Live Run Telemetry */}
            <div className="mb-3.5 p-2.5 rounded-xl bg-slate-900/80 border border-amber-500/15">
              <div className="text-[11px] font-medium text-amber-200/80 mb-2">本局即時數據</div>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400 mb-0.5">即時回報率</div>
                  <div className={`font-extrabold text-sm font-mono ${
                    Number(liveRtp) >= 100 ? 'text-emerald-400' : 'text-amber-300'
                  }`}>
                    {liveRtp}%
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400 mb-0.5">最長連鎖</div>
                  <div className="font-extrabold text-sm font-mono text-sky-400">
                    {s?.longestCascade ?? 0}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400 mb-0.5">已投金幣</div>
                  <div className="font-bold text-xs font-mono text-amber-200">
                    {s?.creditsSpent ?? 0}
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400 mb-0.5">已落袋回收</div>
                  <div className="font-bold text-xs font-mono text-emerald-300">
                    {s?.coinsRecovered ?? 0}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Actions / Shortcuts */}
            <div className="p-2.5 rounded-xl bg-slate-900/80 border border-amber-500/15">
              <div className="text-[11px] font-medium text-amber-200/80 mb-1.5">快捷戰術投擲</div>
              <div className="grid grid-cols-2 gap-1.5">
                {specialButtons.map((k, i) => {
                  const specialCost = COST[k] * (fiendPush ? 2 : 1);
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={specialCost > (s?.creditsRemaining ?? 0)}
                      onClick={() => {
                        const next = specialRef.current === k ? 'normal' : k;
                        specialRef.current = next;
                        setSpecial(next);
                      }}
                      className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-between border ${
                        special === k
                          ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.5)]'
                          : 'bg-slate-950/80 text-amber-100/90 border-slate-800 hover:border-amber-500/40 disabled:opacity-40 disabled:cursor-not-allowed'
                      }`}
                    >
                      <span>{SPECIAL_LABEL[k]}</span>
                      <span className="text-[9px] px-1 py-0.5 rounded bg-black/40 font-mono">
                        {specialCost}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-amber-500/15 text-[10px] text-amber-200/50 flex items-center justify-between">
            <span>靜音: M 鍵・暫停: P</span>
            <span>特殊幣: 1-4 鍵</span>
          </div>
        </aside>
      </div>

      <div className="cc-special-bar shrink-0 flex justify-center items-center gap-2 px-3 py-2 flex-wrap">
        {specialButtons.map((k, i) => {
          const specialCost = COST[k] * (fiendPush ? 2 : 1);
          return (
            <button
              key={k}
              type="button"
              disabled={specialCost > (s?.creditsRemaining ?? 0)}
              onClick={() => {
                const next = specialRef.current === k ? 'normal' : k;
                specialRef.current = next;
                setSpecial(next);
              }}
              className={`cc-special min-h-[42px] px-3.5 py-1.5 font-bold text-xs sm:text-sm disabled:opacity-40 disabled:cursor-not-allowed ${
                special === k ? 'is-on' : ''
              }`}
            >
              <span className="cc-special__key" aria-hidden="true">
                {i + 1}
              </span>
              <span>{SPECIAL_LABEL[k]}</span>
              <span className="cc-mono text-[10px] font-bold opacity-80">{specialCost} 幣</span>
            </button>
          );
        })}
      </div>

      {ended && s && (
        <ResultOverlay
          compactStats
          hubHref="../../"
          title={
            activeMode
              ? modeCleared
                ? '關卡達成'
                : '未達標'
              : isDaily
                ? dailyCleared
                  ? '每日達標'
                  : '每日未達標'
                : '投幣用盡'
          }
          subtitle={
            activeMode
              ? modeCleared
                ? activeMode.goalLabel
                : `未達成：${activeMode.goalLabel}`
              : isDaily && activeDaily
                ? dailyCleared
                  ? activeDaily.goalLabel
                  : `未達成：${activeDaily.goalLabel}`
                : `回收 ${s.coinsRecovered} 枚・彩池爆開 ${s.jackpotBursts} 次`
          }
          variant={
            activeMode
              ? modeCleared
                ? 'win'
                : 'lose'
              : isDaily
                ? dailyCleared
                  ? 'win'
                  : 'lose'
                : s.score >= s.creditsSpent
                  ? 'win'
                  : 'neutral'
          }
          badge={newRecord ? '新紀錄' : undefined}
          stats={[
            ...(tableDef ? [{ label: '台面', value: tableDef.name }] : []),
            ...(activeMode ? [{ label: '模式', value: activeMode.name }] : []),
            ...(isDaily && activeDaily ? [{ label: '每日', value: activeDaily.dateKey }] : []),
            { label: '分數', value: s.score.toLocaleString('zh-Hant') },
            { label: '回收幣數', value: s.coinsRecovered },
            { label: '彩池爆開', value: `${s.jackpotBursts} 次 / +${Math.round(s.potAwarded)}` },
            { label: '最長連鎖', value: `${s.longestCascade} 枚` },
            ...(fever.feverCascades > 0
              ? [{ label: '狂熱連鎖', value: `${fever.feverCascades} 次` }]
              : []),
            { label: '時機加分', value: s.timingBonusCount },
            { label: '近失次數', value: s.nearMissCount },
            { label: '種子碼', value: s.seedCode },
          ]}
          primaryLabel={activeMode ? '再挑戰' : isDaily ? '再刷今日' : '再投一輪'}
          onPrimary={retryCurrent}
          secondaryLabel="回到主選單"
          onSecondary={() => setScreen('menu')}
        >
          {earnToast && <p className="relative z-10 mb-2 text-sm font-semibold text-emerald-200">{earnToast}</p>}
        </ResultOverlay>
      )}
      {showLore && (
        <OriginLoreModal dossier={COIN_CASCADE_LORE} onClose={() => setShowLore(false)} />
      )}
    </div>
  );
}

function MenuDialog({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div
      className="cc-dialog-scrim fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="cc-dialog-panel flex max-h-[85vh] w-full max-w-lg flex-col p-4 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="cc-display text-xl font-extrabold text-amber-200">{title}</h2>
            <p className="mt-1 text-xs font-semibold text-amber-100/65">{subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="關閉"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 py-2 text-xs font-black text-amber-100"
          >
            關閉
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
