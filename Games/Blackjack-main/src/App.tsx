import React, { useState, useEffect, useRef, useCallback } from 'react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { OriginLoreModal } from '@clubhouse/shared/OriginLoreModal';
import { BLACKJACK_LORE } from '@clubhouse/shared/lore/cardsBoard';
import { PRACTICE_SET, type PracticeSpot } from './utils/decisionPractice';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import { playLose, playWin } from '@clubhouse/shared/synthAudio';
import { Card as CardType, GameState, PlayerHand } from './types';
import {
  calculateScore,
  isBlackjack,
  dealerShouldHit,
  resolveInsurancePayout,
  surrenderRefund,
  evenMoneyPayout,
  blackjackPayout,
  blackjackPayoutLabel,
  formatHandTotal,
  isPairHand,
  isAcePair,
  DEFAULT_BALANCE,
} from './utils/rules';
import {
  createShoe,
  createSeededShoe,
  drawCard,
  drawCards,
  maybeReshuffle,
  cardsRemaining,
  type ShoeState,
} from './utils/shoe';
import {
  loadBalance,
  saveBalance,
  loadStats,
  saveStats,
  loadSettings,
  saveSettings,
  recordHandResult,
  applyRecovery,
  hardResetProgression,
  MAX_RECOVERIES,
  type BlackjackStats,
  type BlackjackSettings,
  type HandOutcome,
} from './utils/storage';
import { getTable, isTableUnlocked, unlockedTables, type TableTier } from './utils/tables';
import { recommendAction, STRATEGY_LABELS } from './utils/basicStrategy';
import {
  evaluateDecision,
  summarizeHandFeedback,
  asStrategyAction,
  type DecisionRecord,
  type DecisionVerdict,
} from './utils/feedback';
import { runningCountDelta, trueCount } from './utils/hiLo';
import {
  playChip,
  playDealCard,
  playBetClear,
  playSuspenseBeat,
  SUSPENSE_PAUSE_MS,
} from './utils/audio';
import {
  DAILY_CHIP_VALUES,
  DAILY_HANDS,
  DAILY_MAX_BET,
  DAILY_MIN_BET,
  DAILY_START_BALANCE,
  createDailyShoe,
  currentStreak,
  formatDailyShareText,
  loadDailyPersist,
  mergeDailyAttempt,
  saveDailyPersist,
  todayKeyTaipei,
  type DailyPersist,
} from './utils/daily';
import {
  TIN_BUY_IN,
  TIN_CHIP_VALUES,
  TIN_HANDS,
  TIN_MAX_BET,
  TIN_MIN_BET,
  TIN_START_CHIPS,
  TIN_SIM_RULES,
  advanceRivalsOneHand,
  buildStandings,
  createRivalStates,
  formatTournamentShare,
  loadTournamentBest,
  mergeTournamentResult,
  prizeForRank,
  saveTournamentBest,
  tournamentSeed,
  type RivalState,
  type TournamentBest,
} from './utils/tournament';
import {
  classifyPerfectPair,
  maxPerfectPairsBet,
  perfectPairsLabel,
  perfectPairsPayout,
} from './utils/sideBet';
import { Card } from './components/Card';
import { FeltChipStack } from './components/ClayChip';
import { TableTopBar } from './components/TableTopBar';
import { TableActionDock } from './components/TableActionDock';
import { RulesPanel } from './components/RulesPanel';
import { ModesPanel } from './components/ModesPanel';
import { TableDataDrawer } from './components/TableDataDrawer';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { useKeyboardControls } from './hooks/useKeyboardControls';
import { getStreakPrestige } from './utils/telemetry';
import { publicAsset } from './utils/assetUrl';
import { motion, AnimatePresence, useReducedMotion, MotionConfig } from 'motion/react';

const DecisionPractice = React.lazy(() => import('./components/DecisionPractice'));

type TableMode = 'career' | 'daily' | 'tournament';

interface DealerPersona {
  name: string;
  tier: string;
  avatar: string;
  ring: string;
  glow: string;
  accent: string;
}

function getDealerPersona(tableId: string, mode: TableMode): DealerPersona {
  if (mode === 'tournament' || tableId === 'gold' || tableId === 'platinum' || tableId === 'highroller') {
    return {
      name: '維克多 · Victor',
      tier: '金牌荷官 · VIP',
      avatar: publicAsset('avatars/dealer-vip.jpg'),
      ring: 'linear-gradient(135deg, #fef08a, #f59e0b, #78350f)',
      glow: 'rgba(250, 204, 21, 0.45)',
      accent: '#fde047',
    };
  }
  if (mode === 'daily' || tableId === 'silver') {
    return {
      name: '薇薇安 · Vivian',
      tier: '資深荷官 · PRO',
      avatar: publicAsset('avatars/dealer-pro.jpg'),
      ring: 'linear-gradient(135deg, #fda4af, #e11d48, #4c0519)',
      glow: 'rgba(244, 63, 94, 0.4)',
      accent: '#fda4af',
    };
  }
  return {
    name: '艾蓮娜 · Elena',
    tier: '見習荷官 · LOUNGE',
    avatar: publicAsset('avatars/dealer-novice.jpg'),
    ring: 'linear-gradient(135deg, #bae6fd, #0284c7, #082f49)',
    glow: 'rgba(56, 189, 248, 0.36)',
    accent: '#7dd3fc',
  };
}

interface JackpotCelebration {
  id: number;
  title: string;
  sub: string;
  variant: 'bj' | 'double';
}

const GOLD_SPARKS = [
  { tx: '-165px', ty: '-95px' }, { tx: '-120px', ty: '-145px' }, { tx: '-55px', ty: '-160px' },
  { tx: '45px', ty: '-165px' }, { tx: '125px', ty: '-140px' }, { tx: '175px', ty: '-85px' },
  { tx: '-185px', ty: '25px' }, { tx: '-135px', ty: '95px' }, { tx: '-55px', ty: '120px' },
  { tx: '60px', ty: '125px' }, { tx: '140px', ty: '95px' }, { tx: '185px', ty: '20px' },
];

const DAILY_TABLE: TableTier = {
  id: 'daily',
  name: '每日牌靴',
  minBet: DAILY_MIN_BET,
  maxBet: DAILY_MAX_BET,
  unlockPeak: 0,
  recoveryStake: 0,
  chipValues: [...DAILY_CHIP_VALUES],
};

const TIN_TABLE: TableTier = {
  id: 'tin',
  name: '錫標賽',
  minBet: TIN_MIN_BET,
  maxBet: TIN_MAX_BET,
  unlockPeak: 0,
  recoveryStake: 0,
  chipValues: [...TIN_CHIP_VALUES],
};

const isTenValue = (rank: string): boolean =>
  ['10', 'J', 'Q', 'K'].includes(rank);

function cloneHands(hands: PlayerHand[]): PlayerHand[] {
  return hands.map(h => ({ ...h, cards: h.cards.map(c => ({ ...c })) }));
}

function cloneCards(cards: CardType[]): CardType[] {
  return cards.map(c => ({ ...c }));
}

/** Bet-rail undo only — never snapshots the shoe (blocks card-peek exploit). */
interface BetSnapshot {
  currentBet: number;
  sideBet: number;
}

export default function App() {
  const reduceMotion = useReducedMotion();
  const [settings, setSettings] = useState<BlackjackSettings>(() => loadSettings());
  const [stats, setStats] = useState<BlackjackStats>(() => loadStats());
  const [shoe, setShoe] = useState<ShoeState>(() =>
    createShoe(loadSettings().rules.deckCount, loadSettings().rules.penetration),
  );
  const [balance, setBalance] = useState(() => loadBalance());
  const [currentBet, setCurrentBet] = useState(0);
  const [sideBet, setSideBet] = useState(0);
  const [gameState, setGameState] = useState<GameState>('betting');
  const [dealerCards, setDealerCards] = useState<CardType[]>([]);
  const [playerHands, setPlayerHands] = useState<PlayerHand[]>([]);
  const [activeHandIndex, setActiveHandIndex] = useState(0);
  const [message, setMessage] = useState('');
  const [insuranceBet, setInsuranceBet] = useState(0);
  const [peekPending, setPeekPending] = useState(false);
  const [peekResolved, setPeekResolved] = useState(false);
  const [holeCardSuspense, setHoleCardSuspense] = useState(false);
  const [feltPulse, setFeltPulse] = useState(false);
  const [celebration, setCelebration] = useState<JackpotCelebration | null>(null);
  const [betHistory, setBetHistory] = useState<BetSnapshot[]>([]);
  const [hintLabel, setHintLabel] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showLore, setShowLore] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [practice, setPractice] = useState<PracticeSpot[] | null>(null);
  const [showModes, setShowModes] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [handVerdicts, setHandVerdicts] = useState<DecisionVerdict[]>([]);
  const [runningHiLo, setRunningHiLo] = useState(0);
  const [dealKey, setDealKey] = useState(0);
  const [sessionStartBalance, setSessionStartBalance] = useState(() => loadBalance());
  const [tableMode, setTableMode] = useState<TableMode>('career');
  const [dailyPersist, setDailyPersist] = useState<DailyPersist>(() => loadDailyPersist());
  const [todayKey] = useState(() => todayKeyTaipei());
  const [dailyHandsPlayed, setDailyHandsPlayed] = useState(0);
  const [dailyStrategyCorrect, setDailyStrategyCorrect] = useState(0);
  const [dailyStrategyTotal, setDailyStrategyTotal] = useState(0);
  const [tournamentBest, setTournamentBest] = useState<TournamentBest>(() => loadTournamentBest());
  const [tinHandsPlayed, setTinHandsPlayed] = useState(0);
  const [tinRivals, setTinRivals] = useState<RivalState[]>([]);
  const [sessionResult, setSessionResult] = useState<{
    variant: 'win' | 'lose' | 'neutral';
    title: string;
    subtitle: string;
    shareText: string;
    stats: { label: string; value: string }[];
  } | null>(null);
  const prevGameStateRef = useRef<GameState>('betting');
  const handStartBalanceRef = useRef(0);
  const handDecisionsRef = useRef<DecisionRecord[]>([]);
  const statsRecordedRef = useRef(false);
  const balanceRef = useRef(balance);
  const dailyHandsRef = useRef(0);
  const dailyStratCorrectRef = useRef(0);
  const dailyStratTotalRef = useRef(0);
  const tinHandsRef = useRef(0);
  const tinRivalsRef = useRef<RivalState[]>([]);
  const tableModeRef = useRef<TableMode>('career');
  const sessionClosingRef = useRef(false);
  const feltRef = useRef<HTMLDivElement | null>(null);
  const handStrip = useRef<HTMLDivElement | null>(null);

  // Center the active split hand within its own scrollport, leaving the table fixed.
  useEffect(() => {
    const strip = handStrip.current;
    const target = strip?.querySelector<HTMLElement>('[data-active-hand="true"]');
    if (!strip || !target || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollLeft = target.offsetLeft + (target.offsetWidth - strip.clientWidth) / 2;
  }, [activeHandIndex, playerHands, gameState]);

  const rules = settings.rules;
  const table =
    tableMode === 'daily' ? DAILY_TABLE : tableMode === 'tournament' ? TIN_TABLE : getTable(stats.tableId);
  const sideBetsAllowed = tableMode !== 'tournament';
  const clearHint = () => setHintLabel(null);

  useEffect(() => {
    tableModeRef.current = tableMode;
  }, [tableMode]);

  useEffect(() => {
    tinRivalsRef.current = tinRivals;
  }, [tinRivals]);

  const setBalanceTracked = (updater: number | ((prev: number) => number)) => {
    const next =
      typeof updater === 'function'
        ? (updater as (prev: number) => number)(balanceRef.current)
        : updater;
    balanceRef.current = next;
    setBalance(next);
  };

  useEffect(() => {
    // Special modes keep their own chip stacks; career balance stays on disk.
    if (tableMode === 'career') saveBalance(balance);
  }, [balance, tableMode]);

  useEffect(() => {
    saveStats(stats);
  }, [stats]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (tableMode !== 'career') return;
    setStats(prev => ({
      ...prev,
      peakBankroll: Math.max(prev.peakBankroll, balance),
    }));
  }, [balance, tableMode]);

  const pushBetHistory = () => {
    setBetHistory(prev => [...prev, { currentBet, sideBet }]);
  };

  const placeBet = (amount: number) => {
    if (gameState !== 'betting') return;
    const next = currentBet + amount;
    const reserved = sideBetsAllowed ? sideBet : 0;
    if (next + reserved > balance || next > table.maxBet) return;
    pushBetHistory();
    setCurrentBet(next);
    playChip(amount);
    haptic('tap');
  };

  const placeSideBet = (amount: number) => {
    if (gameState !== 'betting' || !sideBetsAllowed) return;
    if (currentBet < table.minBet) return;
    const next = sideBet + amount;
    if (next > maxPerfectPairsBet(currentBet, balance - currentBet)) return;
    if (currentBet + next > balance) return;
    pushBetHistory();
    setSideBet(next);
    playChip(amount);
    haptic('tap');
  };

  const clearBet = () => {
    if (gameState !== 'betting') return;
    if (currentBet === 0 && sideBet === 0) return;
    pushBetHistory();
    setCurrentBet(0);
    setSideBet(0);
    playBetClear();
  };

  const setMinBet = () => {
    if (gameState !== 'betting') return;
    if (balance < table.minBet) return;
    pushBetHistory();
    setCurrentBet(table.minBet);
    if (sideBet > maxPerfectPairsBet(table.minBet, balance - table.minBet)) {
      setSideBet(maxPerfectPairsBet(table.minBet, balance - table.minBet));
    }
    playChip(table.minBet);
    haptic('tap');
  };

  const canUndoBet = gameState === 'betting' && betHistory.length > 0;

  const handleUndo = () => {
    if (!canUndoBet) return;
    const prev = betHistory[betHistory.length - 1];
    setBetHistory(h => h.slice(0, -1));
    setCurrentBet(prev.currentBet);
    setSideBet(prev.sideBet);
    playBetClear();
  };

  const revealDealer = (cards: CardType[]): CardType[] =>
    cards.map((c, i) => (i === 1 ? { ...c, isHidden: false } : c));

  const noteSeenCards = useCallback((cards: CardType[]) => {
    setRunningHiLo(prev => prev + runningCountDelta(cards));
  }, []);

  const triggerHoleCardSuspense = useCallback(async (): Promise<void> => {
    setHoleCardSuspense(true);
    playSuspenseBeat();
    haptic('tap');
    await new Promise(r => setTimeout(r, SUSPENSE_PAUSE_MS));
    setHoleCardSuspense(false);
  }, []);

  const triggerChipFountain = useCallback(() => {
    const el = feltRef.current;
    const chipColors = [
      '#e4c680',
      '#c8a45c',
      '#faf6ee',
      '#9b2c2c',
      '#1c5e41',
      '#234263',
    ];
    particles('confetti', { el, colors: chipColors, count: 44, strength: 1.4 });
    setTimeout(() => {
      particles('burst', { el, colors: chipColors, count: 32, strength: 1.25 });
    }, 75);
    setTimeout(() => {
      particles('sparkle', { el, colors: chipColors, count: 24, strength: 1.15 });
    }, 150);
  }, []);

  const recordDecision = (
    taken: DecisionRecord['taken'],
    phase: DecisionRecord['phase'],
    hand: PlayerHand,
    extras?: Partial<Pick<DecisionRecord, 'canDouble' | 'canSplit' | 'canSurrender' | 'dealerRule' | 'surrenderRule'>>,
  ) => {
    const upcard = dealerCards[0];
    if (!upcard) return;
    handDecisionsRef.current = [
      ...handDecisionsRef.current,
      {
        phase,
        playerCards: cloneCards(hand.cards),
        dealerUpcard: { ...upcard },
        canInsure: phase === 'insurance' && balance >= Math.floor(hand.bet / 2),
        canDouble: extras?.canDouble ?? false,
        canSplit: extras?.canSplit ?? false,
        canSurrender: extras?.canSurrender ?? false,
        dealerRule: extras?.dealerRule ?? rules.dealerRule,
        surrenderRule: extras?.surrenderRule ?? rules.surrender,
        taken,
      },
    ];
  };

  const finishDailyRun = useCallback(
    (endingBalance: number, completed: boolean) => {
      if (sessionClosingRef.current) return;
      sessionClosingRef.current = true;
      const next = mergeDailyAttempt(
        loadDailyPersist(),
        todayKey,
        endingBalance,
        dailyStratCorrectRef.current,
        dailyStratTotalRef.current,
        dailyHandsRef.current,
        completed,
      );
      saveDailyPersist(next);
      setDailyPersist(next);
      const day = next.days[todayKey];
      const streak = currentStreak(next, todayKey);
      setSessionResult({
        variant: 'neutral',
        title: completed ? '每日牌靴完成' : '每日牌靴結束',
        subtitle: completed
          ? `打完 ${DAILY_HANDS} 手`
          : `籌碼不足，完成 ${dailyHandsRef.current}/${DAILY_HANDS} 手`,
        shareText: formatDailyShareText(
          todayKey,
          day?.bestBalance ?? endingBalance,
          day?.strategyCorrect ?? dailyStratCorrectRef.current,
          day?.strategyTotal ?? dailyStratTotalRef.current,
          streak,
        ),
        stats: [
          { label: '結餘', value: `$${endingBalance}` },
          { label: '今日最佳', value: `$${day?.bestBalance ?? endingBalance}` },
          {
            label: '策略',
            value: day?.strategyTotal
              ? `${day.strategyCorrect}/${day.strategyTotal}`
              : '—',
          },
          { label: '連續', value: `${streak} 天` },
        ],
      });
    },
    [todayKey],
  );

  const finishTournament = useCallback((playerBalance: number) => {
    if (sessionClosingRef.current) return;
    sessionClosingRef.current = true;
    const standings = buildStandings(playerBalance, '你', tinRivalsRef.current);
    const playerRow = standings.find(r => r.isPlayer);
    const rank = playerRow?.rank ?? standings.length;
    const prize = prizeForRank(rank);
    const net = prize - TIN_BUY_IN;
    const career = loadBalance() + prize;
    saveBalance(career);
    const merged = mergeTournamentResult(loadTournamentBest(), rank, playerBalance);
    saveTournamentBest(merged);
    setTournamentBest(merged);
    setSessionResult({
      variant: net > 0 ? 'win' : net < 0 ? 'lose' : 'neutral',
      title: rank === 1 ? '錫標賽冠軍！' : `錫標賽 · 第 ${rank} 名`,
      subtitle: `扣除買入 $${TIN_BUY_IN}，生涯籌碼` + (
        net > 0 ? `淨增 $${net}` : net < 0 ? `淨損 $${-net}` : '持平'
      ),
      shareText: formatTournamentShare(rank, playerBalance, prize),
      stats: [
        { label: '名次', value: `第 ${rank}` },
        { label: '終點籌碼', value: `$${playerBalance}` },
        { label: '獎金', value: `$${prize}` },
        { label: '生涯餘額', value: `$${career}` },
      ],
    });
  }, []);

  const finalizeHandStats = (
    hands: PlayerHand[],
    balanceAfter: number,
    dealerCardsOut?: CardType[],
    shoeOut?: ShoeState,
  ) => {
    if (statsRecordedRef.current) return;
    statsRecordedRef.current = true;

    const decisions = handDecisionsRef.current;
    let feedback = { correct: 0, total: 0 };
    if (settings.feedbackEnabled && decisions.length > 0) {
      const verdicts = decisions.map(evaluateDecision);
      setHandVerdicts(verdicts);
      feedback = summarizeHandFeedback(verdicts);
    } else {
      setHandVerdicts([]);
    }

    const profit = balanceAfter - handStartBalanceRef.current;
    let outcome: HandOutcome = 'push';
    if (profit > 0) {
      outcome =
        hands.some(h => h.status === 'blackjack' && !h.fromSplit) && hands.length === 1
          ? 'blackjack'
          : 'win';
    } else if (profit < 0) {
      outcome = 'lose';
    } else {
      outcome = 'push';
    }

    const mode = tableModeRef.current;

    if (mode === 'career') {
      setStats(prev =>
        recordHandResult(prev, outcome, balanceAfter, profit, feedback.correct, feedback.total),
      );
      return;
    }

    if (mode === 'daily') {
      dailyHandsRef.current += 1;
      dailyStratCorrectRef.current += feedback.correct;
      dailyStratTotalRef.current += feedback.total;
      setDailyHandsPlayed(dailyHandsRef.current);
      setDailyStrategyCorrect(dailyStratCorrectRef.current);
      setDailyStrategyTotal(dailyStratTotalRef.current);
      const completed = dailyHandsRef.current >= DAILY_HANDS;
      const busted = balanceAfter < DAILY_MIN_BET;
      if (completed || busted) {
        finishDailyRun(balanceAfter, completed);
      }
      return;
    }

    if (mode === 'tournament') {
      tinHandsRef.current += 1;
      setTinHandsPlayed(tinHandsRef.current);
      const currentShoe = shoeOut ?? shoe;
      const currentDealer = dealerCardsOut ?? dealerCards;
      const nextRivals = advanceRivalsOneHand(
        tinRivalsRef.current,
        tinHandsRef.current,
        TIN_SIM_RULES,
        {
          tableShoe: currentShoe,
          dealerCards: currentDealer,
        },
      );
      tinRivalsRef.current = nextRivals;
      setTinRivals(nextRivals);
      if (nextRivals.length > 0 && nextRivals[0].shoe) {
        setShoe(nextRivals[0].shoe);
      }
      const completed = tinHandsRef.current >= TIN_HANDS;
      const busted = balanceAfter < TIN_MIN_BET;
      if (completed || busted) {
        finishTournament(balanceAfter);
      }
    }
  };

  /** Peek hole card when Ace/10 up. Returns false if round ended on dealer BJ. */
  const resolveDealerPeek = (
    cards: CardType[],
    hands: PlayerHand[],
    insured: number,
  ): boolean => {
    const isDealerBJ = isBlackjack(revealDealer(cards));
    setPeekPending(false);
    setPeekResolved(true);

    if (!isDealerBJ) {
      const payout = resolveInsurancePayout(insured, false);
      if (payout > 0) setBalanceTracked(prev => prev + payout);
      setInsuranceBet(0);
      return true;
    }

    const revealed = revealDealer(cards);
    setDealerCards(revealed);
    if (cards[1]?.isHidden && revealed[1]) {
      noteSeenCards([{ ...revealed[1], isHidden: false }]);
      playDealCard();
    }

    const payout = resolveInsurancePayout(insured, true);
    if (payout > 0) setBalanceTracked(prev => prev + payout);
    setInsuranceBet(0);

    const lostHands = hands.map(h =>
      h.status === 'playing' || h.status === 'stood' ? { ...h, status: 'lost' as const } : h,
    );
    setPlayerHands(lostHands);
    setMessage(
      insured > 0 ? '莊家 Blackjack。保險賠付 2:1。' : '莊家 Blackjack。',
    );
    setGameState('gameOver');
    finalizeHandStats(lostHands, balanceRef.current, revealed, shoe);
    return false;
  };

  const switchTable = (tableId: string) => {
    if (gameState !== 'betting') return;
    if (!isTableUnlocked(tableId, stats.peakBankroll)) return;
    setStats(prev => ({ ...prev, tableId }));
    setCurrentBet(0);
    setSideBet(0);
    setBetHistory([]);
  };

  const applySettings = (next: BlackjackSettings) => {
    const deckChanged =
      next.rules.deckCount !== settings.rules.deckCount ||
      next.rules.penetration !== settings.rules.penetration;
    setSettings(next);
    if (deckChanged && gameState === 'betting') {
      setShoe(createShoe(next.rules.deckCount, next.rules.penetration));
      setRunningHiLo(0);
    }
  };

  const deal = async () => {
    const ppStake = sideBetsAllowed ? sideBet : 0;
    if (
      currentBet < table.minBet ||
      currentBet + ppStake > balance ||
      currentBet > table.maxBet
    ) {
      return;
    }
    if (sessionResult || gameState !== 'betting' || holeCardSuspense) return;

    let currentShoe = maybeReshuffle(shoe);
    if (currentShoe !== shoe) {
      setRunningHiLo(0);
      setMessage('牌靴已洗切。');
    }

    setBetHistory([]);
    clearHint();
    handDecisionsRef.current = [];
    statsRecordedRef.current = false;
    setHandVerdicts([]);
    setPeekResolved(false);
    handStartBalanceRef.current = balance;
    setBalanceTracked(prev => prev - currentBet - ppStake);
    setSideBet(0);
    setInsuranceBet(0);
    setDealKey(k => k + 1);

    const drawn = drawCards(currentShoe, 4);
    currentShoe = drawn.shoe;
    const [pCard1, dCard1, pCard2, dHole] = drawn.cards;
    const dCard2 = { ...dHole, isHidden: true };

    setShoe(currentShoe);
    noteSeenCards([pCard1, dCard1, pCard2]);

    const initialPlayerCards = [pCard1, pCard2];
    const initialDealerCards = [dCard1, dCard2];
    setDealerCards(initialDealerCards);

    let sideMsg = '';
    if (ppStake > 0) {
      const kind = classifyPerfectPair(initialPlayerCards);
      const payout = perfectPairsPayout(ppStake, kind);
      if (payout > 0) setBalanceTracked(prev => prev + payout);
      sideMsg =
        kind === 'none'
          ? '對子邊注未中'
          : `對子邊注：${perfectPairsLabel(kind)} +$${payout - ppStake}`;
    }

    const isPlayerBJ = isBlackjack(initialPlayerCards);
    const upIsAce = dCard1.rank === 'A';
    const upIsTen = isTenValue(dCard1.rank);
    const dealerPeeks = upIsAce || upIsTen;

    playDealCard();
    haptic('place');
    particles('dust', { el: feltRef.current });

    if (isPlayerBJ) {
      setPlayerHands([{ id: '1', cards: initialPlayerCards, bet: currentBet, status: 'playing' }]);
      setActiveHandIndex(0);
      setPeekPending(false);

      if (upIsAce) {
        setGameState('evenMoney');
        setMessage(
          sideMsg
            ? `${sideMsg} · Blackjack — 接受均分（1:1）或繼續比牌？`
            : 'Blackjack — 接受均分（1:1）或繼續比牌？',
        );
        return;
      }

      if (upIsTen) {
        await triggerHoleCardSuspense();
      }
      const revealed = revealDealer(initialDealerCards);
      const isDealerBJ = isBlackjack(revealed);
      setDealerCards(revealed);
      if (dCard2.isHidden) noteSeenCards([{ ...revealed[1], isHidden: false }]);
      playDealCard();

      if (isDealerBJ) {
        const nextHands: PlayerHand[] = [
          { id: '1', cards: initialPlayerCards, bet: currentBet, status: 'push' },
        ];
        setPlayerHands(nextHands);
        setBalanceTracked(prev => prev + currentBet);
        setMessage(sideMsg ? `${sideMsg} · 和局！雙方皆 Blackjack。` : '和局！雙方皆 Blackjack。');
        setGameState('gameOver');
        finalizeHandStats(nextHands, balanceRef.current, revealed, currentShoe);
      } else {
        const nextHands: PlayerHand[] = [
          { id: '1', cards: initialPlayerCards, bet: currentBet, status: 'blackjack' },
        ];
        setPlayerHands(nextHands);
        setBalanceTracked(prev => prev + blackjackPayout(currentBet, rules.bjPayout));
        setMessage(
          sideMsg
            ? `${sideMsg} · Blackjack！贏得 ${blackjackPayoutLabel(rules.bjPayout)}。`
            : `Blackjack！贏得 ${blackjackPayoutLabel(rules.bjPayout)}。`,
        );
        setGameState('gameOver');
        finalizeHandStats(nextHands, balanceRef.current, revealed, currentShoe);
      }
      return;
    }

    const hand: PlayerHand = {
      id: '1',
      cards: initialPlayerCards,
      bet: currentBet,
      status: 'playing',
    };
    setPlayerHands([hand]);
    setActiveHandIndex(0);
    setMessage(sideMsg);

    if (upIsAce) {
      setPeekPending(true);
      setGameState('insurance');
      setMessage(sideMsg ? `${sideMsg} · 莊家 Ace — 是否買保險？` : '莊家 Ace — 是否買保險？');
    } else if (dealerPeeks) {
      setPeekPending(true);
      setGameState('playing');
    } else {
      setPeekPending(false);
      setPeekResolved(true);
      setGameState('playing');
    }
  };

  const takeEvenMoney = () => {
    if (gameState !== 'evenMoney') return;
    const hand = playerHands[0];
    if (!hand) return;
    clearHint();
    recordDecision(asStrategyAction('takeEvenMoney'), 'evenMoney', hand);
    const payout = evenMoneyPayout(hand.bet);
    setPlayerHands([{ ...hand, status: 'blackjack' }]);
    setBalanceTracked(prev => prev + payout);
    const revealed = revealDealer(dealerCards);
    setDealerCards(revealed);
    if (dealerCards[1]?.isHidden) noteSeenCards([{ ...revealed[1], isHidden: false }]);
    setMessage(`均分 1:1 — 贏得 $${hand.bet}`);
    const nextHands: PlayerHand[] = [{ ...hand, status: 'blackjack' }];
    setGameState('gameOver');
    finalizeHandStats(nextHands, balanceRef.current);
  };

  const declineEvenMoney = async () => {
    if (gameState !== 'evenMoney') return;
    const hand = playerHands[0];
    if (!hand) return;
    clearHint();
    recordDecision(asStrategyAction('declineEvenMoney'), 'evenMoney', hand);
    await triggerHoleCardSuspense();
    const revealed = revealDealer(dealerCards);
    setDealerCards(revealed);
    if (dealerCards[1]?.isHidden) noteSeenCards([{ ...revealed[1], isHidden: false }]);
    playDealCard();
    if (isBlackjack(revealed)) {
      const nextHands: PlayerHand[] = [{ ...hand, status: 'push' }];
      setPlayerHands(nextHands);
      setBalanceTracked(prev => prev + hand.bet);
      setMessage('和局！雙方皆 Blackjack。');
      setGameState('gameOver');
      finalizeHandStats(nextHands, balanceRef.current);
    } else {
      const payout = blackjackPayout(hand.bet, rules.bjPayout);
      const nextHands: PlayerHand[] = [{ ...hand, status: 'blackjack' }];
      setPlayerHands(nextHands);
      setBalanceTracked(prev => prev + payout);
      setMessage(`Blackjack！贏得 ${blackjackPayoutLabel(rules.bjPayout)}。`);
      setGameState('gameOver');
      finalizeHandStats(nextHands, balanceRef.current);
    }
  };

  const takeInsurance = async () => {
    if (gameState !== 'insurance') return;
    const hand = playerHands[0];
    if (!hand) return;
    const cost = Math.floor(hand.bet / 2);
    if (balance < cost) return;

    clearHint();
    recordDecision(asStrategyAction('takeInsurance'), 'insurance', hand, {
      canSurrender: canSurrenderNow(),
    });
    setBalanceTracked(prev => prev - cost);
    setInsuranceBet(cost);
    setMessage('');

    await triggerHoleCardSuspense();

    if (!resolveDealerPeek(dealerCards, playerHands, cost)) return;
    setGameState('playing');
  };

  const declineInsurance = async () => {
    if (gameState !== 'insurance') return;
    const hand = playerHands[0];
    clearHint();
    if (hand) {
      recordDecision(asStrategyAction('declineInsurance'), 'insurance', hand, {
        canSurrender: canSurrenderNow(),
      });
    }
    setMessage('');

    await triggerHoleCardSuspense();

    if (!resolveDealerPeek(dealerCards, playerHands, 0)) return;
    setGameState('playing');
  };

  const canSurrenderNow = (): boolean => {
    if (rules.surrender === 'none') return false;
    if (gameState !== 'playing' && gameState !== 'insurance') return false;
    const hand = playerHands[activeHandIndex];
    if (!hand || hand.status !== 'playing' || hand.cards.length !== 2) return false;
    if (hand.fromSplit) return false;
    if (rules.surrender === 'late') {
      // Late: only after dealer is known not to have blackjack.
      return peekResolved && !peekPending;
    }
    // Early: allowed on the initial two-card decision, including vs non-peek upcards.
    return true;
  };

  const surrender = () => {
    if (!canSurrenderNow()) return;
    const hand = playerHands[activeHandIndex];
    if (!hand) return;

    clearHint();
    recordDecision(asStrategyAction('surrender'), gameState === 'insurance' ? 'insurance' : 'playing', hand, {
      canDouble: canDoubleActive(),
      canSplit: canSplitActive(),
      canSurrender: true,
    });
    const refund = surrenderRefund(hand.bet);
    const newHands = [...playerHands];
    newHands[activeHandIndex] = { ...hand, status: 'surrendered' };
    setPlayerHands(newHands);
    setBalanceTracked(prev => prev + refund);
    setInsuranceBet(0);
    setPeekPending(false);
    const revealed = revealDealer(dealerCards);
    setDealerCards(revealed);
    if (dealerCards[1]?.isHidden) noteSeenCards([{ ...revealed[1], isHidden: false }]);
    setMessage(`投降 — 取回半注 $${refund}`);
    setGameState('gameOver');
    finalizeHandStats(newHands, balanceRef.current, revealed, shoe);
  };

  const ensurePeeked = async (): Promise<boolean> => {
    if (!peekPending) return true;
    await triggerHoleCardSuspense();
    return resolveDealerPeek(dealerCards, playerHands, insuranceBet);
  };

  const canDoubleActive = (): boolean => {
    if (gameState !== 'playing') return false;
    const hand = playerHands[activeHandIndex];
    if (!hand || hand.status !== 'playing' || hand.cards.length !== 2) return false;
    if (hand.fromSplitAces) return false;
    if (hand.fromSplit && !rules.doubleAfterSplit) return false;
    return balance >= hand.bet;
  };

  const canSplitActive = (): boolean => {
    if (gameState !== 'playing') return false;
    const hand = playerHands[activeHandIndex];
    if (!hand || hand.status !== 'playing') return false;
    if (!isPairHand(hand.cards)) return false;
    if (balance < hand.bet) return false;
    if (playerHands.length >= rules.maxSplitHands) return false;
    if (hand.fromSplitAces && !rules.resplitAces) return false;
    if (isAcePair(hand.cards) && hand.fromSplit && !rules.resplitAces) return false;
    return true;
  };

  const advanceHand = (hands: PlayerHand[]) => {
    setPlayerHands(hands);
    if (activeHandIndex < hands.length - 1) {
      setActiveHandIndex(prev => prev + 1);
    } else {
      setGameState('dealerTurn');
    }
  };

  const hit = async () => {
    if (gameState !== 'playing') return;
    if (!(await ensurePeeked())) return;
    const activeHand = playerHands[activeHandIndex];
    if (!activeHand || activeHand.status !== 'playing') return;
    if (activeHand.fromSplitAces) return;

    clearHint();
    recordDecision(asStrategyAction('hit'), 'playing', activeHand, {
      canDouble: canDoubleActive(),
      canSplit: canSplitActive(),
      canSurrender: canSurrenderNow(),
    });

    const { card, shoe: nextShoe } = drawCard(shoe);
    setShoe(nextShoe);
    noteSeenCards([card]);

    const newHands = cloneHands(playerHands);
    newHands[activeHandIndex].cards.push(card);

    const score = calculateScore(newHands[activeHandIndex].cards);
    if (score > 21) {
      newHands[activeHandIndex].status = 'busted';
      haptic('error');
      advanceHand(newHands);
    } else {
      setPlayerHands(newHands);
    }
    playDealCard();
  };

  const stand = async () => {
    if (gameState !== 'playing') return;
    if (!(await ensurePeeked())) return;
    const activeHand = playerHands[activeHandIndex];
    if (!activeHand || activeHand.status !== 'playing') return;

    clearHint();
    recordDecision(asStrategyAction('stand'), 'playing', activeHand, {
      canDouble: canDoubleActive(),
      canSplit: canSplitActive(),
      canSurrender: canSurrenderNow(),
    });
    const newHands = cloneHands(playerHands);
    newHands[activeHandIndex].status = 'stood';
    advanceHand(newHands);
  };

  const doubleDown = async () => {
    if (!canDoubleActive()) return;
    if (!(await ensurePeeked())) return;
    const activeHand = playerHands[activeHandIndex];

    clearHint();
    recordDecision(asStrategyAction('double'), 'playing', activeHand, {
      canDouble: true,
      canSplit: canSplitActive(),
      canSurrender: canSurrenderNow(),
    });
    setBalanceTracked(prev => prev - activeHand.bet);
    playChip(activeHand.bet);
    haptic('impact');

    const { card, shoe: nextShoe } = drawCard(shoe);
    setShoe(nextShoe);
    noteSeenCards([card]);

    const newHands = cloneHands(playerHands);
    newHands[activeHandIndex].bet *= 2;
    newHands[activeHandIndex].isDoubled = true;
    newHands[activeHandIndex].cards.push(card);

    const score = calculateScore(newHands[activeHandIndex].cards);
    newHands[activeHandIndex].status = score > 21 ? 'busted' : 'stood';
    if (score > 21) haptic('error');
    advanceHand(newHands);
    playDealCard();
  };

  const split = async () => {
    if (!canSplitActive()) return;
    if (!(await ensurePeeked())) return;
    const hand = playerHands[activeHandIndex];

    clearHint();
    recordDecision(asStrategyAction('split'), 'playing', hand, {
      canDouble: canDoubleActive(),
      canSplit: true,
      canSurrender: canSurrenderNow(),
    });

    setBalanceTracked(prev => prev - hand.bet);
    playChip(hand.bet);
    haptic('impact');

    const drawn = drawCards(shoe, 2);
    setShoe(drawn.shoe);
    noteSeenCards(drawn.cards);

    const card1 = hand.cards[0];
    const card2 = hand.cards[1];
    const splittingAces = isAcePair(hand.cards);

    const newHand1: PlayerHand = {
      id: hand.id + '-a',
      cards: [card1, drawn.cards[0]],
      bet: hand.bet,
      status: 'playing',
      fromSplit: true,
      fromSplitAces: splittingAces,
    };
    const newHand2: PlayerHand = {
      id: hand.id + '-b',
      cards: [card2, drawn.cards[1]],
      bet: hand.bet,
      status: 'playing',
      fromSplit: true,
      fromSplitAces: splittingAces,
    };

    // Split aces: one card each, then stand (unless resplit allowed and pair again — handled next turn).
    if (splittingAces && !rules.resplitAces) {
      newHand1.status = 'stood';
      newHand2.status = 'stood';
    }

    const newHands = cloneHands(playerHands);
    newHands.splice(activeHandIndex, 1, newHand1, newHand2);
    setPlayerHands(newHands);

    if (splittingAces && !rules.resplitAces) {
      // If this was the last action across all hands, go to dealer.
      const allDone = newHands.every(h => h.status !== 'playing');
      if (allDone) setGameState('dealerTurn');
      else {
        const nextIdx = newHands.findIndex(h => h.status === 'playing');
        setActiveHandIndex(nextIdx >= 0 ? nextIdx : activeHandIndex);
      }
    }
    playDealCard();
  };

  useEffect(() => {
    if (gameState !== 'dealerTurn') return;

    const playDealer = async () => {
      let currentDealerCards = [...dealerCards];
      const holeWasHidden = currentDealerCards[1]?.isHidden;
      if (holeWasHidden) {
        await triggerHoleCardSuspense();
      }
      currentDealerCards = revealDealer(currentDealerCards);
      setDealerCards([...currentDealerCards]);
      if (holeWasHidden && currentDealerCards[1]) {
        noteSeenCards([{ ...currentDealerCards[1], isHidden: false }]);
        playDealCard();
      }

      const needsDealerPlay = playerHands.some(
        h => h.status === 'stood' || h.status === 'playing',
      );

      let currentShoe = shoe;
      if (needsDealerPlay) {
        const hitSoft17 = rules.dealerRule === 'H17';

        while (dealerShouldHit(currentDealerCards, hitSoft17)) {
          await new Promise(r => setTimeout(r, 550));
          const result = drawCard(currentShoe);
          currentShoe = result.shoe;
          currentDealerCards.push(result.card);
          setDealerCards([...currentDealerCards]);
          noteSeenCards([result.card]);
          playDealCard();
        }
        setShoe(currentShoe);
      }

      settleBets(currentDealerCards, currentShoe);
    };

    void playDealer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState]);

  const settleBets = (finalDealerCards: CardType[], currentShoe?: ShoeState) => {
    const dScore = calculateScore(finalDealerCards);
    const dBusted = dScore > 21;
    const dBJ = isBlackjack(finalDealerCards);

    let totalWinnings = 0;
    const newHands = cloneHands(playerHands);

    newHands.forEach(hand => {
      if (hand.status === 'busted' || hand.status === 'surrendered') return;
      if (hand.status === 'blackjack') return;

      const pScore = calculateScore(hand.cards);
      const pBJ = !hand.fromSplit && isBlackjack(hand.cards);

      if (pBJ && !dBJ) {
        hand.status = 'blackjack';
        totalWinnings += blackjackPayout(hand.bet, rules.bjPayout);
      } else if (dBusted || pScore > dScore) {
        hand.status = 'won';
        totalWinnings += hand.bet * 2;
      } else if (pScore < dScore || (dBJ && !pBJ)) {
        hand.status = 'lost';
      } else {
        hand.status = 'push';
        totalWinnings += hand.bet;
      }
    });

    setPlayerHands(newHands);
    if (totalWinnings > 0) {
      setBalanceTracked(prev => prev + totalWinnings);
    }
    setGameState('gameOver');
    finalizeHandStats(newHands, balanceRef.current, finalDealerCards, currentShoe ?? shoe);

    const dealerNote = dBusted ? '莊家爆牌。' : '莊家 ' + dScore + ' 點。';
    setMessage(dealerNote);
  };

  // Insurance, side bets, splits and even money all affect the actual net result.
  const roundDelta = balance - handStartBalanceRef.current;
  const resultPrompt = gameState !== 'gameOver' || !playerHands.length
    ? null
    : roundDelta > 0 ? 'win' : roundDelta < 0 ? 'lose' : 'push';

  useEffect(() => {
    if (gameState === 'betting') {
      setCelebration(null);
    }
    if (gameState === 'gameOver' && prevGameStateRef.current !== 'gameOver') {
      setShowModes(false);
      const isNaturalBJ = playerHands.some(
        h => h.status === 'blackjack' && !h.fromSplit,
      );
      const isDoubleWin = playerHands.some(
        h => (h.status === 'won' || h.status === 'blackjack') && h.isDoubled,
      );

      if (resultPrompt === 'win' && (isNaturalBJ || isDoubleWin)) {
        // Natural Blackjack win or winning Double Down hand: Vegas gold-burst celebration
        playWin();
        triggerChipFountain();
        shake(feltRef.current, 1.4);
        setFeltPulse(true);
        setTimeout(() => setFeltPulse(false), 950);
        setCelebration({
          id: Date.now(),
          title: isNaturalBJ ? 'BLACKJACK 21!' : 'DOUBLE DOWN WIN!',
          sub: isNaturalBJ
            ? `天生二十一點 · 爆金 +$${Math.max(0, roundDelta).toLocaleString()}`
            : `雙倍加注制勝 · 淨贏 +$${Math.max(0, roundDelta).toLocaleString()}`,
          variant: isNaturalBJ ? 'bj' : 'double',
        });
        setTimeout(() => setCelebration(null), 1650);
        haptic('win');
        setTimeout(() => haptic('impact'), 130);
      } else if (resultPrompt === 'win') {
        playWin();
        haptic('win');
        particles('confetti', { el: feltRef.current, strength: 1.1 });
      } else if (resultPrompt === 'lose') {
        playLose();
      }
    }
    prevGameStateRef.current = gameState;
  }, [gameState, resultPrompt, playerHands, roundDelta, triggerChipFountain]);

  const isBankrupt = balance < table.minBet && gameState === 'betting' && !sessionResult;

  const returnToCareer = useCallback(() => {
    sessionClosingRef.current = false;
    setSessionResult(null);
    setTableMode('career');
    tableModeRef.current = 'career';
    const career = loadBalance();
    setBalanceTracked(career);
    setSessionStartBalance(career);
    setHandVerdicts([]);
    clearHint();
    setCurrentBet(0);
    setSideBet(0);
    setBetHistory([]);
    setShoe(createShoe(settings.rules.deckCount, settings.rules.penetration));
    setRunningHiLo(0);
    setGameState('betting');
    setPlayerHands([]);
    setDealerCards([]);
    setMessage('');
    setDailyHandsPlayed(0);
    setDailyStrategyCorrect(0);
    setDailyStrategyTotal(0);
    dailyHandsRef.current = 0;
    dailyStratCorrectRef.current = 0;
    dailyStratTotalRef.current = 0;
    setTinHandsPlayed(0);
    setTinRivals([]);
    tinHandsRef.current = 0;
    tinRivalsRef.current = [];
    setShowModes(false);
  }, [settings.rules.deckCount, settings.rules.penetration]);

  const startDaily = () => {
    if (gameState !== 'betting' || tableMode !== 'career') return;
    sessionClosingRef.current = false;
    setSessionResult(null);
    setHandVerdicts([]);
    clearHint();
    setTableMode('daily');
    tableModeRef.current = 'daily';
    setShoe(createDailyShoe(todayKey));
    setRunningHiLo(0);
    setBalanceTracked(DAILY_START_BALANCE);
    setSessionStartBalance(DAILY_START_BALANCE);
    setCurrentBet(0);
    setSideBet(0);
    setBetHistory([]);
    setGameState('betting');
    setPlayerHands([]);
    setDealerCards([]);
    dailyHandsRef.current = 0;
    dailyStratCorrectRef.current = 0;
    dailyStratTotalRef.current = 0;
    setDailyHandsPlayed(0);
    setDailyStrategyCorrect(0);
    setDailyStrategyTotal(0);
    setMessage(`每日牌靴 ${todayKey} · ${DAILY_HANDS} 手 · 起手 $${DAILY_START_BALANCE}`);
    setShowModes(false);
  };

  const startTournament = () => {
    const career = loadBalance();
    if (career < TIN_BUY_IN) return;
    if (gameState !== 'betting' || tableMode !== 'career') return;
    saveBalance(career - TIN_BUY_IN);
    setHandVerdicts([]);
    clearHint();
    sessionClosingRef.current = false;
    setSessionResult(null);
    const seed = tournamentSeed(`${Date.now()}:${career}`);
    const tournamentShoe = createSeededShoe(6, seed ^ 0xc0ffee);
    const rivals = createRivalStates(seed, tournamentShoe);
    setTableMode('tournament');
    tableModeRef.current = 'tournament';
    setTinRivals(rivals);
    tinRivalsRef.current = rivals;
    tinHandsRef.current = 0;
    setTinHandsPlayed(0);
    setShoe(tournamentShoe);
    setRunningHiLo(0);
    setBalanceTracked(TIN_START_CHIPS);
    setSessionStartBalance(TIN_START_CHIPS);
    setCurrentBet(0);
    setSideBet(0);
    setBetHistory([]);
    setGameState('betting');
    setPlayerHands([]);
    setDealerCards([]);
    setMessage(`錫標賽開打 · 買入 $${TIN_BUY_IN} · ${TIN_HANDS} 手 · 不可救濟`);
    setShowModes(false);
  };

  const tryRecovery = () => {
    if (tableMode !== 'career') return;
    const result = applyRecovery(stats, stats.tableId);
    if (!result) return;
    setStats(result.stats);
    setBalanceTracked(result.balance);
    setCurrentBet(0);
    setSideBet(0);
    setBetHistory([]);
    setSessionStartBalance(result.balance);
    if (result.stats.recoveriesUsed > MAX_RECOVERIES) {
      setMessage(`緊急救濟：獲得 $${result.balance}（休閒桌 · 生涯戰績完全保留）`);
    } else {
      setMessage(`破產救濟：獲得 $${result.balance}（剩餘標準額度 ${MAX_RECOVERIES - result.stats.recoveriesUsed} 次）`);
    }
  };

  const doHardReset = () => {
    if (tableMode !== 'career') return;
    const reset = hardResetProgression();
    setStats(reset.stats);
    setSettings(reset.settings);
    setBalanceTracked(reset.balance);
    setCurrentBet(0);
    setSideBet(0);
    setBetHistory([]);
    setShoe(createShoe(reset.settings.rules.deckCount, reset.settings.rules.penetration));
    setRunningHiLo(0);
    setSessionStartBalance(reset.balance);
    setMessage('已重置籌碼與桌級進度。');
  };

  const resetRoundToBetting = () => {
    if (sessionResult || gameState !== 'gameOver') return;
    setGameState('betting');
    setPlayerHands([]);
    setDealerCards([]);
    if (currentBet > balance) setCurrentBet(0);
    setMessage(shoe.needsReshuffle ? '牌靴將於下局洗切。' : '');
    setInsuranceBet(0);
    setPeekPending(false);
    setPeekResolved(false);
    setBetHistory([]);
    setSideBet(0);
    clearHint();
    // Keep handVerdicts visible until next deal.
  };

  const copySessionShare = async () => {
    if (!sessionResult) return;
    try {
      await navigator.clipboard.writeText(sessionResult.shareText);
      setMessage('分享文字已複製');
    } catch {
      setMessage('無法複製，請手動選取分享文字');
    }
  };

  const playerDecisionPhase =
    gameState === 'playing' || gameState === 'insurance' || gameState === 'evenMoney';

  const canHint =
    settings.hintsEnabled &&
    playerDecisionPhase &&
    playerHands[activeHandIndex]?.status === 'playing';

  const handleHint = () => {
    if (!canHint) return;
    const hand = playerHands[activeHandIndex];
    const upcard = dealerCards[0];
    if (!hand || !upcard) return;

    const phase =
      gameState === 'evenMoney'
        ? 'evenMoney'
        : gameState === 'insurance'
          ? 'insurance'
          : 'playing';

    const action = recommendAction({
      phase,
      playerCards: hand.cards,
      dealerUpcard: upcard,
      canDouble: phase === 'playing' && canDoubleActive(),
      canSplit: phase === 'playing' && canSplitActive(),
      canSurrender: canSurrenderNow(),
      dealerRule: rules.dealerRule,
      surrenderRule: rules.surrender,
    });
    setHintLabel(STRATEGY_LABELS[action]);
    setMessage(`提示：${STRATEGY_LABELS[action]}`);
  };

  const insuranceCost = playerHands[0] ? Math.floor(playerHands[0].bet / 2) : 0;
  const feedbackSummary = summarizeHandFeedback(handVerdicts);
  const tc = trueCount(runningHiLo, cardsRemaining(shoe));
  const strategyRate =
    stats.strategyTotal > 0
      ? Math.round((stats.strategyCorrect / stats.strategyTotal) * 100)
      : null;

  const statusLabel = (status: PlayerHand['status']): string => {
    const map: Record<PlayerHand['status'], string> = {
      playing: '進行中',
      busted: '爆牌',
      stood: '停牌',
      won: '贏',
      lost: '輸',
      push: '和',
      blackjack: 'Blackjack',
      surrendered: '投降',
    };
    return map[status];
  };

  const tinStandings =
    tableMode === 'tournament' ? buildStandings(balance, '你', tinRivals) : [];
  const modeProgressLabel =
    tableMode === 'daily'
      ? `每日 ${dailyHandsPlayed}/${DAILY_HANDS}`
      : tableMode === 'tournament'
        ? `錫標 ${tinHandsPlayed}/${TIN_HANDS}`
        : null;

  const streakPrestige = getStreakPrestige(stats.streak);

  useKeyboardControls({
    onHit: hit,
    onStand: stand,
    onDouble: doubleDown,
    onSplit: split,
    onSurrender: surrender,
    onDeal: deal,
    onResetRound: resetRoundToBetting,
    onClearBet: clearBet,
    onMinBet: setMinBet,
    onUndoBet: handleUndo,
    onHint: handleHint,
    onPlaceChipIndex: idx => {
      const val = table.chipValues[idx];
      if (val != null) placeBet(val);
    },
    onTakeInsurance: takeInsurance,
    onDeclineInsurance: declineInsurance,
    onTakeEvenMoney: takeEvenMoney,
    onDeclineEvenMoney: declineEvenMoney,
    onToggleShortcuts: () => setShowShortcuts(prev => !prev),
    canHit: gameState === 'playing' && !playerHands[activeHandIndex]?.fromSplitAces,
    canStand: gameState === 'playing',
    canDouble: canDoubleActive(),
    canSplit: canSplitActive(),
    canSurrender: canSurrenderNow(),
    canDeal:
      currentBet >= table.minBet &&
      currentBet + (sideBetsAllowed ? sideBet : 0) <= balance &&
      !sessionResult,
    canResetRound: gameState === 'gameOver',
    canUndoBet,
    canHint: !!canHint,
    gameState,
    hasOpenModal: !!practice || holeCardSuspense || drawerOpen || showRules || showLore || showStats || showModes || showShortcuts || !!sessionResult,
  });

  const feltRuleStamp =
    rules.dealerRule === 'H17' ? '莊家軟 17 要牌' : '莊家軟 17 停牌';

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <div
        ref={feltRef}
        data-bj-felt="1"
        className="h-dvh min-h-screen max-h-screen w-full bj-walnut-frame p-1.5 sm:p-2.5 md:p-3.5 text-[#faf6ee] overflow-hidden relative flex flex-col"
      >
        {gameState !== 'gameOver' && !showModes && (
          <BackToMenu onBackToTitle={() => setShowModes(true)} titleLabel="遊戲選單" />
        )}

        {/* Inner Brass-Trimmed Emerald Baize Tabletop */}
        <div
          className="flex-1 min-h-0 w-full rounded-[16px] sm:rounded-[22px] bj-felt-well relative overflow-hidden flex flex-col items-center justify-between px-2.5 py-2 sm:px-5 sm:py-3.5 md:px-6 md:py-4"
          style={{ '--bj-felt-img': `url("${publicAsset('felt.jpg')}")` } as React.CSSProperties}
        >
          {/* Dealer Hole Card Suspense Vignette */}
          <div
            className={`pointer-events-none absolute inset-0 z-30 transition-all duration-200 ease-out ${
              holeCardSuspense ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                'radial-gradient(circle at 50% 28%, rgba(0, 0, 0, 0.08) 0%, rgba(0, 0, 0, 0.56) 58%, rgba(0, 0, 0, 0.86) 100%)',
            }}
            aria-hidden="true"
          />

          {/* Celebratory Brass Rim Pulse */}
          <div
            className={`pointer-events-none absolute inset-0 z-20 rounded-[16px] sm:rounded-[22px] transition-all duration-300 ease-out ${
              feltPulse
                ? 'opacity-100 ring-4 ring-[#fde047]/80 shadow-[inset_0_0_96px_rgba(250,204,21,0.38)]'
                : 'opacity-0'
            }`}
            aria-hidden="true"
          />

          {/* Blackjack 21 & Double-Down Gold-Burst Celebration Overlay */}
          <AnimatePresence>
            {celebration && (
              <motion.div
                key={celebration.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="bj-jackpot-overlay"
                aria-hidden="true"
              >
                <div className="bj-jackpot-rays" />
                {!reduceMotion &&
                  GOLD_SPARKS.map((sp, idx) => (
                    <span
                      key={idx}
                      className="bj-gold-spark"
                      style={
                        {
                          '--tx': sp.tx,
                          '--ty': sp.ty,
                          animationDelay: `${(idx % 4) * 55}ms`,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                <motion.div
                  initial={{ scale: 0.72, y: 18, opacity: 0 }}
                  animate={{ scale: 1, y: 0, opacity: 1 }}
                  exit={{ scale: 0.9, y: -12, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                  className={`bj-jackpot-banner ${celebration.variant === 'double' ? 'is-double' : ''}`}
                >
                  <div className="bj-jackpot-title">{celebration.title}</div>
                  <div className="bj-jackpot-sub">{celebration.sub}</div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Restrained Warm Top Bar */}
          <TableTopBar
            table={table}
            balance={balance}
            currentBet={currentBet}
            sideBet={sideBet}
            sideBetsAllowed={sideBetsAllowed}
            rules={rules}
            tableMode={tableMode}
            modeProgressLabel={modeProgressLabel}
            streak={stats.streak}
            streakTitle={streakPrestige.title}
            tinStandings={tinStandings}
            drawerOpen={drawerOpen}
            onOpenModes={() => setShowModes(true)}
            onOpenRules={() => setShowRules(true)}
            onToggleDrawer={() => setDrawerOpen(prev => !prev)}
          />

          {/* Serene Expansive Baize Felt Playfield */}
          <main data-phase={gameState} className="bj-playfield flex-1 min-h-0 w-full max-w-4xl flex flex-col items-center justify-between py-1.5 sm:py-3 relative z-10">
            {/* Dealer Zone with 3-Tier Illustrated Dealer Portrait */}
            <div className="flex flex-col items-center gap-1.5 sm:gap-2 shrink-0">
              {(() => {
                const dealer = getDealerPersona(table.id, tableMode);
                const acting = gameState === 'dealerTurn' || holeCardSuspense;
                return (
                  <div
                    className={`bj-dealer-pill ${acting ? 'is-acting' : ''}`}
                    style={
                      {
                        '--dealer-ring': dealer.ring,
                        '--dealer-glow': dealer.glow,
                        '--dealer-accent': dealer.accent,
                      } as React.CSSProperties
                    }
                  >
                    <div className="bj-dealer-avatar">
                      <img src={dealer.avatar} alt={dealer.name} />
                    </div>
                    <div className="bj-dealer-meta">
                      <span className="bj-dealer-tier">{dealer.tier}</span>
                      <span className="bj-dealer-name">{dealer.name}</span>
                    </div>
                  </div>
                );
              })()}

              {dealerCards.length > 0 ? (
                <div
                  className={`flex ${
                    dealerCards.length <= 3
                      ? 'gap-2 sm:gap-2.5'
                      : '-space-x-4 sm:-space-x-5 md:-space-x-6'
                  }`}
                >
                  <AnimatePresence>
                    {dealerCards.map((card, i) => (
                      <motion.div
                        key={`${dealKey}-d-${i}-${card.rank}-${card.suit}`}
                        initial={{ opacity: 0, y: -44, x: 36, rotate: 9, scale: 0.88 }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          x: 0,
                          rotate: 0,
                          scale: card.isHidden && holeCardSuspense ? 1.07 : 1,
                        }}
                        transition={{ type: 'spring', stiffness: 310, damping: 24, delay: i * 0.11 }}
                        className={
                          card.isHidden && holeCardSuspense
                            ? 'relative z-20 ring-2 ring-[#e4c680] rounded-xl shadow-[0_0_24px_rgba(228,198,128,0.55)]'
                            : ''
                        }
                      >
                        <Card card={card} />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="bj-welcome-deck" aria-hidden="true">
                  {[0, 1, 2].map((id) => (
                    <span key={id} className="bj-card-back"><i>♠</i></span>
                  ))}
                </div>
              )}

              {gameState !== 'betting' && dealerCards.length > 0 && !dealerCards[1]?.isHidden && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-[#23150d]/92 px-3 py-0.5 rounded-full text-xs font-bold text-[#faf6ee] border border-[#c8a45c]/40 shadow tabular-nums"
                >
                  {formatHandTotal(dealerCards)}
                </motion.div>
              )}
            </div>

            {/* Center Open Felt Band: Brass-Printed Table Legend + Editorial Status Banner */}
            <div className="bj-center flex-1 min-h-[2.75rem] w-full relative flex flex-col items-center justify-center px-3">
              {gameState === 'betting' && !isBankrupt && (
                <div className="bj-table-mark">
                  <div className="bj-table-heading" aria-hidden="true">BLACKJACK</div>
                  <p>{feltRuleStamp} · 天生二十一點賠付 {rules.bjPayout}</p>
                  <button type="button" onClick={() => setPractice(PRACTICE_SET)}>
                    <span aria-hidden="true">♠</span> 五手決策練習 <span aria-hidden="true">→</span>
                  </button>
                </div>
              )}

              {gameState === 'playing' && !message && (
                <div className="bj-rail-mark" aria-hidden="true">
                  <div>♣　♦　♠　♥</div>
                  <p>BLACKJACK　·　{rules.bjPayout}</p>
                </div>
              )}
              <AnimatePresence mode="wait">
                {message && (
                  <motion.div
                    key={message}
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.97 }}
                    className="relative z-10 px-4 py-1 rounded-full bg-[#1c110a]/92 border border-[#c8a45c]/40 text-xs sm:text-base font-black text-[#f4d78f] tracking-wide text-center shadow-lg"
                  >
                    {message}
                  </motion.div>
                )}
              </AnimatePresence>
              {gameState === 'gameOver' && settings.feedbackEnabled && handVerdicts.length > 0 && (
                <div
                  className={`relative z-10 mt-1 text-[11px] sm:text-xs font-bold text-center ${
                    feedbackSummary.correct === feedbackSummary.total
                      ? 'text-[#9be0bc]'
                      : 'text-[#e6d7ba]'
                  }`}
                >
                  {feedbackSummary.headline}
                  {feedbackSummary.lines.length === 1 ? ` — ${feedbackSummary.lines[0]}` : null}
                </div>
              )}
            </div>

            {/* Player Zone: Betting Circle OR Active Hands (never vertically clipped) */}
            <div className="shrink-0 w-full flex flex-col items-center justify-end gap-1.5 pb-0.5">
              {gameState === 'betting' ? (
                <div className="flex items-center justify-center gap-5 sm:gap-7">
                  <div className="flex flex-col items-center gap-1">
                    <div
                      className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 border-dashed flex flex-col items-center justify-center transition-all ${
                        currentBet > 0
                          ? 'border-[#fde047]/80 bg-[#0a2f22]/78 bj-bet-circle-live'
                          : 'border-[#c8a45c]/45 bg-[#09241b]/45'
                      }`}
                    >
                      {currentBet > 0 ? (
                        <FeltChipStack amount={currentBet} denominations={table.chipValues} />
                      ) : (
                        <span className="text-[11px] tracking-[0.2em] text-[#d6c29a]/65 font-bold">
                          下注區
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-[#f3dfb4] tracking-wider tabular-nums">
                      {currentBet > 0 ? `主注 $${currentBet}` : `下限 $${table.minBet}`}
                    </div>
                  </div>

                  {sideBetsAllowed && sideBet > 0 && (
                    <div className="flex flex-col items-center gap-1">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-dashed border-[#8fd3ae]/60 bg-[#0b2e22]/75 flex items-center justify-center shadow-inner">
                        <span className="text-xs font-black text-[#b8ebd0] tabular-nums">
                          ${sideBet}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-[#9fd9ba]">對子邊注</div>
                    </div>
                  )}
                </div>
              ) : (
                <div ref={handStrip} className="relative w-full overflow-x-auto py-1">
                  <div className="flex w-max mx-auto gap-4 sm:gap-7 px-2">
                  <AnimatePresence>
                    {playerHands.map((hand, i) => {
                      const isActive = activeHandIndex === i && gameState === 'playing';
                      return (
                        <motion.div
                          key={hand.id}
                          data-active-hand={isActive}
                          initial={{ opacity: 0, y: 24 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`flex flex-col items-center gap-1.5 transition-all duration-200 ${
                            isActive ? 'scale-[1.03]' : 'opacity-90'
                          }`}
                        >
                          <div className="text-[#d6c7ae] tracking-[0.18em] text-[11px] font-bold">
                            玩家 {playerHands.length > 1 ? i + 1 : ''}
                          </div>
                          <div className="relative">
                            {isActive && (
                              <div
                                aria-hidden="true"
                                className="absolute -inset-2 rounded-2xl border border-[#e4c680]/65 bg-[#c8a45c]/[0.06] pointer-events-none"
                              />
                            )}
                            <div
                              className={`flex relative z-10 ${
                                hand.cards.length <= 3
                                  ? 'gap-2 sm:gap-2.5'
                                  : '-space-x-4 sm:-space-x-5 md:-space-x-6'
                              }`}
                            >
                              {hand.cards.map((card, j) => (
                                <motion.div
                                  key={`${dealKey}-${hand.id}-${j}-${card.rank}`}
                                  initial={{ opacity: 0, y: -36, x: -28, rotate: -8, scale: 0.88 }}
                                  animate={{ opacity: 1, y: 0, x: 0, rotate: 0, scale: 1 }}
                                  transition={{
                                    type: 'spring',
                                    stiffness: 310,
                                    damping: 24,
                                    delay: j * 0.09,
                                  }}
                                >
                                  <Card card={card} />
                                </motion.div>
                              ))}
                            </div>
                          </div>
                          <div className="flex flex-wrap justify-center items-center gap-1.5 mt-0.5">
                            <div className="bg-[#23150d]/92 px-2.5 py-0.5 rounded-full text-xs font-bold text-[#faf6ee] border border-[#c8a45c]/35 tabular-nums">
                              {formatHandTotal(hand.cards)}
                            </div>
                            <div className="bg-[#c8a45c]/18 text-[#f5e1b3] px-2.5 py-0.5 rounded-full text-xs font-bold border border-[#c8a45c]/45 tabular-nums">
                              ${hand.bet}
                            </div>
                            {hand.status !== 'playing' && (
                              <div
                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold tracking-wider ${
                                  hand.status === 'won' || hand.status === 'blackjack'
                                    ? 'bg-[#1d5e41]/85 text-[#e6faef] border border-[#7ad1a6]/50'
                                    : hand.status === 'lost' ||
                                        hand.status === 'busted' ||
                                        hand.status === 'surrendered'
                                      ? 'bg-[#6f2025]/85 text-[#fce6e6] border border-[#d67a7d]/45'
                                      : 'bg-[#382b22]/85 text-[#e6dbc8] border border-[#c8a45c]/35'
                                }`}
                              >
                                {statusLabel(hand.status)}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                  </div>
                </div>
              )}
            </div>
          </main>

          {/* Tactile Action Dock */}
          <TableActionDock
            resolving={holeCardSuspense}
            gameState={gameState}
            tableMode={tableMode}
            table={table}
            stats={stats}
            balance={balance}
            currentBet={currentBet}
            sideBet={sideBet}
            sideBetsAllowed={sideBetsAllowed}
            isBankrupt={isBankrupt}
            hasSessionResult={!!sessionResult}
            canUndoBet={canUndoBet}
            canDouble={canDoubleActive()}
            canSplit={canSplitActive()}
            canSurrender={canSurrenderNow()}
            activeHand={playerHands[activeHandIndex]}
            insuranceCost={insuranceCost}
            hintLabel={hintLabel}
            onSwitchTable={switchTable}
            onPlaceBet={placeBet}
            onPlaceSideBet={placeSideBet}
            onClearBet={clearBet}
            onSetMinBet={setMinBet}
            onUndoBet={handleUndo}
            onDeal={() => void deal()}
            onHit={() => void hit()}
            onStand={() => void stand()}
            onDouble={() => void doubleDown()}
            onSplit={() => void split()}
            onSurrender={surrender}
            onTakeInsurance={() => void takeInsurance()}
            onDeclineInsurance={() => void declineInsurance()}
            onTakeEvenMoney={takeEvenMoney}
            onDeclineEvenMoney={() => void declineEvenMoney()}
            onResetRound={resetRoundToBetting}
            onTryRecovery={tryRecovery}
            onHardReset={doHardReset}
            onFinishSpecialBankrupt={() => {
              if (tableMode === 'daily') finishDailyRun(balance, false);
              else finishTournament(balance);
            }}
          />
        </div>

        {/* Optional Collapsed-by-Default Table Data Drawer */}
        <TableDataDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          shoe={shoe}
          dealerCards={dealerCards}
          playerHands={playerHands}
          activeHandIndex={activeHandIndex}
          gameState={gameState}
          runningHiLo={runningHiLo}
          trueCountVal={tc}
          showCountSetting={settings.mode === 'counting' && settings.showCount}
          streak={stats.streak}
          canDouble={canDoubleActive()}
          canSplit={canSplitActive()}
          canSurrender={canSurrenderNow()}
          canHint={!!canHint}
          hintLabel={hintLabel}
          onRequestHint={handleHint}
          onOpenStats={() => setShowStats(true)}
          onOpenLore={() => setShowLore(true)}
          onOpenShortcuts={() => setShowShortcuts(true)}
        />

        {gameState === 'gameOver' && resultPrompt && !sessionResult && (
          <ResultOverlay
            title={
              resultPrompt === 'win' ? '你贏了！' : resultPrompt === 'lose' ? '你輸了' : '和局'
            }
            subtitle={
              settings.feedbackEnabled && feedbackSummary.total > 0
                ? `${message.replace(/。$/, '')} · ${feedbackSummary.headline}`
                : message || undefined
            }
            variant={resultPrompt === 'win' ? 'win' : resultPrompt === 'lose' ? 'lose' : 'neutral'}
            stats={[
              { label: '餘額', value: `$${balance}` },
              { label: '本局淨額', value: (roundDelta < 0 ? '−' : roundDelta > 0 ? '+' : '') + '$' + Math.abs(roundDelta) },
              ...(tableMode === 'career'
                ? [{ label: '連勝', value: String(stats.streak) }]
                : [{ label: '進度', value: modeProgressLabel ?? '—' }]),
              ...(tableMode === 'career' && strategyRate != null
                ? [{ label: '策略命中', value: `${strategyRate}%` }]
                : []),
              ...(tableMode === 'daily' && dailyStrategyTotal > 0
                ? [
                    {
                      label: '本日策略',
                      value: `${dailyStrategyCorrect}/${dailyStrategyTotal}`,
                    },
                  ]
                : []),
            ]}
            primaryLabel={balance < table.minBet ? '處理破產' : '下一局'}
            onPrimary={() => {
              resetRoundToBetting();
            }}
            extraAction={settings.feedbackEnabled && handVerdicts.length > 0 && (
              <button type="button" className="bj-review-button" onClick={() => setPractice(handDecisionsRef.current)}>
                本局決策複盤
              </button>
            )}
            secondaryLabel="遊戲選單"
            onSecondary={() => {
              resetRoundToBetting();
              setShowModes(true);
            }}
          />
        )}

        {sessionResult && (
          <ResultOverlay
            title={sessionResult.title}
            subtitle={sessionResult.subtitle}
            variant={sessionResult.variant}
            stats={sessionResult.stats}
            primaryLabel="返回生涯桌"
            onPrimary={returnToCareer}
            secondaryLabel="複製分享"
            onSecondary={() => {
              void copySessionShare();
            }}
          />
        )}

        {practice && (
          <React.Suspense fallback={<p role="status" className="fixed inset-0 z-[100] bg-black/80 grid place-items-center">正在準備練習…</p>}>
            <DecisionPractice spots={practice} onClose={() => setPractice(null)} />
          </React.Suspense>
        )}

        {showRules && (
          <RulesPanel
            settings={settings}
            disabled={gameState !== 'betting' || tableMode !== 'career'}
            onChange={applySettings}
            onClose={() => setShowRules(false)}
            onOpenLore={() => {
              setShowRules(false);
              setShowLore(true);
            }}
          />
        )}

        {showLore && (
          <OriginLoreModal dossier={BLACKJACK_LORE} onClose={() => setShowLore(false)} />
        )}

        <ModesPanel
          open={showModes}
          canChangeMode={gameState === 'betting' && !holeCardSuspense}
          onClose={() => setShowModes(false)}
          careerBalance={tableMode === 'career' ? balance : loadBalance()}
          dailyPersist={dailyPersist}
          todayKey={todayKey}
          todayRecord={dailyPersist.days[todayKey]}
          tournamentBest={tournamentBest}
          onStartDaily={startDaily}
          onStartTournament={startTournament}
          onReturnCareer={returnToCareer}
          activeMode={tableMode}
          onOpenLore={() => {
            setShowModes(false);
            setShowLore(true);
          }}
        />

        {showStats && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-3">
            <div className="w-full max-w-md rounded-2xl bg-[#1f1510] border border-[#c8a45c]/35 shadow-2xl p-4 sm:p-5 text-[#f5ede0]">
              <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-[#c8a45c]/20">
                <h2 className="text-lg font-black tracking-wider text-[#f3dfb4]">戰績</h2>
                <button
                  type="button"
                  onClick={() => setShowStats(false)}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#2d1e15] hover:bg-[#3d291d] border border-[#c8a45c]/25 font-bold touch-manipulation"
                  aria-label="關閉"
                >
                  ✕
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                {[
                  ['局數', stats.hands],
                  ['勝', stats.wins],
                  ['負', stats.losses],
                  ['和', stats.pushes],
                  ['Blackjack', stats.blackjacks],
                  ['連勝', `${stats.streak}（最佳 ${stats.bestStreak}）`],
                  ['峰值籌碼', `$${stats.peakBankroll}`],
                  ['淨利', `$${stats.netProfit}`],
                  ['破產次數', stats.bustOuts],
                  [
                    '救濟已用',
                    stats.recoveriesUsed > MAX_RECOVERIES
                      ? `${stats.recoveriesUsed} 次（標準上限 ${MAX_RECOVERIES}）`
                      : `${stats.recoveriesUsed}/${MAX_RECOVERIES}`,
                  ],
                  [
                    '策略命中',
                    stats.strategyTotal
                      ? `${stats.strategyCorrect}/${stats.strategyTotal}（${strategyRate}%）`
                      : '—',
                  ],
                  ['已解鎖桌', unlockedTables(stats.peakBankroll).length],
                  ['每日連續', `${currentStreak(dailyPersist, todayKey)} 天`],
                  [
                    '錫標最佳',
                    tournamentBest.entries
                      ? `第 ${tournamentBest.bestRank}（${tournamentBest.wins} 冠）`
                      : '—',
                  ],
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="bg-[#150e0a] rounded-lg px-3 py-2 border border-[#c8a45c]/20"
                  >
                    <dt className="text-[10px] text-[#a9977e] font-bold tracking-wider">{label}</dt>
                    <dd className="font-black text-[#f3dfb4]">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[11px] text-[#a9977e]">
                本局起始餘額 ${sessionStartBalance}。桌級以峰值籌碼解鎖，破產不會再白送 $1000。
              </p>
            </div>
          </div>
        )}

        <KeyboardShortcutsModal
          open={showShortcuts}
          onClose={() => setShowShortcuts(false)}
        />
      </div>
    </MotionConfig>
  );
}