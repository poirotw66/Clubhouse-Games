import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { MYSTERY_LIQUID_SORT_LORE } from '@clubhouse/shared/originLoreData';
import { GameState, BottleData, GameMode, type QpVariant } from '../types';
import {
  INITIAL_COINS,
  getCapacityForLevel,
  COST_SHUFFLE,
  COST_REVEAL,
  COST_ADD_BOTTLE,
  COST_UNDO,
  COST_HINT,
  persistQpBestMoves,
  loadQpBestMoves,
  qpDifficultyLabel,
  MIX_INTRO_STORAGE_KEY,
} from '../constants';
import {
  generateLevel,
  canPour,
  pourLiquid,
  checkLevelComplete,
  shuffleBottles,
  revealHiddenLayers,
  checkDeadlock,
  checkStateRepetition,
  isMixingPour,
  findHintMove,
  unlockNextBlockedBottle,
  MIXING_MIN_LEVEL,
} from '../services/gameLogic';
import {
  getPackStage,
  materializePackStageAt,
  packStageCount,
  persistPackStageClear,
  loadPackProgress,
} from '../services/puzzlePack';
import {
  getMixStage,
  materializeMixStageAt,
  mixStageCount,
  persistMixStageClear,
  loadMixProgress,
} from '../services/mixChallengePack';
import {
  getMechStage,
  materializeMechStageAt,
  mechStageCount,
  persistMechStageClear,
  loadMechProgress,
  starsForMoves,
} from '../services/mechanismPack';
import {
  getDailyBoard,
  materializeDailyBoard,
  markDailyCleared,
} from '../services/dailyChallenge';
import { recordPlayDay } from '../services/streakService';
import { loadCosmetics } from '../services/cosmeticsService';
import { loadCoins, saveCoins } from '../services/economyService';
import { useDailyMissions } from '../hooks/useDailyMissions';
import { useDailyMissionsModal } from '../hooks/useDailyMissionsModal';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { Bottle } from './Bottle';
import { TestTubeRack } from './TestTubeRack';
import { calculatePourPreview, partitionBottlesIntoRows, type PourPreview } from '../utils/pourPreview';
import { TopBar } from './TopBar';
import { TargetArea } from './TargetArea';
import { BottomControls } from './BottomControls';
import { DailyMissions } from './DailyMissions';
import { Settings } from './Settings';
import { Background } from './Background';
import { ThemeSwitcherModal } from './ThemeSwitcherModal';
import { RecipeHud } from './RecipeHud';
import { CockpitLeftWing } from './CockpitLeftWing';
import { CockpitRightWing } from './CockpitRightWing';
import { TacticalStrip } from './TacticalStrip';
import {
  calculateLabPurity,
  calculateLegalPours,
  calculateBufferTubes,
  calculateParSteps,
  calculateStepRating,
} from '../utils/cockpitMetrics';
import { useNavigate, useLocation } from 'react-router-dom';
import { sounds } from '../utils/sound';
import { juice } from '@clubhouse/shared/juice';
import {
  getBackgroundByLevel,
  getSavedBackground,
  saveBackground,
  isBackgroundPinned,
  setBackgroundPinned,
  type BackgroundConfig,
} from '../utils/backgrounds';
import { AlertTriangle, RotateCcw, Repeat, ClipboardList, X, Keyboard, Sparkles } from 'lucide-react';

const POUR_ANIM_MS = 380;

function hasSeenMixIntro(): boolean {
  try {
    return localStorage.getItem(MIX_INTRO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markMixIntroSeen(): void {
  try {
    localStorage.setItem(MIX_INTRO_STORAGE_KEY, '1');
  } catch {
    /* private mode */
  }
}

export default function Game() {
    const navigate = useNavigate();
    const location = useLocation();

    // Extract initial params from navigation state
    const initialMode: GameMode = location.state?.mode || 'adventure';
    const initialDifficulty = location.state?.difficultyLevel || 1;
    // Storage/nav id stays English (EASY/…); display via qpDifficultyLabel.
    const initialDifficultyLabel = location.state?.difficultyLabel || 'CUSTOM';
    const initialQpVariant: QpVariant = location.state?.qpVariant || 'normal';
    const initialMoveLimit: number | undefined =
      typeof location.state?.moveLimit === 'number' ? location.state.moveLimit : undefined;
    const initialTimeLimitSec: number | undefined =
      typeof location.state?.timeLimitSec === 'number' ? location.state.timeLimitSec : undefined;
    const initialPackStageIndex: number = (() => {
        const raw = location.state?.packStageIndex;
        const n = typeof raw === 'number' ? raw : parseInt(String(raw ?? '0'), 10);
        if (!Number.isFinite(n) || n < 0) return 0;
        return Math.min(packStageCount() - 1, Math.floor(n));
    })();
    const initialMixStageIndex: number = (() => {
        const raw = location.state?.mixStageIndex;
        const n = typeof raw === 'number' ? raw : parseInt(String(raw ?? '0'), 10);
        if (!Number.isFinite(n) || n < 0) return 0;
        return Math.min(mixStageCount() - 1, Math.floor(n));
    })();
    const initialMechStageIndex: number = (() => {
        const raw = location.state?.mechStageIndex;
        const n = typeof raw === 'number' ? raw : parseInt(String(raw ?? '0'), 10);
        if (!Number.isFinite(n) || n < 0) return 0;
        return Math.min(mechStageCount() - 1, Math.floor(n));
    })();

    const reduceMotion = usePrefersReducedMotion();
    const [cosmetics] = useState(() => loadCosmetics());
    const pourTimerRef = useRef<number | null>(null);

    // Initialize state
    const [gameState, setGameState] = useState<GameState>(() => {
        const savedCoins = loadCoins(INITIAL_COINS);

        if (initialMode === 'daily') {
            const { board, dateKey } = getDailyBoard();
            const { bottles, orders } = materializeDailyBoard(board);
            const isWin = checkLevelComplete(bottles, orders);
            return {
                mode: 'daily',
                level: 1,
                difficultyLabel: dateKey,
                coins: savedCoins,
                bottles,
                orders,
                initialBoardState: {
                    bottles: JSON.parse(JSON.stringify(bottles)),
                    orders: JSON.parse(JSON.stringify(orders)),
                },
                selectedBottleId: null,
                history: [],
                isWin,
            };
        }

        if (initialMode === 'mechanism_pack') {
            const { bottles, orders, stage } = materializeMechStageAt(initialMechStageIndex);
            const isWin = checkLevelComplete(bottles, orders);
            return {
                mode: 'mechanism_pack',
                level: initialMechStageIndex,
                difficultyLabel: stage.id,
                coins: savedCoins,
                bottles,
                orders,
                initialBoardState: {
                    bottles: JSON.parse(JSON.stringify(bottles)),
                    orders: JSON.parse(JSON.stringify(orders)),
                },
                selectedBottleId: null,
                history: [],
                isWin,
            };
        }

        if (initialMode === 'puzzle_pack') {
            const { bottles, orders, stage } = materializePackStageAt(initialPackStageIndex);
            const isWin = checkLevelComplete(bottles, orders);
            return {
                mode: 'puzzle_pack',
                level: initialPackStageIndex,
                difficultyLabel: stage.id,
                coins: savedCoins,
                bottles,
                orders,
                initialBoardState: {
                    bottles: JSON.parse(JSON.stringify(bottles)),
                    orders: JSON.parse(JSON.stringify(orders)),
                },
                selectedBottleId: null,
                history: [],
                isWin,
            };
        }

        if (initialMode === 'mix_challenge') {
            const { bottles, orders, stage } = materializeMixStageAt(initialMixStageIndex);
            const isWin = checkLevelComplete(bottles, orders);
            return {
                mode: 'mix_challenge',
                level: initialMixStageIndex,
                difficultyLabel: stage.id,
                coins: savedCoins,
                bottles,
                orders,
                initialBoardState: {
                    bottles: JSON.parse(JSON.stringify(bottles)),
                    orders: JSON.parse(JSON.stringify(orders)),
                },
                selectedBottleId: null,
                history: [],
                isWin,
            };
        }

        // Determine level: if adventure, load from storage. If quick play, use passed prop.
        let startLevel = 1;
        if (initialMode === 'adventure') {
            const savedLevel = localStorage.getItem('mls_level');
            startLevel = savedLevel ? parseInt(savedLevel, 10) : 1;
        } else {
            startLevel = initialDifficulty;
        }

        const initialLevelState = generateLevel(startLevel);
        const isWin = checkLevelComplete(initialLevelState.bottles, initialLevelState.orders);

        return {
            mode: initialMode,
            level: startLevel,
            difficultyLabel: initialMode === 'quick_play' ? initialDifficultyLabel : undefined,
            coins: savedCoins,
            bottles: initialLevelState.bottles,
            orders: initialLevelState.orders,
            initialBoardState: {
                bottles: JSON.parse(JSON.stringify(initialLevelState.bottles)),
                orders: JSON.parse(JSON.stringify(initialLevelState.orders))
            },
            selectedBottleId: null,
            history: [],
            isWin: isWin,
        };
    });

    const pours = useMemo(() => gameState.history.filter(step => !step.item).length, [gameState.history]);

    // --- Daily Missions State ---
    const [showSettingsModal, setShowSettingsModal] = useState(false);
    const { missions, hasNotifications, trackMissionProgress, claimMission } = useDailyMissions({
        currentCoins: gameState.coins,
    });
    const { isOpen: isMissionModalOpen, open: openMissionModal, close: closeMissionModal } = useDailyMissionsModal();

    // Intelligent Warning System
    const [warningState, setWarningState] = useState<{ type: 'deadlock' | 'loop' | 'item' | null, message: string }>({ type: null, message: '' });

    const [hintIds, setHintIds] = useState<{ sourceId: string; targetId: string } | null>(null);
    const showingHint = hintIds && gameState.selectedBottleId === hintIds.sourceId;
    const [mixFlashId, setMixFlashId] = useState<string | null>(null);
    const [celebrateId, setCelebrateId] = useState<string | null>(null);
    const [pourAnim, setPourAnim] = useState<{
      sourceId: string;
      targetId: string;
      tilt: 'left' | 'right';
      streamColor?: string;
    } | null>(null);
    const [showMixGuidance, setShowMixGuidance] = useState(() => {
        if (initialMode === 'mix_challenge') return true;
        if (initialMode === 'adventure' && !hasSeenMixIntro()) {
            const lvl = parseInt(localStorage.getItem('mls_level') || '1', 10);
            return lvl >= MIXING_MIN_LEVEL;
        }
        if (initialMode === 'quick_play' && initialDifficulty >= MIXING_MIN_LEVEL && !hasSeenMixIntro()) {
            return true;
        }
        return false;
    });
    const [isLose, setIsLose] = useState(false);
    const [loseReason, setLoseReason] = useState('');
    const [timeLeftSec, setTimeLeftSec] = useState<number | null>(
      initialQpVariant === 'timed' && initialTimeLimitSec ? initialTimeLimitSec : null,
    );
    const [showLeftWingModal, setShowLeftWingModal] = useState(false);
    const [showRightWingModal, setShowRightWingModal] = useState(false);
    const [showKeypadGuide, setShowKeypadGuide] = useState(false);
    const [showLore, setShowLore] = useState(false);
    const [showThemeModal, setShowThemeModal] = useState(false);
    const [savedBg, setSavedBg] = useState<BackgroundConfig>(() => getSavedBackground());
    const [bgPinned, setBgPinned] = useState<boolean>(() => isBackgroundPinned());
    const [comboStreak, setComboStreak] = useState(0);
    const comboStreakRef = useRef(0);
    const [comboCallout, setComboCallout] = useState<{
      text: string;
      sub?: string;
      tone: 'gold' | 'cyan' | 'amethyst';
      key: number;
    } | null>(null);
    const comboTimerRef = useRef<number | null>(null);

    const triggerComboCallout = (
      text: string,
      tone: 'gold' | 'cyan' | 'amethyst',
      sub?: string,
    ) => {
      if (comboTimerRef.current !== null) window.clearTimeout(comboTimerRef.current);
      setComboCallout({ text, sub, tone, key: Date.now() });
      comboTimerRef.current = window.setTimeout(() => {
        setComboCallout(null);
        comboTimerRef.current = null;
      }, 1500);
    };

    const resetCombo = () => {
      comboStreakRef.current = 0;
      setComboStreak(0);
      if (comboTimerRef.current !== null) {
        window.clearTimeout(comboTimerRef.current);
        comboTimerRef.current = null;
      }
      setComboCallout(null);
    };

    const handleSelectBackground = (bg: BackgroundConfig) => {
      setSavedBg(bg);
      saveBackground(bg.id);
      setBgPinned(true);
      setBackgroundPinned(true);
    };

    const handleTogglePinned = (pinned: boolean) => {
      setBgPinned(pinned);
      setBackgroundPinned(pinned);
    };

    const packStageName = useMemo(() => {
        if (gameState.mode === 'puzzle_pack') return getPackStage(gameState.level)?.name;
        if (gameState.mode === 'mix_challenge') return getMixStage(gameState.level)?.name;
        if (gameState.mode === 'mechanism_pack') return getMechStage(gameState.level)?.name;
        if (gameState.mode === 'daily') return getDailyBoard().board.name;
        return undefined;
    }, [gameState.mode, gameState.level]);

    const mixTip = useMemo(() => {
        if (gameState.mode === 'mix_challenge') return getMixStage(gameState.level)?.tip;
        if (gameState.mode === 'mechanism_pack') return getMechStage(gameState.level)?.tip;
        return undefined;
    }, [gameState.mode, gameState.level]);

    const mechMoveLimit = useMemo(() => {
        if (gameState.mode !== 'mechanism_pack') return undefined;
        return getMechStage(gameState.level)?.moveLimit;
    }, [gameState.mode, gameState.level]);

    const mechMinSteps = useMemo(() => {
        if (gameState.mode !== 'mechanism_pack') return undefined;
        return getMechStage(gameState.level)?.minSteps;
    }, [gameState.mode, gameState.level]);

    const mechStars = gameState.isWin && mechMinSteps != null
      ? starsForMoves(pours, mechMinSteps, gameState.undoCount ?? 0)
      : null;

    const mixingOnBoard = useMemo(
      () => gameState.bottles.some((b) => b.mixingEnabled),
      [gameState.bottles],
    );

    // Background selection - respect player-pinned scene or cycle the 9 illustrated scenes by level
    const currentBackground = useMemo(() => {
        if (bgPinned) return savedBg;
        if (gameState.mode === 'adventure') {
            return getBackgroundByLevel(gameState.level);
        }
        if (
          gameState.mode === 'puzzle_pack' ||
          gameState.mode === 'mix_challenge' ||
          gameState.mode === 'mechanism_pack'
        ) {
            return getBackgroundByLevel(gameState.level + 1);
        }
        if (gameState.mode === 'daily') {
            return getBackgroundByLevel(3);
        }
        return savedBg;
    }, [gameState.level, gameState.mode, bgPinned, savedBg]);

    // Save coins whenever they change (shared across modes)
    useEffect(() => {
        saveCoins(gameState.coins);
    }, [gameState.coins]);

    // Save level ONLY if in ADVENTURE mode
    useEffect(() => {
        if (gameState.mode === 'adventure') {
            localStorage.setItem('mls_level', gameState.level.toString());
        }
    }, [gameState.level, gameState.mode]);

    // Show mix guidance when adventure first crosses MIXING_MIN_LEVEL
    useEffect(() => {
        if (gameState.mode !== 'adventure') return;
        if (gameState.level >= MIXING_MIN_LEVEL && mixingOnBoard && !hasSeenMixIntro()) {
            setShowMixGuidance(true);
        }
    }, [gameState.mode, gameState.level, mixingOnBoard]);

    // State to track the specific match being processed { bottleId, orderIndex }
    const [processingMatch, setProcessingMatch] = useState<{ bottleId: string; orderIndex: number } | null>(null);
    const [celebratedWin, setCelebratedWin] = useState(false);
    const [qpBestMoves, setQpBestMoves] = useState<number | null>(() => {
      if (initialMode !== 'quick_play' || !initialDifficultyLabel) return null;
      const best = loadQpBestMoves()[initialDifficultyLabel];
      return best ?? null;
    });
    const [packBestMoves, setPackBestMoves] = useState<number | null>(() => {
      if (initialMode === 'puzzle_pack') {
        const stage = getPackStage(initialPackStageIndex);
        if (!stage) return null;
        return loadPackProgress().bestMoves[stage.id] ?? null;
      }
      if (initialMode === 'mix_challenge') {
        const stage = getMixStage(initialMixStageIndex);
        if (!stage) return null;
        return loadMixProgress().bestMoves[stage.id] ?? null;
      }
      if (initialMode === 'mechanism_pack') {
        const stage = getMechStage(initialMechStageIndex);
        if (!stage) return null;
        return loadMechProgress().bestMoves[stage.id] ?? null;
      }
      return null;
    });

    const panelOpen = isMissionModalOpen || showSettingsModal || showLeftWingModal ||
        showRightWingModal || showKeypadGuide || showLore || showThemeModal;
    const remainingMs = useRef((initialTimeLimitSec ?? 0) * 1000);
    const [inBackground, setInBackground] = useState(() => document.hidden);
    useEffect(() => {
        const onVisibility = () => setInBackground(document.hidden);
        document.addEventListener('visibilitychange', onVisibility);
        return () => document.removeEventListener('visibilitychange', onVisibility);
    }, []);

    // Preserve fractional seconds across deliveries and panel changes.
    useEffect(() => {
        if (initialQpVariant !== 'timed' || !initialTimeLimitSec || gameState.isWin ||
            isLose || processingMatch || panelOpen || inBackground) return;
        let previous = performance.now();
        const account = () => {
            const now = performance.now();
            remainingMs.current = Math.max(0, remainingMs.current - (now - previous));
            previous = now;
        };
        const timer = window.setInterval(() => {
            account();
            setTimeLeftSec(Math.ceil(remainingMs.current / 1000));
            if (remainingMs.current <= 0) {
                window.clearInterval(timer);
                setIsLose(true);
                if (pourTimerRef.current !== null) window.clearTimeout(pourTimerRef.current);
                pourTimerRef.current = null;
                setPourAnim(null);
                setLoseReason('時間到！訂單還沒交完');
            }
        }, 100);
        return () => {
            account();
            window.clearInterval(timer);
        };
    }, [initialQpVariant, initialTimeLimitSec, gameState.isWin, isLose, processingMatch, panelOpen, inBackground]);

    useEffect(() => {
        if (gameState.isWin && !celebratedWin) {
            trackMissionProgress('WIN_LEVEL');
            sounds.win();
            juice.haptic('win');
            juice.particles('confetti', { count: 48, strength: 1.5 });
            juice.shake(document.getElementById('cockpit-stage'), 0.8);
            setCelebratedWin(true);
            if (gameState.mode === 'quick_play' && gameState.difficultyLabel) {
              const best = persistQpBestMoves(gameState.difficultyLabel, pours);
              setQpBestMoves(best);
            }
            if (gameState.mode === 'puzzle_pack') {
              const next = persistPackStageClear(gameState.level, pours);
              const stage = getPackStage(gameState.level);
              if (stage) {
                setPackBestMoves(next.bestMoves[stage.id] ?? pours);
              }
            }
            if (gameState.mode === 'mix_challenge') {
              const next = persistMixStageClear(gameState.level, pours);
              const stage = getMixStage(gameState.level);
              if (stage) {
                setPackBestMoves(next.bestMoves[stage.id] ?? pours);
              }
            }
            if (gameState.mode === 'mechanism_pack') {
              const undoCount = gameState.undoCount ?? 0;
              const next = persistMechStageClear(gameState.level, pours, undoCount);
              const stage = getMechStage(gameState.level);
              if (stage) {
                setPackBestMoves(next.bestMoves[stage.id] ?? pours);
              }
            }
            if (gameState.mode === 'daily') {
              markDailyCleared(gameState.difficultyLabel || undefined);
            }
            recordPlayDay();
            return;
        }
        if (!gameState.isWin && celebratedWin) {
            setCelebratedWin(false);
        }
    }, [gameState.isWin, celebratedWin, gameState.mode, gameState.difficultyLabel, pours, gameState.level]);

    // Clear mix flash / bottle celebrate
    useEffect(() => {
        if (!mixFlashId) return;
        const t = window.setTimeout(() => setMixFlashId(null), 550);
        return () => window.clearTimeout(t);
    }, [mixFlashId]);

    useEffect(() => {
        if (!celebrateId) return;
        const t = window.setTimeout(() => setCelebrateId(null), 740);
        return () => window.clearTimeout(t);
    }, [celebrateId]);

    useEffect(() => {
        return () => {
            if (pourTimerRef.current != null) window.clearTimeout(pourTimerRef.current);
            if (comboTimerRef.current != null) window.clearTimeout(comboTimerRef.current);
        };
    }, []);

    // --- Helper to update missions from game events ---
    const handleClaimMission = (missionId: string) => {
        const coinsDelta = claimMission(missionId);
        if (coinsDelta > 0) {
            setGameState(gs => ({ ...gs, coins: gs.coins + coinsDelta }));
        }
    };

    const selectedBottle = useMemo(() => {
        if (!gameState.selectedBottleId) return null;
        return gameState.bottles.find(b => b.id === gameState.selectedBottleId) || null;
    }, [gameState.selectedBottleId, gameState.bottles]);

    // --- CALCULATE VALID TARGETS ---
    const validTargets = useMemo(() => {
        if (!selectedBottle) return new Set<string>();

        const targets = new Set<string>();
        gameState.bottles.forEach(target => {
            if (canPour(selectedBottle, target)) {
                targets.add(target.id);
            }
        });
        return targets;
    }, [selectedBottle, gameState.bottles]);

    const mixTargets = useMemo(() => {
        if (!selectedBottle) return new Set<string>();
        const targets = new Set<string>();
        gameState.bottles.forEach(target => {
            if (isMixingPour(selectedBottle, target)) targets.add(target.id);
        });
        return targets;
    }, [selectedBottle, gameState.bottles]);

    const pourPreviews = useMemo(() => {
        if (!selectedBottle) return new Map<string, PourPreview>();
        const map = new Map<string, PourPreview>();
        gameState.bottles.forEach(target => {
            if (target.id === selectedBottle.id) return;
            const preview = calculatePourPreview(selectedBottle, target);
            if (preview) {
                map.set(target.id, preview);
            }
        });
        return map;
    }, [selectedBottle, gameState.bottles]);

    const bottleRows = useMemo(() => {
        return partitionBottlesIntoRows(gameState.bottles);
    }, [gameState.bottles]);

    // --- CHECK DEADLOCK & LOOPS ---
    useEffect(() => {
        if (gameState.isWin || isLose || processingMatch) {
            setWarningState({ type: null, message: '' });
            return;
        }

        const isDeadlock = checkDeadlock(gameState.bottles, gameState.history, gameState.orders);
        if (isDeadlock) {
            setWarningState({
                type: 'deadlock',
                message: '無路可走！試試提示、道具或重來？'
            });
            return;
        }

        const isLooping = checkStateRepetition(gameState.bottles, gameState.history);
        if (isLooping) {
            setWarningState({
                type: 'loop',
                message: '鬼打牆了？這步沒效喔！'
            });
            return;
        }

        setWarningState({ type: null, message: '' });
    }, [gameState.bottles, gameState.history, gameState.isWin, isLose, processingMatch]);

    const moveLimit = gameState.mode === 'mechanism_pack' ? mechMoveLimit
      : gameState.mode === 'quick_play' && initialQpVariant === 'moves' ? initialMoveLimit : undefined;

    // --- 1. DETECTION EFFECT ---
    useEffect(() => {
        if (gameState.isWin || isLose || processingMatch) return;

        const match = findMatch(gameState.bottles, gameState.orders);

        if (match) {
            setProcessingMatch(match);
            return;
        }
        // Resolve every delivery (including newly unlocked orders) before
        // deciding whether the last permitted pour was a win.
        if (moveLimit != null && pours >= moveLimit) {
            setIsLose(true);
            setLoseReason(`已用完 ${moveLimit} 步`);
        }
    }, [gameState.bottles, gameState.orders, gameState.isWin, isLose, processingMatch, moveLimit, pours]);

    // --- 2. EXECUTION EFFECT ---
    useEffect(() => {
        if (!processingMatch) return;

        const { bottleId, orderIndex } = processingMatch;
        const soundTimer = window.setTimeout(() => sounds.score(), 100);

        const timer = setTimeout(() => {
            setGameState(prev => {
                const bottleExists = prev.bottles.some(b => b.id === bottleId);
                if (!bottleExists) return prev;

                // Delivery belongs to the pour that filled this bottle. Undo must
                // restore the board before that pour, including any sealed tubes.
                let currentBottles = [...prev.bottles];
                let currentOrders = [...prev.orders];

                if (currentOrders[orderIndex]) {
                    currentOrders[orderIndex] = { ...currentOrders[orderIndex], isCompleted: true };
                }

                currentBottles = currentBottles.filter(b => b.id !== bottleId);
                // Mechanism pack: each delivery unlocks the next sealed bottle.
                currentBottles = unlockNextBlockedBottle(currentBottles);

                const nextLockedIndex = currentOrders.findIndex(o => o.isLocked);
                if (nextLockedIndex !== -1) {
                    currentOrders[nextLockedIndex] = { ...currentOrders[nextLockedIndex], isLocked: false };
                }

                const isWin = checkLevelComplete(currentBottles, currentOrders);

                return {
                    ...prev,
                    bottles: currentBottles,
                    orders: currentOrders,
                    isWin
                };
            });

            setProcessingMatch(null);
        }, 800);

        return () => {
            window.clearTimeout(soundTimer);
            clearTimeout(timer);
        };
    }, [processingMatch]);

    const findMatch = (bottles: BottleData[], orders: GameState['orders']) => {
        for (let i = 0; i < orders.length; i++) {
            const order = orders[i];
            if (!order.isCompleted && !order.isLocked) {
                const bottle = bottles.find(b =>
                    b.isCompleted &&
                    b.layers.length > 0 &&
                    b.layers[0].color === order.color
                );
                if (bottle) {
                    return { bottleId: bottle.id, orderIndex: i };
                }
            }
        }
        return null;
    };

    const startLevel = (levelInput: number) => {
        resetCombo();
        setIsLose(false);
        setLoseReason('');
        setHintIds(null);
        if (initialQpVariant === 'timed' && initialTimeLimitSec) {
            remainingMs.current = initialTimeLimitSec * 1000;
            setTimeLeftSec(initialTimeLimitSec);
        }

        if (gameState.mode === 'puzzle_pack') {
            const { bottles, orders, stage } = materializePackStageAt(levelInput);
            const isWin = checkLevelComplete(bottles, orders);
            setGameState(prev => ({
                ...prev,
                level: levelInput,
                difficultyLabel: stage.id,
                bottles,
                orders,
                initialBoardState: {
                    bottles: JSON.parse(JSON.stringify(bottles)),
                    orders: JSON.parse(JSON.stringify(orders)),
                },
                selectedBottleId: null,
                history: [],
                undoCount: 0,
                isWin,
            }));
            setProcessingMatch(null);
            setWarningState({ type: null, message: '' });
            const best = loadPackProgress().bestMoves[stage.id];
            setPackBestMoves(best ?? null);
            return;
        }

        if (gameState.mode === 'mix_challenge') {
            const { bottles, orders, stage } = materializeMixStageAt(levelInput);
            const isWin = checkLevelComplete(bottles, orders);
            setGameState(prev => ({
                ...prev,
                level: levelInput,
                difficultyLabel: stage.id,
                bottles,
                orders,
                initialBoardState: {
                    bottles: JSON.parse(JSON.stringify(bottles)),
                    orders: JSON.parse(JSON.stringify(orders)),
                },
                selectedBottleId: null,
                history: [],
                undoCount: 0,
                isWin,
            }));
            setProcessingMatch(null);
            setWarningState({ type: null, message: '' });
            setShowMixGuidance(true);
            const best = loadMixProgress().bestMoves[stage.id];
            setPackBestMoves(best ?? null);
            return;
        }

        if (gameState.mode === 'mechanism_pack') {
            const { bottles, orders, stage } = materializeMechStageAt(levelInput);
            const isWin = checkLevelComplete(bottles, orders);
            setGameState(prev => ({
                ...prev,
                level: levelInput,
                difficultyLabel: stage.id,
                bottles,
                orders,
                initialBoardState: {
                    bottles: JSON.parse(JSON.stringify(bottles)),
                    orders: JSON.parse(JSON.stringify(orders)),
                },
                selectedBottleId: null,
                history: [],
                undoCount: 0,
                isWin,
            }));
            setProcessingMatch(null);
            setWarningState({ type: null, message: '' });
            const best = loadMechProgress().bestMoves[stage.id];
            setPackBestMoves(best ?? null);
            return;
        }

        if (gameState.mode === 'daily') {
            const { board, dateKey } = getDailyBoard();
            const { bottles, orders } = materializeDailyBoard(board);
            const isWin = checkLevelComplete(bottles, orders);
            setGameState(prev => ({
                ...prev,
                level: 1,
                difficultyLabel: dateKey,
                bottles,
                orders,
                initialBoardState: {
                    bottles: JSON.parse(JSON.stringify(bottles)),
                    orders: JSON.parse(JSON.stringify(orders)),
                },
                selectedBottleId: null,
                history: [],
                undoCount: 0,
                isWin,
            }));
            setProcessingMatch(null);
            setWarningState({ type: null, message: '' });
            return;
        }

        const { bottles, orders } = generateLevel(levelInput);
        const isWin = checkLevelComplete(bottles, orders);
        setGameState(prev => ({
            ...prev,
            level: levelInput,
            bottles: bottles,
            orders: orders,
            initialBoardState: {
                bottles: JSON.parse(JSON.stringify(bottles)),
                orders: JSON.parse(JSON.stringify(orders))
            },
            selectedBottleId: null,
            history: [],
            undoCount: 0,
            isWin: isWin
        }));
        setProcessingMatch(null);
        setWarningState({ type: null, message: '' });
    };

    const handleNextLevel = () => {
        sounds.pop();
        if (gameState.mode === 'adventure') {
            const nextLevel = gameState.level + 1;
            setGameState(prev => ({ ...prev, level: nextLevel }));
            startLevel(nextLevel);
        } else if (gameState.mode === 'puzzle_pack') {
            const nextIndex = gameState.level + 1;
            if (nextIndex >= packStageCount()) {
                navigate('/');
                return;
            }
            startLevel(nextIndex);
        } else if (gameState.mode === 'mix_challenge') {
            const nextIndex = gameState.level + 1;
            if (nextIndex >= mixStageCount()) {
                navigate('/');
                return;
            }
            startLevel(nextIndex);
        } else if (gameState.mode === 'mechanism_pack') {
            const nextIndex = gameState.level + 1;
            if (nextIndex >= mechStageCount()) {
                navigate('/');
                return;
            }
            startLevel(nextIndex);
        } else if (gameState.mode === 'daily') {
            navigate('/');
        } else {
            startLevel(gameState.level);
        }
    };

    const cancelPour = () => {
        if (pourTimerRef.current !== null) window.clearTimeout(pourTimerRef.current);
        pourTimerRef.current = null;
        setPourAnim(null);
    };

    const resetBoard = () => {
        cancelPour();
        resetCombo();
        setProcessingMatch(null);
        setIsLose(false);
        setLoseReason('');
        setHintIds(null);
        setMixFlashId(null);
        setCelebrateId(null);
        setWarningState({ type: null, message: '' });
        if (initialQpVariant === 'timed' && initialTimeLimitSec) {
            remainingMs.current = initialTimeLimitSec * 1000;
            setTimeLeftSec(initialTimeLimitSec);
        }
        const initial = gameState.initialBoardState;
        if (!initial) {
            startLevel(gameState.level);
            return;
        }
        setGameState(prev => ({
            ...prev,
            bottles: structuredClone(initial.bottles),
            orders: structuredClone(initial.orders),
            selectedBottleId: null,
            history: [],
            undoCount: 0,
            isWin: false,
        }));
    };

    const handleRestart = () => {
        if (isLose || window.confirm("重新開始本關卡?")) resetBoard();
    };

    const commitPour = (sourceId: string, targetId: string) => {
        let sideEffectsFired = false;
        setGameState(prev => {
            const sourceIndex = prev.bottles.findIndex(b => b.id === sourceId);
            const targetIndex = prev.bottles.findIndex(b => b.id === targetId);
            if (sourceIndex === -1 || targetIndex === -1) {
                return { ...prev, selectedBottleId: null };
            }

            const source = prev.bottles[sourceIndex];
            const target = prev.bottles[targetIndex];
            if (!canPour(source, target)) {
                return { ...prev, selectedBottleId: null };
            }

            const historySnapshot = {
                bottles: JSON.parse(JSON.stringify(prev.bottles)),
                orders: JSON.parse(JSON.stringify(prev.orders)),
            };
            const newHistory = [...prev.history, historySnapshot];

            const mixing = isMixingPour(source, target);
            const { newSource, newTarget } = pourLiquid(source, target);

            let currentBottles = [...prev.bottles];
            currentBottles[sourceIndex] = newSource;
            currentBottles[targetIndex] = newTarget;

            const isTargetNewlyCompleted = newTarget.isCompleted && !target.isCompleted;
            const isProductive = mixing || isTargetNewlyCompleted || target.layers.length > 0;

            if (!sideEffectsFired) {
                sideEffectsFired = true;
                trackMissionProgress('POUR');

                const nextStreak = isProductive ? comboStreakRef.current + 1 : 0;
                comboStreakRef.current = nextStreak;
                setComboStreak(nextStreak);

                if (mixing) {
                    setMixFlashId(newTarget.id);
                    juice.haptic('combo');
                    juice.particles('burst', { colors: ['#f59e0b', '#ec4899', '#8b5cf6'], count: 22 });
                } else {
                    juice.haptic('place');
                    juice.particles('sparkle', { count: 8, strength: 0.6 });
                }

                if (isTargetNewlyCompleted) {
                    setCelebrateId(newTarget.id);
                    sounds.bottleComplete();
                    juice.haptic('win');
                    juice.particles('confetti', { count: 32, strength: 1.25 });
                    juice.shake(document.getElementById('cockpit-stage'), 0.35);
                    triggerComboCallout(
                        nextStreak >= 2 ? `✦ 滿瓶金蠟封存 · ×${nextStreak}` : '✦ 滿瓶金蠟封存！',
                        'gold',
                        nextStreak >= 4 ? '賢者超頻共振' : nextStreak >= 2 ? '奧術連續精煉' : '純淨靈藥達成',
                    );
                } else if (mixing) {
                    triggerComboCallout(
                        nextStreak >= 2 ? `⚗ 鍊金混色反應 · ×${nextStreak}` : '⚗ 鍊金混色反應！',
                        'amethyst',
                        '不可逆秘儀合成',
                    );
                } else if (nextStreak >= 3) {
                    triggerComboCallout(
                        `✦ 精煉連擊 ×${nextStreak}`,
                        'cyan',
                        nextStreak >= 5 ? '流體直覺爆發' : '連續純化匯流',
                    );
                }
            }

            const isWin = checkLevelComplete(currentBottles, prev.orders);

            return {
                ...prev,
                bottles: currentBottles,
                selectedBottleId: null,
                history: newHistory,
                isWin,
            };
        });
        setPourAnim(null);
        setHintIds(null);
    };

    const handleBottleClick = (bottleId: string) => {
        if (gameState.isWin || isLose || processingMatch || pourAnim) return;

        const { selectedBottleId, bottles } = gameState;

        if (!selectedBottleId) {
            const bottle = bottles.find(b => b.id === bottleId);
            if (!bottle || bottle.layers.length === 0 || bottle.isCompleted || bottle.isBlocked) return;
            sounds.pop();
            setGameState(prev => ({ ...prev, selectedBottleId: bottleId }));
            return;
        }

        if (selectedBottleId === bottleId) {
            sounds.pop();
            setGameState(prev => ({ ...prev, selectedBottleId: null }));
            return;
        }

        const sourceIndex = bottles.findIndex(b => b.id === selectedBottleId);
        const targetIndex = bottles.findIndex(b => b.id === bottleId);
        if (sourceIndex === -1 || targetIndex === -1) {
            setGameState(prev => ({ ...prev, selectedBottleId: null }));
            return;
        }

        const source = bottles[sourceIndex];
        const target = bottles[targetIndex];

        if (canPour(source, target)) {
            const mixing = isMixingPour(source, target);
            if (mixing) sounds.mix();
            else sounds.pour();

            const runPour = () => commitPour(source.id, target.id);

            if (reduceMotion) {
                runPour();
                return;
            }

            const tilt: 'left' | 'right' = sourceIndex < targetIndex ? 'right' : 'left';
            const sourceTop = source.layers[source.layers.length - 1];
            setPourAnim({
                sourceId: source.id,
                targetId: target.id,
                tilt,
                streamColor: sourceTop?.color,
            });
            if (pourTimerRef.current != null) window.clearTimeout(pourTimerRef.current);
            pourTimerRef.current = window.setTimeout(runPour, POUR_ANIM_MS);
            return;
        }

        if (!target.isCompleted && !target.isBlocked && target.layers.length > 0) {
            sounds.pop();
            setGameState(prev => ({ ...prev, selectedBottleId: bottleId }));
            return;
        }
        sounds.error();
        juice.haptic('error');
        juice.shake(document.getElementById('cockpit-stage'), 0.5);
        setGameState(prev => ({ ...prev, selectedBottleId: null }));
    };

    const handleUndo = () => {
        if (pourAnim) {
            cancelPour();
            setGameState(prev => ({ ...prev, selectedBottleId: null }));
            return;
        }
        if (processingMatch || isLose || gameState.isWin) return;
        setGameState(prev => {
            if (prev.history.length === 0) {
                sounds.error();
                return prev;
            }
            if (COST_UNDO > 0 && prev.coins < COST_UNDO) {
                sounds.error();
                return prev;
            }

            sounds.pop();
            resetCombo();
            trackMissionProgress('USE_ITEM'); // TRACK MISSION
            setHintIds(null);

            const previousState = prev.history[prev.history.length - 1];
            const newHistory = prev.history.slice(0, -1);

            return {
                ...prev,
                coins: COST_UNDO > 0 ? prev.coins - COST_UNDO : prev.coins,
                undoCount: (prev.undoCount ?? 0) + 1,
                bottles: previousState.bottles,
                orders: previousState.orders,
                selectedBottleId: null,
                history: newHistory
            };
        });
    };

    const handleAddBottle = () => {
        if (pourAnim || processingMatch || isLose || gameState.isWin) return;
        setGameState(prev => {
            if (prev.coins < COST_ADD_BOTTLE) {
                sounds.error();
                return prev;
            }
            sounds.magic();
            trackMissionProgress('USE_ITEM'); // TRACK MISSION

            setHintIds(null);
            const capacity =
              prev.mode === 'puzzle_pack'
                ? (getPackStage(prev.level)?.capacity ?? 4)
                : prev.mode === 'mix_challenge'
                  ? (getMixStage(prev.level)?.capacity ?? 4)
                  : prev.mode === 'mechanism_pack'
                    ? (getMechStage(prev.level)?.defaultCapacity ?? 4)
                    : prev.mode === 'daily'
                      ? (getDailyBoard().board.capacity)
                      : getCapacityForLevel(prev.level);

            const newBottle: BottleData = {
                id: Math.random().toString(),
                layers: [],
                capacity,
                isCompleted: false,
                mixingEnabled: prev.bottles.some((b) => b.mixingEnabled),
            };
            return {
                ...prev,
                coins: prev.coins - COST_ADD_BOTTLE,
                bottles: [...prev.bottles, newBottle]
            };
        });
    };

    const handleShuffle = () => {
        if (pourAnim || processingMatch || isLose || gameState.isWin) return;

        setGameState(prev => {
            if (prev.coins < COST_SHUFFLE) {
                sounds.error();
                return prev;
            }

            sounds.magic();
            trackMissionProgress('USE_ITEM'); // TRACK MISSION
            setHintIds(null);

            const historySnapshot = {
                item: true,
                bottles: JSON.parse(JSON.stringify(prev.bottles)),
                orders: JSON.parse(JSON.stringify(prev.orders))
            };
            const newHistory = [...prev.history, historySnapshot];

            const shuffledBottles = shuffleBottles(prev.bottles);

            return {
                ...prev,
                coins: prev.coins - COST_SHUFFLE,
                bottles: shuffledBottles,
                selectedBottleId: null,
                history: newHistory
            };
        });
    };

    const handleReveal = () => {
        if (pourAnim || processingMatch || isLose || gameState.isWin) return;
        if (!gameState.bottles.some(b => b.layers.some(layer => layer.isHidden))) {
            setWarningState({ type: 'item', message: '沒有隱藏液體，未扣金幣' });
            return;
        }

        setGameState(prev => {
            if (prev.coins < COST_REVEAL) {
                sounds.error();
                return prev;
            }

            sounds.magic();
            trackMissionProgress('USE_ITEM'); // TRACK MISSION

            const historySnapshot = {
                item: true,
                bottles: JSON.parse(JSON.stringify(prev.bottles)),
                orders: JSON.parse(JSON.stringify(prev.orders))
            };
            const newHistory = [...prev.history, historySnapshot];

            setHintIds(null);
            const revealedBottles = revealHiddenLayers(prev.bottles);

            return {
                ...prev,
                coins: prev.coins - COST_REVEAL,
                bottles: revealedBottles,
                selectedBottleId: null,
                history: newHistory
            }
        });
    };

    const handleHint = () => {
        if (pourAnim || processingMatch || gameState.isWin || isLose) return;
        if (hintIds) {
            // Re-open the same paid hint for free until the board changes.
            setGameState(prev => ({ ...prev, selectedBottleId: hintIds.sourceId }));
            return;
        }
        if (gameState.coins < COST_HINT) {
            sounds.error();
            setWarningState({ type: 'item', message: `提示需要 ${COST_HINT} 金幣` });
            return;
        }
        const hint = findHintMove(gameState.bottles, gameState.orders);
        if (!hint) {
            sounds.error();
            setWarningState({ type: 'deadlock', message: '暫時找不到提示步，試試道具？' });
            return;
        }
        sounds.pop();
        trackMissionProgress('USE_ITEM');
        setWarningState({ type: null, message: '' });
        setHintIds(hint);
        setGameState((prev) => ({
          ...prev,
          coins: prev.coins - COST_HINT,
          selectedBottleId: hint.sourceId,
        }));
    };

    const dismissMixGuidance = () => {
        markMixIntroSeen();
        setShowMixGuidance(false);
    };

    const challengeStatus = useMemo(() => {
        if (moveLimit != null) return `剩餘步數 ${Math.max(0, moveLimit - pours)}`;
        if (gameState.mode === 'mechanism_pack' && mechMinSteps != null) {
            return `3★ ≤ ${mechMinSteps} 步`;
        }
        if (gameState.mode !== 'quick_play') return undefined;
        if (initialQpVariant === 'timed' && timeLeftSec != null) {
            const m = Math.floor(timeLeftSec / 60);
            const s = timeLeftSec % 60;
            return `剩餘 ${m}:${s.toString().padStart(2, '0')}`;
        }
        return undefined;
    }, [gameState.mode, pours, initialQpVariant, timeLeftSec, moveLimit, mechMinSteps]);

    const stageCount =
      gameState.mode === 'mix_challenge'
        ? mixStageCount()
        : gameState.mode === 'mechanism_pack'
          ? mechStageCount()
          : packStageCount();

    const puritySummary = useMemo(
      () => calculateLabPurity(gameState.bottles, gameState.orders),
      [gameState.bottles, gameState.orders],
    );

    const legalPours = useMemo(
      () => calculateLegalPours(gameState.bottles),
      [gameState.bottles],
    );

    const bufferTubes = useMemo(
      () => calculateBufferTubes(gameState.bottles),
      [gameState.bottles],
    );

    const startingBoard = gameState.initialBoardState ?? gameState;
    const parSteps = useMemo(
      () => calculateParSteps(startingBoard.bottles, startingBoard.orders, mechMinSteps),
      [startingBoard, mechMinSteps],
    );

    const stepRating = useMemo(
      () => calculateStepRating(pours, parSteps),
      [pours, parSteps],
    );

    // Full Keyboard Numeric Direct Pouring & Tactical Hotkeys
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Preserve browser shortcuts and native form/button keyboard controls.
            if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
            const target = e.target as HTMLElement | null;
            if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
            if ((e.key === 'Enter' || e.key === ' ') && target?.closest('button, a, [role="button"]')) return;
            if (panelOpen) {
                if (e.key === 'Escape') {
                    setShowLeftWingModal(false);
                    setShowRightWingModal(false);
                    setShowKeypadGuide(false);
                    setShowThemeModal(false);
                    setShowSettingsModal(false);
                }
                return;
            }

            if (gameState.isWin || isLose) {
                if (e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') {
                    e.preventDefault();
                    if (gameState.isWin) {
                        handleNextLevel();
                    } else {
                        handleRestart();
                    }
                    return;
                }
            }

            if (processingMatch || gameState.isWin || isLose || e.repeat) return;

            const key = e.key;

            if (key === 'u' || key === 'U') {
                e.preventDefault();
                handleUndo();
                return;
            }
            if (key === 'r' || key === 'R') {
                e.preventDefault();
                handleRestart();
                return;
            }
            if (key === 'h' || key === 'H') {
                e.preventDefault();
                handleHint();
                return;
            }
            if (key === 'Escape') {
                e.preventDefault();
                if (gameState.selectedBottleId) {
                    sounds.pop();
                    setGameState(prev => ({ ...prev, selectedBottleId: null }));
                }
                return;
            }

            // Numeric keys 1-9 and 10+ symbols (0, -, =)
            let targetIdx: number | null = null;
            if (/^[1-9]$/.test(key)) {
                targetIdx = parseInt(key, 10) - 1;
            } else if (e.code.startsWith('Numpad') && /^[1-9]$/.test(e.code.slice(6))) {
                targetIdx = parseInt(e.code.slice(6), 10) - 1;
            } else if (key === '0' || e.code === 'Numpad0') {
                targetIdx = 9; // Tube 10
            } else if (key === '-' || key === '_' || e.code === 'NumpadSubtract') {
                targetIdx = 10; // Tube 11
            } else if (key === '=' || key === '+' || e.code === 'NumpadAdd') {
                targetIdx = 11; // Tube 12
            }

            if (targetIdx != null && targetIdx >= 0 && targetIdx < gameState.bottles.length) {
                e.preventDefault();
                handleBottleClick(gameState.bottles[targetIdx].id);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
        gameState.bottles,
        gameState.selectedBottleId,
        gameState.isWin,
        isLose,
        processingMatch,
        panelOpen,
        showSettingsModal,
        showLeftWingModal,
        showRightWingModal,
        showKeypadGuide,
        showThemeModal,
        handleUndo,
        handleRestart,
        handleHint,
        handleBottleClick,
    ]);

    return (
        <div data-mode={gameState.mode} className="mls-play relative w-full h-screen flex flex-col items-center justify-between text-white overflow-hidden font-sans">

            {/* Dynamic High-Res Apothecary Background */}
            <Background background={currentBackground} />

            {/* Top Bar Container - Arcane Obsidian & Molten-Gold Glass */}
            <div className="mls-toolbar w-full relative z-50 safe-top">
                <div className="w-full flex items-center gap-2 md:gap-3 px-3 md:px-6 pt-3 md:pt-4 pb-2 md:pb-3 safe-left safe-right">
                    {/* Left: Action Buttons */}
                    <div className="flex items-center gap-1.5 md:gap-2 flex-shrink-0">
                        <button
                            type="button"
                            onClick={handleRestart}
                            className="touch-target w-10 h-10 md:w-11 md:h-11 rounded-xl mls-glass-card flex items-center justify-center text-slate-200/85 hover:text-amber-200 hover:border-amber-300/45 active:scale-95 transition-all touch-active"
                            aria-label="重新開始"
                            title="重新開始"
                        >
                            <RotateCcw size={18} className="md:w-5 md:h-5" />
                        </button>
                        <button
                            type="button"
                            onClick={openMissionModal}
                            className="touch-target w-10 h-10 md:w-11 md:h-11 rounded-xl bg-gradient-to-br from-indigo-500/90 to-purple-700/90 flex items-center justify-center text-white shadow-[0_0_14px_rgba(129,140,248,0.35)] border border-purple-200/40 relative active:scale-95 transition-all touch-active"
                            aria-label="每日任務"
                            title="每日任務"
                        >
                            <ClipboardList size={18} className="md:w-5 md:h-5" />
                            {hasNotifications && (
                                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 md:w-3 md:h-3 bg-rose-500 rounded-full border-2 border-[#070812] animate-pulse" />
                            )}
                        </button>
                    </div>

                    {/* Center: TopBar Component */}
                    <div className="flex-1 min-w-0">
                        <TopBar
                            level={
                              gameState.mode === 'puzzle_pack' ||
                              gameState.mode === 'mix_challenge' ||
                              gameState.mode === 'mechanism_pack'
                                ? gameState.level + 1
                                : gameState.level
                            }
                            mode={gameState.mode}
                            difficultyLabel={gameState.difficultyLabel}
                            packStageName={packStageName}
                            coins={gameState.coins}
                            moves={pours}
                            combo={comboStreak}
                            onSettings={() => setShowSettingsModal(true)}
                            onOpenLore={() => setShowLore(true)}
                            onOpenThemes={() => setShowThemeModal(true)}
                            challengeStatus={challengeStatus}
                        />
                    </div>
                </div>
            </div>

            {/* Dual-Wing Chemical Synthesis Laboratory Cockpit */}
            <div id="cockpit-stage" className="flex-1 w-full max-w-7xl flex items-center justify-center z-10 px-2 md:px-4 safe-left safe-right pt-1 pb-1 overflow-hidden gap-x-4 xl:gap-x-6 relative">
                {/* Left Wing Cockpit: Spectrometer & Par Steps Compass */}
                <div className="hidden lg:flex flex-col justify-center h-full max-h-[82vh]">
                    <CockpitLeftWing
                        purity={puritySummary}
                        moves={pours}
                        parSteps={parSteps}
                        rating={stepRating}
                    />
                </div>

                {/* Center Core: Reactor Racks & Controls */}
                <div className="mls-board flex-1 w-full max-w-lg flex flex-col items-center justify-start h-full overflow-hidden relative">
                    <TargetArea orders={gameState.orders} />

                    {mixingOnBoard && (
                      <RecipeHud showIrreversibleWarning={showMixGuidance} />
                    )}

                    {mixTip && (
                      <div className="mb-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-300/35 text-amber-100 text-[11px] md:text-xs font-bold text-center max-w-md backdrop-blur-md">
                        {mixTip}
                      </div>
                    )}

                    {/* Mobile & Tactical Quick Strip */}
                    <TacticalStrip
                        purity={puritySummary}
                        legalMovesCount={legalPours.count}
                        bufferTubesCount={bufferTubes.emptyCount}
                        moves={pours}
                        parSteps={parSteps}
                        rating={stepRating}
                        onOpenLeftWing={() => setShowLeftWingModal(true)}
                        onOpenRightWing={() => setShowRightWingModal(true)}
                        onOpenKeypadGuide={() => setShowKeypadGuide(true)}
                    />

                    {/* Dynamic Hint / Warning Notification */}
                    {showingHint && !pourAnim && !gameState.isWin && !isLose && (
                        <div role="status" className="mb-1 rounded-xl bg-cyan-950/90 border border-cyan-300/55 px-3 py-1 text-xs font-bold text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.28)] backdrop-blur-md tabular-nums">
                            已選試管 {gameState.bottles.findIndex(b => b.id === hintIds.sourceId) + 1}，請點試管 {gameState.bottles.findIndex(b => b.id === hintIds.targetId) + 1}
                        </div>
                    )}
                    {warningState.type && !showingHint && !gameState.isWin && !isLose && (
                        <div className={`
                        ${reduceMotion ? '' : 'animate-bounce-short'} mb-2 backdrop-blur-xl border px-3 py-2 rounded-2xl flex items-center gap-2 shadow-lg transition-all mx-2
                        ${warningState.type === 'deadlock'
                                ? 'bg-rose-950/85 border-rose-400/55 text-rose-100'
                                : 'bg-amber-950/85 border-amber-400/55 text-amber-100'}
                    `}>
                            {warningState.type === 'deadlock' ? <AlertTriangle size={18} className="md:w-5 md:h-5 text-rose-300" /> : <Repeat size={18} className="md:w-5 md:h-5 text-amber-300" />}
                            <span className="text-xs font-bold">{warningState.message}</span>
                        </div>
                    )}

                    {/* Floating Non-Blocking Combo Streak / Tube Completion Callout */}
                    {comboCallout && !gameState.isWin && !isLose && (
                        <div
                            key={comboCallout.key}
                            aria-live="polite"
                            className={`pointer-events-none absolute top-[44%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-[46] flex flex-col items-center px-4 py-2 rounded-2xl backdrop-blur-xl border shadow-2xl ${
                                reduceMotion ? '' : 'mls-combo-callout'
                            } ${
                                comboCallout.tone === 'gold'
                                    ? 'bg-[#120f24]/92 border-amber-300/75 text-amber-100 shadow-[0_0_28px_rgba(245,196,81,0.45)]'
                                    : comboCallout.tone === 'amethyst'
                                      ? 'bg-[#160e28]/92 border-purple-300/75 text-purple-100 shadow-[0_0_26px_rgba(192,132,252,0.45)]'
                                      : 'bg-[#0a1628]/92 border-cyan-300/75 text-cyan-100 shadow-[0_0_24px_rgba(56,189,248,0.42)]'
                            }`}
                        >
                            <div className="flex items-center gap-1.5 text-sm md:text-base font-black tracking-wide whitespace-nowrap">
                                <Sparkles size={15} className="text-amber-300 flex-shrink-0" />
                                <span>{comboCallout.text}</span>
                            </div>
                            {comboCallout.sub && (
                                <span className="text-[10px] font-bold tracking-[0.16em] opacity-80 mt-0.5">
                                    {comboCallout.sub}
                                </span>
                            )}
                        </div>
                    )}

                    <div className="mls-racks w-full flex-1 flex flex-col items-center relative"
                         style={{ '--rows': bottleRows.length, '--columns': Math.max(1, ...bottleRows.map(row => row.length)) } as React.CSSProperties}>
                        {bottleRows.map((row, rowIndex) => (
                            <TestTubeRack key={`rack-row-${rowIndex}`}>
                                {row.map(bottle => {
                                    const tubeIdx = gameState.bottles.findIndex(b => b.id === bottle.id);
                                    const tubeNumber = tubeIdx + 1;
                                    const keyBadge =
                                      tubeIdx >= 0 && tubeIdx < 9
                                        ? String(tubeIdx + 1)
                                        : tubeIdx === 9
                                          ? '0'
                                          : tubeIdx === 10
                                            ? '-'
                                            : tubeIdx === 11
                                              ? '='
                                              : undefined;
                                    return (
                                        <Bottle
                                            key={bottle.id}
                                            tubeNumber={tubeNumber}
                                            keyBadge={keyBadge}
                                            bottle={bottle}
                                            isSelected={gameState.selectedBottleId === bottle.id}
                                            isValidTarget={validTargets.has(bottle.id)}
                                            isMixTarget={mixTargets.has(bottle.id)}
                                            isMixingFlash={mixFlashId === bottle.id}
                                            isHinted={
                                              showingHint &&
                                              (hintIds.sourceId === bottle.id || hintIds.targetId === bottle.id)
                                            }
                                            isFlying={processingMatch?.bottleId === bottle.id}
                                            isPouringSource={pourAnim?.sourceId === bottle.id}
                                            isPouringTarget={pourAnim?.targetId === bottle.id}
                                            pourTilt={pourAnim?.sourceId === bottle.id ? pourAnim.tilt : null}
                                            pourStreamColor={pourAnim?.streamColor}
                                            preview={pourPreviews.get(bottle.id)}
                                            isCelebrating={celebrateId === bottle.id}
                                            reduceMotion={reduceMotion}
                                            bottleSkin={cosmetics.equippedBottle}
                                            liquidSkin={cosmetics.equippedLiquid}
                                            onClick={() => handleBottleClick(bottle.id)}
                                        />
                                    );
                                })}
                            </TestTubeRack>
                        ))}
                    </div>
                </div>

                {/* Right Wing Cockpit: Feasibility Radar & Chemistry Tips */}
                <div className="hidden lg:flex flex-col justify-center h-full max-h-[82vh]">
                    <CockpitRightWing
                        bottles={gameState.bottles}
                        selectedBottleId={gameState.selectedBottleId}
                        legalMovesCount={legalPours.count}
                        bufferTubesCount={bufferTubes.emptyCount}
                        onSelectTube={handleBottleClick}
                    />
                </div>
            </div>

            <BottomControls
                onUndo={handleUndo}
                onShuffle={handleShuffle}
                onAddBottle={handleAddBottle}
                onReveal={handleReveal}
                hintAvailable={!!hintIds}
                onHint={handleHint}
                onRestart={handleRestart}
                coins={gameState.coins}
            />

            {/* First mix unlock guidance */}
            {showMixGuidance && mixingOnBoard && !gameState.isWin && !isLose && (
              <div className="absolute inset-x-0 bottom-28 z-[45] flex justify-center px-4 pointer-events-none">
                <div className="pointer-events-auto max-w-sm w-full mls-glass-panel rounded-2xl border-amber-300/50 p-4">
                  <p className="text-amber-300 text-xs font-black tracking-[0.14em] mb-1">⚗ 混色秘儀已解鎖</p>
                  <p className="text-white text-sm font-bold mb-3">
                    配方在上方。混色不可逆——確認委託藥單再開倒。
                  </p>
                  <button
                    type="button"
                    onClick={dismissMixGuidance}
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 font-black text-slate-950 active:scale-[0.98]"
                  >
                    知道了
                  </button>
                </div>
              </div>
            )}

            {/* --- MODALS --- */}
            <ThemeSwitcherModal
                isOpen={showThemeModal}
                onClose={() => setShowThemeModal(false)}
                currentBackground={currentBackground}
                isPinned={bgPinned}
                onSelectBackground={handleSelectBackground}
                onTogglePinned={handleTogglePinned}
            />

            <DailyMissions
                isOpen={isMissionModalOpen}
                onClose={closeMissionModal}
                missions={missions}
                onClaim={handleClaimMission}
            />

            <Settings
                isOpen={showSettingsModal}
                onClose={() => setShowSettingsModal(false)}
                onOpenThemes={() => setShowThemeModal(true)}
                currentSceneName={currentBackground.zhName ?? currentBackground.name}
            />

            {/* Mobile Left Wing Modal (Spectrometer) */}
            {showLeftWingModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
                    <div className="relative w-full max-w-sm max-h-[85vh] overflow-y-auto no-scrollbar rounded-2xl">
                        <button
                            type="button"
                            onClick={() => setShowLeftWingModal(false)}
                            className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-all"
                            aria-label="關閉光譜儀"
                        >
                            <X size={16} />
                        </button>
                        <CockpitLeftWing
                            purity={puritySummary}
                            moves={pours}
                            parSteps={parSteps}
                            rating={stepRating}
                            isCompact
                        />
                    </div>
                </div>
            )}

            {/* Mobile Right Wing Modal (Radar & Master Tips) */}
            {showRightWingModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
                    <div className="relative w-full max-w-sm max-h-[85vh] overflow-y-auto no-scrollbar rounded-2xl">
                        <button
                            type="button"
                            onClick={() => setShowRightWingModal(false)}
                            className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-all"
                            aria-label="關閉態勢錦囊"
                        >
                            <X size={16} />
                        </button>
                        <CockpitRightWing
                            bottles={gameState.bottles}
                            selectedBottleId={gameState.selectedBottleId}
                            legalMovesCount={legalPours.count}
                            bufferTubesCount={bufferTubes.emptyCount}
                            onSelectTube={(id) => {
                                handleBottleClick(id);
                                setShowRightWingModal(false);
                            }}
                            isCompact
                        />
                    </div>
                </div>
            )}

            {/* Keypad Guide Modal */}
            {showKeypadGuide && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
                    <div className="relative w-full max-w-sm mls-glass-panel rounded-3xl p-5 text-white">
                        <button
                            type="button"
                            onClick={() => setShowKeypadGuide(false)}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all"
                            aria-label="關閉說明"
                        >
                            <X size={16} />
                        </button>
                        <div className="flex items-center gap-2.5 mb-3">
                            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-400/30 flex items-center justify-center">
                                <Keyboard size={18} />
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-amber-300">化學實驗室座艙快捷指引</h3>
                                <p className="text-[10px] text-white/50">全鍵盤直選與極速傾倒</p>
                            </div>
                        </div>
                        <div className="space-y-2 text-xs text-white/80 leading-relaxed">
                            <div className="flex items-start gap-2 bg-white/5 p-2 rounded-xl">
                                <span className="font-mono px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold flex-shrink-0">1~9, 0, -, =</span>
                                <div>
                                    <span className="font-bold text-white">數字與符號鍵秒選試管</span>
                                    <p className="text-[11px] text-white/60">1~9 直選前 9 管；第 10、11、12 管支援 0、-、= 快捷鍵，第一按鎖定來源管，第二按直接注入目標管！</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-2 bg-white/5 p-2 rounded-xl">
                                <span className="font-mono px-1.5 py-0.5 rounded bg-orange-400/20 text-orange-300 font-bold flex-shrink-0">U</span>
                                <div>
                                    <span className="font-bold text-white">悔棋復原</span>
                                    <p className="text-[11px] text-white/60">還原上一步倒水或調配操作。</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-2 bg-white/5 p-2 rounded-xl">
                                <span className="font-mono px-1.5 py-0.5 rounded bg-sky-400/20 text-sky-300 font-bold flex-shrink-0">H</span>
                                <div>
                                    <span className="font-bold text-white">智能提示</span>
                                    <p className="text-[11px] text-white/60">指示下一步破局關鍵倒液。</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-2 bg-white/5 p-2 rounded-xl">
                                <span className="font-mono px-1.5 py-0.5 rounded bg-rose-400/20 text-rose-300 font-bold flex-shrink-0">R</span>
                                <div>
                                    <span className="font-bold text-white">重新開始</span>
                                    <p className="text-[11px] text-white/60">重設盤面為初始實驗狀態。</p>
                                </div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowKeypadGuide(false)}
                            className="mt-4 w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 font-bold text-slate-950 text-xs shadow-lg active:scale-95 transition-transform"
                        >
                            開始實驗調配
                        </button>
                    </div>
                </div>
            )}

            {gameState.isWin && (
                <ResultOverlay
                    compactStats
                    title="完成訂單！"
                    subtitle={
                      gameState.mode === 'adventure'
                        ? `第 ${gameState.level} 關完成`
                        : gameState.mode === 'puzzle_pack'
                          ? `${packStageName ?? '關卡包'}完成`
                          : gameState.mode === 'mix_challenge'
                            ? `${packStageName ?? '混合挑戰'}完成`
                          : gameState.mode === 'mechanism_pack'
                            ? `${packStageName ?? '機制挑戰'}完成`
                          : gameState.mode === 'daily'
                            ? `每日一題・${packStageName ?? ''}完成`
                          : `${qpDifficultyLabel(gameState.difficultyLabel)} 完成`
                    }
                    badge={
                      gameState.mode === 'mechanism_pack' && mechStars != null
                        ? `${'★'.repeat(mechStars)}${'☆'.repeat(3 - mechStars)}`
                        : '太棒了！'
                    }
                    variant="win"
                    stats={[
                        {
                          label:
                            gameState.mode === 'puzzle_pack'
                              ? '關卡包'
                              : gameState.mode === 'mix_challenge'
                                ? '混合挑戰'
                                : gameState.mode === 'mechanism_pack'
                                  ? '機制挑戰'
                                  : gameState.mode === 'daily'
                                    ? '每日'
                                    : '關卡',
                          value:
                            gameState.mode === 'puzzle_pack' ||
                            gameState.mode === 'mix_challenge' ||
                            gameState.mode === 'mechanism_pack'
                              ? `${gameState.level + 1}/${stageCount}`
                              : gameState.mode === 'daily'
                                ? gameState.difficultyLabel ?? '今日'
                                : gameState.level,
                        },
                        { label: '金幣', value: gameState.coins },
                        { label: '已交訂單', value: gameState.orders.length },
                        { label: '倒次', value: pours },
                        ...(gameState.mode === 'quick_play' && qpBestMoves != null
                          ? [{ label: '最佳倒次', value: qpBestMoves }]
                          : []),
                        ...((gameState.mode === 'puzzle_pack' ||
                          gameState.mode === 'mix_challenge' ||
                          gameState.mode === 'mechanism_pack') &&
                        packBestMoves != null
                          ? [{ label: '最佳倒次', value: packBestMoves }]
                          : []),
                        ...(gameState.mode === 'mechanism_pack' && mechMinSteps != null
                          ? [{ label: '3★標準', value: `${mechMinSteps} 步內且不復原` }]
                          : [{ label: '步數評級', value: stepRating.label }]),
                    ]}
                    primaryLabel={
                      (gameState.mode === 'adventure'
                        ? '下一關'
                        : gameState.mode === 'puzzle_pack' ||
                            gameState.mode === 'mix_challenge' ||
                            gameState.mode === 'mechanism_pack'
                          ? gameState.level + 1 >= stageCount
                            ? '回主頁'
                            : '下一關'
                          : gameState.mode === 'daily'
                            ? '回主頁'
                          : '再來一局') + ' (Space / Enter / R)'
                    }
                    onPrimary={handleNextLevel}
                    secondaryLabel="回到主選單"
                    onSecondary={() => navigate('/')}
                />
            )}

            {isLose && !gameState.isWin && (
                <ResultOverlay
                    title="挑戰失敗"
                    subtitle={loseReason || '再試一次吧'}
                    badge="加油！"
                    variant="lose"
                    stats={[
                        { label: '倒次', value: pours },
                        ...(initialMoveLimit != null
                          ? [{ label: '步數上限', value: initialMoveLimit }]
                          : []),
                        ...(mechMoveLimit != null
                          ? [{ label: '步數上限', value: mechMoveLimit }]
                          : []),
                        ...(initialTimeLimitSec != null
                          ? [{ label: '時限（秒）', value: initialTimeLimitSec }]
                          : []),
                    ]}
                    primaryLabel="再來一局 (Space / Enter / R)"
                    onPrimary={resetBoard}
                    secondaryLabel="回到主選單"
                    onSecondary={() => navigate('/')}
                />
            )}

            {showLore && (
                <OriginLoreModal
                    dossier={MYSTERY_LIQUID_SORT_LORE}
                    onClose={() => setShowLore(false)}
                />
            )}
        </div>
    );
}
