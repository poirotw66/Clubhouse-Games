import { buildDeck, rankLabel, sortCards } from './cards';
import { chooseMove } from './cpu';
import { DEFAULT_RULES, outcome, pass, play, playsFor } from './engine';
import { HUMAN } from './types';
import type { Card, GameState, Play, Seat } from './types';

type SeatCards = readonly [string, string, string, string];

const matchedHand = 'h7s7dJ';

export const ENDGAMES = [
  {
    title: '下家剩一張',
    hands: [matchedHand, 'cQ', 'c6s8cT', 'd4h6'],
    // Each token is a seat followed by the cards it played. A dot is a pass.
    history: `3c3 0c8 1hA . . 0sA 1d2 . 1d3s3c2h2s2 . . . 1cKhK . . .
      1h5 2h8 3dQ 0sK . 2dA . . 2c5d5 3cJsJ . . . 3d9h9 . . .
      3h4s4 0dTsT . . . 0s9 1sQ . 3cA . . 3dK . . . 3d7 .
      1hJ 2hQ . . 2c9 . . . 2hT . . . 2s6 . 0d8 . . 0s5 .
      2c7 . . 2h3 . 0c4 . . 0d6 . . .`,
  },
  {
    title: '下家剩兩張',
    hands: [matchedHand, 'd9h9', 'c6s8cT', 'd4h6'],
    history: `2c3h4h5d6d2 3cJhJcAhAsA . . . 3dKhK . 1cKsK 2c2s2 . .
      2d7 3dQ 0sQ . . . 0c4s4 . . . 0c9 1s9 . . 0sJ 1hQ .
      1dThT . . . 1c5 2sT . 0cQ 1dA . . 1c7 2d8 3h8 . 1h2 . .
      1h3 . 3s5 0c8 . . 0d3 . . 3s3 0s6 . 0d5 . . .`,
  },
  {
    title: '誰最可能先出完？',
    hands: ['d8h8sT', 'd6c7', 'd9h9', 's4d5s5'],
    history: `1c3 2h6 3s8 0cT 1dQ 2cK 3dA 0s2 . . .
      0s3 1d4 2s6 3dT 0hT 1hK 2cA 3c2 . 1h2 . .
      1d3 2d7 3dJ 0hJ 1sK 2hA . . 1sA 2d2 . 2s7 3cQ 0dK . . .
      0c4 1h5 2c8 3hQ . . . 3h3 0c5 1c6 2c9 3sQ . . .
      3h4 0h7 1s9 2cJ . 0sJ . .`,
  },
] satisfies readonly { title: string; hands: SeatCards; history: string }[];

type Endgame = (typeof ENDGAMES)[number];

const deckByCode = new Map(buildDeck().map((card) => [
  card.suit[0] + (card.rank === 10 ? 'T' : rankLabel(card.rank)), card,
]));

function cardsFromCodes(codes: string): Card[] {
  return (codes.match(/../g) ?? []).map((code) => {
    const card = deckByCode.get(code);
    if (!card) throw new Error(`Unknown endgame card ${code}`);
    return card;
  });
}

export function loadEndgame(endgame: Endgame): GameState {
  const hands = endgame.hands.map(cardsFromCodes);
  const history = endgame.history.trim().split(/\s+/);
  for (const move of history) {
    if (move !== '.') hands[Number(move[0])].push(...cardsFromCodes(move.slice(1)));
  }
  let state: GameState = {
    seedCode: 'endgame-practice',
    rules: DEFAULT_RULES,
    difficulty: 'normal',
    phase: 'playing',
    turn: hands.findIndex((hand) => hand.some((card) => card.id === 'clubs-3')),
    hands: hands.map(sortCards),
    table: null,
    tableOwner: null,
    passed: [],
    log: [],
    winner: null,
  };
  for (const move of history) {
    if (move !== '.' && Number(move[0]) !== state.turn) {
      throw new Error(`Unexpected endgame seat at move ${state.log.length + 1}`);
    }
    const next = move === '.' ? pass(state) : play(state, cardsFromCodes(move.slice(1)));
    if (next === state) throw new Error(`Invalid endgame move ${state.log.length + 1}`);
    state = next;
  }
  return state;
}

export function publicEndgame(state: GameState) {
  return {
    cards: state.hands[HUMAN],
    counts: state.hands.map((hand) => hand.length),
    lastTrick: state.log.slice(-6),
    leads: playsFor(state),
  };
}

type Reply = {
  seat: Seat;
  target: Play;
  hand: readonly Card[];
  options: readonly Play[];
  played: Play | null;
};

type Decision =
  | { kind: 'lead'; seat: Seat }
  | { kind: 'winner'; seat: Seat; dingDaViolator: Seat | null; pot: number };

export function reviewEndgame(state: GameState, choice: Play) {
  let next = play(state, choice.cards);
  const replies: Reply[] = [];
  while (next.phase === 'playing' && next.table) {
    const seat = next.turn;
    const options = playsFor(next);
    const played = chooseMove(next);
    replies.push({ seat, target: next.table, hand: next.hands[seat], options, played });
    next = played ? play(next, played.cards) : pass(next);
  }
  const result = outcome(next);
  const decision: Decision = result
    ? { kind: 'winner', seat: result.winner, dingDaViolator: result.dingDaViolator ?? null, pot: result.pot }
    : { kind: 'lead', seat: next.turn };
  return { choice, replies, decision };
}
