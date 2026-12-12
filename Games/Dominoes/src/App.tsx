import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { DOMINOES_LORE } from '@clubhouse/shared/originLoreData';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { ScoreFlash } from '@clubhouse/shared/ScoreFlash';
import { playMove, playScore, playWin, playLose } from '@clubhouse/shared/synthAudio';
import type {
  DominoesState,
  EndId,
  MatchState,
  SeatId,
  Difficulty,
  RuleVariant,
  MatchTarget,
  PlayerCount,
  PlacedTile,
} from './utils/dominoesLogic';
import {
  createInitialState,
  createMatchState,
  applyRoundToMatch,
  advanceMatchRound,
  playTile,
  placeTile,
  scoreOpenEnds,
  drawTiles,
  pass,
  getChainEnds,
  getEndPip,
  getPlayableEnds,
  getPlayableTiles,
  getValidMoves,
  pickBotMove,
  sumOpenEnds,
  getOpenEndCounts,
  boardToChain,
  teamHandScores,
  mergeLackLists,
  partnerOf,
  teamOf,
  DIFFICULTY_LABELS,
  DIFFICULTY_BLURBS,
  RULE_LABELS,
  RULE_BLURBS,
  MATCH_TARGETS,
  DEFAULT_MATCH_TARGET,
} from './utils/dominoesLogic';
import {
  loadStats,
  saveStats,
  recordMatchResult,
  loadMatch,
  saveMatch,
  clearMatch,
  type DominoesStats,
  type GameMode,
} from './utils/storage';
import {
  DAILY_MATCH_TARGET,
  dailyDealSeed,
  dailyStreak,
  formatDailyShareText,
  loadDailyProgress,
  recordDailyMatch,
  saveDailyProgress,
  todayKeyTaipei,
  todayRecord,
  type DailyProgress,
} from './utils/daily';
import {
  DominoTile,
  PlacedDominoTile,
  type PipDisplayMode,
  type TileCraftTheme,
} from './components/DominoTile';
import {
  isAcousticsMuted,
  playAllFivesArpeggio,
  playBoneClatter,
  playBoneDraw,
  playBoneyardShuffle,
  playTableSlam,
  playTileTap,
  setAcousticsMuted,
} from './utils/dominoAcoustics';
import {
  FirstRunGuide,
  hasSeenFirstRunGuide,
} from './components/FirstRunGuide';
import { CockpitLeftWing } from './components/CockpitLeftWing';
import { BlockPractice } from './components/BlockPractice';
import { CockpitRightWing } from './components/CockpitRightWing';
import { MobileCockpitDrawer } from './components/MobileCockpitDrawer';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import {
  RefreshCw,
  BookOpen,
  Users,
  Bot,
  Undo2,
  Lightbulb,
  CalendarDays,
  UserRound,
  Keyboard,
  Palette,
  Volume2,
  VolumeX,
} from 'lucide-react';

function playerCountFor(mode: GameMode): PlayerCount {
  return mode === 'partners' ? 4 : 2;
}

function persistMatchSnapshot(opts: {
  match: MatchState;
  ruleVariant: RuleVariant;
  difficulty: Difficulty;
  gameMode: GameMode;
}): void {
  if (opts.match.matchOver || opts.gameMode === 'daily') {
    if (opts.match.matchOver) clearMatch();
    return;
  }
  saveMatch({
    scores: opts.match.scores,
    target: opts.match.target as MatchTarget,
    round: opts.match.round,
    ruleVariant: opts.ruleVariant,
    difficulty: opts.difficulty,
    gameMode: opts.gameMode,
    playerCount: opts.match.playerCount,
  });
}

function seatLabel(
  seat: SeatId,
  mode: GameMode,
): string {
  if (mode === 'partners') {
    if (seat === 0) return '你';
    if (seat === 2) return '搭檔';
    if (seat === 1) return '對手 A';
    return '對手 B';
  }
  if (mode === 'bot' || mode === 'daily') {
    return seat === 0 ? '你' : '電腦';
  }
  return `玩家 ${seat + 1}`;
}

export default function App() {
  const saved = loadMatch();
  const initialStats = loadStats();
  const todayKey = todayKeyTaipei();
  const [dailyProgress, setDailyProgress] = useState<DailyProgress>(() =>
    loadDailyProgress(),
  );
  const [shareCopied, setShareCopied] = useState(false);
  const [screen, setScreen] = useState<'menu' | 'play'>('play');

  const [gameMode, setGameMode] = useState<GameMode>(saved?.gameMode ?? 'bot');
  const [difficulty, setDifficulty] = useState<Difficulty>(
    saved?.difficulty ?? initialStats.lastDifficulty,
  );
  const [ruleVariant, setRuleVariant] = useState<RuleVariant>(
    saved?.ruleVariant ?? initialStats.lastRule ?? 'fives',
  );
  const [matchTarget, setMatchTarget] = useState<MatchTarget>(
    saved?.target ?? initialStats.lastTarget ?? DEFAULT_MATCH_TARGET,
  );
  const [match, setMatch] = useState<MatchState>(() => {
    if (saved) {
      return {
        scores: saved.scores,
        target: saved.target,
        round: saved.round,
        matchOver: false,
        matchWinner: null,
        playerCount: saved.playerCount,
      };
    }
    return createMatchState(matchTarget, 2);
  });
  const [state, setState] = useState<DominoesState>(() =>
    createInitialState(ruleVariant, {
      playerCount: saved?.playerCount ?? 2,
    }),
  );
  const [history, setHistory] = useState<DominoesState[]>([]);
  const [hintMove, setHintMove] = useState<{ tileId: number; end: EndId } | null>(
    null,
  );
  const [stats, setStats] = useState<DominoesStats>(initialStats);
  const [showRules, setShowRules] = useState(false);
  const [showPractice, setShowPractice] = useState(false);
  const [showFirstRun, setShowFirstRun] = useState(() => !hasSeenFirstRunGuide());
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [lastPlacedId, setLastPlacedId] = useState<number | null>(null);
  const [scoreFlash, setScoreFlash] = useState<{ text: string; key: number } | null>(
    null,
  );
  const [roundBanner, setRoundBanner] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [craft, setCraft] = useState<TileCraftTheme>(() => {
    try {
      const savedCraft = localStorage.getItem('clubhouse-dominoes-craft');
      if (savedCraft === 'obsidian' || savedCraft === 'walnut') return savedCraft;
    } catch {}
    return 'ivory';
  });
  const [pipMode, setPipMode] = useState<PipDisplayMode>(() => {
    try {
      const savedMode = localStorage.getItem('clubhouse-dominoes-pipmode');
      if (savedMode === 'numerals' || savedMode === 'both') return savedMode;
    } catch {}
    return 'pips';
  });
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(() => isAcousticsMuted());

  const handleCraftChange = useCallback((newCraft: TileCraftTheme) => {
    setCraft(newCraft);
    try {
      localStorage.setItem('clubhouse-dominoes-craft', newCraft);
    } catch {}
  }, []);

  const handlePipModeChange = useCallback((newMode: PipDisplayMode) => {
    setPipMode(newMode);
    try {
      localStorage.setItem('clubhouse-dominoes-pipmode', newMode);
    } catch {}
  }, []);

  const handleToggleAudio = useCallback(() => {
    const next = !isAudioMuted;
    setIsAudioMuted(next);
    setAcousticsMuted(next);
  }, [isAudioMuted]);

  const botScheduled = useRef(false);
  const prevPhaseRef = useRef(state.phase);
  const matchRecordedRef = useRef(false);
  const boardShellRef = useRef<HTMLDivElement | null>(null);

  const placeTileFx = useCallback((isDouble?: boolean) => {
    haptic('place');
    particles('dust', { el: boardShellRef.current });
    shake(boardShellRef.current, isDouble ? 0.75 : 0.3);
    if (isDouble) {
      playTableSlam();
    } else {
      playBoneClatter({ intensity: 1.0 });
    }
  }, []);

  const isPartners = gameMode === 'partners';
  const isDaily = gameMode === 'daily';
  const humanSeat: SeatId = gameMode === 'two' ? state.currentPlayer : 0;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  const paused = screen !== 'play' || hidden || showPractice || showRules || showFirstRun || showShortcuts || drawerOpen;

  const currentHand = state.hands[state.currentPlayer] ?? [];
  const playable = getPlayableTiles(currentHand, state.board);
  const ends = getChainEnds(state.board);
  const canPlayAny = playable.length > 0;
  const playableEndIds = getPlayableEnds(state.board);
  const openSum = sumOpenEnds(state.board);
  const openCounts = useMemo(() => getOpenEndCounts(state.board), [state.board]);
  const chain = boardToChain(state.board);
  const showSpinnerCross =
    ruleVariant === 'fives' && state.board.spinnerActive;

  const isCpuSeat = useCallback(
    (seat: SeatId): boolean => {
      if (gameMode === 'two') return false;
      if (gameMode === 'bot' || gameMode === 'daily') return seat === 1;
      // partners: seats 1,2,3 are CPU (2 is ally)
      return seat !== 0;
    },
    [gameMode],
  );

  const isBotTurn =
    state.phase === 'playing' && isCpuSeat(state.currentPlayer);

  const humanCanAct =
    state.phase === 'playing' &&
    (gameMode === 'two' || state.currentPlayer === humanSeat);

  const flashScore = useCallback((points: number) => {
    if (points <= 0) return;
    playAllFivesArpeggio(points);
    playScore();
    haptic('success');
    particles('sparkle', { el: boardShellRef.current, strength: 0.85 });
    setScoreFlash({ text: `+${points}`, key: Date.now() });
  }, []);

  const effectiveDifficulty: Difficulty = isDaily ? 'hard' : difficulty;

  useEffect(() => {
    if (paused || !isBotTurn || botScheduled.current) return;
    botScheduled.current = true;
    const seat = state.currentPlayer;
    const timer = setTimeout(() => {
      const hand = state.hands[seat];
      const oppSeats = state.hands
        .map((_, i) => i as SeatId)
        .filter((s) => teamOf(s, state.playerCount) !== teamOf(seat, state.playerCount));
      const partner =
        state.playerCount === 4 ? partnerOf(seat) : null;
      const opponentLack = mergeLackLists(
        oppSeats.map((s) => state.suspectedLack[s] ?? []),
      );
      const partnerLack =
        partner !== null ? (state.suspectedLack[partner] ?? []) : [];
      let oppHandSize = 0;
      for (const s of oppSeats) oppHandSize += state.hands[s].length;

      if (canPlayHand(hand, state.board)) {
        const move = pickBotMove(hand, state.board, oppHandSize, effectiveDifficulty, {
          ruleVariant: state.ruleVariant,
          opponentLack,
          partnerLack,
          cooperative: isPartners && seat === 2,
          deterministic: isDaily,
          boneyard: state.boneyard,
          boneyardCount: state.boneyard.length,
        });
        if (move) {
          const playedTile = hand.find((t) => t.id === move.tileId);
          const next = playTile(state, seat, move.tileId, move.end);
          if (next) {
            playMove();
            placeTileFx(playedTile ? playedTile.left === playedTile.right : false);
            setLastPlacedId(move.tileId);
            if (next.lastPlayScore > 0 && next.phase === 'playing') {
              flashScore(next.lastPlayScore);
            }
            setState(next);
          }
        }
      } else if (state.ruleVariant === 'block') {
        const next = pass(state, seat);
        if (next) setState(next);
      } else {
        playBoneDraw();
        setState(drawTiles(state, seat));
      }
      botScheduled.current = false;
    }, isPartners ? 420 : 600);
    return () => {
      clearTimeout(timer);
      botScheduled.current = false;
    };
  }, [
    paused,
    isBotTurn,
    state,
    effectiveDifficulty,
    flashScore,
    placeTileFx,
    isPartners,
    isDaily,
  ]);

  useEffect(() => {
    if (state.phase === 'playing') {
      prevPhaseRef.current = 'playing';
      return;
    }
    if (prevPhaseRef.current !== 'playing') return;
    prevPhaseRef.current = state.phase;

    if (state.lastPlayScore > 0) {
      flashScore(state.lastPlayScore);
    }

    setMatch((prev) => {
      const next = applyRoundToMatch(prev, state.handScores);
      persistMatchSnapshot({
        match: next,
        ruleVariant,
        difficulty: effectiveDifficulty,
        gameMode,
      });
      return next;
    });
    setRoundBanner(true);
  }, [
    state.phase,
    state.handScores,
    state.lastPlayScore,
    ruleVariant,
    effectiveDifficulty,
    gameMode,
    flashScore,
  ]);

  useEffect(() => {
    if (!match.matchOver || matchRecordedRef.current) return;
    matchRecordedRef.current = true;
    clearMatch();
    if (match.matchWinner === null) return;
    const humanWon = match.matchWinner === 0;
    if (humanWon || gameMode === 'two') {
      haptic('win');
      particles('confetti', { el: boardShellRef.current, strength: 1.1 });
      shake(boardShellRef.current, 0.95);
    }
    if (gameMode === 'bot' || gameMode === 'partners' || gameMode === 'daily') {
      if (humanWon) playWin();
      else playLose();
    }
    if (gameMode === 'bot' || gameMode === 'partners') {
      setStats((prev) => {
        const next = recordMatchResult(prev, humanWon, {
          rule: ruleVariant,
          difficulty: effectiveDifficulty,
          target: matchTarget,
          mode: gameMode,
        });
        saveStats(next);
        return next;
      });
    }
    if (gameMode === 'daily') {
      setDailyProgress((prev) => {
        const next = recordDailyMatch(
          prev,
          todayKey,
          match.scores[0],
          humanWon,
        );
        saveDailyProgress(next);
        return next;
      });
    }
  }, [
    match.matchOver,
    match.matchWinner,
    match.scores,
    gameMode,
    ruleVariant,
    effectiveDifficulty,
    matchTarget,
    todayKey,
  ]);

  const pushHistory = useCallback(() => {
    setHistory((h) => [...h, state]);
  }, [state]);

  const handlePlayAt = useCallback(
    (end: EndId) => {
      if (state.phase !== 'playing' || selectedTileId === null) return;
      if (gameMode !== 'two' && state.currentPlayer !== humanSeat) return;
      const actor = state.currentPlayer;
      const hand = state.hands[actor] ?? [];
      const playedTile = hand.find((t) => t.id === selectedTileId);
      const next = playTile(state, actor, selectedTileId, end);
      if (next) {
        pushHistory();
        playMove();
        placeTileFx(playedTile ? playedTile.left === playedTile.right : false);
        setLastPlacedId(selectedTileId);
        if (next.lastPlayScore > 0 && next.phase === 'playing') {
          flashScore(next.lastPlayScore);
        }
        setState(next);
        setSelectedTileId(null);
        setHintMove(null);
      }
    },
    [state, selectedTileId, gameMode, pushHistory, flashScore, placeTileFx],
  );

  const handleCockpitPlay = useCallback(
    (tileId: number, end: EndId) => {
      if (state.phase !== 'playing') return;
      if (gameMode !== 'two' && state.currentPlayer !== humanSeat) return;
      const actor = state.currentPlayer;
      const hand = state.hands[actor] ?? [];
      const playedTile = hand.find((t) => t.id === tileId);
      const next = playTile(state, actor, tileId, end);
      if (next) {
        pushHistory();
        playMove();
        placeTileFx(playedTile ? playedTile.left === playedTile.right : false);
        setLastPlacedId(tileId);
        if (next.lastPlayScore > 0 && next.phase === 'playing') {
          flashScore(next.lastPlayScore);
        }
        setState(next);
        setSelectedTileId(null);
        setHintMove(null);
      }
    },
    [state, gameMode, pushHistory, flashScore, placeTileFx],
  );

  const handleDraw = useCallback(() => {
    if (state.phase !== 'playing' || canPlayAny) return;
    if (state.ruleVariant === 'block' || state.boneyard.length <= 2) return;
    if (gameMode !== 'two' && state.currentPlayer !== humanSeat) return;
    pushHistory();
    playBoneDraw();
    setHintMove(null);
    setState(drawTiles(state, state.currentPlayer));
  }, [state, canPlayAny, gameMode, pushHistory]);

  const handlePass = useCallback(() => {
    if (state.phase !== 'playing' || canPlayAny) return;
    if (gameMode !== 'two' && state.currentPlayer !== humanSeat) return;
    const next = pass(state, state.currentPlayer);
    if (!next) return;
    pushHistory();
    setHintMove(null);
    setState(next);
  }, [state, canPlayAny, gameMode, pushHistory]);

  const canUndo =
    history.length > 0 && !isBotTurn && state.phase === 'playing';

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState(prev);
    setLastPlacedId(null);
    setScoreFlash(null);
    setSelectedTileId(null);
    setHintMove(null);
    botScheduled.current = false;
  }, [canUndo, history]);

  const handleHint = useCallback(() => {
    if (!humanCanAct || !canPlayAny) return;
    const oppSeats = state.hands
      .map((_, i) => i as SeatId)
      .filter((s) => teamOf(s, state.playerCount) !== teamOf(humanSeat, state.playerCount));
    const partner = state.playerCount === 4 ? partnerOf(humanSeat) : null;
    let oppHandSize = 0;
    for (const s of oppSeats) oppHandSize += state.hands[s].length;
    const move = pickBotMove(
      state.hands[humanSeat],
      state.board,
      oppHandSize,
      'hard',
      {
        ruleVariant: state.ruleVariant,
        opponentLack: mergeLackLists(
          oppSeats.map((s) => state.suspectedLack[s] ?? []),
        ),
        partnerLack: partner !== null ? state.suspectedLack[partner] : [],
        cooperative: isPartners,
        deterministic: true,
        boneyard: state.boneyard,
        boneyardCount: state.boneyard.length,
      },
    );
    if (move) {
      setHintMove(move);
      setSelectedTileId(move.tileId);
    }
  }, [humanCanAct, canPlayAny, state, isPartners, humanSeat]);

  const startFreshMatch = useCallback(
    (opts?: {
      variant?: RuleVariant;
      target?: MatchTarget;
      mode?: GameMode;
      diff?: Difficulty;
    }) => {
      const mode = opts?.mode ?? gameMode;
      const count = playerCountFor(mode);
      let variant = opts?.variant ?? ruleVariant;
      let target = opts?.target ?? matchTarget;
      let diff = opts?.diff ?? difficulty;

      if (mode === 'daily') {
        variant = 'fives';
        target = DAILY_MATCH_TARGET;
        diff = 'hard';
      } else if (mode === 'partners') {
        // Partners: All Fives / block (draw also works but default fives).
        if (variant === 'draw') variant = 'fives';
      }

      setRuleVariant(variant);
      setMatchTarget(target);
      setGameMode(mode);
      setDifficulty(diff);
      playBoneyardShuffle();
      const nextMatch = createMatchState(target, count);
      setMatch(nextMatch);
      setState(
        createInitialState(variant, {
          playerCount: count,
          seed: mode === 'daily' ? dailyDealSeed(todayKey) : undefined,
        }),
      );
      setHistory([]);
      setSelectedTileId(null);
      setHintMove(null);
      setLastPlacedId(null);
      setRoundBanner(false);
      setScoreFlash(null);
      setShareCopied(false);
      botScheduled.current = false;
      prevPhaseRef.current = 'playing';
      matchRecordedRef.current = false;
      setScreen('play');
      persistMatchSnapshot({
        match: nextMatch,
        ruleVariant: variant,
        difficulty: diff,
        gameMode: mode,
      });
    },
    [ruleVariant, matchTarget, gameMode, difficulty, todayKey],
  );

  const returnToMenu = useCallback(() => {
    clearMatch();
    setRoundBanner(false);
    setScreen('menu');
  }, []);

  const handleNextRound = useCallback(() => {
    if (match.matchOver) {
      startFreshMatch();
      return;
    }
    setMatch((prev) => {
      const next = advanceMatchRound(prev);
      persistMatchSnapshot({
        match: next,
        ruleVariant,
        difficulty: effectiveDifficulty,
        gameMode,
      });
      return next;
    });
    playBoneyardShuffle();
    setState(
      createInitialState(ruleVariant, {
        playerCount: match.playerCount,
        seed:
          gameMode === 'daily'
            ? `${dailyDealSeed(todayKey)}:r${match.round + 1}`
            : undefined,
      }),
    );
    setHistory([]);
    setSelectedTileId(null);
    setHintMove(null);
    setLastPlacedId(null);
    setRoundBanner(false);
    botScheduled.current = false;
    prevPhaseRef.current = 'playing';
  }, [
    match.matchOver,
    match.playerCount,
    match.round,
    ruleVariant,
    effectiveDifficulty,
    gameMode,
    startFreshMatch,
    todayKey,
  ]);

  const handleCopyShare = useCallback(async () => {
    const rec = todayRecord(dailyProgress, todayKey);
    const streak = dailyStreak(dailyProgress, todayKey);
    const text = formatDailyShareText({
      dateKey: todayKey,
      bestScore: rec?.bestScore ?? match.scores[0],
      streak,
      won: rec?.won ?? match.matchWinner === 0,
      target: DAILY_MATCH_TARGET,
    });
    try {
      await navigator.clipboard.writeText(text);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }, [dailyProgress, todayKey, match.scores, match.matchWinner]);

  const isValidEnd = useCallback(
    (tileId: number, end: EndId) => {
      const moves = getValidMoves(
        state.hands[state.currentPlayer],
        state.board,
        state.ruleVariant,
      );
      return moves.some((m) => m.tileId === tileId && m.end === end);
    },
    [state.hands, state.currentPlayer, state.board, state.ruleVariant],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (screen !== 'play' || hidden || drawerOpen || showPractice || showFirstRun || roundBanner || match.matchOver) return;
      // One physical press performs one action; browser shortcuts keep their native behavior.
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const shortcutTarget = e.target instanceof HTMLElement ? e.target : null;
      if (shortcutTarget?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if ((e.key === ' ' || e.key === 'Enter') && shortcutTarget?.closest('button, a, [role="button"]')) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (showShortcuts) {
          setShowShortcuts(false);
          return;
        }
        if (showRules) {
          setShowRules(false);
          return;
        }
        if (selectedTileId !== null) {
          setSelectedTileId(null);
          return;
        }
      }

      if (
        showShortcuts ||
        showRules ||
        showFirstRun ||
        roundBanner ||
        match.matchOver
      ) {
        return;
      }

      if (!humanCanAct) return;

      const actorHand = gameMode === 'two' ? currentHand : state.hands[0];
      const playableTiles = getPlayableTiles(actorHand, state.board);

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        if (playableTiles.length === 0) return;
        e.preventDefault();
        if (selectedTileId === null) {
          setSelectedTileId(playableTiles[0].id);
        } else {
          const idx = playableTiles.findIndex((t) => t.id === selectedTileId);
          const nextIdx = idx <= 0 ? playableTiles.length - 1 : idx - 1;
          setSelectedTileId(playableTiles[nextIdx].id);
        }
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        if (canPlayAny && playableTiles.length > 0) {
          e.preventDefault();
          if (selectedTileId === null) {
            setSelectedTileId(playableTiles[0].id);
          } else {
            const idx = playableTiles.findIndex((t) => t.id === selectedTileId);
            const nextIdx = (idx + 1) % playableTiles.length;
            setSelectedTileId(playableTiles[nextIdx].id);
          }
          return;
        }
        if (!canPlayAny && ruleVariant !== 'block' && state.boneyard.length > 2) {
          e.preventDefault();
          handleDraw();
          return;
        }
      }

      if (e.key === 'p' || e.key === 'P') {
        if (!canPlayAny && (ruleVariant === 'block' || state.boneyard.length <= 2)) {
          e.preventDefault();
          handlePass();
          return;
        }
      }

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleHint();
        return;
      }

      if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        const next: TileCraftTheme =
          craft === 'ivory' ? 'obsidian' : craft === 'obsidian' ? 'walnut' : 'ivory';
        handleCraftChange(next);
        return;
      }

      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleToggleAudio();
        return;
      }

      if (e.key === 'z' || e.key === 'Z') {
        if (canUndo) {
          e.preventDefault();
          handleUndo();
          return;
        }
      }

      if (selectedTileId !== null) {
        if (
          (e.key === '1' || e.key === 'l' || e.key === 'L') &&
          isValidEnd(selectedTileId, 'left')
        ) {
          e.preventDefault();
          handlePlayAt('left');
          return;
        }
        if (
          (e.key === '2' || e.key === 'r' || e.key === 'R') &&
          isValidEnd(selectedTileId, 'right')
        ) {
          e.preventDefault();
          handlePlayAt('right');
          return;
        }
        if (
          (e.key === '3' || e.key === 'u' || e.key === 'U') &&
          isValidEnd(selectedTileId, 'up')
        ) {
          e.preventDefault();
          handlePlayAt('up');
          return;
        }
        if (e.key === '4' && isValidEnd(selectedTileId, 'down')) {
          e.preventDefault();
          handlePlayAt('down');
          return;
        }

        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const validEnds = playableEndIds.filter((end) =>
            isValidEnd(selectedTileId, end),
          );
          if (validEnds.length === 1) {
            handlePlayAt(validEnds[0]);
          } else if (validEnds.length > 1) {
            if (
              hintMove &&
              hintMove.tileId === selectedTileId &&
              validEnds.includes(hintMove.end)
            ) {
              handlePlayAt(hintMove.end);
            } else {
              handlePlayAt(validEnds[0]);
            }
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    screen,
    hidden,
    drawerOpen,
    showShortcuts,
    showRules,
    showPractice,
    showFirstRun,
    roundBanner,
    match.matchOver,
    humanCanAct,
    gameMode,
    currentHand,
    state.hands,
    state.board,
    state.boneyard.length,
    selectedTileId,
    canPlayAny,
    ruleVariant,
    canUndo,
    playableEndIds,
    hintMove,
    handleDraw,
    handlePass,
    handleHint,
    handleUndo,
    handlePlayAt,
    isValidEnd,
  ]);

  useEffect(() => {
    const isRoundOverlay = roundBanner && state.phase === 'roundOver' && !match.matchOver;
    const isMatchOverlay = match.matchOver;
    if (paused || (!isRoundOverlay && !isMatchOverlay)) return;

    const handleOverlayKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      if ((e.key === ' ' || e.key === 'Enter') && (e.target as HTMLElement)?.closest('button, a')) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (isRoundOverlay) {
          handleNextRound();
        } else if (isMatchOverlay) {
          startFreshMatch();
        }
      }
    };
    window.addEventListener('keydown', handleOverlayKey, true);
    return () => window.removeEventListener('keydown', handleOverlayKey, true);
  }, [roundBanner, state.phase, match.matchOver, handleNextRound, startFreshMatch, paused]);

  const roundTeams = useMemo(
    () => teamHandScores(state.handScores, state.playerCount),
    [state.handScores, state.playerCount],
  );

  const dailyRec = todayRecord(dailyProgress, todayKey);
  const streak = dailyStreak(dailyProgress, todayKey);

  const statusMessage =
    state.phase === 'roundOver'
      ? state.roundEndReason === 'domino'
        ? `${seatLabel(state.winner!, gameMode)} 出完 · 本局隊伍 +${
            roundTeams[state.winningTeam ?? 0]
          }`
        : `阻塞：${
            state.winningTeam === 0 ? '我方' : '對方'
          } 點數較少 · 本局 +${roundTeams[state.winningTeam ?? 0]}`
      : isBotTurn
        ? `${seatLabel(state.currentPlayer, gameMode)} 思考中…`
        : gameMode === 'two'
          ? `玩家 ${state.currentPlayer + 1} 的回合`
          : '輪到你';

  const endHintClass = (end: EndId) =>
    hintMove && selectedTileId === hintMove.tileId && hintMove.end === end
      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
      : 'border-slate-500 bg-slate-800/50 text-slate-400';

  const chosenTile = humanCanAct ? currentHand.find(t => t.id === selectedTileId) : undefined;
  const endButton = (end: EndId, label: string) => {
    if (!playableEndIds.includes(end)) return null;
    const pip = getEndPip(state.board, end);
    if (pip === null) return null;
    const preview = chosenTile ? placeTile(state.board, chosenTile, end, ruleVariant) : null;
    const points = preview && ruleVariant === 'fives' ? scoreOpenEnds(preview) : 0;
    const suggested = hintMove?.tileId === selectedTileId && hintMove?.end === end;
    const detail = preview && ruleVariant === 'fives'
      ? `合計 ${sumOpenEnds(preview)}${points ? `，得 ${points} 分` : '，不得分'}`
      : '';
    return (
      <button
        type="button"
        key={end}
        onClick={() => handlePlayAt(end)}
        disabled={!preview}
        className={`flex flex-col items-center justify-center flex-1 min-h-11 rounded-lg border enabled:border-amber-300 enabled:bg-amber-300 enabled:text-slate-950 enabled:font-bold disabled:opacity-85 disabled:cursor-not-allowed hover:border-amber-500 hover:bg-slate-700/50 hover:text-amber-400 transition-colors touch-manipulation relative ${endHintClass(end)}`}
        title={`出在${label}端 ${detail}`}
        aria-label={`出在${label}（${pip}）${suggested ? '，建議' : ''}${detail ? '，' + detail : ''}`}
      >
        <span className="text-sm">{label}端 {pip}{suggested && ' ★'}</span>
        {detail && (
          <span className="text-xs tabular-nums">
            {points ? `+${points} 分` : `合計 ${sumOpenEnds(preview!)}`}
          </span>
        )}
      </button>
    );
  };

  const modeBadge =
    gameMode === 'bot'
      ? '對戰電腦'
      : gameMode === 'two'
        ? '雙人'
        : gameMode === 'partners'
          ? '四人搭檔'
          : '每日挑戰';

  const p1Label = isPartners ? '我方' : seatLabel(0, gameMode);
  const p2Label = isPartners ? '對方' : seatLabel(1, gameMode);
  const roundWinner = roundTeams[0] === roundTeams[1] ? null : roundTeams[0] > roundTeams[1] ? 0 : 1;
  const roundSummary = state.roundEndReason === 'domino'
    ? `${seatLabel(state.winner!, gameMode)}出完手牌`
    : `${state.winningTeam === 0 ? p1Label : p2Label}取得封局`;

  const allowedRules: RuleVariant[] =
    gameMode === 'daily'
      ? ['fives']
      : gameMode === 'partners'
        ? ['fives', 'block']
        : ['fives', 'draw', 'block'];

  const visibleHand = gameMode === 'two' ? currentHand : state.hands[0];
  const legalHandIds = new Set(getPlayableTiles(visibleHand, state.board).map(tile => tile.id));

  const practiceEntry = (
    <button type="button" onClick={() => setShowPractice(true)}
      className="min-h-11 rounded-lg border border-emerald-700 bg-emerald-950 px-3 py-2 text-sm font-bold text-emerald-200 hover:bg-emerald-900">
      封鎖讀牌練習
    </button>
  );

  return (
    <div
      className="min-h-screen text-white flex flex-col items-center p-3 sm:p-4 min-w-0 bg-cover bg-center relative"
      style={{
        backgroundColor: '#0f172a',
        backgroundImage: [
          'linear-gradient(rgba(15,23,42,0.78), rgba(15,23,42,0.9))',
          `url(${import.meta.env.BASE_URL}table-bg.jpg)`,
        ].join(', '),
      }}
    >
      <BackToMenu onBackToTitle={screen === 'play' ? returnToMenu : undefined} titleLabel="回到主選單" />
      {showFirstRun && <FirstRunGuide onClose={() => setShowFirstRun(false)} />}
      {showPractice && <BlockPractice onClose={() => setShowPractice(false)} />}
      {scoreFlash && (
        <ScoreFlash
          text={scoreFlash.text}
          tone="good"
          flashKey={scoreFlash.key}
          onDone={() => setScoreFlash(null)}
        />
      )}

      {screen === 'menu' ? (
        <div className="w-full max-w-xl mx-auto flex flex-col items-center gap-4 my-auto py-8 px-2 sm:px-4 z-10">
          <div className="w-full rounded-3xl border border-slate-700/80 bg-slate-900/90 shadow-2xl p-6 sm:p-8 text-center backdrop-blur-md">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-amber-300 tracking-wider mb-2">
              西洋骨牌 (Dominoes)
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mb-6">
              選擇賽制、規則變體與電腦難度，展開精彩對局
            </p>

            {/* Game mode selector */}
            <div className="mb-5">
              <p className="text-xs text-slate-400 mb-2 font-semibold tracking-wide">對局模式</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <ModeButton
                  active={gameMode === 'two'}
                  onClick={() => setGameMode('two')}
                  icon={<Users className="w-4 h-4" />}
                  label="雙人"
                />
                <ModeButton
                  active={gameMode === 'bot'}
                  onClick={() => setGameMode('bot')}
                  icon={<Bot className="w-4 h-4" />}
                  label="對戰電腦"
                />
                <ModeButton
                  active={gameMode === 'partners'}
                  onClick={() => {
                    setGameMode('partners');
                    setRuleVariant('fives');
                  }}
                  icon={<UserRound className="w-4 h-4" />}
                  label="四人搭檔"
                  accent="emerald"
                />
                <ModeButton
                  active={gameMode === 'daily'}
                  onClick={() => setGameMode('daily')}
                  icon={<CalendarDays className="w-4 h-4" />}
                  label="每日"
                  accent="violet"
                />
              </div>
            </div>

            {/* Rule variant */}
            {gameMode !== 'daily' && (
              <div className="mb-5">
                <p className="text-xs text-slate-400 mb-2 font-semibold tracking-wide">規則變體</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {allowedRules.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setRuleVariant(id)}
                      className={`px-3 py-1.5 min-h-[44px] rounded-full border text-xs font-semibold touch-manipulation transition-colors ${
                        ruleVariant === id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 shadow-sm'
                          : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {RULE_LABELS[id]}
                    </button>
                  ))}
                </div>
                <p className="text-slate-400 text-[11px] mt-1.5 min-h-[1.25rem]">{RULE_BLURBS[ruleVariant]}</p>
              </div>
            )}

            {/* Target score */}
            {gameMode !== 'daily' && (
              <div className="mb-5">
                <p className="text-xs text-slate-400 mb-2 font-semibold tracking-wide">比賽目標分</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {MATCH_TARGETS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setMatchTarget(t)}
                      className={`px-3 py-1.5 min-h-[44px] rounded-full border text-xs font-semibold touch-manipulation transition-colors ${
                        matchTarget === t
                          ? 'border-violet-400 bg-violet-500/20 text-violet-100 shadow-sm'
                          : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {t === 1 ? '單局' : `${t} 分`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Difficulty */}
            {(gameMode === 'bot' || gameMode === 'partners') && (
              <div className="mb-6">
                <p className="text-xs text-slate-400 mb-2 font-semibold tracking-wide">電腦難度</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {(['easy', 'normal', 'hard'] as Difficulty[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDifficulty(id)}
                      className={`px-3 py-1.5 min-h-[44px] rounded-full border text-xs font-semibold touch-manipulation transition-colors ${
                        difficulty === id
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100 shadow-sm'
                          : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {DIFFICULTY_LABELS[id]}
                    </button>
                  ))}
                </div>
                <p className="text-slate-400 text-[11px] mt-1.5">{DIFFICULTY_BLURBS[difficulty]}</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                startFreshMatch({ mode: gameMode, variant: ruleVariant, target: matchTarget, diff: difficulty });
                setScreen('play');
              }}
              className="w-full sm:w-auto min-h-[52px] px-10 py-3.5 rounded-xl font-extrabold bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-base shadow-xl tracking-wider transition-all touch-manipulation hover:-translate-y-0.5 active:translate-y-0"
            >
              開始比賽
            </button>
            <div className="mt-3">{practiceEntry}</div>
          </div>
        </div>
      ) : (
        <>
          <header className="w-full max-w-7xl flex flex-col sm:mt-12 md:flex-row md:justify-between md:items-center mb-2 sm:mb-3 gap-2 px-1">
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
          <h1 className="whitespace-nowrap text-xl font-bold tracking-tight">西洋骨牌</h1>
          <span className="text-[10px] sm:text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-600">
            {modeBadge}
          </span>
          <span className="text-[10px] sm:text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-600">
            {RULE_LABELS[ruleVariant]}
          </span>
          {(gameMode === 'bot' || gameMode === 'partners') && (
            <span className="text-[10px] sm:text-xs px-2 py-0.5 rounded-full bg-slate-800 text-amber-200 border border-amber-700/60">
              連勝 {stats.streak}
            </span>
          )}
          {isDaily && (
            <span className="text-[10px] sm:text-xs px-2 py-0.5 rounded-full bg-slate-800 text-emerald-200 border border-emerald-700/60">
              {todayKey} · 連續 {streak} 天
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-0.5 sm:gap-2 sm:justify-end">
          <button
            type="button"
            onClick={() => {
              const next: TileCraftTheme =
                craft === 'ivory' ? 'obsidian' : craft === 'obsidian' ? 'walnut' : 'ivory';
              handleCraftChange(next);
            }}
            className="min-h-[44px] px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 transition-colors touch-manipulation inline-flex items-center gap-1 text-xs font-semibold text-amber-200"
            title={`骨牌工藝：${craft === 'ivory' ? '典藏象牙' : craft === 'obsidian' ? '皇家黑曜' : '古董胡桃'}`}
            aria-label="切換骨牌工藝"
          >
            <Palette className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">
              {craft === 'ivory' ? '象牙' : craft === 'obsidian' ? '黑曜' : '胡桃'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleToggleAudio}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center text-slate-300"
            title={isAudioMuted ? '音效已靜音（點擊開啟）' : '音效開啟（點擊靜音）'}
            aria-label={isAudioMuted ? '開啟音效' : '靜音'}
          >
            {isAudioMuted ? (
              <VolumeX className="w-5 h-5 text-rose-400" />
            ) : (
              <Volume2 className="w-5 h-5 text-emerald-400" />
            )}
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none touch-manipulation inline-flex items-center justify-center"
            title="悔棋 (Z)"
            aria-label="悔棋"
          >
            <Undo2 className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handleHint}
            disabled={!humanCanAct || !canPlayAny}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors disabled:opacity-40 disabled:pointer-events-none touch-manipulation inline-flex items-center justify-center"
            title="提示 (H)"
            aria-label="提示"
          >
            <Lightbulb className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowShortcuts(true)}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center text-amber-300 hover:text-amber-200"
            title="快捷鍵指南 (?)"
            aria-label="快捷鍵指南"
          >
            <Keyboard className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center text-amber-300 hover:text-amber-200"
            title="由來與規則圖鑑"
            aria-label="由來與規則圖鑑"
          >
            <BookOpen className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => startFreshMatch()}
            className="min-h-[44px] min-w-[44px] p-2 rounded-lg hover:bg-white/10 transition-colors touch-manipulation inline-flex items-center justify-center"
            title="新比賽"
            aria-label="新比賽"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="w-full max-w-7xl flex flex-col items-center">
        {/* 3-column / 1-column responsive layout */}
        <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4 lg:gap-6">
          {/* Left Wing (desktop) */}
          <div className="hidden lg:block shrink-0 sticky top-4">
            <CockpitLeftWing
              viewerSeat={humanSeat}
              state={state}
              ruleVariant={ruleVariant}
              onSelectPlay={handleCockpitPlay}
              selectedTileId={selectedTileId}
              craft={craft}
              onChangeCraft={handleCraftChange}
              pipMode={pipMode}
              onChangePipMode={handlePipModeChange}
              isMuted={isAudioMuted}
              onToggleMute={handleToggleAudio}
            />
          </div>

          {/* Center Table */}
          <main className="w-full min-w-0 max-w-2xl flex flex-col items-center">
      <div className="w-full max-w-md mb-2 sm:mb-3 rounded-xl border border-white/10 bg-slate-900/70 px-3 sm:px-4 py-2.5 sm:py-3">
        <div className="flex justify-between text-[10px] sm:text-xs text-slate-400 mb-1">
          <span>
            {match.target === 1
              ? `單局 · 第 ${match.round} 回合`
              : `第 ${match.round} 局 · 先達 ${match.target} 分`}
          </span>
          <span>
            本局 {roundTeams[0]}–{roundTeams[1]}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <ScoreBar label={p1Label} score={match.scores[0]} target={match.target} accent="sky" />
          <ScoreBar label={p2Label} score={match.scores[1]} target={match.target} accent="amber" />
        </div>
        {(gameMode === 'bot' || gameMode === 'partners') && (
          <p className="mt-1.5 text-center text-[10px] text-slate-500">
            戰績 {stats.wins}勝 {stats.losses}敗
            {stats.bestStreak > 0 ? ` · 最佳連勝 ${stats.bestStreak}` : ''}
          </p>
        )}
        {isDaily && (
          <p className="mt-1.5 text-center text-[10px] text-emerald-400/90">
            今日最佳 {dailyRec?.bestScore ?? '—'}
            {dailyRec?.won ? ' · 已獲勝' : dailyRec?.completed ? ' · 已完賽' : ' · 尚未完賽'}
          </p>
        )}
      </div>

      {isDaily && (
        <p className="text-violet-200/90 text-xs mb-2 text-center px-2">
          今日固定發牌（台北日曆）· 困難 AI · 目標 {DAILY_MATCH_TARGET} 分
        </p>
      )}

      <p role="status" className="text-emerald-100 font-bold text-sm mb-1 sm:mb-2">{statusMessage}</p>

      {ruleVariant === 'fives' && (
        <div className="w-full max-w-xl mx-auto mb-2 px-3 py-2 rounded-xl bg-slate-900/85 border border-emerald-500/30 backdrop-blur-sm text-center shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 text-[11px] text-slate-300">
            <span className="font-bold text-emerald-400 flex items-center gap-1">
              <span>五倍數端點點數和</span>
              {state.board.spinnerActive && (
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  轉軸十字啟用
                </span>
              )}
            </span>
            <span className="tabular-nums font-semibold">
              {openSum > 0 && openSum % 5 === 0 ? (
                <span className="text-emerald-300 font-extrabold animate-pulse">
                  ✨ 5 × {openSum / 5} = {openSum}分（可得分！）
                </span>
              ) : (
                <span className="text-slate-400">
                  當前總和 {openSum}（差 {openSum % 5 === 0 ? 0 : 5 - (openSum % 5)} 分達 {openSum + (openSum % 5 === 0 ? 0 : 5 - (openSum % 5))}）
                </span>
              )}
            </span>
          </div>
          {/* Endpoint breakdown bubbles */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 text-xs">
            {openCounts.map((c, i) => (
              <span key={`${c.end}-${i}`} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-slate-500 font-bold">+</span>}
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-emerald-400/40 text-emerald-200">
                  <span className="text-[10px] text-slate-400">
                    {c.end === 'left' ? '左端' : c.end === 'right' ? '右端' : c.end === 'up' ? '上端' : '下端'}
                  </span>
                  <span className="font-extrabold text-amber-300 tabular-nums">{c.value}</span>
                </span>
              </span>
            ))}
            <span className="text-slate-400 font-bold">=</span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-black tabular-nums border text-xs shadow-sm ${
                openSum > 0 && openSum % 5 === 0
                  ? 'bg-emerald-500/30 text-emerald-100 border-emerald-400 ring-1 ring-emerald-400'
                  : 'bg-slate-800 text-slate-300 border-slate-600'
              }`}
            >
              {openSum}
            </span>
          </div>
        </div>
      )}

      {/* Partners table chrome — compact for phones */}
      {isPartners && (
        <div className="w-full max-w-md mb-2 grid grid-cols-3 gap-1 text-[10px] sm:text-xs text-center">
          <div />
          <SeatChip
            label={seatLabel(2, gameMode)}
            count={state.hands[2]?.length ?? 0}
            active={state.currentPlayer === 2}
            ally
          />
          <div />
          <SeatChip
            label={seatLabel(3, gameMode)}
            count={state.hands[3]?.length ?? 0}
            active={state.currentPlayer === 3}
          />
          <div className="flex items-center justify-center text-slate-500">桌面</div>
          <SeatChip
            label={seatLabel(1, gameMode)}
            count={state.hands[1]?.length ?? 0}
            active={state.currentPlayer === 1}
          />
        </div>
      )}

      <div
        ref={boardShellRef}
        data-dominoes-board="1"
        className="w-full max-w-2xl overflow-x-auto py-2 sm:py-3 relative domino-felt-table rounded-2xl border border-slate-700/60 p-2 sm:p-4 my-2"
      >
        {showSpinnerCross ? (
          <div className="grid w-max min-w-full place-content-center items-center gap-0.5 min-h-[7rem] sm:min-h-[8rem]">
            <div className="flex items-center gap-0.5 col-start-2 row-start-1 flex-col justify-self-center">
              {[...state.board.arms.up].reverse().map((p) => (
                <PlacedDominoTile
                  key={p.tile.id}
                  placed={{
                    tile: p.tile,
                    displayLeft: p.outward,
                    displayRight: p.inward,
                  }}
                  armAxis="vertical"
                  craft={craft}
                  pipMode={pipMode}
                  justPlaced={p.tile.id === lastPlacedId}
                />
              ))}
            </div>
            <div className="flex items-center gap-0.5 col-start-1 row-start-2 justify-self-end">
              {[...state.board.arms.left].reverse().map((p) => (
                <PlacedDominoTile
                  key={p.tile.id}
                  placed={{
                    tile: p.tile,
                    displayLeft: p.outward,
                    displayRight: p.inward,
                  }}
                  armAxis="horizontal"
                  craft={craft}
                  pipMode={pipMode}
                  justPlaced={p.tile.id === lastPlacedId}
                />
              ))}
            </div>
            <div className="flex items-center gap-0.5 col-start-2 row-start-2 justify-self-center">
              {state.board.hub && (
                <PlacedDominoTile
                  placed={state.board.hub}
                  spinner
                  craft={craft}
                  pipMode={pipMode}
                  justPlaced={state.board.hub.tile.id === lastPlacedId}
                />
              )}
            </div>
            <div className="flex items-center gap-0.5 col-start-3 row-start-2 justify-self-start">
              {state.board.arms.right.map((p: PlacedTile) => (
                <PlacedDominoTile
                  key={p.tile.id}
                  placed={{
                    tile: p.tile,
                    displayLeft: p.inward,
                    displayRight: p.outward,
                  }}
                  armAxis="horizontal"
                  craft={craft}
                  pipMode={pipMode}
                  justPlaced={p.tile.id === lastPlacedId}
                />
              ))}
            </div>
            <div className="flex items-center gap-0.5 col-start-2 row-start-3 flex-col justify-self-center">
              {state.board.arms.down.map((p: PlacedTile) => (
                <PlacedDominoTile
                  key={p.tile.id}
                  placed={{
                    tile: p.tile,
                    displayLeft: p.inward,
                    displayRight: p.outward,
                  }}
                  armAxis="vertical"
                  craft={craft}
                  pipMode={pipMode}
                  justPlaced={p.tile.id === lastPlacedId}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="flex w-max min-w-full items-center justify-center gap-0 min-h-[4.5rem] sm:min-h-[5rem]">

            <div className="flex items-center gap-0.5 flex-nowrap relative">
              {chain.map((placed) => (
                <PlacedDominoTile
                  key={placed.tile.id}
                  placed={placed}
                  armAxis="horizontal"
                  craft={craft}
                  pipMode={pipMode}
                  justPlaced={placed.tile.id === lastPlacedId}
                  spinner={
                    state.board.spinnerActive &&
                    state.board.hub?.tile.id === placed.tile.id
                  }
                />
              ))}
              {scoreFlash && (
                <span
                  className="domino-score-callout absolute left-1/2 top-0 z-10 pointer-events-none font-black text-2xl text-emerald-300"
                  aria-hidden
                >
                  {scoreFlash.text}
                </span>
              )}
            </div>

          </div>
        )}
      </div>

      {ends && (
        <div role="group" aria-label="選擇出牌端點" className="w-full max-w-2xl flex gap-1.5 mb-2">
          {endButton('left', '左')}
          {endButton('right', '右')}
          {endButton('up', '上')}
          {endButton('down', '下')}
        </div>
      )}
      <p className="text-slate-400 text-xs mb-2">
        牌堆：{state.boneyard.length} 張
        {!isPartners && (gameMode === 'bot' || gameMode === 'daily') && (
          <span className="ml-3">電腦手牌：{state.hands[1]?.length ?? 0}</span>
        )}
      </p>

      <section aria-label="手牌" className="w-full max-w-2xl rounded-xl bg-slate-900/85 p-3 border border-slate-700/90">
        <p className="text-slate-200 font-semibold text-sm mb-4">
          {gameMode === 'two'
            ? `${seatLabel(state.currentPlayer as SeatId, gameMode)} 手牌`
            : '你的手牌'}
          {humanCanAct && (
            <span className="ml-2 text-amber-400">
              {canPlayAny
                ? selectedTileId === null ? '選擇手牌' : '選擇亮起的端點出牌'
                : ruleVariant === 'block' || state.boneyard.length <= 2
                  ? '無法出牌，請跳過'
                  : '無法出牌，請抽牌'}
            </span>
          )}
          {isBotTurn && (
            <span className="ml-2 text-slate-500">
              {seatLabel(state.currentPlayer, gameMode)} 出牌中…
            </span>
          )}
        </p>
        {state.phase === 'playing' && (
          <div className="dm-hand flex gap-1.5 sm:gap-2 flex-wrap justify-center items-end pb-1">
            {visibleHand.map((t) => {
              const selectable = humanCanAct && legalHandIds.has(t.id);
              return (
                <DominoTile
                  key={t.id}
                  tile={t}
                  vertical={true}
                  craft={craft}
                  pipMode={pipMode}
                  highlight={selectable && selectedTileId === t.id}
                  hint={
                    humanCanAct &&
                    hintMove?.tileId === t.id &&
                    selectedTileId !== t.id
                  }
                  playable={
                    selectable &&
                    selectedTileId !== t.id &&
                    hintMove?.tileId !== t.id
                  }
                  size="normal"
                  disabled={!selectable}
                  onClick={() => {
                    playTileTap();
                    setSelectedTileId(selectedTileId === t.id ? null : t.id);
                    if (hintMove && hintMove.tileId !== t.id) setHintMove(null);
                  }}
                />
              );
            })}
          </div>
        )}
      </section>

      {state.phase === 'playing' &&
        !canPlayAny &&
        humanCanAct &&
        ruleVariant !== 'block' &&
        state.boneyard.length > 2 && (
          <button
            type="button"
            onClick={handleDraw}
            className="mt-3 px-6 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 font-medium transition-colors touch-manipulation min-h-[44px]"
          >
            抽牌
          </button>
        )}

      {state.phase === 'playing' &&
        !canPlayAny &&
        humanCanAct &&
        (ruleVariant === 'block' || state.boneyard.length <= 2) && (
          <button
            type="button"
            onClick={handlePass}
            className="mt-3 px-6 py-2 rounded-lg bg-slate-600 hover:bg-slate-500 font-medium transition-colors touch-manipulation min-h-[44px]"
          >
            跳過
          </button>
        )}

            {/* Keyboard shortcut hint bar */}
            <div className="hidden sm:flex items-center justify-center gap-3 text-[11px] text-slate-400 mt-3 py-1.5 px-4 rounded-full bg-slate-900/60 border border-slate-800 backdrop-blur-sm">
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-mono text-[10px] font-bold border border-slate-700">A</kbd>
                /
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-mono text-[10px] font-bold border border-slate-700">D</kbd> 選牌
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 font-mono text-[10px] font-bold border border-slate-700">1</kbd>
                /
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 font-mono text-[10px] font-bold border border-slate-700">2</kbd> 接端
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono text-[10px] font-bold border border-slate-700">Enter</kbd> 出牌
              </span>
              <span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px] font-bold border border-slate-700">?</kbd> 快捷鍵
              </span>
            </div>
            <section aria-label="牌桌工具與練習" className="w-full mt-4 border-t border-slate-700/80 pt-3 flex flex-col items-center gap-1">
              {practiceEntry}
        {/* Mobile Cockpit Drawer Capsule */}
        <MobileCockpitDrawer
          onOpenChange={setDrawerOpen}
          state={state}
          match={match}
          gameMode={gameMode}
          difficulty={effectiveDifficulty}
          ruleVariant={ruleVariant}
          streak={stats.streak}
          onSelectPlay={handleCockpitPlay}
          selectedTileId={selectedTileId}
          craft={craft}
          onChangeCraft={handleCraftChange}
          pipMode={pipMode}
          onChangePipMode={handlePipModeChange}
          isMuted={isAudioMuted}
          onToggleMute={handleToggleAudio}
        />

            </section>
            <section aria-label="比賽設定" className="w-full mt-3 rounded-2xl border border-slate-700/70 bg-slate-900/80 p-3 flex flex-col items-center">
              <h2 className="text-sm font-bold text-slate-200 mb-2 self-start">比賽設定</h2>
      <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 mb-2 text-sm">
        <ModeButton
          active={gameMode === 'two'}
          onClick={() => startFreshMatch({ mode: 'two' })}
          icon={<Users className="w-4 h-4" />}
          label="雙人"
        />
        <ModeButton
          active={gameMode === 'bot'}
          onClick={() => startFreshMatch({ mode: 'bot' })}
          icon={<Bot className="w-4 h-4" />}
          label="對戰電腦"
        />
        <ModeButton
          active={gameMode === 'partners'}
          onClick={() => startFreshMatch({ mode: 'partners', variant: 'fives' })}
          icon={<UserRound className="w-4 h-4" />}
          label="四人搭檔"
          accent="emerald"
        />
        <ModeButton
          active={gameMode === 'daily'}
          onClick={() => startFreshMatch({ mode: 'daily' })}
          icon={<CalendarDays className="w-4 h-4" />}
          label="每日"
          accent="violet"
        />
        <button
          type="button"
          onClick={() => setShowRules(true)}
          className="min-h-[44px] px-3.5 py-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 text-xs font-bold touch-manipulation transition-colors inline-flex items-center gap-1.5 shadow-sm"
          title="由來與規則圖鑑"
        >
          <BookOpen className="w-4 h-4 text-amber-400" />
          <span>由來與規則圖鑑</span>
        </button>
      </div>

      {!isDaily && (
        <div
          className="flex flex-wrap items-center justify-center gap-2 mb-2 text-xs"
          role="group"
          aria-label="規則變體"
        >
          <span className="text-slate-400">規則</span>
          {allowedRules.map((id) => {
            const selected = ruleVariant === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => startFreshMatch({ variant: id })}
                aria-pressed={selected}
                title={RULE_BLURBS[id]}
                className={`px-3 py-1.5 min-h-[44px] rounded-full border touch-manipulation transition-colors ${
                  selected
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {RULE_LABELS[id]}
              </button>
            );
          })}
        </div>
      )}

      {!isDaily && (
        <details
          className="dm-more-modes w-full max-w-md mb-2 rounded-xl border border-slate-700/80 bg-slate-900/40 px-3 py-2 text-xs"
          open={matchTarget !== 1}
        >
          <summary className="min-h-[44px] cursor-pointer list-none touch-manipulation flex items-center justify-between gap-2 text-slate-300 font-semibold">
            <span>更多賽制</span>
            <span className="font-normal text-slate-500">
              {matchTarget === 1 ? '目前：單局' : `目前：先達 ${matchTarget} 分`}
            </span>
          </summary>
          <div
            className="mt-2 flex flex-wrap items-center justify-center gap-2"
            role="group"
            aria-label="比賽目標分"
          >
            <span className="text-slate-400">目標</span>
            {MATCH_TARGETS.map((t) => {
              const selected = matchTarget === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => startFreshMatch({ target: t })}
                  aria-pressed={selected}
                  className={`px-3 py-1.5 min-h-[44px] rounded-full border touch-manipulation transition-colors ${
                    selected
                      ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                      : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {t === 1 ? '單局' : `${t} 分`}
                </button>
              );
            })}
          </div>
        </details>
      )}

      {(gameMode === 'bot' || gameMode === 'partners') && (
        <div className="flex flex-col items-center gap-1 mb-2 sm:mb-3 text-xs">
          <div
            className="flex flex-wrap items-center justify-center gap-2"
            role="group"
            aria-label="電腦難度"
          >
            <span className="text-slate-400">電腦難度</span>
            {(['easy', 'normal', 'hard'] as Difficulty[]).map((id) => {
              const selected = difficulty === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => startFreshMatch({ diff: id })}
                  aria-pressed={selected}
                  title={DIFFICULTY_BLURBS[id]}
                  className={`px-3 py-1.5 min-h-[44px] rounded-full border touch-manipulation transition-colors ${
                    selected
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {DIFFICULTY_LABELS[id]}
                </button>
              );
            })}
          </div>
          <p className="text-slate-500">{DIFFICULTY_BLURBS[difficulty]}</p>
        </div>
      )}

            </section>
          </main>

          {/* Right Wing (desktop) */}
          <div className="hidden lg:block shrink-0 sticky top-4">
            <CockpitRightWing
              state={state}
              match={match}
              gameMode={gameMode}
              difficulty={effectiveDifficulty}
              streak={stats.streak}
            />
          </div>
        </div>
      </div>
      </>
      )}

      {roundBanner && state.phase === 'roundOver' && !match.matchOver && (
        <ResultOverlay
          title={
            roundWinner === null ? '本局平手'
              : gameMode === 'two' ? `玩家 ${roundWinner + 1} 拿下本局`
              : roundWinner === 0 ? '本局獲勝' : '本局落敗'
          }
          subtitle={`${p1Label} ${match.scores[0]} — ${match.scores[1]} ${p2Label}${match.target === 1 ? ' · 單局' : ` · 目標 ${match.target}`}`}
          badge={roundSummary}
          variant={
            gameMode === 'two' || roundWinner === null
              ? 'neutral'
              : roundWinner === 0
                ? 'win'
                : 'lose'
          }
          stats={[
            { label: `${p1Label} 本局`, value: roundTeams[0] },
            { label: `${p2Label} 本局`, value: roundTeams[1] },
            { label: '規則', value: RULE_LABELS[ruleVariant] },
          ]}
          primaryLabel="下一局 (Space / Enter / R)"
          onPrimary={handleNextRound}
          secondaryLabel="回到主選單"
          onSecondary={returnToMenu}
        />
      )}

      {match.matchOver && (
        <ResultOverlay
          title={
            match.matchWinner === null
              ? '本局平手'
              : gameMode === 'two'
                ? `玩家 ${match.matchWinner + 1} 贏得比賽`
              : match.matchWinner === 0
                ? isDaily
                  ? '今日挑戰勝利！'
                  : '比賽勝利！'
                : isDaily
                  ? '今日挑戰敗北'
                  : '比賽敗北'
          }
          subtitle={
            match.target === 1
              ? `終場 ${match.scores[0]} — ${match.scores[1]}（單局）`
              : `終場 ${match.scores[0]} — ${match.scores[1]}（先達 ${match.target}）`
          }
          badge={isDaily ? '每日挑戰' : match.target === 1 ? roundSummary : '比賽結束'}
          variant={
            gameMode === 'two' || match.matchWinner === null
              ? 'neutral'
              : match.matchWinner === 0
                ? 'win'
                : 'lose'
          }
          stats={[
            { label: `${p1Label} 總分`, value: match.scores[0] },
            { label: `${p2Label} 總分`, value: match.scores[1] },
            { label: '局數', value: match.round },
            { label: '規則', value: RULE_LABELS[ruleVariant] },
            ...(isDaily
              ? [
                  { label: '連續天數', value: String(streak) },
                  {
                    label: '今日最佳',
                    value: String(
                      Math.max(dailyRec?.bestScore ?? 0, match.scores[0]),
                    ),
                  },
                ]
              : gameMode !== 'two'
                ? [
                    { label: '連勝', value: String(stats.streak) },
                    { label: '生涯勝場', value: String(stats.wins) },
                  ]
                : []),
          ]}
          primaryLabel={isDaily ? '再挑戰今日 (Space / Enter / R)' : '再打一場 (Space / Enter / R)'}
          onPrimary={() => startFreshMatch()}
          secondaryLabel={isDaily ? (shareCopied ? '已複製' : '複製分享結果') : '回到主選單'}
          onSecondary={isDaily ? handleCopyShare : returnToMenu}
        />
      )}

      {showRules && (
        <OriginLoreModal
          dossier={DOMINOES_LORE}
          onClose={() => setShowRules(false)}
          extraTab={{
            id: 'settings',
            label: '局況與手感設定',
            content: (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5">
                  <h3 className="text-base font-bold text-amber-300 mb-2">當前賽制與規則</h3>
                  <p className="text-sm text-slate-300">
                    模式：{RULE_LABELS[ruleVariant]} · 目標總分：{match.target} 分
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {RULE_BLURBS[ruleVariant]}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5">
                  <h3 className="text-base font-bold text-amber-300 mb-2">手感反饋與特效偏好</h3>
                  <JuiceSettingsPanel />
                </div>
              </div>
            ),
          }}
        />
      )}

      {showShortcuts && (
        <KeyboardShortcutsModal onClose={() => setShowShortcuts(false)} />
      )}
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  icon,
  label,
  accent = 'amber',
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactElement;
  label: string;
  accent?: 'amber' | 'emerald' | 'violet' | 'sky';
}) {
  const on =
    accent === 'emerald'
      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
      : accent === 'violet'
        ? 'border-violet-400 bg-violet-500/20 text-violet-100'
        : accent === 'sky'
          ? 'border-sky-400 bg-sky-500/20 text-sky-100'
          : 'border-amber-400 bg-amber-500/20 text-amber-100';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[44px] rounded-full border touch-manipulation text-xs sm:text-sm ${
        active ? on : 'border-slate-600 bg-slate-800 text-slate-300'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function SeatChip({
  label,
  count,
  active,
  ally = false,
}: {
  label: string;
  count: number;
  active: boolean;
  ally?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border px-1.5 py-1 ${
        active
          ? 'border-amber-400 bg-amber-500/15 text-amber-100'
          : ally
            ? 'border-sky-700/60 bg-sky-950/40 text-sky-200'
            : 'border-slate-700 bg-slate-900/50 text-slate-300'
      }`}
    >
      <div className="font-medium truncate">{label}</div>
      <div className="tabular-nums text-slate-400">{count} 張</div>
    </div>
  );
}

function ScoreBar({
  label,
  score,
  target,
  accent,
}: {
  label: string;
  score: number;
  target: number;
  accent: 'sky' | 'amber';
}) {
  const pct = Math.min(100, (score / target) * 100);
  const bar = accent === 'sky' ? 'bg-sky-400' : 'bg-amber-400';
  return (
    <div>
      <div className="flex justify-between text-[11px] text-slate-300 mb-1">
        <span>{label}</span>
        <span className="tabular-nums">
          {target === 1 ? score : `${score} / ${target}`}
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden border border-white/10">
        <div
          className={`h-full rounded-full transition-all duration-500 ${bar}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function canPlayHand(
  hand: DominoesState['hands'][0],
  board: DominoesState['board'],
): boolean {
  return getPlayableTiles(hand, board).length > 0;
}
