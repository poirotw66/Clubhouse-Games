import { handProgress, replayHand, tableKey, type HandProgress } from './game/progress';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { BIG_TWO_LORE } from '@clubhouse/shared/lore/cardsBoard';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import { ScoreFlash } from '@clubhouse/shared/ScoreFlash';
import {
  playCard,
  playCapture,
  playGoal,
  playLose,
  playMove,
  playScore,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { CardView } from './components/CardView';
import { Finch } from './components/CupArt';
import { GoldfinchCup } from './components/GoldfinchCup';
import { EndgamePractice } from './components/EndgamePractice';
import {
  FirstRunGuide,
  hasSeenFirstRunGuide,
} from './components/FirstRunGuide';
import { HandReviewPanel } from './components/HandReviewPanel';
import { MatchScoreboard } from './components/MatchScoreboard';
import { OpponentDossierPanel } from './components/OpponentDossierPanel';
import { TacticalMobileBar } from './components/TacticalMobileBar';
import { TacticalRadarPanel } from './components/TacticalRadarPanel';
import { LOWEST_CARD_ID, rankStrength, suitStrength } from './game/cards';
import {
  DIFFICULTIES,
  chooseMove,
  personalityForSeat,
} from './game/cpu';
import {
  buildDailyShareText,
  computeDailyStreak,
  copyText,
  dailyMatchConfig,
  taipeiDateKey,
  todayDailyRecord,
} from './game/daily';
import {
  canPass,
  isOpeningPlay,
  outcome,
  pass,
  play,
  playsFor,
} from './game/engine';
import { advise } from './game/hints';
import {
  FORMAT_LABELS,
  MATCH_LENGTHS,
  MATCH_MODE_LABELS,
  TARGET_SCORES,
  advanceToNextHand,
  applyHandResult,
  createMatch,
  dealHand,
  defaultMatchConfig,
  handDeltas,
  isSeriesMode,
  matchProgressLabel,
} from './game/match';
import {
  MEMORY_STYLE_LABEL,
  NAMED_OPPONENTS,
  avatarForSeat,
  isOpponentUnlocked,
  ladderDifficulty,
  opponentById,
  opponentByIndex,
} from './game/opponents';
import { TYPE_LABEL, detectPlay } from './game/plays';
import {
  computeTacticalRadar,
  isDingDaSituation,
  isDingDaViolation,
} from './game/tactics';
import { normalizeSeedCode, randomSeedCode } from './game/rng';
import { buildHandReview, isFlashyPlay, powerPlayAlert } from './game/review';
import type { HandReview } from './game/review';
import {
  EMPTY_DAILY,
  EMPTY_LADDER,
  EMPTY_STATS,
  applyLadderResult,
  clearSavedMatch,
  loadDailyProgress,
  loadLadder,
  loadMatch,
  loadStats,
  recordDailyResult,
  recordHandResult,
  recordMatchResult,
  rememberSetup,
  saveDailyProgress,
  saveLadder,
  saveMatch,
  saveStats,
} from './game/storage';
import type { FormatRecords, LadderProgress } from './game/storage';
import { HAND_SIZE, HUMAN, SEATS } from './game/types';
import type {
  Card,
  DifficultyId,
  FormatKey,
  GameState,
  HouseRules,
  MatchConfig,
  MatchLength,
  MatchMode,
  MatchState,
  NamedOpponentId,
  Play,
  Seat,
  StraightRule,
  TargetScore,
} from './game/types';
import { feltBackgroundStyle, publicAssetUrl, titleBackgroundStyle } from './artBackground';

type Screen = 'setup' | 'game';
type SetupTab = 'play' | 'ladder';
type SortMode = 'rank' | 'suit';
type PowerSlamKind = 'straightFlush' | 'quads' | 'fullHouse' | 'spade2';

interface PowerSlamEvent {
  kind: PowerSlamKind;
  emblem: string;
  title: string;
  subtitle: string;
  actor: string;
  key: number;
}

const CPU_DELAY = 700;
const SEAT_NAMES = ['你', '下家', '對家', '上家'];

export default function App(): React.ReactElement {
  const [screen, setScreen] = useState<Screen>('setup');
  const [showCup, setShowCup] = useState(false);
  const [showPractice, setShowPractice] = useState(false);
  const [setupTab, setSetupTab] = useState<SetupTab>('play');
  const [stats, setStats] = useState(EMPTY_STATS);
  const [config, setConfig] = useState<MatchConfig>(() => defaultMatchConfig());
  const [seedInput, setSeedInput] = useState('');
  const [match, setMatch] = useState<MatchState | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [history, setHistory] = useState<GameState[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [hintReason, setHintReason] = useState<string | null>(null);
  const [hintPass, setHintPass] = useState(false);
  const [hintCards, setHintCards] = useState<string[]>([]);
  const [review, setReview] = useState<HandReview | null>(null);
  const [callout, setCallout] = useState<{ text: string; key: number } | null>(null);
  const [powerSlam, setPowerSlam] = useState<PowerSlamEvent | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('rank');
  const [showFirstRun, setShowFirstRun] = useState(() => !hasSeenFirstRunGuide());
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showLore, setShowLore] = useState(false);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [ladder, setLadder] = useState<LadderProgress>(EMPTY_LADDER);
  const [dailyProgress, setDailyProgress] = useState(EMPTY_DAILY);
  const [shareCopied, setShareCopied] = useState(false);
  const [hidden, setHidden] = useState(() => document.hidden);
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const paused = drawerOpen || showPractice || showRulesModal || showLore || hidden || screen !== 'game';
  const dailyDate = taipeiDateKey();
  const dailySeed = match?.config.mode === 'daily' ? match.config.seedCode.match(/^b2daily(\d{4})(\d{2})(\d{2})$/) : null;
  const playedDate = dailySeed ? dailySeed.slice(1).join('-') : dailyDate;
  const handRecorded = useRef(false);
  const matchRecorded = useRef(false);
  const resultSoundPlayed = useRef(false);
  const prevTableRef = useRef<string | null>(null);
  const prevLogLenRef = useRef(0);
  const feltRef = useRef<HTMLElement | null>(null);
  const returnFromPractice = useRef(false);

  useEffect(() => {
    const saved = loadStats();
    setStats(saved);
    setConfig({
      ...defaultMatchConfig(saved.lastDifficulty, {
        straights: saved.lastStraights,
        sizeLadder: saved.lastSizeLadder,
        deuceDouble: saved.lastDeuceDouble,
      }),
      mode: saved.lastMatchMode === 'daily' ? 'hands' : saved.lastMatchMode,
      hands: saved.lastMatchHands,
      target: saved.lastMatchTarget,
    });
    const pending = loadMatch();
    setResumeAvailable(Boolean(pending && pending.phase !== 'matchOver'));
    setLadder(loadLadder());
    setDailyProgress(loadDailyProgress());

    // Playtest-only: `?demo=mvp` mounts a finished series; `?demo=single`
    // mounts a compact single-hand settlement for screenshots.
    if (typeof window !== 'undefined') {
      const demo = new URLSearchParams(window.location.search).get('demo');
      if (demo === 'mvp') {
        const demoMatch = buildMvpDemoMatch();
        setMatch(demoMatch);
        setConfig(demoMatch.config);
        setReview(buildMvpDemoReview());
        setScreen('game');
        setState(null);
      } else if (demo === 'single') {
        const demoMatch = buildSingleDemoMatch();
        setMatch(demoMatch);
        setConfig(demoMatch.config);
        setReview(buildSingleDemoReview());
        setScreen('game');
        setState(null);
      }
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen, setupTab]);

  useEffect(() => {
    if (showPractice || !returnFromPractice.current) return;
    returnFromPractice.current = false;
    document.getElementById(screen === 'game' ? 'bt-table-practice' : 'bt-lobby-practice')?.focus();
  }, [showPractice, screen]);

  const beginHand = useCallback((nextMatch: MatchState, progress?: HandProgress) => {
    const restored = progress ? replayHand(nextMatch, progress) : null;
    const dealt = restored?.state ?? dealHand(nextMatch);
    setMatch(nextMatch);
    setState(dealt);
    setHistory(restored?.history ?? []);
    setSelected(restored?.selected ?? []);
    setCursorIndex(Math.max(0, dealt.hands[HUMAN].findIndex(card => restored?.selected.includes(card.id))));
    setCallout(progress && !restored ? { text: '存檔無法還原，已重發本局', key: Date.now() } : null);
    setPowerSlam(null);
    setHintReason(null);
    setHintPass(false);
    setHintCards([]);
    setReview(null);
    handRecorded.current = false;
    resultSoundPlayed.current = false;
    prevTableRef.current = tableKey(dealt);
    prevLogLenRef.current = dealt.log.length;
  }, []);

  useEffect(() => {
    if (!state || state.phase !== 'playing' || match?.phase !== 'playing' || screen !== 'game') return;
    setSaveFailed(!saveMatch(match, handProgress(state, selected)));
  }, [match, state, selected, screen]);

  const startMatch = useCallback(
    (nextConfig: MatchConfig) => {
      const seeded: MatchConfig = {
        ...nextConfig,
        seedCode: normalizeSeedCode(nextConfig.seedCode || seedInput || randomSeedCode()),
        rules: { ...nextConfig.rules },
        ladderOpponentId: nextConfig.ladderOpponentId ?? null,
      };
      const created = createMatch(seeded);
      matchRecorded.current = false;
      setShareCopied(false);
      setStats((prev) => {
        const next = rememberSetup(prev, seeded);
        saveStats(next);
        return next;
      });
      setConfig(seeded);
      setScreen('game');
      setResumeAvailable(false);
      beginHand(created);
    },
    [beginHand, seedInput],
  );

  const startDaily = useCallback(() => {
    startMatch(dailyMatchConfig(dailyDate));
  }, [startMatch, dailyDate]);

  const startLadder = useCallback(
    (index: number) => {
      const opponent = opponentByIndex(index);
      if (!opponent || !isOpponentUnlocked(index, ladder.clearedCount)) return;
      startMatch({
        mode: 'single',
        hands: 4,
        target: 100,
        difficulty: ladderDifficulty(opponent),
        rules: { ...defaultMatchConfig().rules },
        seedCode: randomSeedCode(),
        ladderOpponentId: opponent.id,
      });
    },
    [startMatch, ladder.clearedCount],
  );

  const resumeMatch = useCallback(() => {
    const saved = loadMatch();
    if (!saved) {
      setResumeAvailable(false);
      return;
    }
    const { progress, ...pending } = saved;
    matchRecorded.current = false;
    setConfig(pending.config);
    setScreen('game');
    if (pending.phase === 'handOver') {
      setMatch(pending);
      setState(null);
      setReview(null);
      const advanced = advanceToNextHand(pending);
      beginHand(advanced);
      return;
    }
    beginHand(pending, progress);
  }, [beginHand]);

  // CPU seats act on a delay so the table is readable.
  useEffect(() => {
    if (paused || !state || state.phase !== 'playing' || state.turn === HUMAN) return;
    const timer = setTimeout(() => {
      setState((current) => {
        if (!current || current.phase !== 'playing' || current.turn === HUMAN) return current;
        const move = chooseMove(current);
        return move === null ? pass(current) : play(current, move.cards);
      });
    }, CPU_DELAY);
    return () => clearTimeout(timer);
  }, [state, paused]);

  // Auto-clear dramatic power-hand slam banner after its lifecycle completes.
  useEffect(() => {
    if (!powerSlam) return;
    const timer = setTimeout(() => setPowerSlam(null), 1850);
    return () => clearTimeout(timer);
  }, [powerSlam]);

  // Presentation juice + callouts + Power-Hand VFX whenever the table play changes (rules untouched).
  useEffect(() => {
    if (!state?.table) {
      prevTableRef.current = null;
      return;
    }
    const key = tableKey(state);
    if (key === prevTableRef.current) return;
    prevTableRef.current = key;
    playCard();

    const size = state.table.cards.length;
    const strength = Math.min(1.2, 0.35 + size * 0.15);
    const bombish =
      state.table.type === 'fullHouse' ||
      state.table.type === 'quads' ||
      state.table.type === 'straightFlush';
    const hasSpadeTwo = state.table.cards.some(
      (c) => c.rank === 2 && c.suit === 'spades',
    );
    const felt = feltRef.current;

    if (bombish) {
      haptic(state.table.type === 'fullHouse' ? 'combo' : 'impact', strength);
      particles('burst', { el: felt, strength });
      shake(felt, 0.45 * strength);
    } else {
      haptic(size >= 2 ? 'place' : 'tap', strength);
      particles('dust', { el: felt, strength: Math.min(1, strength) });
    }

    const ownerSeat = state.tableOwner ?? 0;
    const ladderName =
      match?.config.ladderOpponentId && ownerSeat === 1
        ? opponentById(match.config.ladderOpponentId)?.name
        : null;
    const actor = ladderName ?? SEAT_NAMES[ownerSeat] ?? '你';
    const now = Date.now();

    if (state.table.type === 'straightFlush') {
      setPowerSlam({
        kind: 'straightFlush',
        emblem: '👑',
        title: '同花順',
        subtitle: 'STRAIGHT FLUSH · 天霸至尊',
        actor,
        key: now,
      });
    } else if (state.table.type === 'quads') {
      setPowerSlam({
        kind: 'quads',
        emblem: '💥',
        title: '鐵支轟炸',
        subtitle: 'FOUR OF A KIND · 重砲清場',
        actor,
        key: now,
      });
    } else if (hasSpadeTwo) {
      setPowerSlam({
        kind: 'spade2',
        emblem: '♠2',
        title: '黑桃二壓制',
        subtitle: 'SPADE TWO · 至尊封頂',
        actor,
        key: now,
      });
    } else if (state.table.type === 'fullHouse') {
      setPowerSlam({
        kind: 'fullHouse',
        emblem: '✦',
        title: '葫蘆重壓',
        subtitle: 'FULL HOUSE · 五張制霸',
        actor,
        key: now,
      });
    }

    const alert = powerPlayAlert(state.table);
    if (alert) {
      setCallout({ text: alert.callout, key: now });
      if (alert.tone === 'bomb' || alert.tone === 'spade2') {
        playGoal();
        if (alert.tone === 'spade2') {
          particles('burst', { el: felt, strength: 1.1 });
          shake(felt, 0.4);
        }
      } else if (alert.tone === 'monster') {
        playCapture();
      } else {
        playScore();
      }
    } else if (isFlashyPlay(state.table)) {
      const label = TYPE_LABEL[state.table.type];
      setCallout({ text: label, key: now });
      playScore();
    }
  }, [state, match]);

  // Pass: light tap only (human + CPU), scaled by nothing — presentation only.
  useEffect(() => {
    if (!state) {
      prevLogLenRef.current = 0;
      return;
    }
    if (state.log.length < prevLogLenRef.current) {
      prevLogLenRef.current = state.log.length;
      return;
    }
    const added = state.log.slice(prevLogLenRef.current);
    prevLogLenRef.current = state.log.length;
    for (const entry of added) {
      if (entry.play === null) haptic('tap');
    }
  }, [state]);

  const result = useMemo(() => (state ? outcome(state) : null), [state]);

  // Hand finished → update match balances, stats, show review.
  useEffect(() => {
    if (!result || !state || !match || handRecorded.current) return;
    if (match.phase !== 'playing') return;
    handRecorded.current = true;

    const won = result.winner === HUMAN;
    if (!resultSoundPlayed.current) {
      resultSoundPlayed.current = true;
      if (won) {
        playWin();
        haptic('win');
        particles('confetti', { el: feltRef.current, strength: 1.1 });
      } else playLose();
    }

    const delta = handDeltas(result)[HUMAN] ?? 0;
    const nextMatch = applyHandResult(match, result, state.seedCode, state);
    setMatch(nextMatch);
    if (nextMatch.phase === 'matchOver') clearSavedMatch();
    else setSaveFailed(!saveMatch(nextMatch));
    setReview(buildHandReview(state, result));

    setStats((prev) => {
      let next = recordHandResult(prev, won, delta);
      if (nextMatch.phase === 'matchOver' && !matchRecorded.current) {
        matchRecorded.current = true;
        const matchWon = nextMatch.winner === HUMAN;
        next = recordMatchResult(
          next,
          matchWon,
          nextMatch.balances[HUMAN],
          nextMatch.config,
        );

        if (nextMatch.config.mode === 'daily') {
          setDailyProgress((dailyPrev) => {
            const updated = recordDailyResult(
              dailyPrev,
              playedDate,
              nextMatch.balances[HUMAN],
              true,
            );
            saveDailyProgress(updated);
            return updated;
          });
        }

        if (nextMatch.config.ladderOpponentId) {
          const opp = opponentById(nextMatch.config.ladderOpponentId);
          if (opp) {
            const index = NAMED_OPPONENTS.findIndex((o) => o.id === opp.id);
            setLadder((ladderPrev) => {
              const updated = applyLadderResult(
                ladderPrev,
                index,
                matchWon,
                opp.id as NamedOpponentId,
              );
              saveLadder(updated);
              return updated;
            });
          }
        }
      }
      saveStats(next);
      return next;
    });
  }, [result, state, match, playedDate]);

  const myTurn = state?.phase === 'playing' && state.turn === HUMAN;

  const displayedHand = useMemo(() => {
    if (!state) return [];
    const base = state.hands[HUMAN];
    if (sortMode === 'rank') return base;
    return [...base].sort(
      (a, b) => suitStrength(a.suit) - suitStrength(b.suit) || rankStrength(a.rank) - rankStrength(b.rank),
    );
  }, [state, sortMode]);

  const toggleSort = useCallback(() => {
    setSortMode((prev) => (prev === 'rank' ? 'suit' : 'rank'));
    haptic('tap');
  }, []);

  const selectedCards = useMemo(
    () => (state ? state.hands[HUMAN].filter((card) => selected.includes(card.id)) : []),
    [state, selected],
  );

  const candidate = useMemo(
    () => (state && selectedCards.length ? detectPlay(selectedCards, state.rules.straights) : null),
    [state, selectedCards],
  );

  const playable = useMemo(() => {
    if (!state || !myTurn || !candidate) return false;
    return playsFor(state).some(
      (option) =>
        option.cards.length === candidate.cards.length &&
        option.cards.every((card) => selected.includes(card.id)),
    );
  }, [state, myTurn, candidate, selected]);

  const toggle = useCallback(
    (card: Card) => {
      if (!myTurn) return;
      setHintReason(null);
      setHintPass(false);
      setHintCards([]);
      setSelected((prev) =>
        prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id],
      );
    },
    [myTurn],
  );

  const submit = useCallback(() => {
    if (!state || !playable) return;
    setHistory((h) => [...h, state]);
    setState(play(state, selectedCards));
    setSelected([]);
    setHintReason(null);
    setHintPass(false);
    setHintCards([]);
  }, [state, playable, selectedCards]);

  const doPass = useCallback(() => {
    if (!state || !canPass(state) || !myTurn) return;
    setHistory((h) => [...h, state]);
    setState(pass(state));
    playMove();
    setSelected([]);
    setHintReason(null);
    setHintPass(false);
    setHintCards([]);
  }, [state, myTurn]);

  const canUndo = Boolean(state) && history.length > 0 && myTurn && state!.phase === 'playing';

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    prevTableRef.current = tableKey(prev);
    prevLogLenRef.current = prev.log.length;
    setCallout(null);
    setPowerSlam(null);
    setState(prev);
    setSelected([]);
    setHintReason(null);
    setHintPass(false);
    setHintCards([]);
  }, [canUndo, history]);

  const showHint = useCallback(() => {
    if (!state || !myTurn) return;
    const advice = advise(state);
    setHintReason(advice.reason);
    if (advice.play === null) {
      setHintPass(true);
      setHintCards([]);
      setSelected([]);
      return;
    }
    setHintPass(false);
    setHintCards(advice.play.cards.map((card) => card.id));
    setSelected(advice.play.cards.map((card) => card.id));
  }, [state, myTurn]);

  const continueAfterReview = useCallback(() => {
    if (!match) return;
    if (match.phase === 'matchOver') {
      if (match.config.mode === 'daily') {
        startDaily();
        return;
      }
      if (match.config.ladderOpponentId) {
        const index = NAMED_OPPONENTS.findIndex((o) => o.id === match.config.ladderOpponentId);
        if (index >= 0) startLadder(index);
        return;
      }
      startMatch({
        ...match.config,
        seedCode: randomSeedCode(),
      });
      return;
    }
    const advanced = advanceToNextHand(match);
    beginHand(advanced);
  }, [match, beginHand, startMatch, startDaily, startLadder]);

  const handleDailyShare = useCallback(async () => {
    const today = todayDailyRecord(dailyProgress.records, playedDate);
    const chips = match?.balances[HUMAN] ?? today?.bestChips ?? 0;
    const text = buildDailyShareText({
      date: playedDate,
      seedCode: dailyMatchConfig(playedDate).seedCode,
      chips,
      bestChips: today?.bestChips ?? chips,
      streak: computeDailyStreak(dailyProgress.records, playedDate),
      completed: Boolean(today?.completed) || match?.phase === 'matchOver',
    });
    const ok = await copyText(text);
    setShareCopied(ok);
  }, [dailyProgress, playedDate, match]);

  const seatLabel = useCallback(
    (seat: number): string => {
      if (seat === 0) return SEAT_NAMES[0];
      if (match?.config.ladderOpponentId && seat === 1) {
        const opp = opponentById(match.config.ladderOpponentId);
        if (opp) return opp.name;
      }
      const person = state
        ? personalityForSeat(seat, state.seatPersonalities)
        : personalityForSeat(seat);
      return person ? `${SEAT_NAMES[seat]}` : SEAT_NAMES[seat];
    },
    [match, state],
  );

  const radar = useMemo(() => {
    if (!state) return null;
    const names = [0, 1, 2, 3].map(seatLabel);
    return computeTacticalRadar(state, names);
  }, [state, seatLabel]);

  useEffect(() => {
    if (!state) return;
    const len = state.hands[HUMAN].length;
    setCursorIndex((prev) => (len === 0 ? 0 : Math.min(prev, len - 1)));
  }, [state?.hands]);

  useEffect(() => {
    if (paused || !state || state.phase !== 'playing' || state.turn !== HUMAN) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      // One physical press performs one action; browser shortcuts keep their native behavior.
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const shortcutTarget = e.target instanceof HTMLElement ? e.target : null;
      if (shortcutTarget?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if ((e.key === ' ' || e.key === 'Enter') && shortcutTarget?.closest('button, a, [role="button"]')) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const hand = displayedHand;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setCursorIndex((idx) => Math.max(0, idx - 1));
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setCursorIndex((idx) => Math.min(hand.length - 1, idx + 1));
      } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        const card = hand[cursorIndex];
        if (card) toggle(card);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (playable) submit();
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        if (canPass(state)) doPass();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        showHint();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        toggleSort();
      } else if (e.key === 'c' || e.key === 'C' || e.key === 'Escape') {
        e.preventDefault();
        setSelected([]);
        setHintReason(null);
        setHintPass(false);
        setHintCards([]);
      } else if (e.key === 'u' || e.key === 'U' || e.key === 'z' || e.key === 'Z') {
        if (canUndo) {
          e.preventDefault();
          handleUndo();
        }
      } else if (e.key >= '1' && e.key <= '9') {
        const idx = parseInt(e.key, 10) - 1;
        if (hand[idx]) {
          e.preventDefault();
          setCursorIndex(idx);
          toggle(hand[idx]);
        }
      } else if (e.key === '0' && hand[9]) {
        e.preventDefault();
        setCursorIndex(9);
        toggle(hand[9]);
      } else if (e.key === '-' && hand[10]) {
        e.preventDefault();
        setCursorIndex(10);
        toggle(hand[10]);
      } else if (e.key === '=' && hand[11]) {
        e.preventDefault();
        setCursorIndex(11);
        toggle(hand[11]);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paused, state, displayedHand, playable, canUndo, cursorIndex, toggle, submit, doPass, showHint, toggleSort, handleUndo]);

  if (showCup) {
    return <GoldfinchCup onExit={() => {
      setShowCup(false);
      requestAnimationFrame(() => document.getElementById('bt-goldfinch')?.focus());
    }} />;
  }

  if (showPractice) {
    return (
      <EndgamePractice
        exitLabel={screen === 'game' ? '回到對局' : '返回選單'}
        onExit={() => {
          returnFromPractice.current = true;
          setShowPractice(false);
        }}
      />
    );
  }

  if (screen === 'setup') {
    return (
      <>
        {showFirstRun && <FirstRunGuide onClose={() => setShowFirstRun(false)} />}
        <Setup
          config={config}
          setConfig={setConfig}
          seedInput={seedInput}
          setSeedInput={setSeedInput}
          stats={stats}
          resumeAvailable={resumeAvailable}
          setupTab={setupTab}
          setSetupTab={setSetupTab}
          ladder={ladder}
          dailyDate={dailyDate}
          dailyProgress={dailyProgress}
          shareCopied={shareCopied}
          onShareDaily={handleDailyShare}
          onStart={() => startMatch({ ...config, seedCode: seedInput, ladderOpponentId: null })}
          onStartDaily={startDaily}
          onStartLadder={startLadder}
          onResume={resumeMatch}
          onOpenLore={() => setShowLore(true)}
          onCup={() => setShowCup(true)}
          onPractice={() => setShowPractice(true)}
        />
        {showLore && (
          <OriginLoreModal dossier={BIG_TWO_LORE} onClose={() => setShowLore(false)} />
        )}
      </>
    );
  }

  if (!match) return <div />;

  const opening = state ? isOpeningPlay(state) : false;
  const showReview = Boolean(review && match.phase !== 'playing');
  const ladderOpp = match.config.ladderOpponentId
    ? opponentById(match.config.ladderOpponentId)
    : null;

  const returnToSetup = () => {
    setDrawerOpen(false);
    setShowRulesModal(false);
    setShowLore(false);
    setPowerSlam(null);
    setResumeAvailable(Boolean(loadMatch()));
    setScreen('setup');
    setMatch(null);
    setState(null);
    setReview(null);
  };

  return (
    <div className="min-h-screen flex flex-col items-center px-3 pb-10 pt-14 sm:pt-4">
      <BackToMenu onBackToTitle={returnToSetup} />
      {saveFailed && <p role="alert" className="text-sm text-amber-200">無法儲存進度，離開牌桌後可能無法續局。</p>}

      <div className="w-full max-w-7xl flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4">
        {/* Left Wing: Tactical Radar Panel (hidden on mobile, sticky on lg+) */}
        {state && radar && (
          <TacticalRadarPanel
            radar={radar}
            seatLabel={seatLabel}
            className="hidden lg:flex w-72 shrink-0 sticky top-4"
          />
        )}

        {/* Center Column: Table & Play Arena */}
        <div className="relative w-full max-w-2xl flex flex-col gap-3">
          <header className="bt-glass-panel rounded-2xl flex items-center justify-between gap-2 px-3.5 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 text-[#191003] font-black text-xs flex items-center justify-center shadow shrink-0"
              >
                ♠2
              </span>
              <div className="min-w-0">
                <h1 className="text-base font-black tracking-tight text-amber-50 leading-tight">大老二</h1>
                <span className="block text-[10px] font-medium text-amber-200/75 truncate">
                  {match.config.rules.straights === 'topCard' ? '順子：23456 最大' : '順子：10JQKA 最大'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowLore(true)}
                className="min-h-[44px] px-3 rounded-xl border border-amber-300/35 bg-emerald-950/70 hover:bg-emerald-900/75 text-xs font-bold text-amber-100 touch-manipulation inline-flex items-center gap-1 transition-colors"
                aria-label="由來與圖鑑"
                title="文化由來與決策圖鑑"
              >
                <span>📜</span>
                <span>圖鑑</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRulesModal(true)}
                className="min-h-[44px] px-3 rounded-xl border border-amber-300/30 bg-emerald-950/75 hover:bg-emerald-900/75 text-xs font-bold text-emerald-100 touch-manipulation shrink-0 transition-colors"
                aria-label="牌型規則"
              >
                牌型規則
              </button>
            </div>
          </header>

          <MatchScoreboard match={match} progress={matchProgressLabel(match)} />

          {ladderOpp && (
            <p className="text-center text-xs text-amber-200/80 font-medium">
              VIP 挑戰賽 · {ladderOpp.name} · {MEMORY_STYLE_LABEL[ladderOpp.style]}
            </p>
          )}

          {/* Mobile Tactical Bar (visible only below lg) */}
          {state && radar && (
            <div className="lg:hidden">
              <TacticalMobileBar
                drawerOpen={drawerOpen}
                setDrawerOpen={setDrawerOpen}
                radar={radar}
                match={match}
                seatLabel={seatLabel}
              />
            </div>
          )}

          {state && (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                {[1, 2, 3].map((seat) => {
                  const person = personalityForSeat(seat, state.seatPersonalities);
                  const name =
                    ladderOpp && seat === 1 ? ladderOpp.name : SEAT_NAMES[seat];
                  return (
                    <Opponent
                      key={seat}
                      name={name}
                      personality={person?.name ?? ''}
                      avatar={avatarForSeat(seat, match?.config.ladderOpponentId)}
                      count={state.hands[seat].length}
                      active={state.turn === seat && state.phase === 'playing'}
                      passed={state.passed.includes(seat)}
                      isTableOwner={state.tableOwner === seat && state.table !== null}
                    />
                  );
                })}
              </div>

              <Table
                state={state}
                seatLabel={seatLabel}
                feltRef={feltRef}
                powerSlam={powerSlam}
                onPractice={() => setShowPractice(true)}
              />

              {callout && (
                <ScoreFlash
                  text={callout.text}
                  tone="good"
                  flashKey={callout.key}
                  onDone={() => setCallout(null)}
                />
              )}

              <Status
                state={state}
                candidate={candidate}
                playable={playable}
                opening={opening}
                hintReason={hintReason}
                seatLabel={seatLabel}
              />

              <section aria-label="你的手牌" className="bt-glass-panel rounded-2xl px-2.5 pt-2.5 pb-3">
                <div className="flex items-center justify-between px-1.5 text-xs">
                  <div className="flex items-center gap-2">
                    <div
                      className="bt-gilded-ring w-8 h-8 shrink-0"
                      data-state={myTurn ? 'active' : undefined}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-emerald-950">
                        <img
                          src={publicAssetUrl('avatar-player.jpg')}
                          alt="你"
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                    </div>
                    <span className="font-bold text-amber-50">你的手牌</span>
                    {selected.length > 0 && (
                      <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-amber-200">
                        已選 {selected.length} 張
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full border border-amber-200/20 bg-emerald-950/75 px-2 py-0.5 text-[10px] font-semibold text-emerald-200/80">
                      {sortMode === 'rank' ? '點數排序' : '花色排序'}
                    </span>
                    <span className="rounded-full border border-amber-300/35 bg-amber-400/12 px-2.5 py-0.5 text-[11px] font-mono font-bold tabular-nums text-amber-200">
                      剩 {state.hands[HUMAN].length} 張
                    </span>
                  </div>
                </div>
                <div className="bt-hand flex justify-center px-1">
                  {displayedHand.map((card, idx) => {
                    const n = displayedHand.length;
                    const mid = (n - 1) / 2;
                    const norm = n > 1 ? (idx - mid) / Math.max(mid, 1) : 0;
                    const maxTilt = Math.min(5.5, n * 0.48);
                    const fanTilt = Number((norm * maxTilt).toFixed(2));
                    const fanArc = Number((norm * norm * Math.min(8, n * 0.65)).toFixed(2));
                    return (
                      <CardView
                        key={card.id}
                        card={card}
                        selected={selected.includes(card.id)}
                        hinted={hintCards.includes(card.id)}
                        focused={myTurn && cursorIndex === idx}
                        fanTilt={fanTilt}
                        fanArc={fanArc}
                        onClick={
                          myTurn
                            ? () => {
                                setCursorIndex(idx);
                                toggle(card);
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              </section>

              {/* Floating VIP Glass Control Dock (Sort / Hint / Undo / Pass / Play) */}
              <div
                className="bt-glass-dock sticky bottom-2.5 z-20 rounded-2xl p-2 flex flex-col gap-1.5"
                role="toolbar"
                aria-label="出牌操作列"
              >
                <div className="grid grid-cols-12 gap-1.5 items-stretch">
                  <button
                    type="button"
                    onClick={toggleSort}
                    className="col-span-3 sm:col-span-2 min-h-[48px] px-2 rounded-xl border border-amber-300/25 bg-emerald-950/70 hover:bg-emerald-900/80 text-xs font-bold text-amber-100 touch-manipulation flex flex-col items-center justify-center leading-tight transition-colors"
                    title="切換手牌排序 (S)"
                    aria-label={sortMode === 'rank' ? '理牌：目前點數排序，點擊切換花色排序' : '理牌：目前花色排序，點擊切換點數排序'}
                  >
                    <span>理牌</span>
                    <span className="text-[10px] font-medium text-amber-200/70">
                      {sortMode === 'rank' ? '點數' : '花色'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={showHint}
                    disabled={!myTurn}
                    className="col-span-3 sm:col-span-2 min-h-[48px] px-2 rounded-xl border border-emerald-300/25 bg-emerald-950/70 hover:bg-emerald-900/80 disabled:opacity-40 text-xs font-bold text-emerald-100 touch-manipulation transition-colors"
                    title="出牌提示 (H)"
                  >
                    提示
                  </button>
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={!canUndo}
                    className="col-span-2 sm:col-span-2 min-h-[48px] px-2 rounded-xl border border-amber-200/20 bg-emerald-950/65 hover:bg-emerald-900/75 disabled:opacity-35 text-xs font-bold text-emerald-100/85 touch-manipulation transition-colors"
                    title="復原上一步 (U)"
                  >
                    復原
                  </button>
                  <button
                    type="button"
                    onClick={doPass}
                    disabled={!myTurn || !canPass(state)}
                    className={`col-span-4 sm:col-span-2 min-h-[48px] px-3 rounded-xl border font-bold text-sm disabled:opacity-35 touch-manipulation transition-colors ${
                      hintPass
                        ? 'border-emerald-300 bg-emerald-500/22 text-emerald-100 shadow-[0_0_16px_rgba(52,211,153,0.35)]'
                        : 'border-amber-200/25 bg-emerald-950/75 hover:bg-emerald-900/80 text-amber-50'
                    }`}
                  >
                    Pass
                  </button>
                  <button
                    type="button"
                    onClick={submit}
                    disabled={!playable}
                    className="bt-brass-btn col-span-12 sm:col-span-4 min-h-[50px] px-4 rounded-xl font-black text-base tracking-wide touch-manipulation flex items-center justify-center gap-1.5"
                  >
                    <span>出牌</span>
                    {playable && candidate && (
                      <span className="rounded-full bg-[#1a1104]/15 px-2 py-0.5 text-[11px] font-extrabold">
                        {TYPE_LABEL[candidate.type]}
                      </span>
                    )}
                  </button>
                </div>

                {selected.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelected([]);
                      setHintReason(null);
                      setHintPass(false);
                      setHintCards([]);
                    }}
                    className="mx-auto text-xs text-amber-200/75 hover:text-amber-100 underline min-h-[36px] px-3 touch-manipulation"
                  >
                    清除選取（{selected.length} 張）
                  </button>
                )}
              </div>

              {/* Physical Keyboard Navigation HUD */}
              <div className="hidden sm:flex items-center justify-center gap-1.5 text-[11px] text-emerald-100/55 pt-0.5 flex-wrap select-none">
                <span className="text-amber-200/80 font-semibold">鍵盤快捷：</span>
                <kbd className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-amber-300/25 font-mono text-amber-100">A</kbd>
                <kbd className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-amber-300/25 font-mono text-amber-100">D</kbd>
                <span>游標</span>
                <span className="text-amber-200/30">·</span>
                <kbd className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-amber-300/25 font-mono text-amber-100">Space</kbd>
                <span>選牌</span>
                <span className="text-amber-200/30">·</span>
                <kbd className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-amber-300/25 font-mono text-amber-100">Enter</kbd>
                <span>出牌</span>
                <span className="text-amber-200/30">·</span>
                <kbd className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-amber-300/25 font-mono text-amber-100">P</kbd>
                <span>Pass</span>
                <span className="text-amber-200/30">·</span>
                <kbd className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-amber-300/25 font-mono text-amber-100">S</kbd>
                <span>理牌</span>
                <span className="text-amber-200/30">·</span>
                <kbd className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-amber-300/25 font-mono text-amber-100">H</kbd>
                <span>提示</span>
                <span className="text-amber-200/30">·</span>
                <kbd className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-amber-300/25 font-mono text-amber-100">C</kbd>
                <span>清除</span>
              </div>
            </>
          )}
        </div>

        {/* Right Wing: Opponent Dossier & Master Advisory (hidden on mobile, sticky on lg+) */}
        {state && radar && (
          <OpponentDossierPanel
            radar={radar}
            match={match}
            seatLabel={seatLabel}
            className="hidden lg:flex w-72 shrink-0 sticky top-4"
          />
        )}
      </div>

      {showRulesModal && (
        <QuickRulesModal
          straightsRule={match.config.rules.straights}
          onClose={() => setShowRulesModal(false)}
        />
      )}

      {showLore && (
        <OriginLoreModal dossier={BIG_TWO_LORE} onClose={() => setShowLore(false)} />
      )}

      {showReview && review && (
        <HandReviewPanel
          review={review}
          match={match}
          matchOver={match.phase === 'matchOver'}
          onContinue={continueAfterReview}
          onSetup={returnToSetup}
          shareLabel={
            match.config.mode === 'daily'
              ? shareCopied
                ? '已複製分享文案'
                : '複製分享'
              : null
          }
          onShare={match.config.mode === 'daily' ? handleDailyShare : null}
        />
      )}
    </div>
  );
}

function QuickRulesModal({
  straightsRule,
  onClose,
}: {
  straightsRule: StraightRule;
  onClose: () => void;
}): React.ReactElement {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#020a08]/84 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="big-two-quick-rules-title"
      onClick={onClose}
    >
      <div
        className="bt-glass-panel relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl p-5 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-300/75 to-transparent"
        />
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 id="big-two-quick-rules-title" className="text-lg font-black text-amber-50">
            牌型與規則速查
          </h2>
          <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
            {straightsRule === 'topCard' ? '目前：23456 最大' : '目前：10JQKA 最大'}
          </span>
        </div>

        <div className="space-y-3 text-xs leading-relaxed text-emerald-50/90">
          <section className="rounded-xl border border-amber-200/15 bg-emerald-950/65 p-3">
            <h3 className="font-bold text-amber-200 mb-1">點數與花色大小</h3>
            <p>點數：2 &gt; A &gt; K &gt; Q &gt; J &gt; 10 &gt; … &gt; 3</p>
            <p className="mt-1">花色：♠ 黑桃 &gt; ♥ 紅心 &gt; ♦ 方塊 &gt; ♣ 梅花（♣3 最小並開局首出）</p>
            <p className="mt-1 text-emerald-100/65">出牌僅限 1 張、2 張（對子）或 5 張；不同張數不可互壓。</p>
          </section>

          <section className="rounded-xl border border-amber-200/15 bg-emerald-950/65 p-3">
            <h3 className="font-bold text-amber-200 mb-1.5">五張牌型強弱（由大到小）</h3>
            <ol className="space-y-1 list-decimal pl-4">
              <li><strong className="text-amber-300">同花順</strong>：同花色五張連續牌（最高牌型）</li>
              <li><strong className="text-rose-300">鐵支</strong>：四張同點數＋任意一張單牌（比四張點數）</li>
              <li><strong className="text-emerald-300">葫蘆</strong>：三張同點數＋一對（比三張點數）</li>
              <li><strong className="text-teal-300">同花</strong>：同花色五張（先比花色，再比最大點數）</li>
              <li><strong className="text-amber-100">順子</strong>：五張連續點數（不含 JQKA2／QKA23／KA234）</li>
            </ol>
          </section>

          <section className="rounded-xl border border-amber-200/15 bg-emerald-950/65 p-3">
            <h3 className="font-bold text-amber-200 mb-1">順子比法：23456 vs 10JQKA</h3>
            <p>
              <strong className={straightsRule === 'topCard' ? 'text-emerald-300' : 'text-emerald-50'}>
                台灣頂張制（23456 最大）
              </strong>
              ：以順子中最大張定強弱，23456（頂張 2）最大、10JQKA 次之、A2345（頂張 5）最小；同順比最大張花色。
            </p>
            <p className="mt-1.5">
              <strong className={straightsRule === 'sequence' ? 'text-emerald-300' : 'text-emerald-50'}>
                序列制（10JQKA 最大）
              </strong>
              ：依牌面序列升冪，10JQKA 最大、910JQK 次之、23456 第二小、A2345 最小。
            </p>
          </section>

          <section className="rounded-xl border border-rose-400/35 bg-rose-950/35 p-3">
            <h3 className="font-bold text-rose-300 mb-1">頂大防線與包賠</h3>
            <p>
              下家僅剩 1 張牌時，若你打出單張必須出手中最大單張；違規且下家隨即出完，將觸發「包賠」由違規者獨自承擔全場籌碼。
            </p>
          </section>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="bt-brass-btn mt-4 w-full min-h-[46px] rounded-xl font-black text-sm touch-manipulation"
        >
          關閉
        </button>
      </div>
    </div>
  );
}

function Opponent({
  name,
  personality,
  avatar,
  count,
  active,
  passed,
  isTableOwner,
}: {
  name: string;
  personality: string;
  avatar?: string;
  count: number;
  active: boolean;
  passed: boolean;
  isTableOwner: boolean;
}): React.ReactElement {
  const isCritical = count === 1;
  const isThreat = count <= 3 && count > 0;

  let expression: { icon: string; text: string; style: string };
  if (isCritical) {
    expression = {
      icon: '🔥',
      text: '聽牌剩 1 張',
      style: 'bg-rose-500/25 text-rose-100 border-rose-400/60 animate-pulse font-bold',
    };
  } else if (passed) {
    expression = {
      icon: '💨',
      text: 'PASS',
      style: 'bg-emerald-950/85 text-emerald-100/50 border-emerald-200/15 font-medium',
    };
  } else if (active) {
    if (isThreat) {
      expression = {
        icon: '😈',
        text: '勢在必得',
        style: 'bg-amber-400/24 text-amber-100 border-amber-300/60 font-bold animate-pulse',
      };
    } else {
      expression = {
        icon: '✦',
        text: '思考中…',
        style: 'bg-emerald-500/25 text-emerald-100 border-emerald-300/55 font-semibold animate-pulse',
      };
    }
  } else if (isTableOwner) {
    expression = {
      icon: '👑',
      text: '掌控檯面',
      style: 'bg-amber-400/20 text-amber-200 border-amber-300/45 font-semibold',
    };
  } else if (isThreat) {
    expression = {
      icon: '⚡',
      text: '蓄勢待發',
      style: 'bg-amber-500/18 text-amber-200 border-amber-400/35 font-medium',
    };
  } else {
    expression = {
      icon: '👀',
      text: '觀望中',
      style: 'bg-emerald-950/60 text-emerald-100/60 border-amber-200/14',
    };
  }

  const ringState = isCritical
    ? 'critical'
    : active
      ? 'active'
      : isTableOwner
        ? 'owner'
        : passed
          ? 'passed'
          : undefined;

  return (
    <div
      className={`bt-seat-card relative rounded-2xl px-2 py-2.5 text-center text-xs transition-all duration-200 flex flex-col items-center justify-between min-h-[7.6rem] border ${
        isCritical
          ? 'border-rose-400/80 ring-2 ring-rose-500/45 scale-[1.02]'
          : active
            ? 'border-amber-300/75 ring-2 ring-amber-300/35 scale-[1.02]'
            : isTableOwner
              ? 'border-amber-300/50 ring-1 ring-amber-300/30'
              : passed
                ? 'border-emerald-200/10 opacity-75'
                : 'border-amber-200/22'
      } ${isThreat ? 'bt-threat' : ''}`}
    >
      {/* Crisp circular gilded portrait frame */}
      <div className="relative mb-1.5">
        <div className="bt-gilded-ring w-13 h-13 sm:w-14 sm:h-14" data-state={ringState}>
          <div className="w-full h-full rounded-full overflow-hidden bg-emerald-950">
            <img
              src={publicAssetUrl(avatar || 'avatar-ming.jpg')}
              alt={name}
              className="w-full h-full object-cover object-top"
            />
          </div>
        </div>
        {isTableOwner && (
          <span
            className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-gradient-to-br from-amber-200 to-amber-500 text-[10px] text-[#1a1104] font-black shadow-md flex items-center justify-center border border-amber-100/70"
            title="檯主"
          >
            👑
          </span>
        )}
      </div>

      <div className="w-full flex items-center justify-center gap-1">
        <span className="font-bold truncate text-amber-50">{name}</span>
      </div>

      {personality && (
        <div className="text-[10px] text-amber-200/65 truncate w-full">{personality}</div>
      )}

      {/* Opponent Micro-Expression Badge */}
      <div className="my-1">
        <span
          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full border text-[10px] tracking-tight shadow-sm ${expression.style}`}
        >
          <span>{expression.icon}</span>
          <span>{expression.text}</span>
        </span>
      </div>

      {/* Live Card-Count Pill */}
      <div className="flex flex-wrap items-center justify-center gap-1">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-mono tabular-nums font-black ${
            isCritical
              ? 'border-rose-400/75 bg-rose-500/28 text-rose-100'
              : count <= 3
                ? 'border-amber-300/60 bg-amber-400/20 text-amber-200'
                : 'border-amber-200/22 bg-emerald-950/85 text-emerald-100/85'
          }`}
        >
          <span aria-hidden="true" className="text-[10px] opacity-80">🂠</span>
          <span>剩 {count} 張</span>
        </span>
        {isCritical && (
          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-rose-500/30 text-rose-100 border border-rose-400/50 animate-pulse font-bold">
            頂大戒備
          </span>
        )}
      </div>
    </div>
  );
}

function Table({
  state,
  seatLabel,
  feltRef,
  powerSlam,
  onPractice,
}: {
  state: GameState;
  seatLabel: (seat: number) => string;
  feltRef: React.RefObject<HTMLElement | null>;
  powerSlam: PowerSlamEvent | null;
  onPractice: () => void;
}): React.ReactElement {
  const tableKey = state.table
    ? `${state.tableOwner}-${state.table.cards.map((c) => c.id).join(',')}`
    : 'empty';

  const powerAlert = powerPlayAlert(state.table);
  const nextSeat = ((state.turn + 1) % 4) as Seat;
  const isDingDaActive = state.hands[nextSeat]?.length === 1;
  const isPowerHandOnTable = Boolean(
    state.table &&
      (state.table.type === 'straightFlush' ||
        state.table.type === 'quads' ||
        state.table.type === 'fullHouse' ||
        state.table.cards.some((c) => c.rank === 2 && c.suit === 'spades')),
  );

  return (
    <section
      ref={(el) => {
        feltRef.current = el;
      }}
      data-bt-felt="1"
      className="bt-felt relative rounded-3xl p-4 sm:p-5 min-h-[10rem] flex flex-col items-center justify-center gap-2.5 overflow-hidden"
      style={feltBackgroundStyle()}
      aria-label="檯面"
    >
      {/* Power-Hand Table-Rim Glow Burst */}
      {powerSlam && (
        <div
          key={`burst-${powerSlam.key}`}
          className="bt-felt-burst"
          data-kind={powerSlam.kind}
          aria-hidden="true"
        />
      )}

      {/* Dramatic Power-Hand Slam Banner */}
      {powerSlam && (
        <div
          key={`slam-${powerSlam.key}`}
          className="bt-slam-banner"
          role="status"
          aria-live="polite"
        >
          <div className="bt-slam-plate" data-kind={powerSlam.kind}>
            <span className="text-lg sm:text-xl leading-none font-black drop-shadow">
              {powerSlam.emblem}
            </span>
            <div className="text-left leading-tight">
              <div className="text-sm sm:text-base font-black tracking-wider">
                {powerSlam.title}
                <span className="ml-1.5 text-[11px] font-bold opacity-85">
                  · {powerSlam.actor}
                </span>
              </div>
              <div className="text-[9px] font-bold tracking-[0.18em] opacity-85 uppercase">
                {powerSlam.subtitle}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Table Power Play or Ding-Da Defense Alert */}
      {powerAlert ? (
        <span
          className={`relative z-10 rounded-full px-3 py-0.5 text-[11px] font-black shadow-lg flex items-center gap-1 border border-amber-200/40 ${powerAlert.badgeStyle}`}
        >
          {powerAlert.text}
        </span>
      ) : isDingDaActive ? (
        <span className="relative z-10 rounded-full bg-rose-500/30 border border-rose-400/55 px-3 py-0.5 text-[10px] font-bold text-rose-100 shadow-md animate-pulse">
          ⚠️ 頂大防線警報：下家剩 1 張！單張必出最大！
        </span>
      ) : null}

      {state.table ? (
        <>
          <div
            key={tableKey}
            className={`relative z-10 flex gap-1.5 ${isPowerHandOnTable ? 'bt-played-power' : 'bt-played'}`}
          >
            {state.table.cards.map((card) => (
              <CardView key={card.id} card={card} />
            ))}
          </div>
          <p className="relative z-10 rounded-full border border-amber-200/20 bg-[#04140f]/70 px-3 py-0.5 text-xs text-amber-100/90 font-medium backdrop-blur-sm tabular-nums">
            {seatLabel(state.tableOwner ?? 0)}打出 {TYPE_LABEL[state.table.type]} · 接牌需 {state.table.cards.length} 張
          </p>
        </>
      ) : isOpeningPlay(state) ? (
        <p className="relative z-10 text-amber-100/75 text-sm font-medium">
          開局：持 ♣3 者先出，且必須包含 ♣3
        </p>
      ) : (
        <div className="bt-table-lead relative z-10">
          <strong>{seatLabel(state.turn)}領出</strong>
          <p className="text-sm text-emerald-100/80">領出的一手牌決定這輪接牌的張數</p>
        </div>
      )}
      <button
        type="button"
        id="bt-table-practice"
        onClick={onPractice}
        className="relative z-10 self-center min-h-[44px] px-3.5 rounded-xl border border-amber-300/35 bg-[#051813]/80 text-xs font-bold text-amber-100 hover:bg-emerald-900/80 touch-manipulation backdrop-blur-sm transition-colors"
      >
        末盤練習
      </button>
    </section>
  );
}

function Status({
  state,
  candidate,
  playable,
  opening,
  hintReason,
  seatLabel,
}: {
  state: GameState;
  candidate: Play | null;
  playable: boolean;
  opening: boolean;
  hintReason: string | null;
  seatLabel: (seat: number) => string;
}): React.ReactElement {
  let message: string;
  let tone = 'text-amber-100/90';

  const nextSeat = ((state.turn + 1) % 4) as Seat;
  const isNextCritical = state.hands[nextSeat]?.length === 1;

  if (hintReason) {
    message = hintReason;
    tone = 'text-emerald-200';
  } else if (state.phase === 'over') {
    message = '牌局結束';
  } else if (state.turn !== HUMAN) {
    const person = personalityForSeat(state.turn, state.seatPersonalities);
    message = person
      ? `${seatLabel(state.turn)}（${person.name}）思考中…`
      : `${seatLabel(state.turn)}思考中…`;
  } else if (!candidate) {
    if (isNextCritical) {
      message = '⚠️ 頂大警報：下家僅剩 1 張！若出單張必須打出手中最大牌！';
      tone = 'text-rose-300 font-bold';
    } else {
      message = state.table
        ? `選出牌壓過 ${TYPE_LABEL[state.table.type]}，或 Pass`
        : '你領出，選一手牌';
    }
  } else if (playable) {
    if (
      isNextCritical &&
      candidate.type === 'single' &&
      isDingDaViolation(state.hands[HUMAN], candidate, 1)
    ) {
      message = `${TYPE_LABEL[candidate.type]} — 可以出（⚠️ 違反頂大規則：若下家完賽將觸發包賠）`;
      tone = 'text-amber-300';
    } else {
      message = `${TYPE_LABEL[candidate.type]} — 可以出`;
      tone = 'text-emerald-300';
    }
  } else if (opening && !candidate.cards.some((c) => c.id === LOWEST_CARD_ID)) {
    message = '開局第一手必須包含 ♣3';
    tone = 'text-amber-300';
  } else if (state.table && candidate.cards.length !== state.table.cards.length) {
    message = `張數要跟檯面一樣（${state.table.cards.length} 張）`;
    tone = 'text-amber-300';
  } else {
    message = `${TYPE_LABEL[candidate.type]} — 壓不過`;
    tone = 'text-amber-300';
  }

  return (
    <p className={`text-center text-sm font-bold min-h-[1.5rem] px-2 ${tone}`}>{message}</p>
  );
}

function Setup({
  config,
  setConfig,
  seedInput,
  setSeedInput,
  stats,
  resumeAvailable,
  setupTab,
  setSetupTab,
  ladder,
  dailyDate,
  dailyProgress,
  shareCopied,
  onShareDaily,
  onStart,
  onStartDaily,
  onStartLadder,
  onResume,
  onOpenLore,
  onPractice,
  onCup,
}: {
  config: MatchConfig;
  setConfig: React.Dispatch<React.SetStateAction<MatchConfig>>;
  seedInput: string;
  setSeedInput: (value: string) => void;
  stats: ReturnType<typeof loadStats>;
  resumeAvailable: boolean;
  setupTab: SetupTab;
  setSetupTab: (tab: SetupTab) => void;
  ladder: LadderProgress;
  dailyDate: string;
  dailyProgress: ReturnType<typeof loadDailyProgress>;
  shareCopied: boolean;
  onShareDaily: () => void;
  onStart: () => void;
  onStartDaily: () => void;
  onStartLadder: (index: number) => void;
  onResume: () => void;
  onOpenLore: () => void;
  onPractice: () => void;
  onCup: () => void;
}): React.ReactElement {
  const setDifficulty = (id: DifficultyId) =>
    setConfig((prev) => ({ ...prev, difficulty: id }));
  const setStraights = (rule: StraightRule) =>
    setConfig((prev) => ({ ...prev, rules: { ...prev.rules, straights: rule } }));
  const setMode = (mode: MatchMode) =>
    setConfig((prev) => ({ ...prev, mode, ladderOpponentId: null }));
  const setHands = (hands: MatchLength) => setConfig((prev) => ({ ...prev, hands }));
  const setTarget = (target: TargetScore) => setConfig((prev) => ({ ...prev, target }));
  const toggleRule = (key: keyof Pick<HouseRules, 'sizeLadder' | 'deuceDouble'>) =>
    setConfig((prev) => ({
      ...prev,
      rules: { ...prev.rules, [key]: !prev.rules[key] },
    }));

  const today = todayDailyRecord(dailyProgress.records, dailyDate);
  const streak = computeDailyStreak(dailyProgress.records, dailyDate);
  const dailySeed = dailyMatchConfig(dailyDate).seedCode;
  const playModes: MatchMode[] = ['single', 'hands', 'target'];

  return (
    <div
      className="bt-title-shell min-h-screen flex flex-col items-center justify-center px-4 py-16"
      style={titleBackgroundStyle()}
    >
      <BackToMenu />

      <div className="w-full max-w-md flex flex-col gap-4">
        <header className="bt-title-hero text-center overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-amber-300/80 to-transparent"
          />
          <div className="mx-auto mb-2.5 w-12 h-12 rounded-2xl border border-amber-300/45 bg-gradient-to-b from-emerald-900/80 to-emerald-950/90 shadow-[0_8px_22px_rgba(0,0,0,0.5)] flex items-center justify-center">
            <svg viewBox="0 0 64 64" className="w-8 h-8" aria-hidden="true">
              <defs>
                <linearGradient id="bt-crest-gold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fff0be" />
                  <stop offset="52%" stopColor="#d9b15f" />
                  <stop offset="100%" stopColor="#9c7227" />
                </linearGradient>
              </defs>
              <path
                d="M32 9C23 19 14 26 14 35.5c0 6 4.7 10 9.9 10 3.3 0 5.7-1.4 6.9-3.5-.3 4.2-1.8 7.7-5 10.3h12.4c-3.2-2.6-4.7-6.1-5-10.3 1.2 2.1 3.6 3.5 6.9 3.5 5.2 0 9.9-4 9.9-10C50 26 41 19 32 9z"
                fill="url(#bt-crest-gold)"
              />
              <text
                x="32"
                y="40"
                textAnchor="middle"
                fontFamily="Georgia, serif"
                fontWeight="900"
                fontSize="18"
                fill="#061913"
              >
                2
              </text>
            </svg>
          </div>
          <p className="text-[10px] font-bold tracking-[0.32em] text-amber-200/75 uppercase">
            VIP High-Roller Salon
          </p>
          <h1 className="bt-title-wordmark mt-0.5 text-4xl sm:text-[2.65rem] font-black tracking-[0.12em]">
            大老二
          </h1>
          <p className="text-emerald-100/70 text-xs sm:text-sm mt-1.5 tabular-nums">
            四人各 {HAND_SIZE} 張 · 2 最大 · 黑桃至尊
          </p>
          <div className="mt-3.5 flex justify-center">
            <button
              type="button"
              onClick={onOpenLore}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-amber-300/40 bg-emerald-950/75 hover:bg-emerald-900/80 text-amber-100 text-xs font-bold transition-all shadow-md touch-manipulation min-h-[44px]"
              aria-label="文化源流與規則圖鑑"
            >
              <span>📜</span>
              <span>由來與圖鑑</span>
            </button>
          </div>
        </header>

        <div
          className="bt-glass-panel rounded-2xl p-1.5 flex gap-1.5"
          role="tablist"
          aria-label="選單"
        >
          {(
            [
              ['play', '開打'],
              ['ladder', '對手梯'],
            ] as [SetupTab, string][]
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={setupTab === tab}
              onClick={() => setSetupTab(tab)}
              className={`flex-1 min-h-[44px] rounded-xl border font-bold touch-manipulation transition-all ${
                setupTab === tab
                  ? 'border-amber-300/60 bg-gradient-to-b from-amber-400/22 to-amber-500/10 text-amber-100 shadow-inner'
                  : 'border-transparent text-emerald-100/65 hover:bg-emerald-900/45 hover:text-amber-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {setupTab === 'ladder' ? (
          <section aria-label="具名對手解鎖梯" className="flex flex-col gap-3">
            <p className="bt-glass-panel rounded-2xl px-4 py-2.5 text-xs sm:text-sm text-emerald-100/80 leading-relaxed">
              贏過前一位才解鎖下一位。每位對手擁有獨立記牌與出牌記憶風格。
            </p>
            <ul className="flex flex-col gap-2.5">
              {NAMED_OPPONENTS.map((op, index) => {
                const unlocked = isOpponentUnlocked(index, ladder.clearedCount);
                const cleared = Boolean(ladder.cleared[op.id]);
                return (
                  <li key={op.id}>
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => unlocked && onStartLadder(index)}
                      className={`bt-glass-panel w-full text-left min-h-[72px] rounded-2xl px-3.5 py-2.5 touch-manipulation flex items-center gap-3.5 transition-all ${
                        unlocked
                          ? 'hover:border-amber-300/55 hover:brightness-110'
                          : 'opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <div
                        className="bt-gilded-ring w-13 h-13 shrink-0"
                        data-state={!unlocked ? 'passed' : cleared ? 'owner' : undefined}
                      >
                        <div className="w-full h-full rounded-full overflow-hidden bg-emerald-950">
                          <img
                            src={publicAssetUrl(op.avatar || 'avatar-ming.jpg')}
                            alt={op.name}
                            className={`w-full h-full object-cover object-top ${unlocked ? '' : 'filter brightness-40 contrast-125'}`}
                          />
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-bold text-amber-50">
                            {unlocked ? op.name : '？？？'}
                            {cleared && (
                              <span className="ml-2 rounded-full border border-emerald-300/40 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                                已擊敗
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] font-semibold text-amber-200/75 shrink-0">
                            {unlocked ? MEMORY_STYLE_LABEL[op.style] : '未解鎖'}
                          </span>
                        </div>
                        {unlocked && (
                          <p className="mt-1 text-xs text-emerald-100/65 leading-relaxed truncate">
                            {op.blurb}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : (
          <>
            <button id="bt-goldfinch" className="finch-ticket" onClick={onCup}>
              <Finch />
              <span>
                <b>金雀盃</b>
                <small>三局錦標賽 · 預判對手，決賽雙倍</small>
              </span>
              <strong aria-hidden="true">→</strong>
            </button>

            <div className="bt-lobby-actions" role="group" aria-label="選擇牌桌">
              <button
                type="button"
                onClick={onStart}
                className="bt-brass-btn rounded-xl text-base font-black tracking-wide touch-manipulation"
              >
                {isSeriesMode(config.mode) ? '開始系列賽' : '開始單局'}
              </button>
              <button
                type="button"
                id="bt-lobby-practice"
                onClick={onPractice}
                className="bt-glass-panel rounded-xl px-3 font-bold text-amber-100 hover:border-amber-300/55 hover:brightness-110 touch-manipulation transition-all"
              >
                末盤練習
              </button>
            </div>

            {resumeAvailable && (
              <button
                type="button"
                onClick={onResume}
                className="min-h-[48px] rounded-2xl border border-amber-300/50 bg-amber-400/15 backdrop-blur-md text-amber-100 font-bold touch-manipulation hover:bg-amber-400/24 transition-colors"
              >
                繼續未完的對局
              </button>
            )}

            <section
              className="bt-felt rounded-2xl p-4 text-sm overflow-hidden"
              style={feltBackgroundStyle()}
              aria-label="每日牌桌"
            >
              <div className="relative z-10 flex items-baseline justify-between gap-2">
                <h2 className="font-bold text-amber-200 tracking-wide">每日牌桌</h2>
                <span className="text-[11px] tabular-nums text-amber-100/65">{dailyDate} · 台北</span>
              </div>
              <p className="relative z-10 mt-1 text-emerald-100/80 text-xs leading-relaxed tabular-nums">
                固定 5 局比總分；種子與對手全天相同。連續 {streak} 天
                {today
                  ? ` · 今日最佳 ${today.bestChips >= 0 ? '+' : ''}${today.bestChips}`
                  : ' · 尚未挑戰'}
              </p>
              <p className="relative z-10 mt-1 text-[11px] font-mono text-amber-200/50">種子 {dailySeed}</p>
              <div className="relative z-10 mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={onStartDaily}
                  className="bt-brass-btn flex-1 min-h-[48px] rounded-xl font-black touch-manipulation"
                >
                  挑戰今日
                </button>
                <button
                  type="button"
                  onClick={onShareDaily}
                  disabled={!today}
                  className="min-h-[48px] px-4 rounded-xl border border-amber-300/40 bg-[#051813]/75 text-amber-100 text-sm font-bold disabled:opacity-40 touch-manipulation hover:bg-emerald-900/70 transition-colors"
                >
                  {shareCopied ? '已複製' : '複製分享'}
                </button>
              </div>
            </section>

            <section className="bt-glass-panel rounded-2xl p-4 text-sm">
              <h2 className="font-bold mb-2 text-amber-200 tracking-wide">三件事就會玩</h2>
              <ul className="text-emerald-100/80 leading-relaxed list-disc pl-4 space-y-1 text-xs sm:text-sm">
                <li>
                  大小：<strong className="text-amber-200">2 &gt; A &gt; K &gt; … &gt; 3</strong>，
                  同點數再比花色 <strong className="text-amber-200">♠ &gt; ♥ &gt; ♦ &gt; ♣</strong>
                </li>
                <li>
                  只出 1、2、5 張。<strong className="text-amber-200">張數要跟檯面一樣</strong>
                </li>
                <li>單局／系列賽／每日分開記戰績；局末有 MVP</li>
              </ul>
            </section>

            <details
              className="bt-more-modes bt-glass-panel rounded-2xl px-4 py-3"
              open={isSeriesMode(config.mode)}
            >
              <summary className="min-h-[44px] cursor-pointer list-none touch-manipulation flex items-center justify-between gap-2 text-sm text-amber-200 font-bold">
                <span>更多賽制</span>
                <span className="text-[11px] font-normal tabular-nums text-emerald-100/65">
                  {config.mode === 'single'
                    ? '目前：單局'
                    : config.mode === 'hands'
                      ? `目前：${config.hands} 局`
                      : `目前：先達 ${config.target}`}
                </span>
              </summary>
              <div className="mt-3 flex flex-col gap-2" role="group" aria-label="賽制">
                {playModes.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setMode(mode)}
                    className={`text-left min-h-[46px] rounded-xl px-4 py-2 border transition-colors touch-manipulation ${
                      config.mode === mode
                        ? 'border-amber-300/60 bg-amber-400/15 text-amber-50'
                        : 'border-amber-200/15 bg-emerald-950/55 hover:bg-emerald-900/55 text-emerald-100/85'
                    }`}
                  >
                    <span className="font-bold">{MATCH_MODE_LABELS[mode]}</span>
                    <span className="block text-xs text-emerald-100/60">
                      {mode === 'single'
                        ? '打完一局就結算'
                        : mode === 'hands'
                          ? '打完指定局數，比累計籌碼'
                          : '有人先累積到目標分就結束'}
                    </span>
                  </button>
                ))}
              </div>
              {config.mode === 'hands' && (
                <div className="mt-2 flex gap-2" role="group" aria-label="局數">
                  {MATCH_LENGTHS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setHands(n)}
                      className={`flex-1 min-h-[44px] rounded-xl border font-bold tabular-nums touch-manipulation transition-colors ${
                        config.hands === n
                          ? 'border-amber-300/60 bg-amber-400/18 text-amber-100'
                          : 'border-amber-200/15 bg-emerald-950/55 text-emerald-100/75'
                      }`}
                    >
                      {n} 局
                    </button>
                  ))}
                </div>
              )}
              {config.mode === 'target' && (
                <div className="mt-2 flex gap-2" role="group" aria-label="目標分">
                  {TARGET_SCORES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setTarget(n)}
                      className={`flex-1 min-h-[44px] rounded-xl border font-bold tabular-nums touch-manipulation transition-colors ${
                        config.target === n
                          ? 'border-amber-300/60 bg-amber-400/18 text-amber-100'
                          : 'border-amber-200/15 bg-emerald-950/55 text-emerald-100/75'
                      }`}
                    >
                      {n} 分
                    </button>
                  ))}
                </div>
              )}
            </details>

            <section className="bt-glass-panel rounded-2xl p-4">
              <h2 className="font-bold mb-2 text-sm text-amber-200 tracking-wide">難度</h2>
              <div className="flex flex-col gap-2">
                {DIFFICULTIES.map((info) => (
                  <button
                    key={info.id}
                    type="button"
                    onClick={() => setDifficulty(info.id)}
                    className={`text-left min-h-[46px] rounded-xl px-4 py-2 border transition-colors touch-manipulation ${
                      config.difficulty === info.id
                        ? 'border-amber-300/60 bg-amber-400/15 text-amber-50'
                        : 'border-amber-200/15 bg-emerald-950/55 hover:bg-emerald-900/55 text-emerald-100/85'
                    }`}
                  >
                    <span className="font-bold">{info.label}</span>
                    <span className="block text-xs text-emerald-100/60">{info.blurb}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-center text-xs text-amber-200/65">
                三位對手各有個性：衝刺俠／控場手／記牌師
              </p>
            </section>

            <section className="bt-glass-panel rounded-2xl p-4">
              <h2 className="font-bold mb-1 text-sm text-amber-200 tracking-wide">家規</h2>
              <p className="text-[11px] text-emerald-100/60 mb-2.5">
                台灣常見計分預設全開；可依桌規關閉。
              </p>
              <div className="flex flex-col gap-2">
                {(
                  [
                    ['topCard', '順子比最大張（坊間常見）', 'A2345 最小、23456 最大'],
                    ['sequence', '順子照序列排（線上常見）', 'A2345 最小、10JQKA 最大'],
                  ] as [StraightRule, string, string][]
                ).map(([rule, label, detail]) => (
                  <button
                    key={rule}
                    type="button"
                    onClick={() => setStraights(rule)}
                    className={`text-left min-h-[46px] rounded-xl px-4 py-2 border transition-colors touch-manipulation ${
                      config.rules.straights === rule
                        ? 'border-amber-300/60 bg-amber-400/15 text-amber-50'
                        : 'border-amber-200/15 bg-emerald-950/55 hover:bg-emerald-900/55 text-emerald-100/85'
                    }`}
                  >
                    <span className="font-bold text-sm">{label}</span>
                    <span className="block text-xs text-emerald-100/65">{detail}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => toggleRule('sizeLadder')}
                  className={`text-left min-h-[46px] rounded-xl px-4 py-2 border transition-colors touch-manipulation ${
                    config.rules.sizeLadder
                      ? 'border-amber-300/60 bg-amber-400/15 text-amber-50'
                      : 'border-amber-200/15 bg-emerald-950/55 hover:bg-emerald-900/55 text-emerald-100/85'
                  }`}
                >
                  <span className="font-bold text-sm">
                    剩牌倍數 {config.rules.sizeLadder ? '開' : '關'}
                  </span>
                  <span className="block text-xs text-emerald-100/65">
                    剩 8／10／13 張分別 ×2／×3／×4
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleRule('deuceDouble')}
                  className={`text-left min-h-[46px] rounded-xl px-4 py-2 border transition-colors touch-manipulation ${
                    config.rules.deuceDouble
                      ? 'border-amber-300/60 bg-amber-400/15 text-amber-50'
                      : 'border-amber-200/15 bg-emerald-950/55 hover:bg-emerald-900/55 text-emerald-100/85'
                  }`}
                >
                  <span className="font-bold text-sm">
                    留 2 加倍 {config.rules.deuceDouble ? '開' : '關'}
                  </span>
                  <span className="block text-xs text-emerald-100/65">
                    每留一張 2，牌分再乘 2
                  </span>
                </button>
              </div>
              <div className="mt-3">
                <JuiceSettingsPanel compact />
              </div>
            </section>

            <label className="bt-glass-panel rounded-2xl p-4 text-sm block">
              <span className="font-bold text-amber-200">種子碼</span>
              <span className="text-emerald-100/60 text-xs"> — 留空隨機；整場系列賽共用</span>
              <input
                value={seedInput}
                onChange={(event) => setSeedInput(event.target.value)}
                placeholder="例如 64aa2bl7"
                className="mt-1.5 w-full min-h-[44px] rounded-xl bg-[#04140f]/90 border border-amber-200/25 px-3 text-amber-50 placeholder:text-emerald-100/35 focus:border-amber-300/75 outline-none transition-colors"
              />
            </label>

            {(stats.games > 0 || Object.values(stats.formats).some((f) => f.played > 0)) && (
              <div className="bt-glass-panel rounded-2xl px-4 py-3 text-center text-xs tabular-nums text-emerald-100/75 leading-relaxed">
                {stats.games > 0 && (
                  <p>
                    {stats.games} 局 {stats.wins} 勝（
                    {((stats.wins / stats.games) * 100).toFixed(0)}%）．累計{' '}
                    {stats.chips >= 0 ? '+' : ''}
                    {stats.chips} 分
                  </p>
                )}
                {stats.matches > 0 && (
                  <p>
                    系列賽 {stats.matches} 場 {stats.matchWins} 勝
                    {stats.bestMatchStreak > 1 && `．最長連勝 ${stats.bestMatchStreak}`}
                    {stats.bestMatchChips !== 0 &&
                      `．單場最佳 ${stats.bestMatchChips >= 0 ? '+' : ''}${stats.bestMatchChips}`}
                  </p>
                )}
                <FormatRecordLine formats={stats.formats} />
              </div>
            )}
            <p className="text-center text-[11px] tabular-nums text-emerald-200/45">
              四人局，單局平均勝率基準 {(100 / SEATS).toFixed(0)}%
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function FormatRecordLine({ formats }: { formats: FormatRecords }): React.ReactElement | null {
  const entries = (Object.keys(FORMAT_LABELS) as FormatKey[])
    .map((key) => ({ key, ...formats[key] }))
    .filter((entry) => entry.played > 0);
  if (entries.length === 0) return null;
  return (
    <p aria-label="賽制戰績" className="mt-1">
      賽制戰績{' '}
      {entries
        .map((entry) => `${FORMAT_LABELS[entry.key]} ${entry.wins}/${entry.played}`)
        .join(' · ')}
    </p>
  );
}

/** Synthetic finished series for `?demo=mvp` playtest screenshots. */
function buildMvpDemoMatch(): MatchState {
  const score = (seat: number, penalty: number) => ({
    seat,
    remaining: penalty,
    base: penalty,
    deuces: 0,
    penalty,
  });
  const hand = (
    handIndex: number,
    winner: number,
    deltas: number[],
    bombs: number[],
    winnerPlayCount: number,
  ): MatchState['history'][number] => ({
    handIndex,
    seedCode: `demo-${handIndex}`,
    winner,
    scores: deltas.map((d, seat) => score(seat, d < 0 ? -d : 0)),
    pot: Math.max(...deltas),
    deltas,
    bombs,
    winnerPlayCount,
  });
  return {
    config: {
      mode: 'hands',
      hands: 4,
      target: 100,
      difficulty: 'normal',
      rules: {
        straights: 'topCard',
        sizeLadder: true,
        deuceDouble: true,
      },
      seedCode: 'demo-mvp',
      ladderOpponentId: null,
    },
    handIndex: 4,
    balances: [42, -8, -20, -14],
    history: [
      hand(0, 1, [-18, 36, -10, -8], [0, 2, 0, 0], 7),
      hand(1, 0, [40, -12, -14, -14], [1, 0, 0, 0], 4),
      hand(2, 0, [20, -16, -2, -2], [0, 0, 1, 0], 5),
      hand(3, 2, [0, -16, 28, -12], [0, 0, 0, 1], 6),
    ],
    phase: 'matchOver',
    winner: 0,
  };
}

function buildMvpDemoReview(): HandReview {
  return {
    winner: 0,
    pot: 42,
    scores: [
      { seat: 0, remaining: 0, base: 0, deuces: 0, penalty: 0 },
      { seat: 1, remaining: 8, base: 8, deuces: 0, penalty: 16 },
      { seat: 2, remaining: 5, base: 5, deuces: 0, penalty: 5 },
      { seat: 3, remaining: 6, base: 6, deuces: 0, penalty: 6 },
    ],
    highlight: '+42',
    lessons: [
      {
        title: '系列賽籌碼結算',
        detail: '四局累計後你以 +42 籌碼勝出；局末 MVP 標出最快出完、炸彈與翻盤。',
      },
    ],
  };
}

/** Synthetic finished single hand for `?demo=single` playtest screenshots. */
function buildSingleDemoMatch(): MatchState {
  return {
    config: {
      mode: 'single',
      hands: 4,
      target: 100,
      difficulty: 'normal',
      rules: {
        straights: 'topCard',
        sizeLadder: true,
        deuceDouble: true,
      },
      seedCode: 'demo-single',
      ladderOpponentId: null,
    },
    handIndex: 1,
    balances: [27, -16, -5, -6],
    history: [
      {
        handIndex: 0,
        seedCode: 'demo-single',
        winner: 0,
        scores: [
          { seat: 0, remaining: 0, base: 0, deuces: 0, penalty: 0 },
          { seat: 1, remaining: 8, base: 8, deuces: 0, penalty: 16 },
          { seat: 2, remaining: 5, base: 5, deuces: 0, penalty: 5 },
          { seat: 3, remaining: 6, base: 6, deuces: 0, penalty: 6 },
        ],
        pot: 27,
        deltas: [27, -16, -5, -6],
        bombs: [0, 0, 0, 0],
        winnerPlayCount: 5,
      },
    ],
    phase: 'matchOver',
    winner: 0,
  };
}

function buildSingleDemoReview(): HandReview {
  return {
    winner: 0,
    pot: 27,
    scores: [
      { seat: 0, remaining: 0, base: 0, deuces: 0, penalty: 0 },
      { seat: 1, remaining: 8, base: 8, deuces: 0, penalty: 16 },
      { seat: 2, remaining: 5, base: 5, deuces: 0, penalty: 5 },
      { seat: 3, remaining: 6, base: 6, deuces: 0, penalty: 6 },
    ],
    highlight: '+27',
    lessons: [
      {
        title: '單局結算',
        detail: '打完一局就結束；籌碼與戰績記入單局，不含系列賽累計。',
      },
    ],
  };
}
