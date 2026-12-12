import { isDeuce } from './cards';
import { canPass, deal, isDingDaViolation, outcome, pass, play, playsFor } from './engine';
import { handDeltas, handSeed } from './match';
import { canAnyoneBeat, finishingSeats } from './memory';
import type { GameState, Play } from './types';

export const CUP_SAVE = 'big-two:goldfinch:v1';
export const ROUNDS = ['初鳴', '爭鋒', '決賽'];
export const RIVALS = [
  { name: '阿美', style: '快攻', cue: '能接就接，領出時先打五張。', voice: '只要能接，我就跟。' },
  { name: '阿強', style: '藏牌', cue: '前段常放過單張，惜用 A 和 2。', voice: '大牌，留到最後。' },
  { name: '阿珍', style: '記牌', cue: '有人快出完時，她會封住那種張數。', voice: '你的牌，我還記得。' },
];
const NAMES = ['你', ...RIVALS.map(r => r.name)];
/** Opponents rotate around the human between rounds, but keep their own points. */
export function playerAt(index: number, seat: number) {
  return seat === 0 ? 0 : 1 + (seat - 1 + index) % RIVALS.length;
}

export type Read = 'cover' | 'pass';
interface Prediction {
  at: number;
  target: number;
  guess: Read;
}
export interface Round {
  state: GameState;
  prediction?: Prediction;
}
export interface Cup {
  seed: string;
  rounds: Round[];
}

export function beginCup(seed: string): Cup {
  return { seed, rounds: [{ state: deal(seed, 'hard') }] };
}

export function advanceCup(cup: Cup): Cup {
  if (cup.rounds.length >= ROUNDS.length || cup.rounds.at(-1)?.state.phase !== 'over') return cup;
  const state = deal(handSeed(cup.seed, cup.rounds.length), 'hard');
  return { ...cup, rounds: [...cup.rounds, { state }] };
}

/** Decisions depend only on public counts, exposed cards and the acting seat's hand. */
export function cupChoice(state: GameState, index: number): Play | null {
  const hand = state.hands[state.turn];
  const next = state.hands[(state.turn + 1) % 4].length;
  const legal = playsFor(state).filter(p => !isDingDaViolation(hand, p, next));
  if (!legal.length) return null;
  const finish = legal.find(p => p.cards.length === hand.length);
  if (finish) return finish;
  const danger = finishingSeats(state).filter(i => i !== state.turn && !state.passed.includes(i));
  // playsFor sorts first by size and then by power. Keep the cheaper move on ties.
  const player = playerAt(index, state.turn);
  if (player === 1) return legal.find(p => p.cards.length === legal.at(-1)!.cards.length)!;

  if (player === 2) {
    const spendsControl = (p: Play) => p.cards.some(c => isDeuce(c) || c.rank === 1);
    const ordinary = legal.filter(p => !spendsControl(p));
    if (!ordinary.length && canPass(state) && !danger.length && hand.length > 4) return null;
    const candidates = ordinary.length ? ordinary : legal;
    // Prefer pairs over breaking them into singles.
    return candidates.find(p => p.type === 'pair') ?? candidates[0];
  }

  // The counter changes the lead size when it could give a short stack an exit.
  const safe = legal.filter(p => !danger.some(i => state.hands[i].length === p.cards.length));
  const candidates = safe.length ? safe : legal;
  if (danger.length || hand.length <= 4) {
    const lock = candidates.find(p => p.cards.length < 5 && !canAnyoneBeat(state, state.turn, p));
    if (lock) return lock;
    if (state.table) return candidates.at(-1)!;
  }
  // Keep a five-card exit intact instead of dismantling it for one small single.
  if (!state.table) {
    const combo = candidates.find(p => p.cards.length === 5);
    if (combo) return combo;
  }
  // Avoid breaking pairs to answer singles while opponents are far from going out.
  const ranks = new Map<number, number>();
  for (const c of hand) ranks.set(c.rank, (ranks.get(c.rank) ?? 0) + 1);
  const intact = candidates.filter(p => p.type !== 'single' || ranks.get(p.cards[0].rank) === 1);
  if (!intact.length && !danger.length && hand.length > 4 && canPass(state)) return null;
  return intact[0] ?? candidates[0];
}

/** A read is bound to the first reply to a committed human play, even after a reload. */
export function act(cup: Cup, move: Play | null, guess?: Read): Cup {
  const round = cup.rounds.at(-1)!;
  const before = round.state;
  const state = move ? play(before, move.cards) : pass(before);
  if (state === before) return cup;
  const prediction = guess && move && !round.prediction && before.turn === 0 && state.phase !== 'over'
    ? { at: state.log.length, target: state.turn, guess } : round.prediction;
  return { ...cup, rounds: [...cup.rounds.slice(0, -1), { state, prediction }] };
}

export function predictionPoints(round: Round): number {
  const pred = round.prediction;
  const reply = pred && round.state.log[pred.at];
  return reply ? (Boolean(reply.play) === (pred.guess === 'cover') ? 2 : -1) : 0;
}

export function roundScores(round: Round, index: number): number[] {
  const result = outcome(round.state);
  if (!result) return [0, 0, 0, 0];
  const scores = handDeltas(result);
  const factor = index === 2 ? 2 : 1;
  const awards: number[] = [];
  scores.forEach((score, seat) => {
    const rank = scores.filter(s => s > score).length;
    awards[playerAt(index, seat)] = ([7, 4, 2, 0][rank] + (seat === 0 ? predictionPoints(round) : 0)) * factor;
  });
  return awards;
}

export function standings(cup: Cup) {
  const each = cup.rounds.map(roundScores);
  return NAMES.map((name, player) => {
    const points = each.map(round => round[player]);
    const total = points.reduce((sum, n) => sum + n, 0);
    return { player, name, points, total };
  }).sort((a, b) => b.total - a.total);
}

/** Store only human inputs. Deterministic replies are reconstructed on resume. */
export function saveCup(cup: Cup) {
  return JSON.stringify({
    seed: cup.seed,
    rounds: cup.rounds.map(({ state, prediction }) => ({
      count: state.log.length,
      moves: state.log.flatMap(({ seat, play }, index) => seat ? [] : [{
        cards: play?.cards.map(card => card.id) ?? null,
        guess: prediction?.at === index + 1 ? prediction.guess : undefined,
      }]),
    })),
  });
}

export function restoreCup(raw: string | null): Cup | null {
  if (!raw || raw.length > 12000) return null;
  try {
    const data = JSON.parse(raw);
    if (typeof data.seed !== 'string' || !/^[a-z0-9]{8}$/.test(data.seed) ||
        !Array.isArray(data.rounds) || !data.rounds.length || data.rounds.length > 3) return null;
    let cup = beginCup(data.seed);
    for (const [index, record] of data.rounds.entries()) {
      if (index) cup = advanceCup(cup);
      if (cup.rounds.length !== index + 1 || !Array.isArray(record.moves) ||
          !Number.isInteger(record.count) || record.count < 0 || record.count > 208) return null;
      let cursor = 0;
      for (let i = 0; i < record.count; i++) {
        const { state } = cup.rounds[index];
        if (state.phase !== 'playing') return null;
        if (state.turn) {
          cup = act(cup, cupChoice(state, index));
        } else {
          const { cards, guess } = record.moves[cursor++];
          if (guess !== undefined && guess !== 'cover' && guess !== 'pass') return null;
          const choice = cards === null ? null : playsFor(state).find(p =>
            Array.isArray(cards) && p.cards.length === cards.length && p.cards.every(c => cards.includes(c.id)));
          if (choice === undefined) return null;
          cup = act(cup, choice, guess);
        }
        if (cup.rounds[index].state.log.length !== i + 1) return null;
      }
      if (cursor !== record.moves.length) return null;
    }
    return cup;
  } catch {
    return null;
  }
}
