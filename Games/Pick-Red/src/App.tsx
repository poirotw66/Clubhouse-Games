import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { handProgress, replayHand, type HandProgress } from './game/progress';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { JuiceSettingsPanel } from '@clubhouse/shared/JuiceSettings';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { PICK_RED_LORE } from '@clubhouse/shared/originLoreData';
import { haptic, particles, prefersReducedMotion, shake } from '@clubhouse/shared/juice';
import {
  playCapture,
  playCard,
  playCombo,
  playGoal,
  playImpact,
  playLose,
  playScore,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { CardBack, CardView } from './components/CardView';
import { HandReviewPanel } from './components/HandReviewPanel';
import { MatchScoreboard } from './components/MatchScoreboard';
import { TacticalLeftWing } from './components/TacticalLeftWing';
import { TacticalRightWing } from './components/TacticalRightWing';
import { TacticalMobileTicker } from './components/TacticalMobileTicker';
import { Match10StrikeOverlay } from './components/Match10StrikeOverlay';
import type { StrikeData } from './components/Match10StrikeOverlay';
import { MilestoneBadges, type MilestoneId } from './components/MilestoneBadges';
import { feltBackgroundStyle, publicAssetUrl, titleBackgroundStyle } from './artBackground';
import {
  BLACK_ACE_POINTS,
  TOTAL_POINTS,
  capturableBy,
  cardLabel,
  isRed,
  parScore,
  pointsOf,
  sumPoints,
} from './game/cards';
import {
  DIFFICULTIES,
  PERSONALITIES,
  chooseCaptureTarget,
  chooseMove,
  difficultyInfo,
  isFlashyCapture,
  isFlashyDiscard,
  personalityForSeat,
} from './game/cpu';
import {
  analyzeKeyCardsRadar,
  analyzeOpponentThreats,
  analyzeScoreLeverage,
  computeMomentumMetrics,
  getDangerCardType,
  getGrandmasterWisdom,
  hasResonanceWithTable,
  projectHandOptions,
} from './game/tactics';
import {
  playCardSlide,
  playDangerSonar,
  playResonancePing,
} from './game/audio';
import {
  buildDailyShareText,
  computeDailyStreak,
  copyText,
  dailyMatchConfig,
  taipeiDateKey,
  todayDailyRecord,
} from './game/daily';
import { applyPlay, choosePick, flip, handSize, outcome, playCard as playHandCard, score } from './game/engine';
import { advise, seatHintBlurb } from './game/hints';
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
  isSeriesMode,
  matchProgressLabel,
} from './game/match';
import {
  NAMED_OPPONENTS,
  PLAY_STYLE_LABEL,
  avatarForSeat,
  isOpponentUnlocked,
  ladderDifficulty,
  opponentById,
} from './game/opponents';
import { normalizeSeedCode, randomSeedCode } from './game/rng';
import { buildHandReview } from './game/review';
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
import type { LadderProgress } from './game/storage';
import type { FormatKey, NamedOpponentId } from './game/types';
import { HUMAN } from './game/types';
import type {
  Card,
  DifficultyId,
  GameState,
  HouseRules,
  MatchConfig,
  MatchLength,
  MatchMode,
  MatchState,
  PlayerCount,
  TargetScore,
} from './game/types';

type Screen = 'setup' | 'game';
type SetupTab = 'play' | 'ladder';

interface HintHighlight {
  handId: string | null;
  tableId: string | null;
  reason: string | null;
}

const FLIP_DELAY = 800;
const CPU_DELAY = 650;

const SEAT_NAMES = ['你', '對家甲', '對家乙', '對家丙'];

export default function App(): React.ReactElement {
  const [screen, setScreen] = useState<Screen>('setup');
  const [stats, setStats] = useState(EMPTY_STATS);
  const [config, setConfig] = useState<MatchConfig>(() => defaultMatchConfig());
  const [seedInput, setSeedInput] = useState('');
  const [match, setMatch] = useState<MatchState | null>(null);
  const [state, setState] = useState<GameState | null>(null);
  const [history, setHistory] = useState<GameState[]>([]);
  const [selected, setSelected] = useState<Card | null>(null);
  const [hoveredHandCard, setHoveredHandCard] = useState<Card | null>(null);
  const [hint, setHint] = useState<HintHighlight | null>(null);
  const [review, setReview] = useState<HandReview | null>(null);
  const [callout, setCallout] = useState<{
    text: string;
    subtext?: string;
    badge?: string;
    tone?: 'crimson' | 'gold' | 'jade';
    key: number;
  } | null>(null);
  const [floatingScore, setFloatingScore] = useState<{
    points: number;
    label: string;
    tone: 'crimson' | 'gold' | 'jade';
    key: number;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const endStrike = useCallback(() => setActiveStrike(null), []);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [captureBurst, setCaptureBurst] = useState(0);
  const [showWings, setShowWings] = useState(true);
  const [showLore, setShowLore] = useState(false);
  const [activeStrike, setActiveStrike] = useState<StrikeData | null>(null);
  const [setupTab, setSetupTab] = useState<SetupTab>('play');
  const [ladder, setLadder] = useState<LadderProgress>(EMPTY_LADDER);
  const [dailyProgress, setDailyProgress] = useState(EMPTY_DAILY);
  const [shareCopied, setShareCopied] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  const paused = hidden || drawerOpen || showLore || screen !== 'game';
  const dailyDate = taipeiDateKey();
  const dailySeed = match?.config.mode === 'daily' ? match.config.seedCode.match(/^prdaily(\d{4})(\d{2})(\d{2})$/) : null;
  const playedDate = dailySeed ? dailySeed.slice(1).join('-') : dailyDate;
  const [showPairingTip, setShowPairingTip] = useState(true);
  const handRecorded = useRef(false);
  const matchRecorded = useRef(false);
  const resultSoundPlayed = useRef(false);
  const prevLogLen = useRef(0);
  const feltRef = useRef<HTMLElement | null>(null);
  /** Shake intensity queued on captureBurst. */
  const pendingFeltShake = useRef(0);

  const seatNames = useMemo(() => {
    const names = [...SEAT_NAMES];
    if (match?.config.ladderOpponentId) {
      const opp = opponentById(match.config.ladderOpponentId);
      if (opp) names[1] = opp.name;
    }
    return names;
  }, [match]);

  useEffect(() => {
    const saved = loadStats();
    setStats(saved);
    setLadder(loadLadder());
    setDailyProgress(loadDailyProgress());
    setConfig({
      ...defaultMatchConfig(saved.lastDifficulty, {
        players: saved.lastPlayers,
        blackAces: saved.lastBlackAces,
        doubleRedFive: saved.lastDoubleRedFive,
        zeroScoreBonus: saved.lastZeroScoreBonus,
        rotateLeader: saved.lastRotateLeader,
        allowStrategicDiscard: saved.lastAllowStrategicDiscard ?? false,
      }),
      mode: saved.lastMatchMode === 'daily' ? 'hands' : saved.lastMatchMode,
      hands: saved.lastMatchHands,
      target: saved.lastMatchTarget,
      ladderOpponentId: null,
    });
    setResumeAvailable(Boolean(loadMatch()));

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
  }, [screen]);

  const beginHand = useCallback((nextMatch: MatchState, progress?: HandProgress) => {
    const restored = progress ? replayHand(nextMatch, progress) : null;
    const dealt = restored?.state ?? dealHand(nextMatch);
    setMatch(nextMatch);
    setState(dealt);
    setHistory(restored?.history ?? []);
    setSelected(restored?.selected ?? null);
    setHoveredHandCard(null);
    setHint(null);
    setReview(null);
    setActiveStrike(null);
    setFloatingScore(null);
    setCallout(progress && !restored ? { text: '存檔無法還原，已重發本局', tone: 'gold', key: Date.now() } : null);
    handRecorded.current = false;
    resultSoundPlayed.current = false;
    prevLogLen.current = dealt.log.length;
  }, []);

  useEffect(() => {
    if (!state || state.phase === 'over' || match?.phase !== 'playing' || screen !== 'game') return;
    setSaveFailed(!saveMatch(match, handProgress(state, selected)));
  }, [state, selected, match, screen]);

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
      const opponent = NAMED_OPPONENTS[index];
      if (!opponent || !isOpponentUnlocked(index, ladder.clearedCount)) return;
      startMatch({
        mode: 'single',
        hands: 4,
        target: 100,
        difficulty: ladderDifficulty(opponent),
        rules: {
          players: 2,
          blackAces: false,
          doubleRedFive: true,
          zeroScoreBonus: true,
          rotateLeader: false,
        },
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

  const humanTurn = state ? state.turn === HUMAN : false;
  const waitingOnHuman =
    humanTurn && (state?.phase === 'play' || state?.phase === 'pick_play' || state?.phase === 'pick_flip');

  useEffect(() => {
    if (paused || state?.phase !== 'flip') return;
    const timer = setTimeout(() => setState((current) => (current ? flip(current) : current)), FLIP_DELAY);
    return () => clearTimeout(timer);
  }, [paused, state]);

  useEffect(() => {
    if (paused || !state || state.turn === HUMAN || state.phase === 'over' || state.phase === 'flip') return;
    const timer = setTimeout(() => {
      setState((current) => {
        if (!current || current.turn === HUMAN) return current;
        const info = difficultyInfo(current.difficulty);
        const person = personalityForSeat(current.turn, current.seatPersonalities)?.id ?? null;

        if (current.phase === 'pick_play' || current.phase === 'pick_flip') {
          const options = capturableBy(current.pending!, current.table);
          const picked = chooseCaptureTarget(
            current,
            current.pending!,
            options,
            info.captureBlunderRate,
            person,
          );
          return choosePick(current, picked.id);
        }

        const move = chooseMove(current, info.brain, info.captureBlunderRate, person);
        return applyPlay(current, move.card, move.taken);
      });
    }, CPU_DELAY);
    return () => clearTimeout(timer);
  }, [paused, state]);

  // Juice: react to new log entries with capture anim, +紅點 popups, and milestone callouts.
  useEffect(() => {
    if (!state) return;
    if (state.log.length <= prevLogLen.current) {
      prevLogLen.current = state.log.length;
      return;
    }
    const last = state.log[state.log.length - 1];
    prevLogLen.current = state.log.length;
    if (!last) return;

    const feltEl = () => feltRef.current;

    if (last.taken) {
      setCaptureBurst((n) => n + 1);
      const pts = last.points;
      const flashy = isFlashyCapture(last.played, last.taken, state.rules.blackAces);
      const isAce = last.played.rank === 1 || last.taken.rank === 1;
      const isRedHeartAce =
        (last.played.suit === 'hearts' && last.played.rank === 1) ||
        (last.taken.suit === 'hearts' && last.taken.rank === 1);
      const isRedAce =
        (isRed(last.played) && last.played.rank === 1) ||
        (isRed(last.taken) && last.taken.rank === 1);
      const isRedFive =
        (isRed(last.played) && last.played.rank === 5) ||
        (isRed(last.taken) && last.taken.rank === 5);
      const isRedNine =
        (isRed(last.played) && last.played.rank === 9) ||
        (isRed(last.taken) && last.taken.rank === 9);
      const isToolConversion =
        pointsOf(last.played, state.rules.blackAces) === 0 &&
        pointsOf(last.taken, state.rules.blackAces) > 0;

      // Only the same player's hand capture and pile capture form a double.
      const previous = state.log.at(-2);
      const nextCombo = last.source === 'pile' && previous?.by === last.by && previous.taken ? 2 : 1;
      const prevHadRedFive =
        previous?.by === last.by &&
        Boolean(previous.taken) &&
        ((isRed(previous.played) && previous.played.rank === 5) ||
          (Boolean(previous.taken) && isRed(previous.taken!) && previous.taken!.rank === 5));
      const bothRedFivesNow =
        isRed(last.played) && last.played.rank === 5 && isRed(last.taken) && last.taken.rank === 5;
      const isDoubleRedFive = bothRedFivesNow || (nextCombo === 2 && isRedFive && prevHadRedFive);
      const actorName = seatNames[last.by] ?? SEAT_NAMES[last.by];
      const now = Date.now();

      // Floating +紅點 popup for every scoring capture
      if (pts > 0) {
        setFloatingScore({
          points: pts,
          label: last.by === HUMAN ? `+${pts} 紅點` : `${actorName} +${pts}`,
          tone: isRedAce || isAce || pts >= 20 ? 'crimson' : isRedNine || isRedFive ? 'gold' : 'jade',
          key: now,
        });
      }

      // Keep routine captures on the felt so the next choice stays visible.
      if (last.by === HUMAN && flashy && !prefersReducedMotion() && state.phase !== 'over') {
        setActiveStrike({
          id: now,
          played: last.played,
          target: last.taken,
          points: pts,
          by: last.by,
          byName: actorName,
          isAce,
          isRedFive,
          isRedNine,
          combo: nextCombo,
          isToolConversion,
          blackAces: state.rules.blackAces,
        });
      }

      // Celebratory milestone callout bursts
      if (isDoubleRedFive) {
        setCallout({
          text: '五大喜・過紅五！',
          subtext: `${actorName} 雙紅五入袋`,
          badge: 'badges/badge-big-five.jpg',
          tone: 'crimson',
          key: now,
        });
        playImpact(1);
        playGoal();
      } else if (isRedHeartAce) {
        setCallout({
          text: `紅桃A 天王入袋！+${pts}`,
          subtext: `${actorName} ${cardLabel(last.played)} 碰 ${cardLabel(last.taken)}`,
          badge: 'badges/badge-red-ace.jpg',
          tone: 'crimson',
          key: now,
        });
        playImpact(1);
        playGoal();
      } else if (isRedAce || (isAce && state.rules.blackAces)) {
        setCallout({
          text: `搶 A 天王！+${pts}`,
          subtext: `${actorName} 合十奪大分`,
          badge: 'badges/badge-red-ace.jpg',
          tone: 'crimson',
          key: now,
        });
        playImpact(Math.min(1, pts / 35));
        playGoal();
      } else if (nextCombo === 2) {
        playCombo(nextCombo);
        setCallout({
          text: `合十大吃・${actorName} 連撿！`,
          subtext: pts > 0 ? `本手 +${pts} 紅點` : '連手清牌',
          badge: isRedNine ? 'badges/badge-golden-nine.jpg' : 'badges/badge-match-ten.jpg',
          tone: 'gold',
          key: now,
        });
      } else if (isRedFive) {
        setCallout({
          text: `五大喜・收紅五 +${pts}`,
          subtext: `${actorName} 拿下關鍵紅 5`,
          badge: 'badges/badge-big-five.jpg',
          tone: 'crimson',
          key: now,
        });
        playCapture();
      } else if (isRedNine && pts >= 10) {
        setCallout({
          text: `黃金九・合十 +${pts}`,
          subtext: `${actorName} 掌金鑰紅 9`,
          badge: 'badges/badge-golden-nine.jpg',
          tone: 'gold',
          key: now,
        });
        playCapture();
      } else if (flashy) {
        setCallout({
          text: pts >= 20 ? `合十大吃！+${pts}` : `撿紅點 +${pts}`,
          subtext: isToolConversion ? '以黑換紅妙手' : undefined,
          badge: isToolConversion ? 'badges/badge-tool-conversion.jpg' : 'badges/badge-match-ten.jpg',
          tone: isToolConversion ? 'jade' : 'gold',
          key: now,
        });
        playImpact(Math.min(1, pts / 40));
        if (pts >= 20) playGoal();
        else playCapture();
      } else if (isToolConversion && pts >= 10) {
        setCallout({
          text: `以黑換紅！+${pts}`,
          subtext: `${actorName} 零分牌巧奪紅點`,
          badge: 'badges/badge-tool-conversion.jpg',
          tone: 'jade',
          key: now,
        });
        playCapture();
      } else {
        playCapture();
      }

      // Presentation juice only — does not change scores or rules.
      if (flashy || nextCombo >= 2 || isDoubleRedFive) {
        haptic(nextCombo >= 2 ? 'combo' : 'impact');
        particles('burst', { el: feltEl(), strength: flashy || isDoubleRedFive ? 1 : 0.75 });
        // Trigger felt shake on capture burst without remounting the felt node.
        pendingFeltShake.current = 0.45;
      } else {
        haptic('place');
        particles('sparkle', { el: feltEl() });
      }
      playScore();
    } else {
      if (isFlashyDiscard(last.played, null, state.rules.blackAces)) {
        setCallout({ text: `丟出 ${cardLabel(last.played)}`, tone: 'gold', key: Date.now() });
      }
      playCard();
      playCardSlide();
      haptic('tap');
      particles('dust', { el: feltEl() });
    }
  }, [state, seatNames]);

  // Apply felt shake smoothly without remounting the `.pr-felt` node.
  useEffect(() => {
    if (!captureBurst || pendingFeltShake.current <= 0) return;
    const intensity = pendingFeltShake.current;
    pendingFeltShake.current = 0;
    shake(feltRef.current, intensity);
  }, [captureBurst]);

  const result = useMemo(() => (state?.phase === 'over' ? outcome(state) : null), [state]);

  useEffect(() => {
    if (!result || !state || !match || handRecorded.current) return;
    if (match.phase !== 'playing') return;
    handRecorded.current = true;

    if (!resultSoundPlayed.current) {
      resultSoundPlayed.current = true;
      if (result.result === 'win') {
        playWin();
        haptic('win');
        particles('confetti', { el: feltRef.current, strength: 1.1 });
      } else if (result.result === 'loss') {
        playLose();
      }
    }

    const nextMatch = applyHandResult(match, result, state.seedCode);
    setMatch(nextMatch);
    if (nextMatch.phase === 'matchOver') clearSavedMatch();
    else setSaveFailed(!saveMatch(nextMatch));
    setReview(buildHandReview(state, result));

    setStats((prev) => {
      let next = recordHandResult(
        prev,
        result.result,
        result.scores[HUMAN],
        result.deltas[HUMAN],
        result.qualified.includes(HUMAN),
        result.doubleRedFiveSeat === HUMAN,
        result.zeroScoreSeat === HUMAN,
      );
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

  const pickPending = state?.phase === 'pick_play' || state?.phase === 'pick_flip';
  const targets = useMemo(() => {
    if (!state) return [];
    if (pickPending && humanTurn) return capturableBy(state.pending!, state.table);
    return selected ? capturableBy(selected, state.table) : [];
  }, [state, selected, pickPending, humanTurn]);

  const activeHoverCard =
    !pickPending && humanTurn && state?.phase === 'play' && hoveredHandCard
      ? state.hands[HUMAN].some((c) => c.id === hoveredHandCard.id)
        ? hoveredHandCard
        : null
      : null;

  const previewTargets = useMemo(() => {
    if (!state || !activeHoverCard) return [];
    return capturableBy(activeHoverCard, state.table);
  }, [state, activeHoverCard]);

  const earnedHandMilestones = useMemo(() => {
    const earned = new Set<MilestoneId>();
    if (!state) return earned;
    const blackAces = state.rules.blackAces;
    for (let i = 0; i < state.log.length; i++) {
      const entry = state.log[i];
      if (entry.by !== HUMAN || !entry.taken) continue;
      const cards = [entry.played, entry.taken];
      if (
        cards.some(
          (c) => (isRed(c) && c.rank === 1) || (blackAces && c.rank === 1),
        )
      ) {
        earned.add('red-ace');
      }
      if (entry.points >= 20) {
        earned.add('match-ten');
      }
      const prev = i > 0 ? state.log[i - 1] : null;
      if (entry.source === 'pile' && prev?.by === HUMAN && prev.taken) {
        earned.add('match-ten');
        earned.add('golden-nine');
      }
      if (cards.some((c) => isRed(c) && c.rank === 9)) {
        earned.add('golden-nine');
      }
      if (cards.some((c) => isRed(c) && c.rank === 5)) {
        earned.add('big-five');
      }
      if (
        pointsOf(entry.played, blackAces) === 0 &&
        pointsOf(entry.taken, blackAces) > 0
      ) {
        earned.add('tool-conversion');
      }
    }
    return earned;
  }, [state]);

  useEffect(() => {
    if (!waitingOnHuman || pickPending) {
      setHoveredHandCard(null);
    }
  }, [waitingOnHuman, pickPending]);

  const pushHistory = useCallback((snapshot: GameState) => {
    setHistory((prev) => [...prev, snapshot]);
  }, []);

  const commit = useCallback(
    (card: Card, target?: Card, forceDiscard = false) => {
      if (!state || state.phase !== 'play' || state.turn !== HUMAN) return;
      const played = playHandCard(state, card.id, forceDiscard);
      if (played === state) return;
      pushHistory(state);
      setState(played.phase === 'pick_play' && target ? choosePick(played, target.id) : played);
      setSelected(null);
      setHoveredHandCard(null);
      setHint(null);
    },
    [state, pushHistory],
  );

  const onHandCard = useCallback(
    (card: Card) => {
      if (!state || state.phase !== 'play' || !humanTurn) return;
      playCardSlide();
      if (hasResonanceWithTable(card, state.table, state.rules.blackAces)) {
        playResonancePing();
      }
      const options = capturableBy(card, state.table);
      setHint(null);

      if (selected?.id === card.id) {
        if (options.length > 1) return;
        commit(card, options[0]);
        return;
      }
      setSelected(card);
    },
    [commit, humanTurn, selected, state],
  );

  const onTableCard = useCallback(
    (card: Card) => {
      if (!state || !humanTurn) return;
      if (!targets.some((t) => t.id === card.id)) return;
      playCardSlide();
      if (pickPending) {
        pushHistory(state);
        setState((current) => (current ? choosePick(current, card.id) : current));
        setSelected(null);
        setHoveredHandCard(null);
        setHint(null);
        return;
      }
      if (selected) commit(selected, card);
    },
    [commit, humanTurn, pickPending, pushHistory, selected, state, targets],
  );

  const canUndo =
    Boolean(state) &&
    history.length > 0 &&
    waitingOnHuman &&
    state!.phase !== 'over' &&
    state!.phase !== 'flip';

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState(prev);
    setActiveStrike(null);
    setCallout(null);
    setFloatingScore(null);
    setSelected(null);
    setHoveredHandCard(null);
    setHint(null);
    prevLogLen.current = prev.log.length;
  }, [canUndo, history]);

  const handleHint = useCallback(() => {
    if (!state || !waitingOnHuman) return;
    const advice = advise(state);
    if (pickPending) {
      setHint({ handId: null, tableId: advice.taken?.id ?? null, reason: advice.reason });
      return;
    }
    if (advice.card) setSelected(advice.card);
    setHint({
      handId: advice.card?.id ?? null,
      tableId: advice.taken?.id ?? null,
      reason: advice.reason,
    });
  }, [pickPending, state, waitingOnHuman]);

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
        ladderOpponentId: null,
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

  useEffect(() => {
    if (!callout) return;
    const timer = setTimeout(() => setCallout(null), 1500);
    return () => clearTimeout(timer);
  }, [callout]);

  useEffect(() => {
    if (!floatingScore) return;
    const timer = setTimeout(() => setFloatingScore(null), 1300);
    return () => clearTimeout(timer);
  }, [floatingScore]);

  const tacticalRadar = useMemo(
    () => (state ? analyzeKeyCardsRadar(state) : []),
    [state],
  );

  const scoreLeverage = useMemo(
    () => (state ? analyzeScoreLeverage(state) : null),
    [state],
  );

  const handProjections = useMemo(
    () => (state ? projectHandOptions(state) : []),
    [state],
  );

  const opponentThreats = useMemo(
    () => (state ? analyzeOpponentThreats(state, match, seatNames) : []),
    [state, match, seatNames],
  );

  const grandmasterWisdom = useMemo(
    () => (state && scoreLeverage ? getGrandmasterWisdom(state, scoreLeverage) : null),
    [state, scoreLeverage],
  );

  const momentum = useMemo(
    () => (state && scoreLeverage ? computeMomentumMetrics(state, scoreLeverage) : null),
    [state, scoreLeverage],
  );

  // Danger Sonar: pulse low-frequency sonar when high-value cards exist on table
  useEffect(() => {
    if (state && scoreLeverage && scoreLeverage.dangerCardsOnTable > 0 && state.phase !== 'over') {
      playDangerSonar();
    }
  }, [state, scoreLeverage]);

  useEffect(() => {
    if (paused || !state || !waitingOnHuman) return;

    const onKeyDown = (e: KeyboardEvent) => {
      // One physical press performs one action; browser shortcuts keep their native behavior.
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const shortcutTarget = e.target instanceof HTMLElement ? e.target : null;
      if (shortcutTarget?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if ((e.key === ' ' || e.key === 'Enter') && shortcutTarget?.closest('button, a, [role="button"]')) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      const key = e.key.toLowerCase();

      // A pile choice belongs to the table, not the remaining hand.
      if (pickPending && ['a', 'd', 'arrowleft', 'arrowright'].includes(key)) return;

      // Hand card navigation: A / ArrowLeft / D / ArrowRight
      if (key === 'a' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const hand = state.hands[HUMAN];
        if (hand.length === 0) return;
        if (!selected) {
          setSelected(hand[0]);
          return;
        }
        const currentIndex = hand.findIndex((c) => c.id === selected.id);
        const nextIndex = currentIndex <= 0 ? hand.length - 1 : currentIndex - 1;
        setSelected(hand[nextIndex]);
        setHint(null);
        return;
      }

      if (key === 'd' || e.key === 'ArrowRight') {
        e.preventDefault();
        const hand = state.hands[HUMAN];
        if (hand.length === 0) return;
        if (!selected) {
          setSelected(hand[0]);
          return;
        }
        const currentIndex = hand.findIndex((c) => c.id === selected.id);
        const nextIndex = currentIndex >= hand.length - 1 ? 0 : currentIndex + 1;
        setSelected(hand[nextIndex]);
        setHint(null);
        return;
      }

      // Space / Enter to commit or pick
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (pickPending) {
          const options = capturableBy(state.pending!, state.table);
          if (options.length > 0) {
            const best = [...options].sort(
              (a, b) =>
                pointsOf(b, state.rules.blackAces) -
                pointsOf(a, state.rules.blackAces),
            )[0];
            pushHistory(state);
            setState((current) => (current ? choosePick(current, best.id) : current));
            setSelected(null);
            setHint(null);
          }
          return;
        }

        if (state.phase === 'play') {
          if (selected) {
            const options = capturableBy(selected, state.table);
            if (options.length === 1) {
              commit(selected, options[0]);
            } else if (options.length === 0) {
              commit(selected);
            } else {
              setCallout({ text: '請按 1～4 鍵或點選桌上吃牌目標', key: Date.now() });
            }
          } else {
            const hand = state.hands[HUMAN];
            if (hand.length > 0) setSelected(hand[0]);
          }
          return;
        }
      }

      // 1 ~ 9
      const num = parseInt(e.key, 10);
      if (!isNaN(num) && num >= 1 && num <= 9) {
        if (pickPending) {
          const options = capturableBy(state.pending!, state.table);
          const target = options[num - 1];
          if (target) {
            e.preventDefault();
            pushHistory(state);
            setState((current) => (current ? choosePick(current, target.id) : current));
            setSelected(null);
            setHint(null);
          }
          return;
        }

        if (selected && targets.length > 1) {
          const target = targets[num - 1];
          if (target) {
            e.preventDefault();
            commit(selected, target);
          }
          return;
        }

        const hand = state.hands[HUMAN];
        const card = hand[num - 1];
        if (card && state.phase === 'play') {
          e.preventDefault();
          onHandCard(card);
        }
        return;
      }

      // Hint: H or ?
      if (key === 'h' || e.key === '?') {
        e.preventDefault();
        handleHint();
        return;
      }

      // Undo: Z or U
      if (key === 'z' || key === 'u') {
        if (canUndo) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }

      // Deselect or close lore modal: Escape
      if (e.key === 'Escape') {
        e.preventDefault();
        setSelected(null);
        setHint(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canUndo,
    commit,
    handleHint,
    handleUndo,
    onHandCard,
    pickPending,
    pushHistory,
    paused,
    selected,
    state,
    targets,
    waitingOnHuman,
  ]);

  if (screen === 'setup') {
    return (
      <>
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
        />
        {showLore && (
          <OriginLoreModal dossier={PICK_RED_LORE} onClose={() => setShowLore(false)} />
        )}
      </>
    );
  }

  if (!match) return <div />;

  const showReview = Boolean(review && match.phase !== 'playing');
  const info = state ? difficultyInfo(state.difficulty) : difficultyInfo(match.config.difficulty);
  const par = state
    ? parScore(state.rules.players, state.rules.blackAces)
    : parScore(match.config.rules.players, match.config.rules.blackAces);
  const deckTotal =
    TOTAL_POINTS + (match.config.rules.blackAces ? BLACK_ACE_POINTS : 0);
  const ladderOpp = match.config.ladderOpponentId
    ? opponentById(match.config.ladderOpponentId)
    : null;

  return (
    <div className="min-h-screen flex flex-col items-center px-2 sm:px-4 pb-8 pt-14">
      <BackToMenu
        onBackToTitle={() => {
          setActiveStrike(null);
          setResumeAvailable(Boolean(loadMatch()));
          setScreen('setup');
          setMatch(null);
          setState(null);
        }}
      />

      <div className="w-full max-w-7xl flex flex-col items-center">
        {saveFailed && <p role="alert" className="text-sm text-amber-200">無法儲存進度，離開牌桌後可能無法續局。</p>}
        {/* 茶閣頂部標題列 */}
        <header className="w-full max-w-6xl flex items-center justify-between py-2.5 px-3.5 sm:px-5 mb-3 rounded-2xl pr-salon-banner">
          <div className="flex items-center gap-2.5">
            <span
              className="pr-seal-stamp w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black text-amber-100 shrink-0"
              aria-hidden="true"
            >
              紅
            </span>
            <div>
              <h2 className="text-xs sm:text-sm font-black text-amber-100 leading-tight tracking-wide">
                撿紅點 · 台灣茶閣推弈沙龍
              </h2>
              <span className="text-[10px] text-amber-200/65 hidden sm:inline">
                硃砂漆韻 · 翡翠錦檯 · 實時合十牌情透視
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLore(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-400/35 bg-rose-950/55 hover:bg-rose-900/65 text-xs font-bold text-amber-100 transition-colors touch-manipulation min-h-[44px]"
              aria-label="由來與規則圖鑑"
              title="由來與規則圖鑑"
            >
              <span>📜</span>
              <span>由來與規則</span>
            </button>
            <button
              type="button"
              onClick={() => setShowWings((prev) => !prev)}
              className="hidden lg:flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-400/25 bg-emerald-950/55 hover:bg-emerald-900/60 text-xs font-bold text-amber-100/90 transition-colors min-h-[40px]"
            >
              <span>{showWings ? '收合雙翼' : '展開雙翼'}</span>
            </button>
          </div>
        </header>

        {/* 雙翼響應式佈局主容器 */}
        <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4 xl:gap-6">
          {/* 左翼：勝勢天秤與牌情雷達 (Desktop) */}
          {showWings && scoreLeverage && (
            <div className="hidden lg:block">
              <TacticalLeftWing
                leverage={scoreLeverage}
                radar={tacticalRadar}
                projections={handProjections}
                selectedCard={selected}
                onSelectHandCard={onHandCard}
                onTargetClick={onTableCard}
                momentum={momentum}
              />
            </div>
          )}

          {/* 中央主牌桌 */}
          <main className="w-full max-w-2xl flex flex-col gap-2.5 sm:gap-3">
            {ladderOpp && (
              <div className="pr-parlor-glass-crimson flex items-center justify-between gap-3 px-3.5 py-2 rounded-2xl">
                <div className="flex items-center gap-2.5">
                  {ladderOpp.avatar && (
                    <div className="pr-avatar-ring shrink-0">
                      <img
                        src={publicAssetUrl(ladderOpp.avatar)}
                        alt={ladderOpp.name}
                        className="w-9 h-9 rounded-full object-cover block"
                      />
                    </div>
                  )}
                  <div>
                    <span className="text-xs font-black text-amber-200">挑戰 {ladderOpp.name}</span>
                    <span className="text-[11px] text-amber-100/70 ml-2">{ladderOpp.tagline}</span>
                  </div>
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-200 border border-amber-400/35 font-bold">
                  {PLAY_STYLE_LABEL[ladderOpp.style]}
                </span>
              </div>
            )}
            <MatchScoreboard match={match} progress={matchProgressLabel(match)} />

            {/* 行動端戰術速報條 (Mobile) */}
            {scoreLeverage && grandmasterWisdom && (
              <TacticalMobileTicker
                onDrawerChange={setDrawerOpen}
                leverage={scoreLeverage}
                radar={tacticalRadar}
                projections={handProjections}
                threats={opponentThreats}
                wisdom={grandmasterWisdom}
                match={match}
                selectedCard={selected}
                onSelectHandCard={onHandCard}
                onTargetClick={onTableCard}
                momentum={momentum}
                earnedMilestones={earnedHandMilestones}
              />
            )}

            {state && (
              <>
                <div className="flex items-stretch justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <ScoreBar state={state} par={par} deckTotal={deckTotal} seatNames={seatNames} />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="復原"
                      onClick={handleUndo}
                      disabled={!canUndo}
                      className="pr-parlor-glass min-h-[44px] min-w-[44px] px-2.5 rounded-xl hover:border-amber-300/60 disabled:opacity-40 touch-manipulation text-xs sm:text-sm font-bold text-amber-100 flex items-center justify-center gap-1 transition-colors"
                      title="復原 (Z)"
                    >
                      <span>復原</span>
                      <kbd aria-hidden="true" className="text-[10px] text-amber-200/60 font-mono hidden sm:inline">Z</kbd>
                    </button>
                    <button
                      type="button"
                      aria-label="提示"
                      onClick={handleHint}
                      disabled={!waitingOnHuman}
                      className="pr-parlor-glass min-h-[44px] min-w-[44px] px-2.5 rounded-xl hover:border-amber-300/60 disabled:opacity-40 touch-manipulation text-xs sm:text-sm font-bold text-amber-100 flex items-center justify-center gap-1 transition-colors"
                      title="提示 (H)"
                    >
                      <span>提示</span>
                      <kbd aria-hidden="true" className="text-[10px] text-amber-200/60 font-mono hidden sm:inline">H</kbd>
                    </button>
                  </div>
                </div>

                <div className="order-last flex flex-col gap-2 sm:order-none" aria-label="對手得分牌" role="group">
                  {state.hands.map((_, seat) =>
                    seat === HUMAN ? null : (
                      <Pile
                        key={seat}
                        name={seatNames[seat] ?? SEAT_NAMES[seat]}
                        personality={
                          ladderOpp && seat === 1
                            ? ladderOpp.tagline
                            : seatHintBlurb(state, seat)
                        }
                        cards={state.captured[seat]}
                        count={state.hands[seat].length}
                        blackAces={state.rules.blackAces}
                        active={state.turn === seat && state.phase !== 'over'}
                        avatar={avatarForSeat(seat, ladderOpp)}
                      />
                    ),
                  )}
                </div>

                {stats.wins + stats.losses + stats.draws === 0 && showPairingTip && (
                  <div className="pr-parlor-glass-jade flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-xs text-amber-100">
                    <div className="flex items-center gap-1.5">
                      <span>💡</span>
                      <span>新手秘訣：9 配 A、10 起同點對，黑牌無分純作工具</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPairingTip(false)}
                      className="text-amber-300/80 hover:text-amber-100 text-sm px-1 leading-none touch-manipulation"
                      aria-label="關閉提示"
                    >
                      ✕
                    </button>
                  </div>
                )}

                <section
                  ref={feltRef}
                  data-pr-felt="1"
                  className={`pr-felt rounded-2xl p-3 sm:p-4 relative overflow-hidden ${captureBurst ? 'pr-felt-flash' : ''}`}
                  style={feltBackgroundStyle()}
                  aria-label="桌面"
                >
                  {captureBurst > 0 && (
                    <div
                      key={captureBurst}
                      className="pr-felt-flash pointer-events-none absolute inset-0 rounded-2xl z-0"
                      aria-hidden="true"
                    />
                  )}

                  {/* Celebratory Callout Burst Overlay */}
                  {callout && (
                    <div
                      key={callout.key}
                      className="pr-callout pointer-events-none absolute inset-x-0 top-2.5 z-20 flex justify-center px-3"
                    >
                      <div className="relative flex items-center gap-2 rounded-full px-3.5 py-1.5 shadow-2xl border border-amber-200/75 backdrop-blur-md"
                        style={{
                          background:
                            callout.tone === 'crimson'
                              ? 'linear-gradient(135deg, rgba(159, 18, 57, 0.94), rgba(88, 12, 26, 0.96))'
                              : callout.tone === 'jade'
                                ? 'linear-gradient(135deg, rgba(6, 95, 70, 0.94), rgba(15, 45, 36, 0.96))'
                                : 'linear-gradient(135deg, rgba(180, 83, 9, 0.94), rgba(120, 42, 12, 0.96))',
                        }}
                      >
                        <span
                          className="pr-callout-burst-ring pointer-events-none absolute inset-0 rounded-full border-2 border-amber-300/80"
                          aria-hidden="true"
                        />
                        {callout.badge && (
                          <div className="pr-badge-ring shrink-0">
                            <img
                              src={publicAssetUrl(callout.badge)}
                              alt=""
                              aria-hidden="true"
                              className="w-7 h-7 rounded-full object-cover block"
                            />
                          </div>
                        )}
                        <div className="flex flex-col leading-tight">
                          <span className="text-xs sm:text-sm font-black tracking-wide text-amber-100 drop-shadow">
                            {callout.text}
                          </span>
                          {callout.subtext && (
                            <span className="text-[10px] font-semibold text-amber-200/85">
                              {callout.subtext}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Floating +紅點 Score Popup */}
                  {floatingScore && (
                    <div
                      key={floatingScore.key}
                      className="pr-float-score pointer-events-none absolute inset-x-0 bottom-5 z-20 flex justify-center"
                      aria-hidden="true"
                    >
                      <span
                        className={`px-3.5 py-1 rounded-full font-mono text-base sm:text-lg font-black tabular-nums tracking-tight border shadow-xl ${
                          floatingScore.tone === 'crimson'
                            ? 'bg-rose-950/90 text-amber-200 border-amber-300/80 drop-shadow-[0_2px_12px_rgba(244,63,94,0.8)]'
                            : floatingScore.tone === 'gold'
                              ? 'bg-amber-950/90 text-amber-200 border-amber-300/80 drop-shadow-[0_2px_12px_rgba(251,191,36,0.75)]'
                              : 'bg-emerald-950/90 text-emerald-200 border-emerald-300/75 drop-shadow-[0_2px_10px_rgba(52,211,153,0.7)]'
                        }`}
                      >
                        {floatingScore.label}
                      </span>
                    </div>
                  )}

                  <div className="relative z-10 flex items-center justify-between mb-2.5 text-xs text-amber-100/75">
                    <span className="px-2 py-0.5 rounded-full bg-black/30 border border-amber-300/20 font-medium tabular-nums">
                      桌面 {state.table.length} 張
                    </span>
                    <span className="flex items-center gap-2 px-2 py-0.5 rounded-full bg-black/30 border border-amber-300/20 font-medium tabular-nums">
                      牌庫 {state.pile.length}
                      <span className="hidden sm:block"><CardBack size="sm" /></span>
                    </span>
                  </div>

                  <div className="relative z-10 flex flex-wrap gap-2.5 justify-center min-h-[5.5rem] py-1">
                    {state.table.length === 0 && (
                      <p className="text-amber-100/45 text-sm self-center py-6">桌面已清空</p>
                    )}
                    {state.table.map((card) => {
                      const isTarget = humanTurn && targets.some((t) => t.id === card.id);
                      const isMatchPreview =
                        !isTarget && humanTurn && previewTargets.some((t) => t.id === card.id);
                      const targetIndex = isTarget ? targets.findIndex((t) => t.id === card.id) + 1 : undefined;
                      const isHinted = hint?.tableId === card.id;
                      const dangerType = getDangerCardType(card, state.rules.blackAces);
                      const hasResonance = state.hands[HUMAN].some((hc) =>
                        hasResonanceWithTable(hc, [card], state.rules.blackAces),
                      );
                      const matchingSourceCard = isTarget
                        ? pickPending
                          ? state.pending
                          : selected
                        : isMatchPreview
                          ? activeHoverCard
                          : null;
                      const matchPoints = matchingSourceCard
                        ? pointsOf(matchingSourceCard, state.rules.blackAces) +
                          pointsOf(card, state.rules.blackAces)
                        : undefined;
                      const softDimmed =
                        !selected &&
                        !pickPending &&
                        Boolean(activeHoverCard) &&
                        previewTargets.length > 0 &&
                        !isMatchPreview;

                      return (
                        <CardView
                          key={card.id}
                          card={card}
                          blackAces={state.rules.blackAces}
                          target={isTarget}
                          matchPreview={isMatchPreview}
                          matchPoints={matchPoints}
                          targetIndex={targets.length > 1 ? targetIndex : undefined}
                          hinted={isHinted}
                          dangerType={dangerType}
                          resonance={hasResonance}
                          landed={state.spotlight.includes(card.id)}
                          dimmed={(Boolean(selected) || pickPending) && !isTarget}
                          softDimmed={softDimmed}
                          onClick={isTarget ? () => onTableCard(card) : undefined}
                        />
                      );
                    })}
                  </div>
                </section>

                <Status
                  state={state}
                  selected={selected}
                  targets={targets}
                  last={state.log[state.log.length - 1]}
                  humanTurn={humanTurn}
                  hintReason={hint?.reason ?? null}
                  difficultyLabel={info.label}
                  seatNames={seatNames}
                />

                <section aria-label="你的手牌" className="pr-hand relative">
                  <div className="flex flex-wrap gap-x-1.5 gap-y-3 justify-center">
                    {state.hands[HUMAN].map((card, idx) => {
                      const hasResonance = hasResonanceWithTable(card, state.table, state.rules.blackAces);
                      return (
                        <CardView
                          key={card.id}
                          card={card}
                          blackAces={state.rules.blackAces}
                          selected={selected?.id === card.id}
                          hinted={hint?.handId === card.id}
                          resonance={hasResonance}
                          dimmed={pickPending}
                          hotkeyBadge={idx < 9 ? `${idx + 1}` : undefined}
                          onClick={waitingOnHuman && !pickPending ? () => onHandCard(card) : undefined}
                          onHoverStart={
                            waitingOnHuman && !pickPending
                              ? () => setHoveredHandCard(card)
                              : undefined
                          }
                          onHoverEnd={() =>
                            setHoveredHandCard((cur) => (cur?.id === card.id ? null : cur))
                          }
                        />
                      );
                    })}
                  </div>
                  <div className="mt-1.5 hidden sm:flex items-center justify-center gap-2 text-[10px] text-amber-100/50">
                    <span>懸停預覽合十目標</span>
                    <span>·</span>
                    <span>導航：<kbd className="px-1 py-0.5 rounded bg-stone-900 border border-amber-400/20 text-amber-200">A</kbd> <kbd className="px-1 py-0.5 rounded bg-stone-900 border border-amber-400/20 text-amber-200">D</kbd></span>
                    <span>·</span>
                    <span>出牌：<kbd className="px-1 py-0.5 rounded bg-stone-900 border border-amber-400/20 text-amber-200">Space</kbd></span>
                  </div>
                </section>

                {selected && targets.length === 0 && humanTurn && state.phase === 'play' && (
                  <button
                    type="button"
                    onClick={() => commit(selected)}
                    className="mx-auto min-h-[44px] rounded-xl bg-gradient-to-r from-amber-600 to-rose-700 hover:from-amber-500 hover:to-rose-600 border border-amber-300/40 px-5 font-bold text-amber-50 shadow-lg flex items-center gap-2 touch-manipulation transition-all"
                  >
                    <span>打出 {cardLabel(selected)}（撿不到，留在桌上）</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-black/30 text-amber-100 text-xs font-mono">Space</kbd>
                  </button>
                )}

                {selected && targets.length > 0 && humanTurn && state.phase === 'play' && state.rules.allowStrategicDiscard && (
                  <div className="flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => commit(selected, undefined, true)}
                      className="min-h-[44px] rounded-xl bg-amber-800/80 hover:bg-amber-700/90 text-amber-100 px-4 py-2 text-sm font-bold shadow-lg border border-amber-400/40 flex items-center gap-2 touch-manipulation transition-colors"
                    >
                      <span>策略棄牌（不吃牌，直接留在桌上）</span>
                    </button>
                  </div>
                )}

                {pickPending && state.phase === 'pick_play' && humanTurn && state.rules.allowStrategicDiscard && (
                  <div className="flex justify-center mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        pushHistory(state);
                        setState((current) => (current ? choosePick(current, null) : current));
                        setSelected(null);
                        setHoveredHandCard(null);
                        setHint(null);
                      }}
                      className="min-h-[44px] rounded-xl bg-amber-800/80 hover:bg-amber-700/90 text-amber-100 px-4 py-2 text-sm font-bold shadow-lg border border-amber-400/40 flex items-center gap-2 touch-manipulation transition-colors"
                    >
                      <span>策略棄牌（放棄吃牌，直接留在桌上）</span>
                    </button>
                  </div>
                )}

                <Pile
                  name={seatNames[HUMAN]}
                  personality=""
                  cards={state.captured[HUMAN]}
                  count={state.hands[HUMAN].length}
                  blackAces={state.rules.blackAces}
                  active={humanTurn && state.phase !== 'over'}
                  avatar={avatarForSeat(HUMAN, ladderOpp)}
                  isHuman
                />
              </>
            )}
          </main>

          {/* 右翼：對手戰情與大師錦囊 (Desktop) */}
          {showWings && grandmasterWisdom && (
            <div className="hidden lg:block">
              <TacticalRightWing
                threats={opponentThreats}
                wisdom={grandmasterWisdom}
                match={match}
                earnedMilestones={earnedHandMilestones}
              />
            </div>
          )}
        </div>
      </div>

      {showReview && review && (
        <HandReviewPanel
          review={review}
          match={match}
          matchOver={match.phase === 'matchOver'}
          onContinue={continueAfterReview}
          onSetup={() => {
            setScreen('setup');
            setResumeAvailable(Boolean(loadMatch()));
          }}
          shareLabel={
            match.config.mode === 'daily'
              ? shareCopied
                ? '已複製分享文案'
                : '複製分享'
              : null
          }
          onShare={match.config.mode === 'daily' ? handleDailyShare : null}
          seatNames={seatNames}
          earnedMilestones={earnedHandMilestones}
        />
      )}

      {activeStrike && (
        <Match10StrikeOverlay
          strike={activeStrike}
          key={activeStrike.id}
          onComplete={endStrike}
        />
      )}

      {showLore && (
        <OriginLoreModal dossier={PICK_RED_LORE} onClose={() => setShowLore(false)} />
      )}
    </div>
  );
}

function ScoreBar({
  state,
  par,
  deckTotal,
  seatNames = SEAT_NAMES,
}: {
  state: GameState;
  par: number;
  deckTotal: number;
  seatNames?: string[];
}): React.ReactElement {
  const scores = state.hands.map((_, seat) => score(state, seat));
  const myPoints = scores[HUMAN] ?? 0;
  const passed = myPoints > par;
  const toPass = Math.max(0, Math.ceil(par - myPoints + (Number.isInteger(par) ? 1 : 0)));
  const parMarkerPct = Math.min(96, Math.max(4, (par / deckTotal) * 100));
  const passProgressPct = Math.min(100, Math.max(0, (myPoints / Math.max(1, par)) * 100));

  return (
    <div className="pr-parlor-glass rounded-2xl px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] font-bold tracking-wide text-amber-200/75">紅點收穫</span>
          <span
            className={`font-mono text-xl sm:text-2xl font-black tabular-nums leading-none ${
              passed
                ? 'text-emerald-300 drop-shadow-[0_0_10px_rgba(52,211,153,0.45)]'
                : 'text-amber-200 drop-shadow-[0_0_10px_rgba(244,63,94,0.4)]'
            }`}
          >
            {myPoints}
          </span>
          <span className="text-[11px] font-mono tabular-nums text-amber-100/55">
            / 標準分 {par}
          </span>
          <span
            className={`text-[10px] font-black px-2 py-0.5 rounded-full tabular-nums border ${
              passed
                ? 'bg-emerald-950/85 text-emerald-300 border-emerald-400/50'
                : 'bg-rose-950/80 text-amber-200 border-amber-400/35'
            }`}
          >
            {passed ? '✓ 已過關' : `差 ${toPass} 分過關`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
          {scores.map((points, seat) =>
            seat === HUMAN ? null : (
              <span
                key={seat}
                className="px-2 py-0.5 rounded-full bg-stone-950/60 border border-rose-500/25 text-rose-200"
              >
                {seatNames[seat] ?? SEAT_NAMES[seat]} {points}
                {points > par && ' ✓'}
              </span>
            ),
          )}
        </div>
      </div>

      {/* Live Glowing Crimson-Gold Progress toward Passing Score */}
      <div className="relative h-2.5 rounded-full bg-stone-950/90 border border-amber-300/15 overflow-hidden flex gap-px">
        {scores.map((points, seat) => (
          <div
            key={seat}
            className={`h-full transition-all duration-300 ${
              seat === HUMAN
                ? passed
                  ? 'bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-300 pr-progress-glow'
                  : 'bg-gradient-to-r from-rose-700 via-rose-500 to-amber-400 pr-progress-glow'
                : 'bg-gradient-to-r from-rose-900/90 to-rose-600/80'
            }`}
            style={{ width: `${(points / deckTotal) * 100}%` }}
          />
        ))}
        {/* Passing score gilded threshold notch */}
        <span
          className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-200 shadow-[0_0_8px_rgba(253,230,138,0.95)]"
          style={{ left: `${parMarkerPct}%` }}
          title={`標準分線：${par} 分`}
          aria-hidden="true"
        />
      </div>

      <div className="mt-1 flex items-center justify-between text-[10px] text-amber-100/50 tabular-nums">
        <span>過關進度 {Math.round(passProgressPct)}%</span>
        <span>全場 {deckTotal} 分均分</span>
      </div>
    </div>
  );
}

function Pile({
  name,
  personality,
  cards,
  count,
  blackAces,
  active,
  avatar,
  isHuman = false,
}: {
  name: string;
  personality: string;
  cards: Card[];
  count: number;
  blackAces: boolean;
  active: boolean;
  avatar?: string;
  isHuman?: boolean;
}): React.ReactElement {
  const scoring = cards.filter((card) => isRed(card) || (blackAces && card.rank === 1));
  const points = sumPoints(cards, blackAces);
  return (
    <div
      className={`flex items-center gap-2.5 text-xs rounded-2xl px-3 py-2 transition-all duration-200 ${
        active
          ? 'pr-parlor-glass-crimson ring-2 ring-amber-300/75 shadow-[0_0_22px_rgba(245,158,11,0.28)]'
          : 'pr-parlor-glass'
      }`}
    >
      {avatar && (
        <div className="relative shrink-0">
          <div className={active ? 'pr-avatar-ring-active' : 'pr-avatar-ring'}>
            <img
              src={publicAssetUrl(avatar)}
              alt={name}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover block transition-transform duration-200 ${
                active ? 'scale-105' : 'opacity-90'
              }`}
            />
          </div>
          {active && (
            <span
              className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-amber-300 ring-2 ring-rose-950 animate-pulse"
              title="當前回合"
            />
          )}
        </div>
      )}
      <div className="w-16 sm:w-20 shrink-0 min-w-0">
        <div className="flex items-center gap-1">
          <span className="font-bold text-amber-50 truncate block">{name}</span>
          {isHuman && (
            <span className="text-[9px] px-1 py-0.2 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 font-mono">
              YOU
            </span>
          )}
        </div>
        {personality ? (
          <span className="text-[10px] text-amber-200/65 truncate block">{personality}</span>
        ) : (
          <span className="text-[10px] text-amber-100/55 truncate block tabular-nums">手牌 {count} 張</span>
        )}
      </div>
      <div className="flex flex-wrap gap-0.5 justify-end flex-1 min-h-[36px] items-center">
        {scoring.length === 0 ? (
          <span className="text-amber-100/35 text-[11px]">尚未撿到紅點</span>
        ) : (
          scoring.map((card) => (
            <CardView key={card.id} card={card} size="sm" blackAces={blackAces} />
          ))
        )}
      </div>
      <div className="shrink-0 flex flex-col items-end pl-2 border-l border-amber-400/20">
        <span className="text-[10px] text-rose-200/70 leading-none">紅點</span>
        <span className="font-mono font-black text-sm sm:text-base tabular-nums text-amber-300">
          {points}
        </span>
      </div>
    </div>
  );
}

function Status({
  state,
  selected,
  targets,
  last,
  humanTurn,
  hintReason,
  difficultyLabel,
  seatNames = SEAT_NAMES,
}: {
  state: GameState;
  selected: Card | null;
  targets: Card[];
  last: GameState['log'][number] | undefined;
  humanTurn: boolean;
  hintReason: string | null;
  difficultyLabel: string;
  seatNames?: string[];
}): React.ReactElement {
  let message: string;
  const nameOf = (seat: number) => seatNames[seat] ?? SEAT_NAMES[seat];

  if (state.phase === 'over') message = '牌局結束';
  else if (state.phase === 'flip') message = '翻牌中…';
  else if ((state.phase === 'pick_play' || state.phase === 'pick_flip') && humanTurn) {
    message =
      state.phase === 'pick_flip'
        ? `翻到 ${cardLabel(state.pending!)}，按 1～${targets.length} 鍵或點選要撿走的一張`
        : `選一張要撿走的（可按 1～${targets.length} 鍵或點選桌上目標）`;
  } else if (!humanTurn) {
    const person = personalityForSeat(state.turn, state.seatPersonalities);
    message = person
      ? `${nameOf(state.turn)}（${person.name}）思考中…`
      : `${nameOf(state.turn)}思考中…`;
  } else if (selected && targets.length > 1)
    message = `${cardLabel(selected)} 可吃 ${targets.length} 張，按 1～${targets.length} 鍵或點選目標`;
  else if (selected && targets.length === 1)
    message = `再點一次或按 Space 鍵吃進 ${cardLabel(targets[0])}`;
  else if (selected) message = `${cardLabel(selected)} 撿不到牌，再點一次或按 Space 打到桌面`;
  else message = '懸停或點選手牌，查看可合十撿走的桌牌。';

  return (
    <div className="pr-parlor-glass rounded-xl px-3 py-2 text-center text-sm min-h-[2.75rem] flex flex-col justify-center">
      <p className="font-bold text-amber-100">{message}</p>
      {hintReason && (
        <p className="text-xs text-sky-300/95 mt-0.5 px-2">{hintReason}</p>
      )}
      {last && (
        <p className="text-xs text-amber-100/55 mt-0.5">
          {nameOf(last.by)}
          {last.source === 'pile' ? '翻到' : '打出'} {cardLabel(last.played)}
          {last.taken ? ` → 撿走 ${cardLabel(last.taken)}（+${last.points}）` : '，留在桌上'}
          <span className="text-amber-200/35"> · {difficultyLabel}</span>
        </p>
      )}
    </div>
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
}): React.ReactElement {
  const { rules } = config;
  const patchRules = (patch: Partial<HouseRules>) =>
    setConfig((prev) => ({ ...prev, rules: { ...prev.rules, ...patch } }));
  const setMode = (mode: MatchMode) =>
    setConfig((prev) => ({
      ...prev,
      mode,
      ladderOpponentId: null,
      rules: {
        ...prev.rules,
        rotateLeader: mode === 'single' ? prev.rules.rotateLeader : true,
      },
    }));

  const today = todayDailyRecord(dailyProgress.records, dailyDate);
  const streak = computeDailyStreak(dailyProgress.records, dailyDate);
  const dailySeed = dailyMatchConfig(dailyDate).seedCode;
  const playModes: MatchMode[] = ['single', 'hands', 'target'];
  const totalGamesPlayed = stats.wins + stats.losses + stats.draws + stats.matches;

  return (
    <div
      className="pr-title-shell min-h-screen flex flex-col items-center justify-center px-4 py-16"
      style={titleBackgroundStyle()}
    >
      <BackToMenu />

      <div className="w-full max-w-md flex flex-col gap-4">
        <header className="pr-title-hero text-center relative overflow-hidden">
          <div className="flex items-center justify-center gap-3 mb-1.5">
            <span
              className="pr-seal-stamp w-10 h-10 rounded-xl flex items-center justify-center text-lg font-black text-amber-100 shrink-0"
              aria-hidden="true"
            >
              紅
            </span>
            <div className="text-left">
              <p className="text-[10px] font-bold tracking-[0.26em] text-amber-300/80 uppercase">
                Taiwanese Tea-Parlor Card Classic
              </p>
              <h1 className="text-4xl font-black tracking-tight text-amber-50 drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] leading-none mt-0.5">
                撿紅點
              </h1>
            </div>
          </div>
          <p className="text-amber-100/75 text-sm mt-2">
            單局・系列賽・每日牌桌 · 湊十撿牌，只有紅牌算分
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-950/65 border border-amber-400/30 text-xs text-amber-200 shadow-sm">
            <span>💡</span>
            <span>新手秘訣：9 配 A、10 起同點對，黑牌無分純作工具</span>
          </div>
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={onOpenLore}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-400/45 bg-rose-950/60 hover:bg-rose-900/70 text-amber-100 text-xs font-bold transition-all shadow-md touch-manipulation min-h-[44px]"
              aria-label="文化源流與規則圖鑑"
            >
              <span>📜</span>
              <span>由來與規則圖鑑</span>
            </button>
          </div>
        </header>

        <div className="pr-parlor-glass p-1.5 rounded-2xl flex gap-1.5" role="tablist" aria-label="選單">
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
                  ? 'border-amber-300/60 bg-gradient-to-r from-rose-800/85 to-amber-700/70 text-amber-50 shadow-md'
                  : 'border-transparent text-amber-100/70 hover:bg-white/5 hover:text-amber-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {setupTab === 'ladder' ? (
          <section aria-label="具名對手解鎖梯" className="pr-parlor-glass rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm text-amber-100/80 leading-relaxed">
                贏過前一位才解鎖下一位。每位對手有不同出牌風格。
              </p>
              <span className="text-xs font-mono tabular-nums text-amber-300 shrink-0">
                {ladder.clearedCount}/{NAMED_OPPONENTS.length}
              </span>
            </div>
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
                      className={`w-full text-left min-h-[68px] rounded-2xl p-3 border touch-manipulation flex items-center gap-3 transition-all ${
                        unlocked
                          ? cleared
                            ? 'border-amber-400/50 bg-amber-950/35 hover:bg-amber-900/40'
                            : 'border-amber-300/35 bg-emerald-950/45 hover:bg-emerald-900/50 hover:border-amber-300/65'
                          : 'border-amber-200/10 bg-stone-950/45 opacity-55'
                      }`}
                    >
                      <div className="relative shrink-0">
                        {unlocked && op.avatar ? (
                          <div className={cleared ? 'pr-avatar-ring-active' : 'pr-avatar-ring'}>
                            <img
                              src={publicAssetUrl(op.avatar)}
                              alt={op.name}
                              className="w-12 h-12 rounded-full object-cover block"
                            />
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-stone-900/90 border-2 border-stone-700 flex items-center justify-center text-stone-500 font-bold text-lg">
                            ？
                          </div>
                        )}
                        {cleared && (
                          <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-amber-400 text-stone-950 font-black text-[10px] flex items-center justify-center shadow border border-amber-100">
                            ✓
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-bold text-amber-50">
                            {unlocked ? op.name : '？？？'}
                            {cleared && (
                              <span className="ml-2 text-[10px] font-semibold text-amber-300">
                                已擊敗
                              </span>
                            )}
                          </span>
                          <span className="text-[11px] text-amber-200/75 font-medium">
                            {unlocked ? `${op.tagline} · ${PLAY_STYLE_LABEL[op.style]}` : '未解鎖'}
                          </span>
                        </div>
                        {unlocked && (
                          <p className="mt-1 text-xs text-amber-100/65 leading-relaxed line-clamp-2">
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
            <section id="pr-launch" className="pr-parlor-glass-crimson rounded-2xl p-4 scroll-mt-20 flex flex-col gap-2.5">
              <p className="text-center text-sm font-medium text-amber-100">
                {rules.players} 人 · {DIFFICULTIES.find((item) => item.id === config.difficulty)?.label}
                {' · '}{config.mode === 'hands' ? `${config.hands} 圈` : config.mode === 'target' ? `先達 ${config.target}` : '單局'}
                {seedInput.trim() && <span className="block break-all text-amber-200/75 text-xs mt-0.5 font-mono">種子 {seedInput.trim()}</span>}
              </p>
              {resumeAvailable && (
                <button
                  type="button"
                  onClick={onResume}
                  className="min-h-[48px] rounded-2xl border border-amber-300/55 bg-amber-500/20 text-amber-100 font-bold touch-manipulation hover:bg-amber-500/30 transition-colors"
                >
                  繼續未完成的對局
                </button>
              )}

              <button
                type="button"
                onClick={onStart}
                className="min-h-[54px] rounded-2xl bg-gradient-to-r from-rose-700 via-rose-600 to-amber-600 hover:from-rose-600 hover:to-amber-500 border border-amber-300/45 text-lg font-black text-amber-50 shadow-[0_8px_24px_rgba(190,18,60,0.45)] touch-manipulation transition-all"
              >
                {isSeriesMode(config.mode) ? '開始系列賽' : '開始單局'}
              </button>
            </section>

            {/* 茶閣五大鎏金榮譽徽章櫥窗 */}
            <MilestoneBadges
              variant="showcase"
              heading="茶閣鎏金徽章"
              caption={
                totalGamesPlayed > 0
                  ? `勝場 ${stats.wins} · 過紅五 ${stats.doubleRedFives}`
                  : '對局五大榮譽'
              }
            />

            <section
              className="pr-felt rounded-2xl p-4 text-sm"
              style={feltBackgroundStyle()}
              aria-label="每日牌桌"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-black text-amber-200">每日牌桌</h2>
                <span className="text-[11px] font-mono tabular-nums text-amber-100/60">{dailyDate} · 台北</span>
              </div>
              <p className="mt-1 text-amber-50/75 text-xs leading-relaxed tabular-nums">
                固定 4 圈比總分；種子全天相同。連續 {streak} 天
                {today
                  ? ` · 今日最佳 ${today.bestChips >= 0 ? '+' : ''}${today.bestChips}`
                  : ' · 尚未挑戰'}
              </p>
              <p className="mt-1 text-[11px] font-mono text-amber-200/45">種子 {dailySeed}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={onStartDaily}
                  className="flex-1 min-h-[48px] rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-stone-950 font-black shadow-md touch-manipulation transition-all"
                >
                  挑戰今日
                </button>
                <button
                  type="button"
                  onClick={onShareDaily}
                  disabled={!today}
                  className="min-h-[48px] px-4 rounded-xl border border-amber-300/45 bg-black/30 hover:bg-black/45 text-amber-100 text-sm font-bold disabled:opacity-40 touch-manipulation transition-colors"
                >
                  {shareCopied ? '已複製' : '複製分享'}
                </button>
              </div>
            </section>

            <section className="pr-parlor-glass rounded-2xl p-4 text-sm">
              <h2 className="font-black mb-2 text-amber-200">怎麼配對</h2>
              <p className="text-amber-50/80 leading-relaxed">
                <strong className="text-amber-300">A～9 相加等於 10</strong>
                （A+9、2+8、3+7、4+6、5+5），
                <strong className="text-emerald-300">10、J、Q、K 則要同點數</strong>
                。分界就在 10：十以下用加的，十以上用對的。
              </p>
              <p className="text-amber-100/55 text-xs mt-2 leading-relaxed">
                計分：紅 A 二十分，紅 9、10、J、Q、K 各十分，紅 2～8 依牌面。籌碼＝（得分−標準分）。
                單局／系列賽／每日分開記戰績。
              </p>
            </section>

            <details
              className="pr-more-modes pr-parlor-glass rounded-2xl px-4 py-3"
              open={isSeriesMode(config.mode)}
            >
              <summary className="min-h-[44px] cursor-pointer list-none touch-manipulation flex items-center justify-between gap-2 text-sm text-amber-200 font-bold">
                <span>更多賽制</span>
                <span className="text-[11px] font-normal text-amber-100/60">
                  {config.mode === 'single'
                    ? '目前：單局'
                    : config.mode === 'hands'
                      ? `目前：${config.hands} 圈`
                      : `目前：先達 ${config.target}`}
                </span>
              </summary>
              <div className="mt-3 flex flex-col gap-2" role="group" aria-label="賽制">
                {playModes.map((mode) => (
                  <div key={mode} className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMode(mode)}
                      className={`text-left min-h-[44px] rounded-xl border px-4 py-2 text-sm transition-colors touch-manipulation ${
                        config.mode === mode
                          ? 'border-amber-300/65 bg-rose-950/55 text-amber-50'
                          : 'border-amber-200/12 bg-stone-950/40 text-amber-100/80 hover:bg-stone-900/60'
                      }`}
                    >
                      <span className="font-bold">{MATCH_MODE_LABELS[mode]}</span>
                      <span className="block text-[11px] text-amber-100/55">
                        {mode === 'single'
                          ? '打完一局就結算，計入單局戰績'
                          : mode === 'hands'
                            ? '固定圈數累計籌碼；預設每局輪莊'
                            : '先累積到目標籌碼者拿下系列賽'}
                      </span>
                    </button>
                    {mode === 'hands' && config.mode === 'hands' && (
                      <div className="ml-3 flex gap-2" role="group" aria-label="圈數">
                        {MATCH_LENGTHS.map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, hands: n as MatchLength }))}
                            className={`flex-1 min-h-[40px] rounded-xl border text-sm touch-manipulation tabular-nums ${
                              config.hands === n
                                ? 'border-amber-300/70 bg-amber-500/20 text-amber-100 font-bold'
                                : 'border-amber-200/15 bg-stone-950/40 text-amber-100/70'
                            }`}
                          >
                            {n} 圈
                          </button>
                        ))}
                      </div>
                    )}
                    {mode === 'target' && config.mode === 'target' && (
                      <div className="ml-3 flex gap-2" role="group" aria-label="目標分">
                        {TARGET_SCORES.map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setConfig((prev) => ({ ...prev, target: n as TargetScore }))}
                            className={`flex-1 min-h-[40px] rounded-xl border text-sm touch-manipulation tabular-nums ${
                              config.target === n
                                ? 'border-amber-300/70 bg-amber-500/20 text-amber-100 font-bold'
                                : 'border-amber-200/15 bg-stone-950/40 text-amber-100/70'
                            }`}
                          >
                            {n} 分
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </details>

            <section className="pr-parlor-glass rounded-2xl p-4">
              <h2 className="font-bold mb-2 text-sm text-amber-200">人數</h2>
              <div className="flex gap-2">
                {([2, 3, 4] as PlayerCount[]).map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => patchRules({ players: count })}
                    className={`flex-1 min-h-[44px] rounded-xl border transition-colors ${
                      rules.players === count
                        ? 'border-amber-300/65 bg-rose-950/55 text-amber-50'
                        : 'border-amber-200/12 bg-stone-950/40 text-amber-100/80 hover:bg-stone-900/60'
                    }`}
                  >
                    <span className="font-bold">{count} 人</span>
                    <span className="block text-[11px] text-amber-100/55 tabular-nums">
                      各 {handSize(count)} 張．標準分 {parScore(count, rules.blackAces)}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="pr-parlor-glass rounded-2xl p-4">
              <h2 className="font-bold mb-2 text-sm text-amber-200">難度</h2>
              <div className="flex flex-col gap-2">
                {DIFFICULTIES.map((info) => (
                  <button
                    key={info.id}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, difficulty: info.id as DifficultyId }))
                    }
                    className={`text-left min-h-[44px] rounded-xl px-4 py-2 border transition-colors ${
                      config.difficulty === info.id
                        ? 'border-amber-300/65 bg-rose-950/55 text-amber-50'
                        : 'border-amber-200/12 bg-stone-950/40 text-amber-100/80 hover:bg-stone-900/60'
                    }`}
                  >
                    <span className="font-bold">{info.label}</span>
                    <span className="block text-xs text-amber-100/60">{info.blurb}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] text-amber-100/50 leading-relaxed">
                對手個性：
                {PERSONALITIES.map((p) => `${p.name}（${p.blurb}）`).join('；')}
              </p>
            </section>

            <section className="pr-parlor-glass rounded-2xl p-4">
              <h2 className="font-bold mb-2 text-sm text-amber-200">台灣家規</h2>
              <div className="flex flex-col gap-2">
                <Toggle
                  on={rules.blackAces}
                  onClick={() => patchRules({ blackAces: !rules.blackAces })}
                  title={`黑A 也算分${rules.blackAces ? '（開）' : '（關）'}`}
                  detail={`黑桃 A 三十分、梅花 A 四十分，全場變 ${TOTAL_POINTS + BLACK_ACE_POINTS} 分。`}
                />
                <Toggle
                  on={rules.doubleRedFive}
                  onClick={() => patchRules({ doubleRedFive: !rules.doubleRedFive })}
                  title={`過紅五${rules.doubleRedFive ? '（開）' : '（關）'}`}
                  detail="同一回合吃到兩張紅 5，其餘各家各付 20 籌碼。"
                />
                <Toggle
                  on={rules.zeroScoreBonus}
                  onClick={() => patchRules({ zeroScoreBonus: !rules.zeroScoreBonus })}
                  title={`拼零分${rules.zeroScoreBonus ? '（開）' : '（關）'}`}
                  detail="整局一分未得，向其餘各家各收標準分籌碼。"
                />
                <Toggle
                  on={Boolean(rules.allowStrategicDiscard)}
                  onClick={() => patchRules({ allowStrategicDiscard: !rules.allowStrategicDiscard })}
                  title={`策略棄牌${rules.allowStrategicDiscard ? '（開）' : '（關）'}`}
                  detail="允許不強迫吃牌，可選擇直接打出棄牌至桌面保留組合或控分。"
                />
                {isSeriesMode(config.mode) && (
                  <Toggle
                    on={rules.rotateLeader}
                    onClick={() => patchRules({ rotateLeader: !rules.rotateLeader })}
                    title={`每局輪莊${rules.rotateLeader ? '（開）' : '（關）'}`}
                    detail="系列賽內頭家輪轉，座位優勢不會整場合綁在難度上。"
                  />
                )}
              </div>
            </section>

            <div className="pr-parlor-glass rounded-2xl p-3">
              <JuiceSettingsPanel className="text-amber-100" />
            </div>

            <label className="pr-parlor-glass rounded-2xl p-4 text-sm block">
              <span className="font-bold text-amber-200">種子碼</span>
              <span className="text-amber-100/55 text-xs"> — 留空隨機；相同種子碼是同一副牌</span>
              <input
                value={seedInput}
                onChange={(event) => setSeedInput(event.target.value)}
                placeholder="例如 64aa2bl7"
                className="mt-1.5 w-full min-h-[44px] rounded-xl bg-stone-950/80 border border-amber-400/25 px-3 text-amber-50 focus:border-amber-300 outline-none"
              />
            </label>

            <a href="#pr-launch" className="flex items-center justify-center min-h-[44px] text-amber-200/85 hover:text-amber-100 underline text-sm">
              回到開局設定 ↑
            </a>

            {(stats.wins + stats.losses + stats.draws > 0 || stats.matches > 0) && (
              <div className="pr-parlor-glass rounded-2xl p-3.5 text-center text-xs text-amber-100/65 leading-relaxed space-y-1 tabular-nums">
                <p>
                  單局 {stats.wins} 勝 {stats.losses} 敗 {stats.draws} 和．最高 {stats.best} 分
                  {stats.bestStreak > 1 && `．最長連勝 ${stats.bestStreak}`}
                  {stats.qualified > 0 && `．合格 ${stats.qualified} 次`}
                </p>
                {stats.matches > 0 && (
                  <p>
                    系列賽 {stats.matches} 場 {stats.matchWins} 勝
                    {stats.bestMatchChips !== 0 &&
                      `．最佳籌碼 ${stats.bestMatchChips >= 0 ? '+' : ''}${stats.bestMatchChips}`}
                    {stats.chips !== 0 &&
                      `．累計籌碼 ${stats.chips >= 0 ? '+' : ''}${stats.chips}`}
                  </p>
                )}
                <FormatRecordLine formats={stats.formats} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function FormatRecordLine({
  formats,
}: {
  formats: ReturnType<typeof loadStats>['formats'];
}): React.ReactElement | null {
  const entries = (Object.keys(FORMAT_LABELS) as FormatKey[])
    .map((key) => ({ key, ...formats[key] }))
    .filter((entry) => entry.played > 0);
  if (entries.length === 0) return null;
  return (
    <p aria-label="賽制戰績">
      賽制戰績{' '}
      {entries
        .map((entry) => `${FORMAT_LABELS[entry.key]} ${entry.wins}/${entry.played}`)
        .join(' · ')}
    </p>
  );
}

/** Synthetic finished series for `?demo=mvp` playtest screenshots. */
function buildMvpDemoMatch(): MatchState {
  const hand = (
    handIndex: number,
    scores: number[],
    deltas: number[],
  ): MatchState['history'][number] => ({
    handIndex,
    seedCode: `demo-${handIndex}`,
    winner: scores[0] >= scores[1] ? 0 : 1,
    scores,
    deltas,
    qualified: scores.flatMap((points, seat) => (points > 105 ? [seat] : [])),
    doubleRedFiveSeat: null,
    zeroScoreSeat: null,
  });
  return {
    config: {
      mode: 'hands',
      hands: 4,
      target: 100,
      difficulty: 'normal',
      rules: {
        players: 2,
        blackAces: false,
        doubleRedFive: true,
        zeroScoreBonus: true,
        rotateLeader: true,
      },
      seedCode: 'demo-mvp',
    },
    handIndex: 4,
    balances: [28, -28],
    history: [
      hand(0, [118, 92], [13, -13]),
      hand(1, [88, 122], [-17, 17]),
      hand(2, [112, 98], [7, -7]),
      hand(3, [105, 105], [0, 0]),
    ],
    phase: 'matchOver',
    winner: 0,
  };
}

function buildMvpDemoReview(): HandReview {
  return {
    winners: [0],
    scores: [105, 105],
    par: 105,
    deltas: [0, 0],
    highlight: '+28',
    lessons: [
      {
        title: '系列賽籌碼結算',
        detail: '四圈累計後你以 +28 籌碼勝出；合格分每一圈都在加減籌碼。',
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
        players: 2,
        blackAces: false,
        doubleRedFive: true,
        zeroScoreBonus: true,
        rotateLeader: true,
      },
      seedCode: 'demo-single',
    },
    handIndex: 1,
    balances: [13, -13],
    history: [
      {
        handIndex: 0,
        seedCode: 'demo-single',
        winner: 0,
        scores: [118, 92],
        deltas: [13, -13],
        qualified: [0],
        doubleRedFiveSeat: null,
        zeroScoreSeat: null,
      },
    ],
    phase: 'matchOver',
    winner: 0,
  };
}

function buildSingleDemoReview(): HandReview {
  return {
    winners: [0],
    scores: [118, 92],
    par: 105,
    deltas: [13, -13],
    highlight: '+13',
    lessons: [
      {
        title: '單局結算',
        detail: '打完一局就結束；籌碼與戰績記入單局，不含系列賽累計。',
      },
    ],
  };
}

function Toggle({
  on,
  onClick,
  title,
  detail,
}: {
  on: boolean;
  onClick: () => void;
  title: string;
  detail: string;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`text-left min-h-[44px] rounded-xl px-4 py-2 border transition-colors ${
        on
          ? 'border-amber-300/65 bg-amber-500/15 text-amber-50'
          : 'border-amber-200/12 bg-stone-950/40 text-amber-100/80 hover:bg-stone-900/60'
      }`}
    >
      <span className="font-bold text-sm">{title}</span>
      <span className="block text-xs text-amber-100/60">{detail}</span>
    </button>
  );
}
