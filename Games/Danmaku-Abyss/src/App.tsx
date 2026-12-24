import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { DANMAKU_ABYSS_LORE } from '@clubhouse/shared/lore/sportsArcade';
import { haptic } from '@clubhouse/shared/juice';
import {
  playCapture,
  playCombo,
  playImpact,
  playLose,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { GameCanvas } from './components/GameCanvas';
import { CabinetLeftWing, CabinetRightWing } from './components/CabinetWings';
import { CraftHangarModal } from './components/CraftHangarModal';
import {
  FirstRunGuide,
  hasSeenFirstRunGuide,
} from './components/FirstRunGuide';
import { allCards } from './game/cards';
import { FIELD_H, FIELD_W, FIXED_DT, STAGE_COUNT } from './game/constants';
import {
  CRAFTS,
  applyFreePlayResult,
  applyModeClearToProgress,
  craftById,
  isCraftUnlocked,
  loadProgress,
  saveProgress,
  type ProgressSave,
} from './game/crafts';
import { activeConditions, computeSteering, createRun, step, takeUpgrade } from './game/engine';
import {
  emptyJuice,
  observeJuice,
  prefersReducedMotion,
  tickJuice,
  type JuiceState,
} from './game/juice';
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
  modeIndexOf,
  saveModeProgress,
  type ModeProgress,
} from './game/modes';
import {
  buildDailyShareText,
  copyText,
  dailySeedCode,
  loadDailyBest,
  mergeDailyBest,
  saveDailyBest,
  todayKey,
  type DailyBestRecord,
} from './game/daily';
import { randomSeedCode } from './game/rng';
import {
  CONDITION_TEXT,
  UPGRADE_BY_ID,
  synergiesForUpgrade,
  synergyProgress,
} from './game/upgrades';
import type { PlayerInput, RunState } from './game/types';

const EclipseChamber = React.lazy(() => import('./components/EclipseChamber'));

type Screen = 'eclipse' | 'menu' | 'playing';
type RunKind = 'free' | 'mode' | 'daily';

const BEST_KEY = 'danmaku-abyss:best';

const RARITY_CLASS: Record<string, string> = {
  common: 'rarity-common',
  rare: 'rarity-rare',
  epic: 'rarity-epic',
};

const JUICE_AUDIO = {
  impact: playImpact,
  combo: playCombo,
  capture: playCapture,
};

/** Shared haptics only — keeps local juice.ts presentation-only for self-check. */
function pulseHaptics(prev: RunState | null, next: RunState): void {
  if (!prev) return;
  if (next.lives < prev.lives) haptic('impact');
  if (next.bombs < prev.bombs) haptic('impact', 0.9);
  if (next.specialCd > prev.specialCd && next.specialLeft > prev.specialLeft) {
    haptic('tap', 0.75);
  }
  if (next.parryCount > prev.parryCount) {
    haptic('combo', 0.65);
  }
  if (next.overdriveLeft > prev.overdriveLeft) {
    haptic('combo', 1.0);
  }
  if (next.spellsCaptured > prev.spellsCaptured) {
    haptic('win');
  }
  if (
    next.lastCardResult &&
    next.lastCardResult !== prev.lastCardResult &&
    next.lastCardResult === 'captured'
  ) {
    haptic('success');
  }
  const prevBoss = prev.enemies.find((e) => e.isBoss);
  const nextBoss = next.enemies.find((e) => e.isBoss);
  if (prevBoss && !nextBoss && next.bossSpawned) haptic('combo', 1.1);
  if (prev.enemies.length > next.enemies.length) {
    const nextIds = new Set(next.enemies.map((e) => e.id));
    const killed = prev.enemies.some((e) => !e.isBoss && !nextIds.has(e.id));
    if (killed) haptic('tap', 0.45);
  }
  if (next.grazeCount > prev.grazeCount && next.grazeCount > 0 && next.grazeCount % 8 === 0) {
    haptic('combo', 0.55);
  }
}

export default function App(): React.ReactElement {
  const [screen, setScreen] = useState<Screen>('menu');
  const [paused, setPaused] = useState(false);
  const [best, setBest] = useState(0);
  const [beatBest, setBeatBest] = useState(false);
  const [progress, setProgress] = useState<ProgressSave>(() => loadProgress());
  const [modeProgress, setModeProgress] = useState<ModeProgress>(() => loadModeProgress());
  const [showModes, setShowModes] = useState(false);
  const [showCrafts, setShowCrafts] = useState(false);
  const [showCaptures, setShowCaptures] = useState(false);
  const [showFirstRun, setShowFirstRun] = useState(() => !hasSeenFirstRunGuide());
  const [showLore, setShowLore] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(() => prefersReducedMotion());
  const [dailyBest, setDailyBest] = useState<DailyBestRecord>(() => loadDailyBest());
  const [shareCopied, setShareCopied] = useState(false);
  const [showLoadout, setShowLoadout] = useState(false);
  /** Mirrors the simulation for the HUD only; the canvas reads the ref directly. */
  const [hud, setHud] = useState<RunState | null>(null);
  /** Mode id for the active run; null = free play / daily. Kept so retry restarts the same mode. */
  const activeModeIdRef = useRef<string | null>(null);
  const runKindRef = useRef<RunKind>('free');
  const dailyDateRef = useRef(todayKey());
  const modeResultAppliedRef = useRef<string | null>(null);
  const freePlayResultAppliedRef = useRef<string | null>(null);
  const dailyResultAppliedRef = useRef<string | null>(null);

  const stateRef = useRef<RunState | null>(null);
  const juiceRef = useRef<JuiceState>(emptyJuice());
  const prevSimRef = useRef<RunState | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const bombRef = useRef(false);
  const specialRef = useRef(false);
  const overdriveRef = useRef(false);
  const pointerRef = useRef<{ active: boolean; x: number; y: number; focus: boolean } | null>(null);
  const anchorPosRef = useRef<{ x: number; y: number } | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const touchFocusRef = useRef(false);
  const [touchFocusActive, setTouchFocusActive] = useState(false);
  const rafRef = useRef(0);
  const accRef = useRef(0);
  const lastRef = useRef(0);
  const selectedCraftRef = useRef(progress.selectedCraftId);

  useEffect(() => {
    const raw = localStorage.getItem(BEST_KEY);
    if (raw) setBest(Number(raw) || 0);
  }, []);

  useEffect(() => {
    selectedCraftRef.current = progress.selectedCraftId;
  }, [progress.selectedCraftId]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = (): void => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const beginRun = useCallback((state: RunState, modeId: string | null, kind: RunKind) => {
    activeModeIdRef.current = modeId;
    runKindRef.current = kind;
    modeResultAppliedRef.current = null;
    freePlayResultAppliedRef.current = null;
    dailyResultAppliedRef.current = null;
    setShareCopied(false);
    setBeatBest(false);
    keysRef.current.clear();
    bombRef.current = false;
    specialRef.current = false;
    overdriveRef.current = false;
    stateRef.current = state;
    prevSimRef.current = null;
    juiceRef.current = emptyJuice();
    setHud(state);
    accRef.current = 0;
    lastRef.current = performance.now();
    setPaused(false);
    setShowLoadout(false);
    setScreen('playing');
  }, []);

  const startRun = useCallback(() => {
    beginRun(
      createRun(randomSeedCode(), { craftId: selectedCraftRef.current }),
      null,
      'free',
    );
  }, [beginRun]);

  const startDaily = useCallback(() => {
    const date = todayKey();
    dailyDateRef.current = date;
    beginRun(
      createRun(dailySeedCode(), { craftId: selectedCraftRef.current }),
      null,
      'daily',
    );
  }, [beginRun]);

  const startMode = useCallback(
    (modeId: string) => {
      const mode = modeById(modeId);
      if (!mode) return;
      beginRun(
        createRun(mode.seedCode, {
          ...mode.run,
          modeId: mode.id,
          craftId: selectedCraftRef.current,
        }),
        mode.id,
        'mode',
      );
    },
    [beginRun],
  );

  const selectCraft = useCallback((id: string) => {
    setProgress((prev) => {
      if (!isCraftUnlocked(craftById(id), prev.clearCount)) return prev;
      const next = { ...prev, selectedCraftId: id };
      saveProgress(next);
      return next;
    });
  }, []);

  const packTotal = modeCount();
  const packContinue = continueModeIndex(modeProgress.clearedCount);
  const packSubtitle = useMemo(() => {
    if (modeProgress.clearedCount >= packTotal) return `已完成 ${packTotal}/${packTotal}`;
    if (modeProgress.clearedCount > 0) {
      const next = MODE_PACK[packContinue];
      return `進度 ${modeProgress.clearedCount}/${packTotal}・下一關 ${next?.name ?? ''}`;
    }
    return `${packTotal} 關可刷・進度 0/${packTotal}`;
  }, [modeProgress.clearedCount, packContinue, packTotal]);

  const selectedCraft = craftById(progress.selectedCraftId);
  const captureCount = Object.keys(progress.capturedSpells).length;
  const cardNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allCards()) map.set(c.id, c.name);
    return map;
  }, []);

  const retryCurrent = useCallback(() => {
    if (runKindRef.current === 'daily') {
      startDaily();
      return;
    }
    const modeId = activeModeIdRef.current;
    if (modeId) startMode(modeId);
    else startRun();
  }, [startMode, startRun, startDaily]);

  const pick = useCallback((id: string) => {
    const s = stateRef.current;
    if (!s) return;
    const next = takeUpgrade(s, id);
    stateRef.current = next;
    setHud(next);
    accRef.current = 0;
    lastRef.current = performance.now();
  }, []);

  // ── Input ──────────────────────────────────────────────────────────────────

  const readInput = useCallback((s: RunState): PlayerInput => {
    const keys = keysRef.current;
    let dx = 0;
    let dy = 0;
    let targetDistance: number | undefined;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;
    let focus = keys.has('ShiftLeft') || keys.has('ShiftRight') || touchFocusRef.current;

    const p = pointerRef.current;
    if (p?.active) {
      // Steer toward the finger rather than snapping to it: teleporting the
      // ship under the thumb makes the tiny hitbox impossible to place, which
      // is the one thing this game cannot afford to get wrong.
      ({ dx, dy, targetDistance } = computeSteering(s.px, s.py, p.x, p.y));
      focus = focus || p.focus || (activePointersRef.current.size >= 2);
    }

    const bomb = bombRef.current;
    bombRef.current = false;
    const special = specialRef.current;
    specialRef.current = false;
    const overdrive = overdriveRef.current;
    overdriveRef.current = false;
    return { dx, dy, targetDistance, focus, bomb, special, overdrive };
  }, []);

  const holdTimer = useRef<number | null>(null);
  const suspended = paused || showLore || showLoadout;
  const acceptingInput = !suspended && screen === 'playing' && hud?.phase === 'playing';
  useEffect(() => {
    if (acceptingInput) return;
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
    keysRef.current.clear();
    pointerRef.current = null;
    anchorPosRef.current = null;
    activePointersRef.current.clear();
    bombRef.current = false;
    specialRef.current = false;
    overdriveRef.current = false;
    touchFocusRef.current = false;
    setTouchFocusActive(false);
  }, [acceptingInput]);

  // Leaving the game is a pause, never an invitation to spend a life offscreen.
  useEffect(() => {
    if (screen !== 'playing') return;
    const pauseAway = () => {
      if (stateRef.current?.phase !== 'playing') return;
      keysRef.current.clear();
      pointerRef.current = null;
      bombRef.current = false;
      specialRef.current = false;
      overdriveRef.current = false;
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
    const down = (e: KeyboardEvent): void => {
      if (e.defaultPrevented || e.isComposing || showLore) return;
      if (showLoadout) {
        if (e.code === 'Escape') setShowLoadout(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      if (e.metaKey || e.ctrlKey || e.altKey || target?.isContentEditable ||
          (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;

      // Sakurai Rapid Retry (gameplay-ux-009): Space/Enter/R to immediately restart when run ended
      const s = stateRef.current;
      if (s && (s.phase === 'lost' || s.phase === 'won')) {
        if (e.repeat) return;
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR') {
          e.preventDefault();
          retryCurrent();
          return;
        }
      }

      // Quick 1/2/3 selection during Roguelike upgrade draft
      if (s?.phase === 'upgrade') {
        if (e.code === 'Digit1' || e.code === 'Numpad1') {
          if (s.offered[0]) {
            e.preventDefault();
            pick(s.offered[0]);
            return;
          }
        } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
          if (s.offered[1]) {
            e.preventDefault();
            pick(s.offered[1]);
            return;
          }
        } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
          if (s.offered[2]) {
            e.preventDefault();
            pick(s.offered[2]);
            return;
          }
        }
      }
      if (s?.phase !== 'playing') return;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        if (!e.repeat) setPaused((p) => !p);
        return;
      }
      if (paused || e.repeat) return;
      if (e.code === 'KeyZ') {
        e.preventDefault();
        if (!e.repeat) bombRef.current = true;
        return;
      }
      if (e.code === 'KeyX') {
        e.preventDefault();
        if (!e.repeat) specialRef.current = true;
        return;
      }
      if (e.code === 'KeyV') {
        e.preventDefault();
        if (!e.repeat) overdriveRef.current = true;
        return;
      }
      if (e.code.startsWith('Arrow') || e.code.startsWith('Shift') || 'KeyAKeyDKeyWKeyS'.includes(e.code)) {
        e.preventDefault();
      }
      keysRef.current.add(e.code);
    };
    const up = (e: KeyboardEvent): void => {
      keysRef.current.delete(e.code);
    };
    // The result dialog traps bubbling keys. Keep R available while a button has focus.
    const capture = hud?.phase === 'lost' || hud?.phase === 'won';
    window.addEventListener('keydown', down, capture);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down, capture);
      window.removeEventListener('keyup', up);
    };
  }, [screen, paused, showLore, showLoadout, hud?.phase, retryCurrent, pick]);

  // ── Fixed-timestep loop ────────────────────────────────────────────────────

  useEffect(() => {
    if (screen !== 'playing') return;

    let hudClock = 0;
    const frame = (now: number): void => {
      rafRef.current = requestAnimationFrame(frame);
      const s = stateRef.current;
      if (!s) return;

      const dtReal = Math.min(0.25, (now - lastRef.current) / 1000);
      lastRef.current = now;

      // Presentation timers always tick so shake decays during pause / hit-stop.
      if (!reduceMotion) tickJuice(juiceRef.current, dtReal);

      if (suspended || s.phase !== 'playing') return;

      // Hit-stop freezes the simulation briefly without freezing the canvas.
      if (!reduceMotion && juiceRef.current.hitStop > 0) return;

      accRef.current += dtReal;
      let next = s;
      // Fixed steps only: the simulation must advance in whole FIXED_DT ticks
      // or the run stops being reproducible from its seed and inputs.
      let budget = 8;
      while (accRef.current >= FIXED_DT && budget-- > 0) {
        accRef.current -= FIXED_DT;
        const prev = next;
        next = step(next, readInput(next), FIXED_DT);
        pulseHaptics(prevSimRef.current ?? prev, next);
        if (!reduceMotion) {
          observeJuice(juiceRef.current, prevSimRef.current ?? prev, next, JUICE_AUDIO);
        }
        prevSimRef.current = next;
        if (next.phase !== 'playing') break;
      }
      stateRef.current = next;

      hudClock += dtReal;
      if (hudClock > 0.1 || next.phase !== 'playing') {
        hudClock = 0;
        setHud(next);
      }
    };
    rafRef.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafRef.current);
  }, [screen, suspended, readInput, reduceMotion]);

  // Record free-play / daily / mode-pack progress once a run ends.
  useEffect(() => {
    if (!hud || (hud.phase !== 'lost' && hud.phase !== 'won')) return;

    if (runKindRef.current === 'daily') {
      const date = dailyDateRef.current || todayKey();
      const resultKey = `daily:${date}:${hud.phase}:${hud.score}:${hud.craftId}`;
      if (dailyResultAppliedRef.current === resultKey) return;
      dailyResultAppliedRef.current = resultKey;

      const previous = loadDailyBest();
      setBeatBest(hud.score > (previous.date === date ? previous.bestScore : 0));
      const merged = mergeDailyBest(
        previous,
        date,
        hud.score,
        hud.stage,
        hud.craftId,
        hud.captures,
        hud.phase === 'won',
      );
      saveDailyBest(merged);
      setDailyBest(merged);

      // Daily feeds craft unlocks / gallery / craftBest, but never free-play BEST_KEY.
      setProgress((prev) => {
        const next = applyFreePlayResult(prev, hud);
        saveProgress(next);
        return next;
      });
      return;
    }

    if (!hud.modeId) {
      const resultKey = `free:${hud.phase}:${hud.score}:${hud.craftId}:${hud.captures}`;
      if (freePlayResultAppliedRef.current === resultKey) return;
      freePlayResultAppliedRef.current = resultKey;

      setBeatBest(hud.score > best);
      if (hud.score > best) {
        setBest(hud.score);
        localStorage.setItem(BEST_KEY, String(hud.score));
      }
      setProgress((prev) => {
        const next = applyFreePlayResult(prev, hud);
        saveProgress(next);
        return next;
      });
      return;
    }

    const resultKey = `${hud.modeId}:${hud.phase}:${hud.score}:${hud.captures}`;
    if (modeResultAppliedRef.current === resultKey) return;
    modeResultAppliedRef.current = resultKey;

    const index = modeIndexOf(hud.modeId);
    if (index < 0) return;
    setBeatBest(hud.score > (modeProgress.bestScore[hud.modeId] ?? 0));
    const mode = modeById(hud.modeId);
    const goalMet = mode ? evaluateModeGoal(mode, hud) : false;
    setModeProgress((prev) => {
      const next = applyModeResult(prev, index, hud);
      saveModeProgress(next);
      return next;
    });
    setProgress((prev) => {
      const next = applyModeClearToProgress(prev, hud, goalMet);
      saveProgress(next);
      return next;
    });
  }, [hud, best, modeProgress]);

  // Shared suite SFX when the ResultOverlay appears (once per ended run).
  const endSfxSeed = useRef<string | null>(null);
  useEffect(() => {
    if (!hud || (hud.phase !== 'lost' && hud.phase !== 'won')) {
      endSfxSeed.current = null;
      return;
    }
    const key = `${hud.seedCode}:${hud.phase}:${hud.score}`;
    if (endSfxSeed.current === key) return;
    endSfxSeed.current = key;
    const mode = hud.modeId ? modeById(hud.modeId) : undefined;
    const success = hud.phase === 'won' && (!mode || evaluateModeGoal(mode, hud));
    if (success) {
      playWin();
      haptic('win');
    } else {
      playLose();
      haptic('error');
    }
  }, [hud]);

  const shareDailyResult = useCallback(async () => {
    if (!hud) return;
    const date = dailyDateRef.current || todayKey();
    const text = buildDailyShareText({
      date,
      seedCode: hud.seedCode,
      score: Math.max(hud.score, dailyBest.date === date ? dailyBest.bestScore : hud.score),
      stage: hud.stage,
      endStage: hud.config.endStage,
      craftName: craftById(hud.craftId).name,
      captures: hud.captures,
      cleared: hud.phase === 'won' || (dailyBest.date === date && dailyBest.cleared),
      attempts: dailyBest.date === date ? dailyBest.attempts : undefined,
    });
    const ok = await copyText(text);
    setShareCopied(ok);
  }, [hud, dailyBest]);

  // ── Pointer steering ───────────────────────────────────────────────────────

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const toField = useCallback((clientX: number, clientY: number) => {
    const el = surfaceRef.current;
    if (!el) return { x: FIELD_W / 2, y: FIELD_H / 2 };
    const r = el.getBoundingClientRect();
    const scale = Math.min(r.width / FIELD_W, r.height / FIELD_H);
    const ox = (r.width - FIELD_W * scale) / 2;
    const oy = (r.height - FIELD_H * scale) / 2;
    return {
      x: (clientX - r.left - ox) / scale,
      // Lift the ship above the finger so the thumb never covers the hitbox.
      y: (clientY - r.top - oy) / scale - 46,
    };
  }, []);


  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (suspended || stateRef.current?.phase !== 'playing') return;
      const p = toField(e.clientX, e.clientY);
      activePointersRef.current.set(e.pointerId, { x: p.x, y: p.y });
      e.currentTarget.setPointerCapture(e.pointerId);
      // Extra fingers only engage focus. The oldest contact owns steering.
      if (activePointersRef.current.size > 1) return;
      const initialFocus = e.button === 2;

      pointerRef.current = { active: true, x: p.x, y: p.y, focus: initialFocus };
      anchorPosRef.current = { x: p.x, y: p.y };

      if (holdTimer.current !== null) {
        window.clearTimeout(holdTimer.current);
        holdTimer.current = null;
      }

      // If already focused via multi-touch or right-click, no need to wait for timer
      if (!initialFocus) {
        holdTimer.current = window.setTimeout(() => {
          // Stationary hold triggers focus mode for threading tight bullet lanes
          if (pointerRef.current) {
            pointerRef.current.focus = true;
          }
        }, 220);
      }
    },
    [toField, suspended],
  );
  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!pointerRef.current?.active || !activePointersRef.current.has(e.pointerId)) return;
      const p = toField(e.clientX, e.clientY);
      activePointersRef.current.set(e.pointerId, { x: p.x, y: p.y });
      if (activePointersRef.current.keys().next().value !== e.pointerId) return;
      pointerRef.current.x = p.x;
      pointerRef.current.y = p.y;

      const isMultiTouch = activePointersRef.current.size >= 2;
      if (isMultiTouch || (e.buttons & 2) !== 0) return;

      // Velocity/displacement gating: if the player is actively sweeping/dragging,
      // prevent or release focus mode so fast sweeping stays at FAST_SPEED = 260.
      if (anchorPosRef.current) {
        const dist = Math.hypot(p.x - anchorPosRef.current.x, p.y - anchorPosRef.current.y);
        // If movement exceeds the micro-jitter threshold (10px), the player is sweeping
        if (dist > 10) {
          anchorPosRef.current = { x: p.x, y: p.y };
          // If in focus mode from a previous hold, break out of focus mode into fast sweep
          if (pointerRef.current.focus && !touchFocusRef.current) {
            pointerRef.current.focus = false;
          }
          // Reset the stationary hold timer
          if (holdTimer.current !== null) {
            window.clearTimeout(holdTimer.current);
          }
          holdTimer.current = window.setTimeout(() => {
            if (pointerRef.current) pointerRef.current.focus = true;
          }, 220);
        }
      }
    },
    [toField],
  );
  const endPointer = useCallback((e?: React.PointerEvent) => {
    if (e) {
      activePointersRef.current.delete(e.pointerId);
    } else {
      activePointersRef.current.clear();
    }
    if (activePointersRef.current.size === 0) {
      if (holdTimer.current !== null) {
        window.clearTimeout(holdTimer.current);
        holdTimer.current = null;
      }
      pointerRef.current = null;
      anchorPosRef.current = null;
    } else if (pointerRef.current) {
      // Switch active tracking to remaining finger
      const remaining = activePointersRef.current.values().next().value;
      if (remaining) {
        pointerRef.current.x = remaining.x;
        pointerRef.current.y = remaining.y;
        anchorPosRef.current = remaining;
      }
    }
  }, []);

  // ── Screens ────────────────────────────────────────────────────────────────

  if (screen === 'eclipse') {
    return <React.Suspense fallback={<p role="status">載入星蝕三相中…</p>}>
      <EclipseChamber exit={() => setScreen('menu')} />
    </React.Suspense>;
  }
  if (screen === 'menu') {
    return (
      <div className="da-title-shell">
        <BackToMenu />
        {showFirstRun && <FirstRunGuide onClose={() => setShowFirstRun(false)} />}
        {showLore && (
          <OriginLoreModal dossier={DANMAKU_ABYSS_LORE} onClose={() => setShowLore(false)} />
        )}
        <div className="da-title-stage">
          <div className="da-title-field">
            <div className="da-title-copy">
              <h1 className="da-title-shout da-glow-title">彈幕深淵</h1>
              <p className="da-title-sub">Danmaku Abyss</p>
              <p className="da-title-lead">靠得越近，打得越痛，也死得越快。</p>
            </div>
            <svg className="ec-moth" aria-hidden="true" viewBox="-210 -150 420 300">
              <defs>
                <linearGradient id="wingTint" x1="0" y1="0" x2=".7" y2="1">
                  <stop stopColor="#ffcff3"/><stop offset=".6" stopColor="#cf64e9"/><stop offset="1" stopColor="#7739a3"/>
                </linearGradient>
              </defs>
              {[52,68,98,119,166,201].map(r=><circle key={r} r={r} fill="none" stroke="#f396ff47" strokeWidth=".7"/>)}
              {Array.from({length:48},(_,i)=><g key={i} transform={`rotate(${i*7.5})`}>
                <path d="M0 72V78 M0 165V170" stroke="#ffd9fd55"/>
                <circle r="2" cy={112+22*Math.sin(i*Math.PI/4)} fill={i%2?'#ffcd83':'#ff98bc'}/>
                <circle r="1.5" cy={160+24*Math.cos(i*Math.PI/3)} fill="#ba95f9"/>
              </g>)}
              {[-1,1].map(side=><g key={side} transform={`scale(${side} 1)`}>
                <path d="M11 8L83 -67L156 -90L123 -5L78 17Z" fill="url(#wingTint)" stroke="#ffc8fc"/>
                <path d="M32 0L117 -67L146 -82L98 -13Z" fill="#411565"/>
                <path d="M37 12L111 23L66 66L38 45Z" fill="#ffd08a"/>
                <path d="M44 16L93 25L68 46Z" fill="#ae47ab"/>
                <circle cx="94" cy="-35" r="15" fill="#fd83ed"/><circle cx="94" cy="-35" r="9" fill="#fffce6"/>
              </g>)}
              <circle r="47" fill="#160c35" stroke="#f07dfa" strokeWidth="4"/>
              <circle r="31" fill="url(#wingTint)"/>
              <path d="M0 -40L22 0L0 40L-22 0Z" fill="#fff4ce"/>
              <path d="M0 -17L10 0L0 17L-10 0Z" fill="#c146ec"/>
            </svg>
          </div>
          <div className="da-title-band">
            <p className="da-title-band__text">
              傷害隨距離衰減，擦彈倍率隨距離上升——站哪裡是唯一重要的問題。
            </p>
            <button type="button" className="eclipse-entry" onClick={() => setScreen('eclipse')}>
              <b>星蝕三相</b><span>選流派、擦彈蓄能，擊破三相首領</span><strong aria-hidden="true">→</strong>
            </button>
            <button type="button" onClick={startRun} className="da-cta">
              潛入深淵
            </button>
          </div>
        </div>

        <div className="da-title-body">
          <div className="da-statement-row">
            <div className="da-tile da-tile--hot">
              <h2>站到最危險的位置</h2>
              <p>五個階段構築戰機；擦彈、靈擊與特技決定你能潛多深。</p>
            </div>
            <div className="da-tile da-tile--ice">
              <h3>集中穿針</h3>
              <p>Shift／長按減速並顯示判定點。</p>
            </div>
          </div>

          <div className="da-tile da-tile--amber">
            <p className="da-runin">
              <b>靈擊（Z）</b>清空子彈換命，擦彈倍率歸零。
              <b> 特技（X）</b>為機體專屬冷卻技，不花靈擊。
              <b> 深淵爆發（V）</b>滿槽啟動 5 秒時緩煉金，增傷並將近彈化為星晶。
              死亡扣一命、掉一級火力，碎片會撒在你倒下的地方。
            </p>
          </div>

          <div className="da-actions">
            <button
              type="button"
              onClick={startDaily}
              aria-label={`今日挑戰種子 ${dailySeedCode()}`}
              className="da-btn da-btn--daily"
            >
              今日挑戰
            </button>
            <p className="da-meta">
              種子 {dailySeedCode()}
              {dailyBest.date === todayKey() && dailyBest.attempts > 0
                ? `・今日最佳 ${dailyBest.bestScore.toLocaleString('zh-Hant')}${dailyBest.cleared ? '・已通關' : ''}`
                : '・尚無今日紀錄'}
            </p>
            <button
              type="button"
              onClick={() => setShowCrafts(true)}
              aria-label={`選擇機體。目前 ${selectedCraft.name}`}
              className="da-btn da-btn--craft"
            >
              選擇機體・{selectedCraft.name}
            </button>
            <button
              type="button"
              onClick={() => setShowModes(true)}
              aria-label={`開啟模式關卡包。${packSubtitle}`}
              className="da-btn da-btn--mode"
            >
              模式／關卡包
            </button>
            <p className="da-meta">{packSubtitle}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowCaptures(true)}
                className="da-btn da-btn--ghost"
                style={{ width: 'auto', flex: '1 1 8rem' }}
              >
                符卡圖鑑
              </button>
              <button
                type="button"
                onClick={() => setShowFirstRun(true)}
                className="da-btn da-btn--ghost min-h-[44px] touch-manipulation"
                style={{ width: 'auto', flex: '1 1 8rem' }}
              >
                操作教學
              </button>
              <button
                type="button"
                onClick={() => setShowLore(true)}
                className="da-btn da-btn--ghost min-h-[44px] touch-manipulation border-purple-400/40 text-purple-200"
                style={{ width: 'auto', flex: '1 1 100%' }}
                aria-label="文化源流與玩法圖鑑"
              >
                📜 文化源流與玩法圖鑑
              </button>
            </div>
          </div>

          <p className="da-meta">
            機體 <b>{selectedCraft.name}</b>
            <span>・特技 {selectedCraft.special.name}</span>
            {progress.clearCount > 0 ? `・通關 ${progress.clearCount}` : ''}
            {captureCount > 0 ? `・符卡 ${captureCount}` : ''}
            {best > 0 ? `・自由最佳 ${best.toLocaleString('zh-Hant')}` : ''}
          </p>

          <div>
            <JuiceSettingsPanel compact />
          </div>
        </div>

        {showModes && (
          <div
            className="da-dialog-scrim fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="da-modes-title"
            onClick={() => setShowModes(false)}
          >
            <div
              className="da-dialog flex max-h-[85vh] w-full max-w-lg flex-col rounded-[16px] p-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="da-modes-title" className="text-xl font-black text-fuchsia-100">
                    模式／關卡包
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    練習關・高難通關・指定符卡・分模式最佳紀錄・進度獨立於自由遊玩
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="關閉模式關卡包"
                  onClick={() => setShowModes(false)}
                  className="da-close"
                >
                  關閉
                </button>
              </div>

              <button
                type="button"
                aria-label="繼續模式關卡包"
                onClick={() => {
                  const mode = modeAt(packContinue);
                  if (!mode) return;
                  setShowModes(false);
                  startMode(mode.id);
                }}
                className="da-cta da-cta--ice mt-4 w-full"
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
                  return (
                    <li key={mode.id}>
                      <button
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          setShowModes(false);
                          startMode(mode.id);
                        }}
                        className="da-list-item"
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-100">
                            {mode.name}
                          </span>
                          <span className="text-xs text-slate-400">
                            {!unlocked ? '未解鎖' : done ? '已通關' : '挑戰'}
                          </span>
                        </span>
                        {unlocked && (
                          <>
                            <span className="mt-1 text-sm text-slate-400">{mode.blurb}</span>
                            <span className="mt-1 text-xs text-fuchsia-300">
                              目標：{mode.goalLabel}
                              {typeof modeBest === 'number' ? `・最佳 ${modeBest.toLocaleString('zh-Hant')}` : ''}
                            </span>
                          </>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}

        {showCrafts && (
          <CraftHangarModal
            progress={progress}
            onSelectCraft={selectCraft}
            onClose={() => setShowCrafts(false)}
          />
        )}

        {showCaptures && (
          <div
            className="da-dialog-scrim fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="da-captures-title"
            onClick={() => setShowCaptures(false)}
          >
            <div
              className="da-dialog flex max-h-[85vh] w-full max-w-lg flex-col rounded-[16px] p-4 text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="da-captures-title" className="text-xl font-black text-fuchsia-100">
                    符卡圖鑑
                  </h2>
                  <p className="mt-1 text-sm text-slate-400">
                    已 Capture {captureCount} 張・時限內擊破才計入
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="關閉符卡圖鑑"
                  onClick={() => setShowCaptures(false)}
                  className="da-close"
                >
                  關閉
                </button>
              </div>
              <ul className="mt-3 max-h-[50vh] space-y-1.5 overflow-y-auto pr-1 text-sm">
                {captureCount === 0 ? (
                  <li className="text-slate-500">尚未 Capture 任何符卡。</li>
                ) : (
                  Object.keys(progress.capturedSpells).map((id) => (
                    <li
                      key={id}
                      className="rounded-xl bg-slate-900 px-3 py-2 text-slate-200 shadow-[inset_0_0_0_2px_rgba(232,121,249,0.28)]"
                    >
                      {cardNameById.get(id) ?? id}
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        )}
      </div>
    );
  }

  const s = hud;
  const ended = s && (s.phase === 'lost' || s.phase === 'won');
  const boss = s?.enemies.find((e) => e.isBoss);
  const isDailyRun = runKindRef.current === 'daily';
  const activeMode = s?.modeId ? modeById(s.modeId) : undefined;
  const modeCleared = s && activeMode ? evaluateModeGoal(activeMode, s) : false;
  const activeCraft = craftById(s?.craftId ?? selectedCraft.id);
  // Only the conditions this run's picks actually key off are worth showing.
  const watched = new Set(
    (s?.upgrades ?? []).map((id) => UPGRADE_BY_ID[id]?.conditional?.when).filter(Boolean) as string[],
  );
  const liveConditions = s
    ? [...activeConditions(s)].filter((c) => watched.has(c))
    : [];
  const hudSynergies = s
    ? synergyProgress(s.upgrades).filter((st) => st.active || st.oneAway)
    : [];

  const specialCd = s?.specialCd ?? 0;
  const specialLabel =
    specialCd > 0
      ? `${activeCraft.special.name} ${Math.ceil(specialCd)}s`
      : (s?.specialLeft ?? 0) > 0
        ? `${activeCraft.special.name}!`
        : activeCraft.special.name;

  const odPct = Math.floor(s?.overdrive ?? 0);
  const odLeft = s?.overdriveLeft ?? 0;
  const odReady = odPct >= 100 && odLeft <= 0;

  return (
    <div className="da-play">
      {!ended && <BackToMenu onBackToTitle={() => setScreen('menu')} />}
      {s?.phase === 'playing' && !suspended && (
        <button type="button" title="暫停 (P / Esc)" onClick={() => setPaused(true)}
          className="fixed top-3 right-3 z-30 min-h-[44px] rounded-xl border border-cyan-400/50 bg-slate-950 px-4 text-sm font-bold text-cyan-100 touch-manipulation">
          暫停
        </button>
      )}
      {showLore && (
        <OriginLoreModal dossier={DANMAKU_ABYSS_LORE} onClose={() => setShowLore(false)} />
      )}

      {/* HUD: score + vitals lead; mode/craft/stage stay secondary so the field stays readable. */}
      <div className="da-hud">
        <div className="da-hud-vitals">
          {isDailyRun && <span className="da-hud-chip da-hud-chip--daily">每日挑戰</span>}
          {activeMode && <span className="da-hud-chip da-hud-chip--mode">{activeMode.name}</span>}
          <span className="da-hud-vital da-hud-vital--life" aria-label="殘機">
            殘機 {'♥'.repeat(Math.max(0, s?.lives ?? 0)) || '—'}
          </span>
          <span className="da-hud-vital da-hud-vital--bomb" aria-label="靈擊數">
            靈擊 {'✦'.repeat(Math.max(0, s?.bombs ?? 0)) || '—'}
          </span>
          <span
            className={`da-hud-vital da-hud-vital--special${specialCd > 0 ? ' is-cooling' : ''}`}
          >
            特技 {specialLabel}
          </span>
          {odReady ? (
            <button
              type="button"
              onClick={() => {
                overdriveRef.current = true;
              }}
              aria-label="啟動深淵爆發"
              className="da-hud-vital da-hud-vital--overdrive is-ready cursor-pointer"
            >
              ✦ 爆發就緒 [V]
            </button>
          ) : (
            <span
              className={`da-hud-vital da-hud-vital--overdrive${odLeft > 0 ? ' is-active' : ''}`}
              aria-label="深淵爆發量表"
            >
              爆發 {odLeft > 0 ? `${odLeft.toFixed(1)}s` : `${odPct}%`}
            </span>
          )}
          <span className="da-hud-chip">
            機體 <b className="text-cyan-200">{activeCraft.name}</b>
          </span>
          <span className="da-hud-chip">
            階段{' '}
            <b className="text-slate-100">
              {Math.min(s?.stage ?? 1, STAGE_COUNT)}/{s?.config.endStage ?? STAGE_COUNT}
            </b>
          </span>
        </div>
        <div className="da-hud-meta">
          {s && s.upgrades.length > 0 && (
            <button
              type="button"
              onClick={() => setShowLoadout(true)}
              className="da-hud-chip text-fuchsia-300 border border-fuchsia-500/40 hover:bg-fuchsia-950/60 transition-all font-bold lg:hidden"
              aria-label={`檢視本局強化 (${s.upgrades.length})`}
            >
              強化 {s.upgrades.length}
            </button>
          )}
          <span className="da-hud-chip">
            火力 <b className="text-cyan-300">{s?.powerTier ?? 1}</b>
          </span>
          <span className="da-hud-graze">擦彈 ×{(s?.grazeMult ?? 1).toFixed(2)}</span>
          <span className="da-hud-score" aria-label={`分數 ${(s?.score ?? 0).toLocaleString('zh-Hant')}`}>
            <span className="da-hud-score__label">分數</span>
            {(s?.score ?? 0).toLocaleString('zh-Hant')}
          </span>
          <button
            type="button"
            onClick={() => setShowLore(true)}
            className="da-hud-chip min-h-[44px] touch-manipulation border border-purple-400/40 bg-purple-950/60 text-purple-200 hover:bg-purple-900/60 font-bold cursor-pointer"
            aria-label="文化源流與玩法圖鑑"
            title="文化源流與玩法圖鑑"
          >
            📜 圖鑑
          </button>
        </div>
      </div>

      {/* Conditions & Build Synergy mini badges: visible whenever active or 1 card away. */}
      {s && (liveConditions.length > 0 || hudSynergies.length > 0) && (
        <div className="shrink-0 px-3 pb-1 flex gap-1.5 flex-wrap">
          {hudSynergies.map((st) => (
            <span
              key={st.def.id}
              className={`da-synergy-pill da-synergy-pill--${st.def.accent}${st.active ? ' is-active' : ''}`}
              title={st.def.desc}
            >
              {st.active ? `★ ${st.def.name}` : `${st.def.name} ${st.owned}/${st.def.required}`}
            </span>
          ))}
          {liveConditions.map((c) => (
            <span key={c} className="da-condition">
              {CONDITION_TEXT[c]}
            </span>
          ))}
        </div>
      )}

      {boss?.card && (
        <div className="da-card-banner shrink-0 lg:hidden">
          <span>{!boss.cardDamaged && !boss.cardBombed ? `★ ${boss.card.name}` : boss.card.name}</span>
          <span className="tabular-nums">
            {Math.max(0, boss.card.timeLimit - boss.cardElapsed).toFixed(1)}s
          </span>
        </div>
      )}

      {/* Field with Cabinet Wings on desktop */}
      <div className="flex-1 min-h-0 flex justify-center relative overflow-hidden">
        {/* Left Wing (Desktop) */}
        <CabinetLeftWing
          hud={s}
          onTriggerOverdrive={() => {
            overdriveRef.current = true;
          }}
        />

        {/* Center Battle Field Container */}
        <div
          ref={surfaceRef}
          className="flex-1 max-w-[480px] min-h-0 relative h-full flex flex-col"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onContextMenu={(event) => event.preventDefault()}
        >
          <GameCanvas
            stateRef={stateRef}
            juiceRef={juiceRef}
            paused={suspended}
            reduceMotion={reduceMotion}
          />

          {paused && !ended && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="da-pause">
                <p>暫停</p>
                <p className="mt-1 text-sm text-slate-400">按 P 或 Esc 繼續</p>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => setPaused(false)}
                    className="rounded-xl border border-cyan-400/60 bg-slate-900 px-6 py-3 text-base font-bold text-cyan-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 touch-manipulation"
                  >
                    繼續遊戲
                  </button>
                  <button
                    type="button"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => {
                      setPaused(false);
                      setScreen('menu');
                    }}
                    className="rounded-xl border border-white/15 bg-slate-800 px-6 py-2.5 text-sm font-bold text-slate-200 hover:bg-slate-700 touch-manipulation"
                  >
                    回到主選單
                  </button>
                </div>
              </div>
            </div>
          )}

          {s?.phase === 'upgrade' && (
            <div className="da-upgrade-scrim absolute inset-0 flex items-center justify-center p-4">
              <div className="w-full max-w-md">
                <p className="mb-3 text-center text-base font-bold text-fuchsia-100">
                  第 {s.stage} 階段結束 — 選擇一項強化
                </p>
                <div className="grid gap-2">
                  {s.offered.map((id, idx) => {
                    const u = UPGRADE_BY_ID[id];
                    if (!u) return null;
                    const synHints = synergiesForUpgrade(id, s.upgrades);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => pick(id)}
                        className={`da-upgrade-card ${RARITY_CLASS[u.rarity] ?? 'rarity-common'}`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-black">[{idx + 1}] {u.name}</span>
                          {synHints.length > 0 && (
                            <span className="flex gap-1 flex-wrap">
                              {synHints.map((h) => (
                                <span
                                  key={h.def.id}
                                  className={`da-synergy-pill da-synergy-pill--${h.def.accent}${h.willActivate || h.alreadyActive ? ' is-active' : ''}`}
                                >
                                  {h.willActivate
                                    ? `★ 啟動共鳴：${h.def.name}`
                                    : h.alreadyActive
                                      ? `★ ${h.def.name}`
                                      : `${h.def.name} ${h.nextOwned}/${h.def.required}`}
                                </span>
                              ))}
                            </span>
                          )}
                        </div>
                        <span className="mt-0.5 block text-sm text-slate-400">{u.text}</span>
                        {u.conditional && (
                          <span className="mt-1 block text-xs text-fuchsia-300">
                            條件：{CONDITION_TEXT[u.conditional.when]}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Wing (Desktop) */}
        <CabinetRightWing
          hud={s}
          best={best}
          dailyBest={dailyBest}
          isDailyRun={isDailyRun}
          activeMode={activeMode}
        />
      </div>

      {/* Mobile Active Upgrades Sheet */}
      {showLoadout && s && (
        <div
          className="da-dialog-scrim fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="本局強化裝備庫"
          onClick={() => setShowLoadout(false)}
        >
          <div
            className="da-dialog flex max-h-[85vh] w-full max-w-md flex-col rounded-[20px] p-4 text-left border border-fuchsia-500/40 bg-[#0e0c24]/95 shadow-[0_0_36px_rgba(232,121,249,0.25)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-fuchsia-500/20 pb-2 mb-3">
              <h3 className="font-display text-base font-bold text-fuchsia-200">
                本局強化裝備 ({s.upgrades.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowLoadout(false)}
                className="da-close text-xs"
              >
                關閉
              </button>
            </div>
            {hudSynergies.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-1.5">
                {hudSynergies.map((st) => (
                  <span
                    key={st.def.id}
                    className={`da-synergy-pill da-synergy-pill--${st.def.accent}${st.active ? ' is-active' : ''}`}
                    title={st.def.desc}
                  >
                    {st.active ? `★ ${st.def.name}：${st.def.desc}` : `${st.def.name} ${st.owned}/${st.def.required}`}
                  </span>
                ))}
              </div>
            )}
            <ul className="space-y-2 overflow-y-auto max-h-[60vh] pr-1 text-xs">
              {s.upgrades.map((id, idx) => {
                const u = UPGRADE_BY_ID[id];
                if (!u) return null;
                const rarityClass = RARITY_CLASS[u.rarity] ?? 'rarity-common';
                return (
                  <li key={`${id}-${idx}`} className={`rounded-xl border p-2.5 ${rarityClass}`}>
                    <div className="flex items-center justify-between font-bold">
                      <span>{u.name}</span>
                      <span className="text-[10px] uppercase font-mono">{u.rarity}</span>
                    </div>
                    <p className="text-slate-300 mt-1">{u.text}</p>
                    {u.conditional && (
                      <span className="text-amber-300 block mt-1 text-[11px]">
                        條件：{CONDITION_TEXT[u.conditional.when]}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Touch focus / special / overdrive / bomb: kept off the field so steering never hits them. */}
      <div className="da-touchbar">
        <button
          type="button"
          aria-label="集中（低速移動）"
          disabled={suspended || s?.phase !== 'playing'}
          onPointerDown={event => {
            event.currentTarget.setPointerCapture(event.pointerId);
            touchFocusRef.current = true;
            setTouchFocusActive(true);
          }}
          onPointerUp={() => {
            touchFocusRef.current = false;
            setTouchFocusActive(false);
          }}
          onPointerCancel={() => {
            touchFocusRef.current = false;
            setTouchFocusActive(false);
          }}
          className={`da-touch da-touch--focus ${touchFocusActive ? 'active' : ''}`}
        >
          集中 Shift
        </button>
        <button
          type="button"
          aria-label={`特技 ${activeCraft.special.name}`}
          onPointerDown={() => {
            specialRef.current = true;
          }}
          disabled={suspended || s?.phase !== 'playing' || s.specialCd > 0}
          className="da-touch"
        >
          {activeCraft.special.name} X
        </button>
        <button
          type="button"
          aria-label="深淵爆發"
          onPointerDown={() => {
            overdriveRef.current = true;
          }}
          disabled={suspended || s?.phase !== 'playing' || !odReady}
          className={`da-touch da-touch--overdrive${odReady ? ' is-ready' : ''}`}
        >
          {odLeft > 0 ? `爆發 ${odLeft.toFixed(1)}s` : odReady ? '爆發 V!' : `爆發 ${odPct}%`}
        </button>
        <button
          type="button"
          aria-label="靈擊"
          onPointerDown={() => {
            bombRef.current = true;
          }}
          disabled={suspended || s?.phase !== 'playing' || s.bombs <= 0}
          className="da-touch da-touch--bomb"
        >
          靈擊 Z
        </button>
      </div>

      {ended && s && (
          <ResultOverlay
            compactStats
            hubHref="../../"
            title={
              s.phase === 'won'
                ? activeMode
                  ? modeCleared
                    ? '關卡達成'
                    : '通過但未達標'
                  : isDailyRun
                    ? '今日挑戰通關'
                    : '穿過深淵'
                : '被吞沒'
            }
            subtitle={
              s.phase === 'won'
                ? activeMode
                  ? modeCleared
                    ? activeMode.goalLabel
                    : `未達成：${activeMode.goalLabel}`
                  : isDailyRun
                    ? `今日種子 ${s.seedCode}・${dailyDateRef.current}`
                    : '五個階段都撐過來了。'
                : activeMode
                  ? `倒在「${activeMode.name}」。`
                  : isDailyRun
                    ? `今日挑戰止於第 ${s.stage} 階段。`
                    : `倒在第 ${s.stage} 階段。`
            }
            variant={s.phase === 'won' && (!activeMode || modeCleared) ? 'win' : 'lose'}
            badge={beatBest ? '新紀錄' : undefined}
            stats={[
              ...(isDailyRun ? [{ label: '模式', value: '每日挑戰' }] : []),
              ...(activeMode ? [{ label: '模式', value: activeMode.name }] : []),
              { label: '機體', value: craftById(s.craftId).name },
              { label: '分數', value: s.score.toLocaleString('zh-Hant') },
              { label: '到達階段', value: `${Math.min(s.stage, STAGE_COUNT)} / ${s.config.endStage}` },
              { label: '收卡 / 完封', value: `${s.captures} / ★${s.spellsCaptured}` },
              { label: '擦彈', value: String(s.grazeCount) },
              { label: '最高倍率', value: `×${s.peakGrazeMult.toFixed(2)}` },
              { label: '種子碼', value: s.seedCode },
              ...(isDailyRun && dailyBest.date === dailyDateRef.current
                ? [
                    {
                      label: '今日最佳',
                      value: dailyBest.bestScore.toLocaleString('zh-Hant'),
                    },
                  ]
                : []),
            ]}
            primaryLabel={activeMode ? '再挑戰 (Space)' : isDailyRun ? '再刷今日 (Space)' : '再潛一次 (Space)'}
            onPrimary={retryCurrent}
            secondaryLabel="回到主選單"
            onSecondary={() => setScreen('menu')}
            extraAction={isDailyRun && (
              <button
                type="button"
                onClick={() => {
                  void shareDailyResult();
                }}
                className="da-share"
              >
                {shareCopied ? '已複製分享文案' : '複製今日分享文案'}
              </button>
            )}
          />
      )}
    </div>
  );
}
