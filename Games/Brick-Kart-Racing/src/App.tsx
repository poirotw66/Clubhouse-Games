import {useCallback, useEffect, useRef, useState} from 'react';
import {BackToMenu} from '@clubhouse/shared/BackToMenu';
import {OriginLoreModal} from '@clubhouse/shared/OriginLoreModal';
import {BRICK_KART_LORE} from '@clubhouse/shared/lore/sportsArcade';
import {Hud, type HudCallout, type HudSnapshot} from './components/Hud';
import {MainMenu} from './components/MainMenu';
import {CornerPractice} from './components/CornerPractice';
import {readStormBests, saveStormBests} from './engine/storm';
import {StormBar, StormReport, StormPit} from './components/Storm';
import {ResultScreen} from './components/ResultScreen';
import {CupStandingsOverlay} from './components/CupStandings';
import {TouchControls, type ControlKey} from './components/TouchControls';
import {
  TelemetryLeftWing,
  PitWallRightWing,
  EsportsKeyboardHud,
  MobileTacticalBar,
} from './components/TelemetryCockpit';
import {
  computeTelemetry,
  INITIAL_TIRES,
  type TelemetryData,
  type TireTelemetry,
} from './engine/telemetry';
import {CHARACTERS, type DifficultyId} from './data/characters';
import {cupById, pointsForPlace} from './data/cups';
import {TRACKS} from './data/tracks';
import {haptic, particles, shake} from '@clubhouse/shared/juice';
import {
  isMuted,
  playCountdownTick,
  playEvent,
  playFinish,
  setMuted,
  startEngine,
  stopEngine,
  updateDriftScreech,
  updateEngine,
} from './engine/audio';
import {LAP_TOTAL, SURFACE_GRASS} from './engine/constants';
import {
  applyRacePlaces,
  createCupSession,
  cupDef,
  cupTrackId,
  isLastCupRace,
  playerOverallPlace,
  type CupSession,
} from './engine/cupSession';
import {GhostRecorder, calculateContinuousGhostDelta, type GhostLap} from './engine/ghost';
import {
  applyCupFinish as applyCupProgress,
  getGhost,
  loadProgress,
  maybeStoreGhost,
  recordRaceFinished,
  saveProgress,
  type KartProgress,
} from './engine/progress';
import {
  bestLapKey,
  createRace,
  DEFAULT_RACE_OPTIONS,
  driftFill,
  driftLevel,
  formatTime,
  HOMING_WARNING_DIST,
  migrateBestTimesMap,
  stepRace,
  type RaceInput,
  type RaceOptions,
  type RaceState,
} from './engine/race';
import {
  clearBackdrops,
  createCamera,
  createRenderContext,
  drawMinimap,
  renderFrame,
  updateCamera,
} from './engine/renderer';
import {preloadTrackArt, surfaceAt} from './engine/trackAssets';

const BEST_KEY = 'brick-kart-racing:best-laps';

function loadBestTimes(): Record<string, number> {
  try {
    const map = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, number>;
    if (migrateBestTimesMap(map)) {
      localStorage.setItem(BEST_KEY, JSON.stringify(map));
    }
    return map;
  } catch {
    return {};
  }
}

const INITIAL_TELEMETRY: TelemetryData = {
  rpm: 950,
  gear: '1檔',
  lateralG: 0,
  onRoad: true,
  tires: INITIAL_TIRES,
  racers: [],
  gapAhead: null,
  gapBehind: null,
  aheadRacerName: null,
  behindRacerName: null,
  spotterMessage: '🚦 引擎暖機待命！緊盯倒數信號，起步立即全油門推進！',
  spotterUrgent: false,
};

const EMPTY_HUD: HudSnapshot = {
  place: 1,
  lap: 1,
  laps: LAP_TOTAL,
  time: 0,
  bestLap: 0,
  speed: 0,
  item: null,
  itemCharges: 0,
  itemRoll: 0,
  shields: 0,
  coins: 0,
  coinDelta: 0,
  magnetTime: 0,
  driftLevel: 0,
  driftFill: 0,
  boosting: false,
  countdown: 3.6,
  phase: 'countdown',
  lapFlash: 0,
  lapNote: '',
  callout: null,
  itemsEnabled: true,
  timeTrial: false,
  slipstream: 0,
  cupLabel: '',
  ghostDelta: null,
  telemetry: INITIAL_TELEMETRY,
  incomingHoming: false,
};

type CupOverlay = {
  session: CupSession;
  final: boolean;
  lastRacePlaces: {id: string; place: number; points: number}[];
  unlockedMessages: string[];
};

export default function App() {
  const [screen, setScreen] = useState<'menu' | 'race' | 'practice'>('menu');
  const [charId, setCharId] = useState(CHARACTERS[0].id);
  const [trackId, setTrackId] = useState(TRACKS[0].id);
  const [cupId, setCupId] = useState('brick-cup');
  const [difficulty, setDifficulty] = useState<DifficultyId>('normal');
  const [raceOptions, setRaceOptions] = useState<RaceOptions>(DEFAULT_RACE_OPTIONS);
  const [bestTimes, setBestTimes] = useState<Record<string, number>>(() => loadBestTimes());
  const [progress, setProgress] = useState<KartProgress>(() => loadProgress());

  const [loading, setLoading] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(EMPTY_HUD);
  const [result, setResult] = useState<{
    state: RaceState;
    bestLap: number;
    record: boolean;
    ghostSaved: boolean;
  } | null>(null);
  const [cupSession, setCupSession] = useState<CupSession | null>(null);
  const [cupOverlay, setCupOverlay] = useState<CupOverlay | null>(null);
  const [activeKeys, setActiveKeys] = useState<Set<string>>(new Set());
  const [showMobileDossier, setShowMobileDossier] = useState(false);
  const [showLore, setShowLore] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef(new Set<string>());
  const touchRef = useRef<Record<ControlKey, boolean>>({
    left: false,
    right: false,
    throttle: false,
    brake: false,
    drift: false,
    item: false,
  });
  const itemQueuedRef = useRef(false);
  const pausedRef = useRef(false);
  const lapFlashRef = useRef(0);
  const lapNoteRef = useRef('');
  const ghostRecorderRef = useRef(new GhostRecorder());
  const raceLapStartRef = useRef(0);
  const cupSessionRef = useRef<CupSession | null>(null);
  const progressRef = useRef(progress);
  const raceOptionsRef = useRef(raceOptions);
  const trackIdRef = useRef(trackId);
  const charIdRef = useRef(charId);
  const difficultyRef = useRef(difficulty);
  const tiresRef = useRef<TireTelemetry>(INITIAL_TIRES);

  const suspended = paused || showLore || showMobileDossier || result !== null || cupOverlay !== null;
  pausedRef.current = suspended;

  const releaseControls = useCallback(() => {
    keysRef.current.clear();
    setActiveKeys(new Set());
    for (const key of Object.keys(touchRef.current) as ControlKey[]) touchRef.current[key] = false;
    itemQueuedRef.current = false;
  }, []);

  useEffect(() => {
    if (suspended) {
      releaseControls();
      stopEngine();
      updateDriftScreech(false, 0);
    } else if (screen === 'race' && !loading) {
      startEngine();
    }
  }, [suspended, screen, loading, releaseControls]);
  cupSessionRef.current = cupSession;
  progressRef.current = progress;
  raceOptionsRef.current = raceOptions;
  trackIdRef.current = trackId;
  charIdRef.current = charId;
  difficultyRef.current = difficulty;

  useEffect(() => {
    void preloadTrackArt();
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  const handleHold = useCallback((key: ControlKey, down: boolean) => {
    if (down && pausedRef.current) return;
    touchRef.current[key] = down;
    if (key === 'item' && down) itemQueuedRef.current = true;
  }, []);

  useEffect(() => {
    if (screen !== 'race') return;
    const down = (e: KeyboardEvent) => {
      if (showLore || result || cupOverlay || e.repeat) return;
      const k = e.key.toLowerCase();
      if (showMobileDossier) {
        if (k === 'escape') setShowMobileDossier(false);
        return;
      }
      if (k === 'p' || k === 'escape') {
        setPaused(p => !p);
        return;
      }
      if (pausedRef.current || loading) return;
      if ((k === ' ' || k === 'enter') && e.target instanceof Element && e.target.closest('button, a')) return;
      if (
        ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift'].includes(k) ||
        k === 'z' || k === 'w' || k === 's' || k === 'a' || k === 'd' || k === 'e' || k === 'c'
      ) {
        e.preventDefault();
      }
      if ((k === ' ' || k === 'e' || k === 'enter') && !keysRef.current.has(k)) {
        itemQueuedRef.current = true;
      }
      if (k === 'm' && !e.repeat) {
        setMutedState((m) => {
          setMuted(!m);
          return !m;
        });
      }
      keysRef.current.add(k);
      setActiveKeys(new Set(keysRef.current));
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
      setActiveKeys(new Set(keysRef.current));
    };
    const blur = () => {
      releaseControls();
      if (!pausedRef.current) setPaused(true);
    };
    const visibility = () => { if (document.hidden) blur(); };

    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
      releaseControls();
    };
  }, [screen, showLore, result, cupOverlay, showMobileDossier, loading, releaseControls]);

  // --- Race loop ------------------------------------------------------------
  useEffect(() => {
    if (screen !== 'race' || loading) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const opts = raceOptionsRef.current;
    const tid = trackIdRef.current;
    const cid = charIdRef.current;
    const diff = difficultyRef.current;
    const session = cupSessionRef.current;
    const prog = progressRef.current;

    const ghost =
      opts.mode === 'timeTrial' ? getGhost(prog, tid, opts.mirror) : null;

    const cpuRoster =
      opts.mode === 'grandPrix' && session
        ? session.rivals.map((r) => ({
            charId: r.charId,
            name: CHARACTERS.find((c) => c.id === r.charId)?.name,
            rival: r,
          }))
        : undefined;

    const rc = createRenderContext(canvas);
    const state = createRace(tid, cid, diff, opts, {cpuRoster, ghost});
    const cam = createCamera(state.racers[state.playerIndex]);
    lapFlashRef.current = 0;
    lapNoteRef.current = '';
    ghostRecorderRef.current.reset();
    raceLapStartRef.current = 0;
    let ghostRecording = false;
    let bestGhostCandidate: GhostLap | null = null;

    setMuted(isMuted());

    let raf = 0;
    let last = performance.now();
    let hudTimer = 0;
    let nextTick = 3;
    let finishedHandled = false;
    let lastSteer = 0;
    let lastBrake = false;
    let calloutData: HudCallout | null = null;
    let calloutTimer = 0;
    let coinDeltaVal = 0;
    let coinDeltaTimer = 0;
    const recordKey = bestLapKey(tid, opts, diff);
    if (state.storm) state.storm.previous = readStormBests(recordKey).times;
    const cup = session ? cupDef(session) : null;
    const cupLabel =
      opts.mode === 'grandPrix' && cup
        ? `${cup.name} ${session!.raceIndex + 1}/${cup.trackIds.length}`
        : '';

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (pausedRef.current) return;
      {
        const keys = keysRef.current;
        const touch = touchRef.current;
        const left = keys.has('arrowleft') || keys.has('a') || touch.left;
        const right = keys.has('arrowright') || keys.has('d') || touch.right;
        const throttle = keys.has('arrowup') || keys.has('z') || keys.has('w') || touch.throttle;
        const brake = keys.has('arrowdown') || keys.has('s') || touch.brake;
        const drift = keys.has('shift') || keys.has('c') || touch.drift;
        const input: RaceInput = {
          steer: (left ? -1 : 0) + (right ? 1 : 0),
          throttle,
          brake,
          drift,
          useItem: itemQueuedRef.current,
        };
        lastSteer = input.steer;
        lastBrake = input.brake;
        itemQueuedRef.current = false;

        const beforeCountdown = state.countdown;
        const wasCountdown = state.phase === 'countdown';
        stepRace(state, input, dt);

        if (wasCountdown && state.phase === 'racing' && opts.mode === 'timeTrial') {
          ghostRecorderRef.current.begin();
          ghostRecording = true;
          raceLapStartRef.current = state.time;
        }

        if (state.phase === 'countdown' && Math.ceil(state.countdown) < nextTick) {
          nextTick = Math.ceil(state.countdown);
          if (nextTick >= 0 && beforeCountdown <= 3) playCountdownTick();
        }

        const player = state.racers[state.playerIndex];

        if (ghostRecording) {
          ghostRecorderRef.current.sample(
            state.time,
            player.x,
            player.y,
            player.angle,
            dt,
          );
        }

        for (const ev of state.events) {
          if (ev === 'lap') {
            const isFinal = player.lap === state.laps && state.laps > 1;
            lapFlashRef.current = isFinal ? 1.65 : 1.4;
            if (isFinal) haptic('tap');
            const lastLap = player.lapTimes[player.lapTimes.length - 1] ?? 0;
            const stored = loadBestTimes()[recordKey] ?? 0;
            const sessionBest = player.lapTimes.slice(0, -1).filter((t) => t > 0);
            const priorBest = sessionBest.length ? Math.min(...sessionBest) : 0;
            if (lastLap > 0 && (!stored || lastLap < stored)) {
              lapNoteRef.current = `新最佳！ ${formatTime(lastLap)}`;
            } else if (lastLap > 0 && priorBest > 0 && lastLap < priorBest) {
              lapNoteRef.current = `本場最快 ${formatTime(lastLap)}`;
            } else if (lastLap > 0) {
              lapNoteRef.current = formatTime(lastLap);
            } else {
              lapNoteRef.current = '';
            }
          }

          if (ev === 'rocket-start') {
            calloutData = {
              text: '🚀 完美起跑！ROCKET START',
              sub: '黃金起跑衝刺 +0.85s',
              tone: 'gold',
            };
            calloutTimer = 1.5;
            shake(canvasRef.current, 0.7);
            haptic('win');
          } else if (ev === 'mini-turbo-3') {
            calloutData = {
              text: '⚡ 紫電極速！ULTRA TURBO',
              sub: '三段極限渦輪釋放',
              tone: 'purple',
            };
            calloutTimer = 1.35;
            shake(canvasRef.current, 0.65);
            haptic('tap');
          } else if (ev === 'lightning') {
            calloutData = {
              text: '🌩️ 雷霆風暴！LIGHTNING',
              sub: '電擊前方所有對手',
              tone: 'amber',
            };
            calloutTimer = 1.4;
            shake(canvasRef.current, 1.3);
            haptic('impact');
          } else if (ev === 'magnet-up') {
            calloutData = {
              text: '🧲 磁力超載！MAGNET',
              sub: '廣域吸幣 + 極速 +10%',
              tone: 'cyan',
            };
            calloutTimer = 1.3;
          } else if (ev === 'coin') {
            coinDeltaVal = 1;
            coinDeltaTimer = 0.75;
          } else if (ev === 'coin-drop') {
            coinDeltaVal = -2;
            coinDeltaTimer = 1.0;
          }

          // The final crossing emits player-finish instead of lap.
          if (opts.mode === 'timeTrial' && (ev === 'lap' || ev === 'player-finish')) {
            const lastLap = player.lapTimes.at(-1) ?? 0;
            if (lastLap > 0) {
              const lapEnd = state.time;
              const lapStart = raceLapStartRef.current;
              const samples = ghostRecorderRef.current.sliceLap(lapStart, lapEnd);
              if (samples.length >= 2) {
                const candidate: GhostLap = {
                  trackId: tid,
                  mirror: opts.mirror,
                  duration: lastLap,
                  samples,
                };
                if (
                  !bestGhostCandidate ||
                  candidate.duration < bestGhostCandidate.duration
                ) {
                  bestGhostCandidate = candidate;
                }
              }
              // The sample cap is per lap. Long first laps must not starve later ones.
              if (!player.finished) {
                ghostRecorderRef.current.begin();
                ghostRecorderRef.current.sample(state.time, player.x, player.y, player.angle, 0);
                raceLapStartRef.current = state.time;
              }
            }
          }
          if (
            ev === 'heavy-bump' ||
            ev === 'wall-collision' ||
            ev === 'player-hit' ||
            ev === 'respawn'
          ) {
            shake(canvasRef.current, 1.2);
            haptic('impact');
          } else if (ev === 'bump') {
            shake(canvasRef.current, 0.6);
            haptic('tap');
          }
          playEvent(ev);
        }
        state.events.length = 0;

        updateCamera(cam, player, dt);
        updateEngine(
          Math.min(1, Math.max(0, player.speed / 340)),
          player.boostTime > 0 || player.slipstream > 0.3,
        );
        updateDriftScreech(
          player.drifting && !player.finished,
          player.driftCharge,
        );

        if (lapFlashRef.current > 0) lapFlashRef.current -= dt;
        if (calloutTimer > 0) {
          calloutTimer = Math.max(0, calloutTimer - dt);
          if (calloutTimer === 0) calloutData = null;
        }
        if (coinDeltaTimer > 0) {
          coinDeltaTimer = Math.max(0, coinDeltaTimer - dt);
          if (coinDeltaTimer === 0) coinDeltaVal = 0;
        }

        if (player.finished && !finishedHandled) {
          finishedHandled = true;
          updateDriftScreech(false, 0);
          ghostRecording = false;
          const laps = player.lapTimes.filter((t) => t > 0);
          const best = laps.length ? Math.min(...laps) : 0;
          const prev = loadBestTimes();
          const record = best > 0 && (!prev[recordKey] || best < prev[recordKey]);
          if (record) {
            const next = {...prev, [recordKey]: best};
            try { localStorage.setItem(BEST_KEY, JSON.stringify(next)); } catch { /* Keep session data. */ }
            setBestTimes(next);
          }

          if (state.storm) saveStormBests(recordKey, state.storm);
          let ghostSaved = false;
          let nextProgress = recordRaceFinished(
            progressRef.current,
            opts.mode === 'timeTrial',
          );
          if (opts.mode === 'timeTrial' && bestGhostCandidate) {
            const stored = maybeStoreGhost(nextProgress, bestGhostCandidate);
            nextProgress = stored.progress;
            ghostSaved = stored.stored;
          }
          saveProgress(nextProgress);
          setProgress(nextProgress);
          progressRef.current = nextProgress;

          const won = player.place === 1;
          if (won) {
            // Celebratory confetti fanfare upon winning a race (Sakurai fx-004)
            particles('confetti', {el: canvasRef.current, count: 60, strength: 1.4});
            haptic('win');
            setTimeout(() => {
              particles('confetti', {el: canvasRef.current, count: 50, strength: 1.2});
            }, 300);
            setTimeout(() => {
              particles('confetti', {el: canvasRef.current, count: 55, strength: 1.5});
            }, 600);
          }

          playFinish(
            opts.mode === 'timeTrial' ||
              opts.mode === 'grandPrix' ||
              won,
          );

          if (opts.mode === 'grandPrix' && session) {
            const placesById: Record<string, number> = {};
            const lastRacePlaces: {id: string; place: number; points: number}[] = [];
            for (const r of state.racers) {
              placesById[r.entrantId] = r.place;
              lastRacePlaces.push({
                id: r.entrantId,
                place: r.place,
                points: pointsForPlace(r.place),
              });
            }
            const wasLast = isLastCupRace(session);
            const advanced = applyRacePlaces(session, placesById);
            setCupSession(advanced);
            cupSessionRef.current = advanced;

            if (wasLast) {
              const overall = playerOverallPlace(advanced);
              const reward = applyCupProgress(nextProgress, advanced.cupId, overall);
              saveProgress(reward.progress);
              setProgress(reward.progress);
              progressRef.current = reward.progress;
              if (reward.unlocked.length) playEvent('cup-unlock');
              setCupOverlay({
                session: advanced,
                final: true,
                lastRacePlaces,
                unlockedMessages: reward.unlocked,
              });
            } else {
              setCupOverlay({
                session: advanced,
                final: false,
                lastRacePlaces,
                unlockedMessages: [],
              });
            }
          } else {
            setResult({state, bestLap: best, record, ghostSaved});
          }
        }
      }

      renderFrame(rc, state, cam);

      hudTimer += dt;
      if (hudTimer > 0.06) {
        hudTimer = 0;
        const player = state.racers[state.playerIndex];
        const surf = surfaceAt(state.assets, player.x, player.y);
        const onRoad = surf !== SURFACE_GRASS;
        const telem = computeTelemetry(
          state,
          state.playerIndex,
          tiresRef.current,
          lastSteer,
          lastBrake,
          onRoad,
          0.06,
        );
        tiresRef.current = telem.tires;

        const laps = player.lapTimes.filter((t) => t > 0);
        let ghostDelta: number | null = null;
        if (state.ghostLap && state.phase === 'racing') {
          // Compare progress along centerline cleanly across laps rather than wrapping duration clock
          const lapElapsed = Math.max(0, state.time - raceLapStartRef.current);
          ghostDelta = calculateContinuousGhostDelta(
            state.ghostLap,
            state.assets.centerline,
            lapElapsed,
            player.progress,
          );
        }

        const incomingHoming = state.homings.some((h) => {
          if (h.target !== state.playerIndex) return false;
          const dist = Math.hypot(player.x - h.x, player.y - h.y);
          return dist < HOMING_WARNING_DIST;
        });

        setHud({
          place: player.place,
          lap: player.lap,
          laps: state.laps,
          time: state.time,
          bestLap: laps.length ? Math.min(...laps) : 0,
          speed: player.speed,
          item: player.item,
          itemCharges: player.itemCharges,
          itemRoll: player.itemRoll,
          shields: player.shields,
          coins: player.coins,
          coinDelta: coinDeltaVal,
          magnetTime: player.magnetTime,
          driftLevel: player.drifting ? driftLevel(player.driftCharge) : 0,
          driftFill: player.drifting ? driftFill(player.driftCharge) : 0,
          boosting: player.boostTime > 0,
          countdown: state.countdown,
          phase: state.phase,
          lapFlash: Math.max(0, lapFlashRef.current),
          lapNote: lapNoteRef.current,
          callout: calloutData,
          itemsEnabled: state.itemsEnabled,
          timeTrial: state.mode === 'timeTrial' || !!state.storm,
          storm: state.storm,
          slipstream: player.slipstream,
          cupLabel,
          ghostDelta: state.ghostLap && state.phase === 'racing' ? ghostDelta : null,
          telemetry: telem,
          incomingHoming,
        });
        const mini = minimapRef.current;
        if (mini) drawMinimap(mini.getContext('2d')!, state, mini.width);
      }
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      stopEngine();
      updateDriftScreech(false, 0);
    };
    // Re-run when a new race is staged (track / cup race index / options).
  }, [screen, loading, trackId, charId, difficulty, raceOptions, cupSession?.raceIndex]);

  const startRace = useCallback(() => {
    updateDriftScreech(false, 0);
    tiresRef.current = INITIAL_TIRES;
    setShowMobileDossier(false);
    setResult(null);
    setCupOverlay(null);
    setPaused(false);
    setHud(EMPTY_HUD);
    setLoading(true);
    setScreen('race');
    void preloadTrackArt().then(() => {
      clearBackdrops();
      setLoading(false);
    });
  }, []);

  const beginFromMenu = useCallback(() => {
    if (raceOptions.mode === 'grandPrix') {
      const cup = cupById(cupId);
      if (!cup) return;
      const player = CHARACTERS.find((c) => c.id === charId) ?? CHARACTERS[0];
      const session = createCupSession(cupId, charId, player.name, difficulty);
      const nextTrack = cupTrackId(session);
      const nextOpts: RaceOptions = {
        ...raceOptions,
        mode: 'grandPrix',
        mirror: cup.mirror,
        itemsEnabled: true,
      };
      setCupSession(session);
      cupSessionRef.current = session;
      setTrackId(nextTrack);
      trackIdRef.current = nextTrack;
      setRaceOptions(nextOpts);
      raceOptionsRef.current = nextOpts;
    } else {
      setCupSession(null);
      cupSessionRef.current = null;
    }
    startRace();
  }, [raceOptions, cupId, charId, difficulty, startRace]);

  const continueCup = useCallback(() => {
    if (!cupOverlay) return;
    if (cupOverlay.final) {
      setCupOverlay(null);
      setCupSession(null);
      cupSessionRef.current = null;
      setResult(null);
      setPaused(false);
      setScreen('menu');
      return;
    }
    const session = cupOverlay.session;
    const nextTrack = cupTrackId(session);
    setCupOverlay(null);
    setCupSession(session);
    cupSessionRef.current = session;
    setTrackId(nextTrack);
    trackIdRef.current = nextTrack;
    startRace();
  }, [cupOverlay, startRace]);

  const backToMenu = useCallback(() => {
    updateDriftScreech(false, 0);
    setResult(null);
    setCupOverlay(null);
    setCupSession(null);
    cupSessionRef.current = null;
    setPaused(false);
    setScreen('menu');
  }, []);

  const toggleMute = useCallback(() => {
    setMutedState((m) => {
      setMuted(!m);
      return !m;
    });
  }, []);

  if (screen === 'practice') return <CornerPractice onExit={() => {
    setScreen('menu');
    requestAnimationFrame(() => document.getElementById('kart-open-practice')?.focus({preventScroll:true}));
  }} />;

  if (screen === 'menu') {
    return (
      <>
        <BackToMenu />
        {showLore && (
          <OriginLoreModal dossier={BRICK_KART_LORE} onClose={() => setShowLore(false)} />
        )}
        <MainMenu
          charId={charId}
          trackId={trackId}
          cupId={cupId}
          difficulty={difficulty}
          options={raceOptions}
          bestTimes={bestTimes}
          progress={progress}
          onChar={setCharId}
          onTrack={setTrackId}
          onCup={setCupId}
          onDifficulty={setDifficulty}
          onOptions={(patch) => setRaceOptions((o) => ({...o, ...patch}))}
          onStart={beginFromMenu}
          onPractice={() => setScreen('practice')}
          onOpenLore={() => setShowLore(true)}
        />
      </>
    );
  }

  return (
    <div className="kart-cockpit flex h-full w-full flex-col items-center justify-center overflow-hidden bg-slate-950 p-1 lg:p-3 select-none">
      <BackToMenu onBackToTitle={backToMenu} />
      {showLore && (
        <OriginLoreModal dossier={BRICK_KART_LORE} onClose={() => setShowLore(false)} />
      )}
      <div className="flex h-full w-full max-w-[1720px] items-center justify-center gap-3">
        {/* Left Cockpit Wing: Telemetry */}
        <aside className="hidden lg:flex w-64 xl:w-72 2xl:w-80 h-[min(88vh,720px)] shrink-0">
          <TelemetryLeftWing
            speed={hud.speed}
            telemetry={hud.telemetry}
            driftFill={hud.driftFill}
            driftLevel={hud.driftLevel}
            boosting={hud.boosting}
          />
        </aside>

        {/* Center Area: Game Viewport + Esports Keyboard HUD */}
        <main className="flex h-full flex-1 flex-col items-center justify-center max-h-[min(94vh,780px)] w-full max-w-[min(100vw,177.78vh)] lg:max-w-[min(65vw,1120px)] gap-1.5">
          {/* Mobile Tactical Bar */}
          {hud.storm ? <div className="storm-mobile lg:hidden">
            <span>{hud.storm.tire === 'rain' ? '雨胎' : '競速胎'}　·　離開賽道 {hud.storm.current.offRoad.toFixed(2)} 秒</span>
            <button onClick={() => setShowMobileDossier(true)}>分段計時</button>
          </div> : <MobileTacticalBar
            place={hud.place}
            lap={hud.lap}
            laps={hud.laps}
            telemetry={hud.telemetry}
            onOpenDossier={() => setShowMobileDossier(true)}
          />}

          {/* 16:9 Canvas Frame */}
          <div className="relative aspect-video w-full max-h-full overflow-hidden rounded-xl border border-white/10 shadow-2xl bg-black">
            <canvas
              ref={canvasRef}
              className="h-full w-full"
              style={{imageRendering: 'pixelated', display: 'block'}}
            />

            {hud.storm && !result && <StormBar run={hud.storm} />}
            {loading ? (
              <div className="absolute inset-0 grid place-items-center bg-slate-950 text-slate-300">
                <div className="text-center">
                  <p className="text-lg font-bold">正在拼砌賽道…</p>
                  <p className="mt-1 text-sm text-slate-500">
                    {TRACKS.find((t) => t.id === trackId)?.name}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <Hud
                  snap={hud}
                  minimapRef={minimapRef}
                />
              </>
            )}

            {paused && !result && !cupOverlay && (
              <div
                className="fixed inset-0 z-40 grid place-items-center bg-slate-950/80 lg:absolute lg:z-20 backdrop-blur-sm"
                role="dialog"
                aria-modal="true"
                aria-labelledby="kart-pause-title"
                onKeyDown={e => {
                  if (e.key !== 'Tab') return;
                  const buttons = e.currentTarget.querySelectorAll('button');
                  const first = buttons[0], last = buttons[buttons.length - 1];
                  if (e.shiftKey && e.target === first) {e.preventDefault(); last.focus();}
                  if (!e.shiftKey && e.target === last) {e.preventDefault(); first.focus();}
                }}
              >
                <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-slate-900 p-6 text-center">
                  <h2 id="kart-pause-title" className="mb-4 text-2xl font-black text-white">
                    暫停
                  </h2>
                  <div className="space-y-2">
                    <button
                      type="button"
                      autoFocus
                      onClick={() => setPaused(false)}
                      className="w-full min-h-[44px] rounded-xl bg-amber-400 py-3 font-black text-slate-950 touch-manipulation"
                    >
                      繼續比賽
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLore(true)}
                      className="w-full min-h-[44px] rounded-xl border border-amber-400/40 bg-amber-950/50 py-3 font-bold text-amber-200 touch-manipulation"
                    >
                      📜 文化源流與圖鑑
                    </button>
                    <button
                      type="button"
                      onClick={backToMenu}
                      className="w-full min-h-[44px] rounded-xl border border-white/15 bg-slate-800 py-3 font-bold text-slate-200 touch-manipulation"
                    >
                      回到主選單
                    </button>
                  </div>
                </div>
              </div>
            )}

            {cupOverlay && (
              <CupStandingsOverlay
                session={cupOverlay.session}
                lastRacePlaces={cupOverlay.lastRacePlaces}
                unlockedMessages={cupOverlay.unlockedMessages}
                final={cupOverlay.final}
                onContinue={continueCup}
                onMenu={backToMenu}
              />
            )}

            {result?.state.storm && <StormReport run={result.state.storm} record={result.record}
              onRetry={startRace} onMenu={backToMenu} />}
            {result && !result.state.storm && !cupOverlay && (
              <ResultScreen
                racers={result.state.racers}
                playerIndex={result.state.playerIndex}
                trackId={trackId}
                bestLap={result.bestLap}
                isNewRecord={result.record}
                timeTrial={result.state.mode === 'timeTrial'}
                mirror={result.state.mirror}
                itemsEnabled={result.state.itemsEnabled}
                ghostSaved={result.ghostSaved}
                onRetry={startRace}
                onMenu={backToMenu}
              />
            )}
          </div>

          {!loading && !result && !cupOverlay && !paused && (
            <>
              <div className="kart-race-tools" role="group" aria-label="比賽控制">
                <div className="kart-speed"><strong>{Math.round(hud.speed)}</strong> km/h
                  <span aria-hidden="true"><i style={{width: Math.min(100, Math.abs(hud.speed) / 5) + '%',
                    background: hud.boosting ? '#ffaf45' : hud.slipstream > 0.2 ? '#66cfff' : '#5bdfb4'}} /></span>
                </div>
                <button type="button" onClick={() => setPaused(true)}>暫停</button>
                <button type="button" aria-label={muted ? '開啟音效' : '關閉音效'} onClick={toggleMute}>{muted ? '音效關' : '音效開'}</button>
                <button type="button" aria-label="文化源流與玩法圖鑑" onClick={() => setShowLore(true)}>圖鑑</button>
              </div>
              <TouchControls onHold={handleHold} showItem={hud.itemsEnabled} />
            </>
          )}

          {/* Esports Keyboard HUD */}
          <div className="w-full">
            <EsportsKeyboardHud activeKeys={activeKeys} />
          </div>
        </main>

        {/* Right Cockpit Wing: Pit Wall Dossier */}
        <aside className="hidden lg:flex w-72 xl:w-80 2xl:w-88 h-[min(88vh,720px)] shrink-0">
          {hud.storm ? <StormPit run={hud.storm} /> : <PitWallRightWing
            telemetry={hud.telemetry}
            time={hud.time}
            bestLap={hud.bestLap}
            ghostDelta={hud.ghostDelta}
          />}
        </aside>
      </div>

      {/* Mobile Pit Wall Dossier Modal Drawer */}
      {showMobileDossier && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="車隊情資檔案"
        >
          <div className="relative flex max-h-[90vh] w-full max-w-sm flex-col overflow-y-auto">
            <button
              type="button"
              onClick={() => setShowMobileDossier(false)}
              className="mb-2 self-end rounded-xl border border-white/20 bg-slate-800 px-3 py-1.5 text-xs font-bold text-white touch-manipulation"
            >
              關閉情資 ✕
            </button>
            {hud.storm ? <StormPit run={hud.storm} /> : <PitWallRightWing
              telemetry={hud.telemetry}
              time={hud.time}
              bestLap={hud.bestLap}
              ghostDelta={hud.ghostDelta}
            />}
          </div>
        </div>
      )}
    </div>
  );
}
