import type { Rank } from '../types.ts';
import { type StrategyAction, type StrategyContext, recommendAction } from './basicStrategy.ts';
import { calculateScore, isSoftHand } from './rules.ts';

export type PracticeSpot = StrategyContext & { taken?: StrategyAction; canInsure?: boolean };

// One example per main action. Practice never reads the next card in the live shoe.
function spot(a: Rank, b: Rank, dealer: Rank): PracticeSpot {
  return {
    phase: 'playing',
    playerCards: [{ rank: a, suit: 'spades' }, { rank: b, suit: 'hearts' }],
    dealerUpcard: { rank: dealer, suit: 'clubs' },
    canDouble: true,
    canSplit: a === b,
    canSurrender: true,
    dealerRule: 'H17',
    surrenderRule: 'early',
  };
}

export const PRACTICE_SET = [
  spot('10', '6', '5'), spot('A', '7', '9'), spot('4', '7', '6'),
  spot('8', '8', '7'), spot('K', '6', '10'),
];

export function availableActions(ctx: PracticeSpot): StrategyAction[] {
  if (ctx.phase === 'evenMoney') return ['takeEvenMoney', 'declineEvenMoney'];
  const options: StrategyAction[] = [];
  if (ctx.phase === 'insurance') {
    if (ctx.canInsure !== false) options.push('takeInsurance');
    options.push('declineInsurance');
  } else {
    options.push('hit', 'stand');
    if (ctx.canDouble) options.push('double');
    if (ctx.canSplit) options.push('split');
  }
  if (ctx.canSurrender) options.push('surrender');
  return options;
}

/** Explain the game's chart in terms of the visible hand, not the actual outcome. */
export function explainAction(ctx: PracticeSpot): string {
  const total = calculateScore(ctx.playerCards);
  const soft = isSoftHand(ctx.playerCards);
  const up = ctx.dealerUpcard.rank;
  switch (recommendAction(ctx)) {
    case 'declineEvenMoney':
      return '你已拿到天生二十一點。繼續比牌可以保留較高的賠付，莊家也有二十一點時則和局。';
    case 'declineInsurance':
      return '保險是另一筆押注，只看莊家的暗牌是否為十點牌。這份策略表不採計算牌資訊。';
    case 'surrender':
      return `面對莊家明牌 ${up}，這手 ${total} 點不利。投降可以收回一半下注。`;
    case 'split':
      return `一對 ${ctx.playerCards[0].rank} 可以拆成兩手。分牌要再放一份等額籌碼，每手分開計分。`;
    case 'double':
      return soft
        ? 'A 還能從 11 點改算 1 點。加倍只補一張，這手有調整點數的空間。'
        : `你有 ${total} 點，補一張不會爆牌。對上莊家的 ${up}，策略表建議加倍後只補一張。`;
    case 'hit':
      return soft
        ? `莊家亮出 ${up}，目前軟 ${total} 仍可改善。A 能改算 1 點，再補一張不會爆牌。`
        : total <= 11
          ? `目前 ${total} 點，補一張最多 ${total + 10} 點，仍在安全範圍。`
          : `你只有 ${total} 點。莊家的 ${up} 較強，策略表建議承擔爆牌風險來提高點數。`;
    case 'stand':
      return total >= 17
        ? `目前已有 ${total} 點。對上莊家的 ${up}，策略表建議保留這手。`
        : `莊家亮出 ${up}，未滿 17 點就要補牌。停在 ${total} 點，把爆牌風險留給莊家。`;
    default:
      return '依照牌桌規則比較手牌與莊家的明牌。';
  }
}
