import { useTurnDelay } from './hooks/useTurnDelay';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ArrowRight, BookOpen, Volume2, VolumeX, HelpCircle, Lightbulb, Scale, Undo2, Sliders } from 'lucide-react';
import { BackToMenu } from '@clubhouse/shared/BackToMenu';
import { ResultOverlay } from '@clubhouse/shared/ResultOverlay';
import { haptic, particles, shake } from '@clubhouse/shared/juice';
import {
  playCapture,
  playCombo,
  playGoal,
  playLose,
  playMove,
  playTone,
  playWin,
} from '@clubhouse/shared/synthAudio';
import { Card as CardComponent } from './components/Card';
import { CharacterSelect } from './components/CharacterSelect';
import { MatchScoreboard } from './components/MatchScoreboard';
import { CapturedPanel } from './components/CapturedPanel';
import { PlayerAvatar } from './components/PlayerAvatar';
import { YakuCelebration, type YakuCelebrationPayload } from './components/YakuCelebration';
import {
  FirstRunGuide,
  hasSeenFirstRunGuide,
} from './components/FirstRunGuide';
import { TacticalRadarLeftWing } from './components/TacticalRadarLeftWing';
import { TacticalRadarRightWing } from './components/TacticalRadarRightWing';
import { TacticalMobileBrief } from './components/TacticalMobileBrief';
import { KeyboardHud } from './components/KeyboardHud';
import { analyzeTacticalRadar } from './utils/tacticalRadar';
import { JourneyAtlas, JourneyHeader, JourneyResult } from './components/Journey';
import { gradeJourney, restoreStamps, SEASONS, seasonDeal, STAMP_KEY, type Journey } from './utils/journey';
import { getPersonality } from './utils/personalities';
import { getCharacterById, getCharacterImageUrl } from './characters';
import { getCardImageUrl } from './cardImages';
import { resolvePublicAsset } from './assetUrl';
import { useBgm } from './hooks/useBgm';
import { useCharacterSelection } from './hooks/useCharacterSelection';
import { useOpponentSelection } from './hooks/useOpponentSelection';
import { Card, GameState, Phase } from './types';
import { deal, calculateYaku, getMatchingCards, resolveRoundScores, calculateFinalRoundPoints, WIN_SCORE_OPTIONS, WIN_SCORE_LABELS, type WinScore } from './utils/gameLogic';
import {
  Difficulty,
  DIFFICULTY_LABELS,
  DIFFICULTY_BLURBS,
  getPlayerHint,
  pickBotFieldMatch,
  pickBotHandPlay,
  shouldBotKoiKoi,
  type HintChoice,
} from './utils/botAi';
import {
  loadStats,
  recordResult,
  saveStats,
  withDifficulty,
  withWinScore,
  type MatchStats,
} from './utils/stats';
import {
  loadCodex,
  recordYakuCompletions,
  saveCodex,
  type YakuCodexState,
} from './utils/yakuCodex';
import { motion, AnimatePresence } from 'motion/react';

const RulesModal = React.lazy(() => import('./components/RulesModal').then(module => ({ default: module.RulesModal })));
const DecisionPractice = React.lazy(() => import('./components/DecisionPractice').then(module => ({ default: module.DecisionPractice })));
const YakuCodexModal = React.lazy(() => import('./components/YakuCodexModal').then(module => ({ default: module.YakuCodexModal })));
type SfxKind = 'match' | 'yaku' | 'yaku_unlock' | 'win' | 'draw' | 'lose' | 'koikoi' | 'snap';

/** Tatami table — juice particles / shake anchor (presentation only). */
const juiceTableRef: { current: HTMLElement | null } = { current: null };

function playSfx(kind: SfxKind): void {
  const table = juiceTableRef.current;
  if (kind === 'snap') {
    playTone(1800, 'triangle', 0.04, 0, 0.3);
    playTone(480, 'sine', 0.08, 0, 0.2);
    haptic('tap');
    if (table) shake(table, 0.45);
  } else if (kind === 'koikoi') {
    playTone(330, 'sawtooth', 0.25, 0, 0.3);
    playTone(495, 'triangle', 0.35, 0, 0.25);
    haptic('combo');
    if (table) shake(table, 0.6);
  } else if (kind === 'match') {
    playCapture();
    haptic('place');
    particles('sparkle', { el: table });
  } else if (kind === 'yaku') {
    playGoal();
    haptic('combo');
    particles('burst', { el: table });
    particles('confetti', { el: table, count: 40 });
  } else if (kind === 'yaku_unlock') {
    playGoal();
    playCombo(3);
    particles('confetti', { el: table });
  } else if (kind === 'win') {
    playWin();
    haptic('win');
    shake(table, 0.95);
  } else if (kind === 'lose') {
    playLose();
  } else {
    playMove();
  }
}

const initialState: GameState = {
  deck: [],
  field: [],
  playerHand: [],
  botHand: [],
  playerCaptured: [],
  botCaptured: [],
  playerYaku: [],
  botYaku: [],
  playerPoints: 0,
  botPoints: 0,
  phase: 'idle',
  selectedHandCard: null,
  drawnCard: null,
  matchingFieldCards: [],
  message: '歡迎來到花牌 (Koi-Koi)！點擊開始遊戲。',
  playerScore: 0,
  botScore: 0,
  round: 1,
  dealer: 'player',
  koiKoiCount: { player: 0, bot: 0 },
  winner: null,
};

export default function App() {
  const [atlas, setAtlas] = useState(false);
  const [journey, setJourney] = useState<Journey | null>(null);
  const [stamps, setStamps] = useState(() => {
    try { return restoreStamps(localStorage.getItem(STAMP_KEY)); }
    catch { return restoreStamps(null); }
  });
  const [saved, setSaved] = useState(true);
  const [seasonPage, setSeasonPage] = useState<Journey>({ index: 0, oath: 'collect' });
  const [state, setState] = useState<GameState>(initialState);
  const season = journey && SEASONS[journey.index];
  const seasonEnded = !!season && (state.phase === 'round_end' || state.phase === 'game_over');
  const [history, setHistory] = useState<GameState[]>([]);
  const [showRules, setShowRules] = useState(false);
  const [showCodex, setShowCodex] = useState(false);
  const [showPractice, setShowPractice] = useState(false);
  const [showFirstRun, setShowFirstRun] = useState(() => !hasSeenFirstRunGuide());
  const [stats, setStats] = useState<MatchStats>(() => loadStats());
  const [codex, setCodex] = useState<YakuCodexState>(() => loadCodex());
  const [celebration, setCelebration] = useState<YakuCelebrationPayload | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => loadStats().lastDifficulty);
  const [winScore, setWinScore] = useState<WinScore>(() => loadStats().lastWinScore);
  const [sevenMonMultiplier, setSevenMonMultiplier] = useState(true);
  const [hint, setHint] = useState<HintChoice | null>(null);
  const [leftWingCollapsed, setLeftWingCollapsed] = useState(false);
  const [rightWingCollapsed, setRightWingCollapsed] = useState(false);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [cursorMatchIndex, setCursorMatchIndex] = useState(0);
  const [hoveredHandCardId, setHoveredHandCardId] = useState<string | null>(null);
  const decisionHeadingRef = useRef<HTMLHeadingElement>(null);
  const lockRef = useRef(false);
  const statsRecordedRef = useRef(false);
  const { schedule, cancel: cancelTurn, paused } = useTurnDelay(
    showRules || showCodex || showPractice || showFirstRun || atlas || seasonEnded,
  );
  const difficultyRef = useRef(difficulty);
  difficultyRef.current = season?.difficulty ?? difficulty;
  const winScoreRef = useRef(winScore);
  winScoreRef.current = winScore;
  const sevenMonMultiplierRef = useRef(sevenMonMultiplier);
  sevenMonMultiplierRef.current = sevenMonMultiplier;
  const { character, characterId, setCharacterId } = useCharacterSelection();
  const selectedFoe = useOpponentSelection();
  const { opponentId, setOpponentId } = selectedFoe;
  const opponent = season ? getCharacterById(season.host) : selectedFoe.opponent;
  const personality = season ? getPersonality(season.host) : selectedFoe.personality;
  const personalityRef = useRef(personality.style);
  personalityRef.current = personality.style;
  const opponentNameRef = useRef(opponent.name);
  opponentNameRef.current = opponent.name;
  const catchphrasesRef = useRef(personality.catchphrases);
  catchphrasesRef.current = personality.catchphrases;
  const { muted, toggleMute, unlock, currentTitle } = useBgm();
  const playerAvatarUrl = getCharacterImageUrl(character);
  const opponentAvatarUrl = getCharacterImageUrl(opponent);
  const roomBgUrl = useMemo(() => resolvePublicAsset('textures/room-bg.jpg'), []);
  const tatamiBgUrl = useMemo(() => resolvePublicAsset('textures/tatami.jpg'), []);
  const clearCelebration = useCallback(() => setCelebration(null), []);

  const pushHistory = useCallback((snapshot: GameState) => {
    setHistory(prev => [...prev, structuredClone(snapshot)]);
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  // The setup screen and the table replace each other in the same document, so
  // the window keeps whatever scroll position the other one left behind — and
  // 開始對局 sits at the bottom of a tall setup screen. Keyed on the *screen*
  // rather than on `phase`, because phase also changes on every turn and
  // yanking the page mid-hand would be worse than the bug.
  const onSetupScreen = state.phase === 'idle';
  const canOpenPractice = onSetupScreen || state.phase === 'player_turn_hand';
  const isDecisionPhase = state.phase === 'player_koi_koi';
  const pendingCard = state.phase === 'player_turn_hand_match' ? state.selectedHandCard
    : state.phase === 'player_turn_draw_match' ? state.drawnCard : null;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [onSetupScreen, atlas, seasonEnded]);

  useEffect(() => {
    if (isDecisionPhase) decisionHeadingRef.current?.focus();
  }, [isDecisionPhase]);

  const applyDifficulty = useCallback((next: Difficulty) => {
    setDifficulty(next);
    setStats(prev => {
      const updated = withDifficulty(prev, next);
      saveStats(updated);
      return updated;
    });
  }, []);

  const applyWinScore = useCallback((next: WinScore) => {
    setWinScore(next);
    setStats(prev => {
      const updated = withWinScore(prev, next);
      saveStats(updated);
      return updated;
    });
  }, []);

  useEffect(() => {
    const handler = () => unlock();
    document.addEventListener('pointerdown', handler, { once: true });
    return () => document.removeEventListener('pointerdown', handler);
  }, [unlock]);

  useEffect(() => {
    if (['player_turn_hand', 'player_turn_hand_match', 'player_turn_draw_match', 'player_koi_koi', 'idle', 'round_end', 'game_over'].includes(state.phase)) {
      lockRef.current = false;
    }
  }, [state.phase]);

  useEffect(() => {
    if (journey && seasonEnded) {
      const { marks } = gradeJourney(journey, state);
      const next = stamps.map((n, i) => i === journey.index ? Math.max(n, marks) : n);
      if (marks > stamps[journey.index]) setStamps(next);
      try { localStorage.setItem(STAMP_KEY, JSON.stringify(next)); setSaved(true); }
      catch { setSaved(false); }
      return;
    }
    if (state.phase !== 'game_over' || !state.winner || statsRecordedRef.current) return;
    statsRecordedRef.current = true;
    setStats(prev => {
      const updated = recordResult(prev, state.winner === 'player' ? 'win' : 'loss');
      saveStats(updated);
      return updated;
    });
  }, [state, journey, seasonEnded, stamps]);

  const startGame = (isNextRound = false, resetMatch = false, route?: Journey) => {
    if (lockRef.current) return;
    lockRef.current = true;
    cancelTurn();
    setHint(null);
    clearHistory();
    setCursorIndex(0);
    setCursorMatchIndex(0);
    if (resetMatch || !isNextRound) statsRecordedRef.current = false;
    setAtlas(false);
    setJourney(route ?? null);
    if (route) setSeasonPage(route);
    const { deck, playerHand, botHand, field } = route ? seasonDeal(route.index) : deal();
    setState(s => {
      const dealer = resetMatch ? 'player' : s.dealer;
      return {
        ...initialState,
        deck,
        playerHand,
        botHand,
        field,
        phase: dealer === 'player' ? 'player_turn_hand' : 'bot_turn',
        message: dealer === 'player' ? '你的回合：請從手牌選擇一張牌。' : '對手的回合...',
        playerScore: resetMatch ? 0 : s.playerScore,
        botScore: resetMatch ? 0 : s.botScore,
        round: resetMatch ? 1 : (isNextRound ? s.round + 1 : s.round),
        dealer,
        winner: null,
      };
    });
  };

  const handleReturnToMenu = useCallback(() => {
    cancelTurn();
    lockRef.current = false;
    statsRecordedRef.current = false;
    setHint(null);
    clearHistory();
    setCelebration(null);
    setJourney(null);
    setCursorIndex(0);
    setCursorMatchIndex(0);
    setState({
      ...initialState,
      phase: 'idle',
      round: 1,
      playerScore: 0,
      botScore: 0,
      playerPoints: 0,
      botPoints: 0,
      koiKoiCount: { player: 0, bot: 0 },
      winner: null,
      message: '歡迎來到花牌 (Koi-Koi)！點擊開始遊戲。',
    });
  }, [cancelTurn, clearHistory]);

  const endTurn = (nextPlayer: 'player' | 'bot') => {
    setHint(null);
    setState(s => {
      // Check if hands are empty (round over, draw)
      if (s.playerHand.length === 0 && s.botHand.length === 0) {
        const playerGain = s.dealer === 'player' ? 1 : 0;
        const botGain = s.dealer === 'bot' ? 1 : 0;
        const resolved = resolveRoundScores(
          s.playerScore,
          s.botScore,
          playerGain,
          botGain,
          winScoreRef.current,
        );
        playSfx(
          resolved.winner === 'player' ? 'win' : resolved.winner === 'bot' ? 'lose' : 'draw',
        );
        return {
          ...s,
          draw: true,
          phase: resolved.phase,
          winner: resolved.winner,
          playerScore: resolved.playerScore,
          botScore: resolved.botScore,
          message: resolved.winner
            ? `流局！莊家獲得 1 分親權。${resolved.winner === 'player' ? '你先達 ' + winScoreRef.current + ' 分獲勝！' : opponentNameRef.current + '先達 ' + winScoreRef.current + ' 分獲勝！'}`
            : '流局！莊家獲得 1 分親權。',
        };
      }

      return {
        ...s,
        phase: nextPlayer === 'player' ? 'player_turn_hand' : 'bot_turn',
        message: nextPlayer === 'player' ? '你的回合：請從手牌選擇一張牌。' : '對手的回合...',
        selectedHandCard: null,
        drawnCard: null,
        matchingFieldCards: [],
      };
    });
  };

  const handleYakuCheck = (player: 'player' | 'bot', newState: GameState) => {
    const captured = player === 'player' ? newState.playerCaptured : newState.botCaptured;
    const currentPoints = player === 'player' ? newState.playerPoints : newState.botPoints;
    const prevYakuIds = new Set(
      (player === 'player' ? newState.playerYaku : newState.botYaku).map(entry => entry.id),
    );

    const { yaku, totalPoints } = calculateYaku(captured);

    if (totalPoints > currentPoints) {
      const freshYaku = yaku.filter(entry => !prevYakuIds.has(entry.id));
      const announceNames = (freshYaku.length > 0 ? freshYaku : yaku).map(entry => entry.name);

      if (player === 'player') {
        const freshIds = new Set(freshYaku.map(entry => entry.id));
        const { codex: nextCodex, newlyUnlocked } = recordYakuCompletions(
          loadCodex(),
          yaku.map(entry => ({
            id: entry.id,
            handScore: totalPoints,
            // Growing kasu/tane/tanzaku re-opens the modal without a new id —
            // only count achievements when the named yaku freshly appears.
            countAchievement: freshIds.has(entry.id),
          })),
        );
        saveCodex(nextCodex);
        setCodex(nextCodex);
        playSfx(newlyUnlocked.length > 0 ? 'yaku_unlock' : 'yaku');
        const primaryYaku = freshYaku.length > 0 ? freshYaku[0] : yaku[0];
        setCelebration({
          kind: 'yaku',
          names: announceNames,
          yakuId: primaryYaku?.id,
          points: totalPoints,
          isNewUnlock: newlyUnlocked.length > 0,
        });
        setState({
          ...newState,
          playerYaku: yaku,
          playerPoints: totalPoints,
          phase: 'player_koi_koi',
          message: `你組成了役！獲得 ${totalPoints} 分。要喊 Koi-Koi 繼續嗎？`,
        });
      } else {
        playSfx('yaku');
        const shouldContinue = shouldBotKoiKoi({
          totalPoints,
          botHandLength: newState.botHand.length,
          botScore: newState.botScore,
          playerScore: newState.playerScore,
          playerKoiKoiCount: newState.koiKoiCount.player,
          difficulty: difficultyRef.current,
          winScore: winScoreRef.current,
          personality: personalityRef.current,
          sevenMonMultiplier: sevenMonMultiplierRef.current,
        });
        const foe = opponentNameRef.current;
        if (shouldContinue) {
          setCelebration({
            kind: 'koikoi',
            names: announceNames,
            points: totalPoints,
            subtitle: `${foe} 喊出「來來」！「${catchphrasesRef.current.koiKoi}」`,
            isNewUnlock: false,
          });
          setState({
            ...newState,
            botYaku: yaku,
            botPoints: totalPoints,
            koiKoiCount: { ...newState.koiKoiCount, bot: newState.koiKoiCount.bot + 1 },
            message: `${foe}組成了役 (${totalPoints} 分)：「${catchphrasesRef.current.koiKoi}」`,
          });
          schedule(() => endTurn('player'), 1400);
        } else {
          const { finalPoints, isSevenMonDoubled, isKoiKoiDoubled } = calculateFinalRoundPoints(
            totalPoints,
            newState.koiKoiCount.player,
            sevenMonMultiplierRef.current,
          );

          const resolved = resolveRoundScores(
            newState.playerScore,
            newState.botScore,
            0,
            finalPoints,
            winScoreRef.current,
          );
          if (resolved.winner === 'player') playSfx('win');
          else if (resolved.winner === 'bot') playSfx('lose');
          else playSfx('draw');

          const bonusLabel = [
            isKoiKoiDoubled ? '對手Koi-Koi×2' : '',
            isSevenMonDoubled ? '七文倍額×2' : '',
          ].filter(Boolean).join(' · ');

          setCelebration({
            kind: 'shobu',
            names: announceNames,
            points: finalPoints,
            subtitle: `${foe} 宣布勝負・獲得 ${finalPoints} 文${bonusLabel ? `（${bonusLabel}）` : ''}`,
            isNewUnlock: false,
          });

          setState({
            ...newState,
            botYaku: yaku,
            botPoints: totalPoints,
            playerScore: resolved.playerScore,
            botScore: resolved.botScore,
            phase: resolved.phase,
            winner: resolved.winner,
            message: resolved.winner === 'bot'
              ? `${foe}結束了遊戲！獲得 ${finalPoints} 分${bonusLabel ? `（${bonusLabel}）` : ''}，先達 ${winScoreRef.current} 分獲勝！`
              : `${foe}結束了遊戲！獲得 ${finalPoints} 分${bonusLabel ? `（${bonusLabel}）` : ''}。`,
            dealer: 'bot',
          });
        }
      }
    } else {
      // No new Yaku, next turn
      endTurn(player === 'player' ? 'bot' : 'player');
    }
  };

  const executeDrawPhase = (currentState: GameState, player: 'player' | 'bot') => {
    const deck = [...currentState.deck];
    const drawnCard = deck.pop();
    
    if (!drawnCard) {
      endTurn(player === 'player' ? 'bot' : 'player');
      return;
    }

    const matches = getMatchingCards(drawnCard, currentState.field);
    
    const nextState: GameState = {
      ...currentState, deck, drawnCard,
      phase: player === 'player' ? 'player_turn_draw' : 'bot_turn',
    };

    if (matches.length === 0) {
      nextState.field = [...nextState.field, drawnCard];
      nextState.message = `${player === 'player' ? '你' : '對手'}翻開了 ${drawnCard.name}，沒有配對。`;
      setState(nextState);
      schedule(() => handleYakuCheck(player, nextState), 1000);
    } else if (matches.length === 1) {
      playSfx('match');
      nextState.field = nextState.field.filter(c => c.id !== matches[0].id);
      const captured = player === 'player' ? nextState.playerCaptured : nextState.botCaptured;
      if (player === 'player') {
        nextState.playerCaptured = [...captured, drawnCard, matches[0]];
      } else {
        nextState.botCaptured = [...captured, drawnCard, matches[0]];
      }
      nextState.message = `${player === 'player' ? '你' : '對手'}翻開了 ${drawnCard.name} 並配對成功！`;
      setState(nextState);
      schedule(() => handleYakuCheck(player, nextState), 1000);
    } else if (matches.length === 2) {
      if (player === 'player') {
        setCursorMatchIndex(0);
        nextState.phase = 'player_turn_draw_match';
        nextState.matchingFieldCards = matches;
        nextState.message = `翻開了 ${drawnCard.month} 月「${drawnCard.name}」。請選一張同月場牌。`;
        setState(nextState);
      } else {
        const bestMatch = pickBotFieldMatch(
          drawnCard,
          matches,
          nextState.botCaptured,
          difficultyRef.current,
          undefined,
          personalityRef.current,
        );
        nextState.field = nextState.field.filter(c => c.id !== bestMatch.id);
        nextState.botCaptured = [...nextState.botCaptured, drawnCard, bestMatch];
        nextState.message = `對手翻開了 ${drawnCard.name} 並配對成功！`;
        setState(nextState);
        schedule(() => handleYakuCheck('bot', nextState), 1000);
      }
    } else if (matches.length === 3) {
      playSfx('match');
      nextState.field = nextState.field.filter(c => c.month !== drawnCard.month);
      const captured = player === 'player' ? nextState.playerCaptured : nextState.botCaptured;
      if (player === 'player') {
        nextState.playerCaptured = [...captured, drawnCard, ...matches];
      } else {
        nextState.botCaptured = [...captured, drawnCard, ...matches];
      }
      nextState.message = `${player === 'player' ? '你' : '對手'}翻開了 ${drawnCard.name} 並收走了場上三張！`;
      setState(nextState);
      schedule(() => handleYakuCheck(player, nextState), 1000);
    }
  };

  const handleHandCardClick = (card: Card) => {
    if (state.phase !== 'player_turn_hand' || lockRef.current) return;
    lockRef.current = true;
    pushHistory(state);
    setHint(null);

    setCursorMatchIndex(0);
    const matches = getMatchingCards(card, state.field);
    const newHand = state.playerHand.filter(c => c.id !== card.id);

    if (matches.length === 0) {
      playSfx('snap');
      setState(s => ({
        ...s,
        playerHand: newHand,
        field: [...s.field, card],
        phase: 'player_turn_draw',
        message: '沒有配對，牌放到場上。準備翻牌...',
      }));
      schedule(() => executeDrawPhase({ ...state, playerHand: newHand, field: [...state.field, card] }, 'player'), 1000);
    } else if (matches.length === 1) {
      playSfx('snap');
      playSfx('match');
      setState(s => ({
        ...s,
        playerHand: newHand,
        field: s.field.filter(c => c.id !== matches[0].id),
        playerCaptured: [...s.playerCaptured, card, matches[0]],
        phase: 'player_turn_draw',
        message: '配對成功！準備翻牌...',
      }));
      schedule(() => executeDrawPhase({
        ...state,
        playerHand: newHand,
        field: state.field.filter(c => c.id !== matches[0].id),
        playerCaptured: [...state.playerCaptured, card, matches[0]]
      }, 'player'), 1000);
    } else if (matches.length === 2) {
      setState(s => ({
        ...s,
        playerHand: newHand,
        selectedHandCard: card,
        matchingFieldCards: matches,
        phase: 'player_turn_hand_match',
        message: `打出 ${card.month} 月「${card.name}」。請選一張同月場牌。`,
      }));
    } else if (matches.length === 3) {
      playSfx('match');
      setState(s => ({
        ...s,
        playerHand: newHand,
        field: s.field.filter(c => c.month !== card.month),
        playerCaptured: [...s.playerCaptured, card, ...matches],
        phase: 'player_turn_draw',
        message: '配對成功，收走場上三張！準備翻牌...',
      }));
      schedule(() => executeDrawPhase({
        ...state,
        playerHand: newHand,
        field: state.field.filter(c => c.month !== card.month),
        playerCaptured: [...state.playerCaptured, card, ...matches]
      }, 'player'), 1000);
    }
  };

  const handleFieldCardClick = (card: Card) => {
    if (lockRef.current) return;

    if (state.phase === 'player_turn_hand_match' && state.selectedHandCard) {
      if (!state.matchingFieldCards.find(c => c.id === card.id)) return;
      lockRef.current = true;
      setHint(null);
      playSfx('match');

      const nextState = {
        ...state,
        field: state.field.filter(c => c.id !== card.id),
        playerCaptured: [...state.playerCaptured, state.selectedHandCard, card],
        selectedHandCard: null,
        matchingFieldCards: [],
        phase: 'player_turn_draw' as Phase,
        message: '配對成功！準備翻牌...',
      };
      setState(nextState);
      schedule(() => executeDrawPhase(nextState, 'player'), 1000);
    } else if (state.phase === 'player_turn_draw_match' && state.drawnCard) {
      if (!state.matchingFieldCards.find(c => c.id === card.id)) return;
      lockRef.current = true;
      setHint(null);
      playSfx('match');

      const nextState = {
        ...state,
        field: state.field.filter(c => c.id !== card.id),
        playerCaptured: [...state.playerCaptured, state.drawnCard, card],
        drawnCard: null,
        phase: 'player_turn_draw' as Phase,
        matchingFieldCards: [],
        message: '配對成功！檢查役...',
      };
      setState(nextState);
      schedule(() => handleYakuCheck('player', nextState), 1000);
    }
  };

  const handleKoiKoi = () => {
    if (lockRef.current || state.phase !== 'player_koi_koi' || state.playerHand.length === 0) return;
    lockRef.current = true;
    playSfx('koikoi');
    setHint(null);
    setCelebration({
      kind: 'koikoi',
      names: state.playerYaku.map(y => y.name),
      points: state.playerPoints,
      subtitle: '你喊出「來來」！戰局繼續，追逐更高役種',
      isNewUnlock: false,
    });
    setState(s => ({
      ...s,
      phase: 'bot_turn',
      drawnCard: null,
      koiKoiCount: { ...s.koiKoiCount, player: s.koiKoiCount.player + 1 },
      message: '你喊了 Koi-Koi！遊戲繼續。',
    }));
  };

  const handleAgari = () => {
    if (lockRef.current) return;
    lockRef.current = true;
    setHint(null);
    const { finalPoints, isSevenMonDoubled, isKoiKoiDoubled } = calculateFinalRoundPoints(
      state.playerPoints,
      state.koiKoiCount.bot,
      sevenMonMultiplierRef.current,
    );

    const resolved = resolveRoundScores(
      state.playerScore,
      state.botScore,
      finalPoints,
      0,
      winScoreRef.current,
    );
    if (resolved.winner === 'player') playSfx('win');
    else if (resolved.winner === 'bot') playSfx('lose');
    else playSfx('draw');

    const bonusLabel = [
      isKoiKoiDoubled ? '對手Koi-Koi×2' : '',
      isSevenMonDoubled ? '七文倍額×2' : '',
    ].filter(Boolean).join(' · ');

    setCelebration({
      kind: 'shobu',
      names: state.playerYaku.map(y => y.name),
      points: finalPoints,
      subtitle: `你宣布勝負・收下 ${finalPoints} 文${bonusLabel ? `（${bonusLabel}）` : ''}`,
      isNewUnlock: false,
    });

    setState(s => ({
      ...s,
      playerScore: resolved.playerScore,
      botScore: resolved.botScore,
      phase: resolved.phase,
      winner: resolved.winner,
      message: resolved.winner === 'player'
        ? `你結束了遊戲！獲得 ${finalPoints} 分${bonusLabel ? `（${bonusLabel}）` : ''}，先達 ${winScoreRef.current} 分獲勝！`
        : `你結束了遊戲！獲得 ${finalPoints} 分${bonusLabel ? `（${bonusLabel}）` : ''}。`,
      dealer: 'player',
    }));
  };

  const handleHint = () => {
    if (state.phase === 'player_turn_hand') {
      const next = getPlayerHint(state.playerHand, state.field, state.playerCaptured);
      setHint(next);
      return;
    }
    if (
      (state.phase === 'player_turn_hand_match' || state.phase === 'player_turn_draw_match') &&
      state.matchingFieldCards.length > 0
    ) {
      const played = state.selectedHandCard ?? state.drawnCard;
      if (!played) return;
      const best = pickBotFieldMatch(
        played,
        state.matchingFieldCards,
        state.playerCaptured,
        'hard',
        () => 0,
      );
      setHint({
        handCardId: state.selectedHandCard?.id ?? '',
        fieldCardId: best.id,
      });
    }
  };

  // Bot Logic
  useEffect(() => {
    if (state.phase === 'bot_turn') {
      schedule(() => {
        const choice = pickBotHandPlay(
          state.botHand,
          state.field,
          state.botCaptured,
          difficultyRef.current,
          undefined,
          personalityRef.current,
        );
        if (!choice) {
          endTurn('player');
          return;
        }

        const selectedCard = choice.handCard;
        const matches = choice.matches;
        const bestMatch = choice.fieldMatch;
        const newHand = state.botHand.filter(c => c.id !== selectedCard.id);
        let nextState = { ...state, botHand: newHand };

        if (matches.length === 0) {
          nextState.field = [...nextState.field, selectedCard];
          nextState.message = `對手打出了 ${selectedCard.name}，沒有配對。`;
        } else if (matches.length === 1 || matches.length === 2) {
          playSfx('match');
          nextState.field = nextState.field.filter(c => c.id !== bestMatch!.id);
          nextState.botCaptured = [...nextState.botCaptured, selectedCard, bestMatch!];
          nextState.message = `對手配對了 ${selectedCard.name}！`;
        } else if (matches.length === 3) {
          playSfx('match');
          nextState.field = nextState.field.filter(c => c.month !== selectedCard.month);
          nextState.botCaptured = [...nextState.botCaptured, selectedCard, ...matches];
          nextState.message = `對手收走了場上三張 ${selectedCard.month}月牌！`;
        }

        setState(nextState);

        schedule(() => executeDrawPhase(nextState, 'bot'), 900);
      }, 950);
    }
  }, [state.phase, schedule]);

  const canHint =
    state.phase === 'player_turn_hand' ||
    state.phase === 'player_turn_hand_match' ||
    state.phase === 'player_turn_draw_match';

  const canUndo =
    history.length > 0 &&
    state.phase !== 'idle' &&
    state.phase !== 'bot_turn' &&
    state.phase !== 'round_end' &&
    state.phase !== 'game_over';

  const handleUndo = () => {
    if (!canUndo || history.length === 0) return;
    cancelTurn();
    lockRef.current = false;
    const prev = history[history.length - 1];
    setHistory(h => h.slice(0, -1));
    setCelebration(null);
    setCursorMatchIndex(0);
    setHint(null);
    setState(prev);
  };

  const isPlayerActive = [
    'player_turn_hand',
    'player_turn_hand_match',
    'player_turn_draw',
    'player_turn_draw_match',
    'player_koi_koi',
  ].includes(state.phase);
  const isBotActive = state.phase === 'bot_turn';
  const decisionSettlement = calculateFinalRoundPoints(state.playerPoints, state.koiKoiCount.bot, sevenMonMultiplier);

  const tacticalRadar = useMemo(() => {
    if (state.phase === 'idle') return null;
    return analyzeTacticalRadar(
      state.playerCaptured,
      state.playerHand,
      state.field,
      state.botCaptured,
      state.playerPoints,
      state.botHand.length,
      state.koiKoiCount.player,
      state.botScore,
      winScoreRef.current,
      sevenMonMultiplier,
    );
  }, [
    state.phase,
    state.playerCaptured,
    state.playerHand,
    state.field,
    state.botCaptured,
    state.playerPoints,
    state.botHand.length,
    state.koiKoiCount.player,
    state.botScore,
    winScore,
    sevenMonMultiplier,
  ]);

  useEffect(() => {
    if (cursorIndex >= state.playerHand.length && state.playerHand.length > 0) {
      setCursorIndex(state.playerHand.length - 1);
    }
  }, [state.playerHand.length, cursorIndex]);

  useEffect(() => {
    if (cursorMatchIndex >= state.matchingFieldCards.length && state.matchingFieldCards.length > 0) {
      setCursorMatchIndex(state.matchingFieldCards.length - 1);
    }
  }, [state.matchingFieldCards.length, cursorMatchIndex]);

  useEffect(() => {
    if (state.phase !== 'player_turn_hand') {
      setHoveredHandCardId(null);
    }
  }, [state.phase]);

  const fieldMonths = useMemo(() => new Set(state.field.map(c => c.month)), [state.field]);

  const previewMonth = useMemo(() => {
    if (state.phase !== 'player_turn_hand') return null;
    if (hoveredHandCardId) {
      const hovered = state.playerHand.find(c => c.id === hoveredHandCardId);
      if (hovered) return hovered.month;
    }
    return state.playerHand[cursorIndex]?.month ?? null;
  }, [state.phase, state.playerHand, hoveredHandCardId, cursorIndex]);

  const handlersRef = useRef({
    handleHandCardClick,
    handleFieldCardClick,
    handleKoiKoi,
    handleAgari,
    handleHint,
    handleUndo,
    canHint,
    canUndo,
    state,
    cursorIndex,
    cursorMatchIndex,
  });
  handlersRef.current = {
    handleHandCardClick,
    handleFieldCardClick,
    handleKoiKoi,
    handleAgari,
    handleHint,
    handleUndo,
    canHint,
    canUndo,
    state,
    cursorIndex,
    cursorMatchIndex,
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // One physical press performs one action; browser shortcuts keep their native behavior.
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (showPractice) return;
      const shortcutTarget = e.target instanceof HTMLElement ? e.target : null;
      if (shortcutTarget?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if ((e.key === ' ' || e.key === 'Enter') && shortcutTarget?.closest('button, a, [role="button"]')) return;
      if (e.key === 'Escape') {
        if (showRules) setShowRules(false);
        else if (showCodex) setShowCodex(false);
        return;
      }
      if (paused) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const {
        handleHandCardClick: doHandClick,
        handleFieldCardClick: doFieldClick,
        handleKoiKoi: doKoiKoi,
        handleAgari: doAgari,
        handleHint: doHint,
        handleUndo: doUndo,
        canHint: okHint,
        canUndo: okUndo,
        state: curState,
        cursorIndex: curIdx,
        cursorMatchIndex: curMatchIdx,
      } = handlersRef.current;

      const key = e.key;

      if (curState.phase === 'round_end') {
        if (key === ' ' || key === 'Enter' || key === 'r' || key === 'R') {
          e.preventDefault();
          startGame(true);
          return;
        }
      } else if (curState.phase === 'game_over') {
        if (key === ' ' || key === 'Enter' || key === 'r' || key === 'R') {
          e.preventDefault();
          startGame(false, true);
          return;
        }
      }

      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        if (curState.phase === 'player_turn_hand' && curState.playerHand.length > 0) {
          e.preventDefault();
          setCursorIndex(prev => (prev - 1 + curState.playerHand.length) % curState.playerHand.length);
          playMove();
        } else if (
          (curState.phase === 'player_turn_hand_match' || curState.phase === 'player_turn_draw_match') &&
          curState.matchingFieldCards.length > 0
        ) {
          e.preventDefault();
          setCursorMatchIndex(prev => (prev - 1 + curState.matchingFieldCards.length) % curState.matchingFieldCards.length);
          playMove();
        }
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        if (curState.phase === 'player_turn_hand' && curState.playerHand.length > 0) {
          e.preventDefault();
          setCursorIndex(prev => (prev + 1) % curState.playerHand.length);
          playMove();
        } else if (
          (curState.phase === 'player_turn_hand_match' || curState.phase === 'player_turn_draw_match') &&
          curState.matchingFieldCards.length > 0
        ) {
          e.preventDefault();
          setCursorMatchIndex(prev => (prev + 1) % curState.matchingFieldCards.length);
          playMove();
        }
      } else if (key >= '1' && key <= '8') {
        const num = parseInt(key, 10) - 1;
        if ((curState.phase === 'player_turn_hand_match' || curState.phase === 'player_turn_draw_match') &&
          curState.matchingFieldCards[num]) {
          e.preventDefault();
          doFieldClick(curState.matchingFieldCards[num]);
        } else if (curState.phase === 'player_turn_hand' && num < curState.playerHand.length) {
          e.preventDefault();
          setCursorIndex(num);
          playMove();
        }
      } else if (key === ' ' || key === 'Enter') {
        if (curState.phase === 'player_turn_hand' && curState.playerHand[curIdx]) {
          e.preventDefault();
          doHandClick(curState.playerHand[curIdx]);
        } else if (
          (curState.phase === 'player_turn_hand_match' || curState.phase === 'player_turn_draw_match') &&
          curState.matchingFieldCards[curMatchIdx]
        ) {
          e.preventDefault();
          doFieldClick(curState.matchingFieldCards[curMatchIdx]);
        }
      } else if (key === 'k' || key === 'K') {
        if (curState.phase === 'player_koi_koi') {
          e.preventDefault();
          doKoiKoi();
        }
      } else if (key === 's' || key === 'S') {
        if (curState.phase === 'player_koi_koi') {
          e.preventDefault();
          doAgari();
        }
      } else if (key === 'h' || key === 'H') {
        if (okHint) {
          e.preventDefault();
          doHint();
        }
      } else if (key === 'u' || key === 'U') {
        if (okUndo) {
          e.preventDefault();
          doUndo();
        }
      } else if (key === 'r' || key === 'R') {
        if (curState.phase !== 'idle') {
          e.preventDefault();
          setLeftWingCollapsed(prev => !prev);
          setRightWingCollapsed(prev => !prev);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showRules, showCodex, showPractice, paused]);

  if (atlas) return <JourneyAtlas stamps={stamps} initial={seasonPage} saved={saved}
    onBegin={run => startGame(false, true, run)} onExit={() => setAtlas(false)} />;
  if (journey && seasonEnded) return <JourneyResult run={journey} state={state} saved={saved}
    retry={() => startGame(false, true, journey)}
    atlas={() => { handleReturnToMenu(); setAtlas(true); }} />;

  return (
    <div
      className="kk-shell" data-season={season?.id}
      style={{
        backgroundColor: '#0b101d',
        backgroundImage: [
          'linear-gradient(180deg, rgba(11, 16, 29, 0.56) 0%, rgba(11, 16, 29, 0.72) 55%, rgba(9, 13, 24, 0.84) 100%)',
          `url("${roomBgUrl}")`,
        ].join(', '),
      }}
    >
      {showFirstRun && (
        <FirstRunGuide onClose={() => setShowFirstRun(false)} />
      )}
      <header className="kk-header" inert={isDecisionPhase}>
        <div className="kk-topbar">
          <BackToMenu className="kk-navigation" onBackToTitle={onSetupScreen ? undefined : handleReturnToMenu} />
          <div className="kk-tools" role="group" aria-label="花牌工具">
            {!onSetupScreen && (
              <>
                <button type="button" className="kk-icon-button kk-live-practice" onClick={() => setShowPractice(true)}
                  disabled={!canOpenPractice} aria-label="來來決策練習" title="來來決策練習">
                  <Scale size={18} aria-hidden="true" /><span>決策練習</span>
                </button>
                <button type="button" className="kk-icon-button kk-tactics-toggle" onClick={() => {
                  setLeftWingCollapsed(value => !value);
                  setRightWingCollapsed(value => !value);
                }} aria-label="切換戰術座艙 (R)" title="切換戰術座艙 (R)">
                  <Sliders size={18} aria-hidden="true" />
                </button>
              </>
            )}
            <button type="button" className="kk-icon-button" onClick={() => setShowCodex(true)} aria-label="役種圖鑑" title="役種圖鑑">
              <BookOpen size={18} aria-hidden="true" />
            </button>
            <button type="button" className="kk-icon-button" onClick={() => setShowRules(true)} aria-label="由來與規則圖鑑" title="由來與規則圖鑑">
              <HelpCircle size={18} aria-hidden="true" />
            </button>
            <button type="button" className="kk-icon-button" onClick={toggleMute}
              aria-label={muted ? '開啟背景音樂' : '關閉背景音樂'} title={muted ? '開啟背景音樂' : `背景音樂・${currentTitle}`}>
              {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
        {journey && <JourneyHeader state={state} run={journey} />}
        {!onSetupScreen && !journey && (
          <div className="kk-match-header wafu-panel">
            <div>
              <h1>花牌 <span>第 {state.round} 局</span></h1>
              <p className="kk-num">莊家 {state.dealer === 'player' ? character.name : opponent.name} · {DIFFICULTY_LABELS[difficulty]} · {WIN_SCORE_LABELS[winScore]}</p>
            </div>
            <MatchScoreboard
              playerLabel={character.name}
              botLabel={opponent.name}
              playerScore={state.playerScore}
              botScore={state.botScore}
              winScore={winScore}
              wins={stats.wins}
              losses={stats.losses}
              winStreak={stats.winStreak}
            />
          </div>
        )}
      </header>

      {/* Idle screen */}
      {state.phase === 'idle' && (
        <main className="kk-setup">
          <section className="kk-hero wafu-panel">
            <div className="kk-hero-copy">
              <p className="kk-hero-brand" lang="ja">花札 <span lang="en">Koi-Koi</span></p>
              <h1>花牌</h1>
              <p className="kk-hero-description">配對同月的花札。成役後，決定要收下分數，還是喊一聲來來。</p>
              <div className="kk-hero-actions">
                <button id="kk-start" type="button" onClick={() => startGame(false)} className="wafu-btn-primary">
                  開始對局 <ArrowRight size={18} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => setShowPractice(true)} className="wafu-btn-secondary">
                  <Scale size={18} aria-hidden="true" /> 來來決策練習
                </button>
              </div>
              <button type="button" className="kk-travel-ticket" onClick={() => setAtlas(true)}>
                <b>四季花旅</b><span>四位牌友・蒐集花印　→</span>
              </button>
              <p className="kk-hero-match">
                {character.name} 對 {opponent.name} · {DIFFICULTY_LABELS[difficulty]} · {WIN_SCORE_LABELS[winScore]}
              </p>
              <p className="kk-hero-record">
                戰績 {stats.wins} 勝 {stats.losses} 敗{stats.winStreak > 0 ? ` · 連勝 ${stats.winStreak}` : ''}
              </p>
            </div>
            <div className="kk-hero-cards" aria-hidden="true">
              <img src={getCardImageUrl('3-1')} alt="" draggable={false} />
              <img src={getCardImageUrl('9-1')} alt="" draggable={false} />
              <img src={getCardImageUrl('8-1')} alt="" draggable={false} />
            </div>
          </section>

          <div className="wafu-panel rounded-2xl p-5 sm:p-6 w-full">
            <h2 className="font-display text-lg font-bold text-gold-light tracking-wide mb-3 text-center">對局設定</h2>
            <div className="flex justify-center gap-2.5 mb-2.5" role="group" aria-label="難度">
              {(['easy', 'normal', 'hard'] as Difficulty[]).map(id => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyDifficulty(id)}
                  aria-pressed={difficulty === id}
                  className={`px-4 py-2 min-h-[44px] rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                    difficulty === id
                      ? 'bg-gradient-to-b from-gold/28 to-gold/12 text-gold-light border border-gold shadow-[0_4px_14px_rgba(234,179,8,0.2)]'
                      : 'text-cream/65 bg-black/25 border border-gold/22 hover:border-gold/50 hover:text-cream'
                  }`}
                >
                  {DIFFICULTY_LABELS[id]}
                </button>
              ))}
            </div>
            <p className="text-center text-xs text-gold-light/75 mb-2 min-h-[1.25rem]">
              {DIFFICULTY_BLURBS[difficulty]}
            </p>
            <details
              className="kk-more-modes mt-4 mb-2 rounded-xl border border-gold/24 bg-black/28 px-3.5 py-2"
              open={winScore !== 7}
            >
              <summary className="min-h-[44px] cursor-pointer list-none touch-manipulation flex items-center justify-between gap-2 text-xs text-cream/80 font-semibold tracking-wide">
                <span>更多賽制</span>
                <span className="kk-num font-normal text-gold-light/75">
                  {winScore === 7 ? '目前：先達 7 文' : `目前：${WIN_SCORE_LABELS[winScore]}`}
                </span>
              </summary>
              <p className="text-xs text-cream/55 mb-2 mt-2 text-center tracking-wide">對局長度</p>
              <div className="flex justify-center gap-2.5 pb-1" role="group" aria-label="對局長度">
                {WIN_SCORE_OPTIONS.map(target => (
                  <button
                    key={target}
                    type="button"
                    onClick={() => applyWinScore(target)}
                    aria-pressed={winScore === target}
                    className={`kk-num px-4 py-2 min-h-[44px] rounded-xl text-sm font-semibold transition-all touch-manipulation cursor-pointer ${
                      winScore === target
                        ? 'bg-gradient-to-b from-gold/28 to-gold/12 text-gold-light border border-gold shadow-[0_4px_14px_rgba(234,179,8,0.2)]'
                        : 'text-cream/65 bg-black/25 border border-gold/22 hover:border-gold/50 hover:text-cream'
                    }`}
                  >
                    {WIN_SCORE_LABELS[target]}
                  </button>
                ))}
              </div>
            </details>
            <div className="mt-4 pt-3.5 border-t border-gold/20 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-left">
                <span className="text-xs font-semibold text-cream/95 flex items-center gap-2">
                  <span>七文倍額規則</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold/18 text-gold-light border border-gold/45 font-bold">傳統規則</span>
                </span>
                <p className="text-[11px] text-cream/65 mt-1">單局役種總分滿 7 分（7文）以上得分自動翻倍（×2）</p>
              </div>
              <button
                type="button"
                onClick={() => setSevenMonMultiplier(prev => !prev)}
                className={`px-3.5 py-1.5 min-h-[44px] rounded-xl text-xs font-semibold transition-all touch-manipulation border shrink-0 cursor-pointer ${
                  sevenMonMultiplier
                    ? 'bg-gradient-to-b from-gold/26 to-gold/12 text-gold-light border-gold/70 shadow-xs'
                    : 'text-cream/55 bg-black/25 border-gold/22 hover:text-cream hover:border-gold/45'
                }`}
                aria-pressed={sevenMonMultiplier}
              >
                {sevenMonMultiplier ? '已開啟（預設）' : '已關閉'}
              </button>
            </div>
          </div>

          <div className="wafu-panel rounded-2xl p-4 sm:p-6 w-full">
            <CharacterSelect selectedId={characterId} onSelect={setCharacterId} />
          </div>

          <div className="wafu-panel rounded-2xl p-4 sm:p-6 w-full">
            <CharacterSelect
              mode="opponent"
              selectedId={opponentId}
              onSelect={setOpponentId}
            />
          </div>

          <div className="kk-setup-bottom">
            <a href="#kk-start" className="wafu-btn-secondary">回到開始對局</a>
          </div>
        </main>
      )}

      {/* Game board */}
      {state.phase !== 'idle' && (
        <main className="w-full max-w-[1600px] flex flex-col gap-3 flex-1" inert={isDecisionPhase}>
          {/* Mobile / Compact Tactical Brief Bar (< xl) */}
          {tacticalRadar && (
            <div className="max-sm:order-last xl:hidden w-full flex justify-center">
              <TacticalMobileBrief
                radar={tacticalRadar}
                opponent={opponent}
                personality={personality}
                botHandCount={state.botHand.length}
              />
            </div>
          )}

          {/* Dual-wing Japanese Hanafuda Tatami Cockpit layout */}
          <div className="flex gap-3 items-start justify-center w-full">
            {/* Left Wing (Yaku Radar) on Desktop (xl+) */}
            {tacticalRadar && (
              <div className="hidden xl:block shrink-0 sticky top-4">
                <TacticalRadarLeftWing
                  radar={tacticalRadar}
                  collapsed={leftWingCollapsed}
                  onToggleCollapse={() => setLeftWingCollapsed(prev => !prev)}
                />
              </div>
            )}

            {/* Center Table Column */}
            <div className="flex-1 max-w-5xl flex flex-col gap-2 sm:gap-3 min-w-0">
              {/* Opponent */}
              <div className="wafu-panel kk-seat-frame">
                <div className="kk-seat kk-seat--bot">
                  <div className="kk-seat-avatar">
                    <PlayerAvatar
                      role="bot"
                      name={opponent.name}
                      score={state.botScore}
                      roundPoints={state.botPoints}
                      isActive={isBotActive}
                      isDealer={state.dealer === 'bot'}
                      koiKoi={state.koiKoiCount.bot > 0}
                      avatarSrc={opponentAvatarUrl}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="kk-seat-title">{opponent.name} <span>手牌 {state.botHand.length} 張</span></p>
                    <div className="kk-card-backs" aria-hidden="true">
                      {state.botHand.map(c => (
                        <CardComponent key={c.id} card={c} hidden />
                      ))}
                    </div>
                  </div>
                  <div className="kk-seat-captured">
                    <CapturedPanel captured={state.botCaptured} label="對手取牌" />
                  </div>
                </div>
              </div>

              {/* Field */}
              <div
                ref={(node) => {
                  juiceTableRef.current = node;
                }}
                data-kk-table="1"
                className="tatami-table kk-match-table"
                style={{
                  backgroundImage: [
                    'radial-gradient(ellipse at 50% 45%, rgba(28, 36, 24, 0.24) 0%, rgba(16, 24, 18, 0.58) 100%)',
                    `url("${tatamiBgUrl}")`,
                  ].join(', '),
                }}
              >
                <div className="corner-ornament corner-ornament-tl" />
                <div className="corner-ornament corner-ornament-tr" />
                <div className="corner-ornament corner-ornament-bl" />
                <div className="corner-ornament corner-ornament-br" />

                <div className="kk-table-heading">
                  <span>場牌 {state.field.length} 張</span>
                  <span>山札 {state.deck.length} 張</span>
                </div>
                <div role="status" className="kk-table-status flex items-center justify-center gap-3">
                  {pendingCard && <CardComponent card={pendingCard} className="kk-playing-card--thumb" />}
                  <span>{state.message}</span>
                </div>

                <AnimatePresence>
                  {state.drawnCard && state.phase !== 'player_turn_draw_match' && (
                    <motion.div
                      initial={{ opacity: 0, y: -50, scale: 0.5 }}
                      animate={{ opacity: 1, y: 0, scale: 1.15 }}
                      exit={{ opacity: 0, scale: 0.5 }}
                      className="pointer-events-none absolute z-10 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
                    >
                      <p className="text-center mb-2 font-display text-sm font-bold text-gold-light drop-shadow-md">山札</p>
                      <CardComponent card={state.drawnCard} className="shadow-2xl ring-2 ring-gold" />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="kk-field-cards">
                  {state.field.map(c => {
                    const matchIdx = state.matchingFieldCards.findIndex(mc => mc.id === c.id);
                    const isMatchCard = matchIdx !== -1;
                    const isCursorMatch = isMatchCard && matchIdx === cursorMatchIndex;
                    const isWarmMatchPreview = !isMatchCard && previewMonth !== null && c.month === previewMonth;

                    return (
                      <CardComponent
                        key={c.id}
                        card={c}
                        onClick={isMatchCard ? () => handleFieldCardClick(c) : undefined}
                        hotkeyIndex={isMatchCard ? matchIdx + 1 : undefined}
                        highlighted={isMatchCard}
                        matchPreview={isWarmMatchPreview}
                        selected={isCursorMatch}
                        hint={hint?.fieldCardId === c.id}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Player */}
              <div className="wafu-panel kk-seat-frame">
                <div className="kk-seat kk-seat--player">
                  <div className="min-w-0">
                    <div className="kk-hand-header">
                      <p className="kk-seat-title">你的手牌</p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleUndo}
                          disabled={!canUndo}
                          className="inline-flex items-center gap-1 text-xs text-cream/85 hover:text-gold-light px-2.5 py-1 rounded-lg hover:bg-gold/12 transition-colors disabled:opacity-35 disabled:hover:text-cream/60 disabled:hover:bg-transparent touch-manipulation min-h-[44px] cursor-pointer"
                          aria-label="悔棋"
                          title="悔棋（回到出手前，快捷鍵 U）"
                        >
                          <Undo2 size={14} />
                          悔棋
                        </button>
                        {canHint && (
                          <button
                            type="button"
                            onClick={handleHint}
                            className="inline-flex items-center gap-1 text-xs text-cream/85 hover:text-gold-light px-2.5 py-1 rounded-lg hover:bg-gold/12 transition-colors touch-manipulation min-h-[44px] cursor-pointer"
                            aria-label="提示"
                            title="提示（快捷鍵 H）"
                          >
                            <Lightbulb size={14} />
                            提示
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="kk-hand-cards">
                      {state.playerHand.map((c, index) => (
                        <CardComponent
                          key={c.id}
                          card={c}
                          onClick={state.phase === 'player_turn_hand' ? () => {
                            setCursorIndex(index);
                            handleHandCardClick(c);
                          } : undefined}
                          onMouseEnter={state.phase === 'player_turn_hand' ? () => setHoveredHandCardId(c.id) : undefined}
                          onMouseLeave={state.phase === 'player_turn_hand' ? () => setHoveredHandCardId(prev => prev === c.id ? null : prev) : undefined}
                          onFocus={state.phase === 'player_turn_hand' ? () => {
                            setCursorIndex(index);
                            setHoveredHandCardId(c.id);
                          } : undefined}
                          onBlur={state.phase === 'player_turn_hand' ? () => setHoveredHandCardId(prev => prev === c.id ? null : prev) : undefined}
                          selected={
                            state.selectedHandCard?.id === c.id ||
                            (state.phase === 'player_turn_hand' && cursorIndex === index)
                          }
                          hasFieldMatch={state.phase === 'player_turn_hand' && fieldMonths.has(c.month)}
                          hint={hint?.handCardId === c.id}
                          hotkeyIndex={index + 1}
                          className={state.phase === 'player_turn_hand' ? 'hover:-translate-y-2' : ''}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="kk-seat-captured">
                    <CapturedPanel captured={state.playerCaptured} label="你的取牌" />
                  </div>
                  <div className="kk-seat-avatar">
                    <PlayerAvatar
                      role="player"
                      name={character.name}
                      score={state.playerScore}
                      roundPoints={state.playerPoints}
                      isActive={isPlayerActive}
                      isDealer={state.dealer === 'player'}
                      koiKoi={state.koiKoiCount.player > 0}
                      avatarSrc={playerAvatarUrl}
                    />
                  </div>
                </div>
              </div>

              {/* Physical Keyboard Shortcuts HUD */}
              <KeyboardHud
                className="mt-1 justify-center hidden sm:flex"
                isKoiKoiPhase={state.phase === 'player_koi_koi'}
              />
            </div>

            {/* Right Wing (Risk & Opponent Threat) on Desktop (xl+) */}
            {tacticalRadar && (
              <div className="hidden xl:block shrink-0 sticky top-4">
                <TacticalRadarRightWing
                  radar={tacticalRadar}
                  collapsed={rightWingCollapsed}
                  onToggleCollapse={() => setRightWingCollapsed(prev => !prev)}
                  opponent={opponent}
                  personality={personality}
                  botHandCount={state.botHand.length}
                />
              </div>
            )}
          </div>
        </main>
      )}

      {/* Koi-Koi modal */}
      {isDecisionPhase && (
        <div className="kk-settlement-overlay" role="dialog" aria-modal="true" aria-labelledby="kk-settlement-title">
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="wafu-modal kk-settlement"
          >
            <div className="corner-ornament corner-ornament-tl" />
            <div className="corner-ornament corner-ornament-tr" />
            <div className="corner-ornament corner-ornament-bl" />
            <div className="corner-ornament corner-ornament-br" />

            <div className="flex items-center justify-center gap-2 mb-2">
              <span className="kk-hanko-seal text-[11px]">役成</span>
              <span className="text-[11px] font-semibold tracking-[0.22em] text-gold-light/85 uppercase">
                KOI-KOI · SHŌBU
              </span>
            </div>

            <h2
              id="kk-settlement-title"
              ref={decisionHeadingRef}
              tabIndex={-1}
              className="kk-gold-text-foil font-display text-3xl sm:text-4xl font-extrabold tracking-[0.12em] mb-2"
            >
              組成役！
            </h2>

            <div className="sakura-divider my-3" />

            {/* Mon payout centerpiece */}
            <div className="my-3 flex flex-col items-center">
              <p className="text-xs tracking-[0.16em] text-cream/65 mb-1">現在結算可得</p>
              <p className="kk-num flex items-baseline justify-center gap-1.5">
                <strong className="kk-gold-text-foil font-display text-5xl sm:text-6xl font-extrabold leading-none">
                  {decisionSettlement.finalPoints}
                </strong>
                <span className="font-display text-lg font-bold text-gold-light">文</span>
              </p>
              {(decisionSettlement.isKoiKoiDoubled || decisionSettlement.isSevenMonDoubled) && (
                <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                  {decisionSettlement.isKoiKoiDoubled && (
                    <span className="kk-num rounded-full border border-vermillion/75 bg-vermillion/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-200">
                      對手 Koi-Koi ×2
                    </span>
                  )}
                  {decisionSettlement.isSevenMonDoubled && (
                    <span className="kk-num rounded-full border border-gold/70 bg-gold/18 px-2.5 py-0.5 text-[11px] font-bold text-gold-light">
                      七文倍額 ×2
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Completed Yaku Pills */}
            <div className="flex flex-wrap justify-center gap-1.5 mb-5">
              {state.playerYaku.map(y => (
                <span
                  key={y.id}
                  className="kk-num inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-black/35 px-3 py-1 text-xs font-display font-semibold text-cream shadow-xs"
                >
                  <span>{y.name}</span>
                  <span className="text-gold-light font-bold">{y.points} 文</span>
                </span>
              ))}
            </div>

            {state.playerHand.length === 0 ? (
              <p className="mb-5 rounded-xl border border-gold/25 bg-black/35 px-3.5 py-2.5 text-sm text-cream/90">
                這是你的最後一張手牌，已無下一次出手機會。請結算本局。
              </p>
            ) : tacticalRadar && (
              <div className="mb-5 p-3.5 rounded-xl border border-gold/35 bg-black/42 text-left text-sm shadow-inner">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-gold-light font-display font-bold flex items-center gap-1.5">
                    <Sliders size={13} />
                    策士建議
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full border border-gold/45 bg-gold/18 text-gold-light font-bold">
                    {tacticalRadar.koiKoiRisk.recommendationLabel}
                  </span>
                </div>
                <p className="text-sm text-cream/85 leading-relaxed">
                  {tacticalRadar.koiKoiRisk.advice}
                </p>
              </div>
            )}

            <div className="kk-settlement-actions">
              <button
                type="button"
                onClick={handleAgari}
                className="wafu-btn-secondary px-6 py-3 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>勝負（結算）</span>
                <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 border border-gold/35 font-mono font-bold text-gold-light">
                  S
                </kbd>
              </button>
              {state.playerHand.length > 0 && (
                <button
                  type="button"
                  onClick={handleKoiKoi}
                  className="wafu-btn-gold px-6 py-3 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>來來 Koi-Koi（繼續）</span>
                  <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-black/20 border border-black/35 font-mono font-bold text-lacquer">
                    K
                  </kbd>
                </button>
              )}
            </div>
            {canUndo && (
              <button
                type="button"
                onClick={handleUndo}
                className="mt-4 inline-flex items-center justify-center gap-1 text-sm text-cream/55 hover:text-gold-light transition-colors touch-manipulation min-h-[44px] cursor-pointer"
              >
                <Undo2 size={14} />
                悔棋（回到出手前，快捷鍵 U）
              </button>
            )}
          </motion.div>
        </div>
      )}

      {/* Round end */}
      {state.phase === 'round_end' && (
        <ResultOverlay
          title="回合結束"
          subtitle={state.message}
          variant="neutral"
          stats={[
            { label: character.name, value: state.playerScore },
            { label: opponent.name, value: state.botScore },
            { label: '目標', value: winScore },
          ]}
          primaryLabel="下一局 (Space / Enter / R)"
          onPrimary={() => startGame(true)}
          secondaryLabel="回到主選單"
          onSecondary={handleReturnToMenu}
        />
      )}

      {/* Game over */}
      {state.phase === 'game_over' && (
        <ResultOverlay
          title={state.winner === 'player' ? '恭喜獲勝！' : `${opponent.name}獲勝`}
          subtitle={
            state.winner === 'player'
              ? `「${personality.catchphrases.lose}」· ${state.message}`
              : `「${personality.catchphrases.win}」· ${state.message}`
          }
          badge={`${DIFFICULTY_LABELS[difficulty]} · ${WIN_SCORE_LABELS[winScore]} · ${personality.styleTag}`}
          variant={state.winner === 'player' ? 'win' : 'lose'}
          stats={[
            { label: character.name, value: state.playerScore },
            { label: opponent.name, value: state.botScore },
            { label: '勝場', value: stats.wins },
            { label: '敗場', value: stats.losses },
            { label: '連勝', value: stats.winStreak },
          ]}
          primaryLabel="再來一局 (Space / Enter / R)"
          onPrimary={() => startGame(false, true)}
          secondaryLabel="回到主選單"
          onSecondary={handleReturnToMenu}
        />
      )}

      <YakuCelebration payload={celebration} onDone={clearCelebration} />

      <React.Suspense fallback={<p className="fixed inset-0 z-50 grid place-items-center bg-indigo-deep/90 text-cream" role="status">載入中…</p>}>
        {showRules && <RulesModal journey={journey} winScore={winScore} onClose={() => setShowRules(false)} />}
        {showCodex && <YakuCodexModal codex={codex} onClose={() => setShowCodex(false)} />}
        {showPractice && <DecisionPractice onClose={() => setShowPractice(false)} />}
      </React.Suspense>

      <footer className="mt-6 max-w-[1600px] text-center text-[10px] text-cream/40 px-4" inert={isDecisionPhase}>
        牌面圖素材：Louie Mantia ·{' '}
        <a
          href="https://commons.wikimedia.org/wiki/Category:SVG_Hanafuda_with_traditional_colors_(black_border)"
          className="underline hover:text-gold/70"
          target="_blank"
          rel="noreferrer"
        >
          Wikimedia Commons
        </a>
        {' '}· CC BY-SA 4.0
      </footer>
    </div>
  );
}
