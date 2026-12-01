import { describe, expect, it } from 'vitest';
import { boardToChain, getChainEnds, getValidMoves, handSum, type BotMove } from './dominoesLogic';
import { dealBlockPractice, practiceOpponentMove, startBlockPractice, takePracticeTurn, tileLabel, type PracticeTurn } from './blockPractice';

function playToBestFinish(turn: PracticeTurn): number {
  const { game } = turn;
  if (game.phase === 'roundOver') {
    expect(game.handScores[game.winner!]).toBe(handSum(game.hands[game.winner === 0 ? 1 : 0]));
    return game.handScores[0] - game.handScores[1];
  }
  if (game.currentPlayer === 1) return playToBestFinish(takePracticeTurn(turn, practiceOpponentMove(game)));
  const moves = getValidMoves(game.hands[0], game.board, 'block');
  const actions: (BotMove | null)[] = moves.length ? moves : [null];
  return Math.max(...actions.map(move => playToBestFinish(takePracticeTurn(turn, move))));
}

describe('two-player block reading practice', () => {
  it('deals both legal openings from full double-six sets and exposes the same pass', () => {
    const first = startBlockPractice(0);
    const second = startBlockPractice(1);
    expect(first.board).toEqual(second.board);
    expect(first.hands[1]).toEqual(second.hands[1]);
    expect(first.hands[0].slice(0, 3)).toEqual(second.hands[0].slice(0, 3));
    expect(first.hands[0][3]).not.toEqual(second.hands[0][3]);
    for (const deal of [0, 1] as const) {
      const dealt = dealBlockPractice(deal);
      expect(dealt.hands.map(hand => hand.length)).toEqual([7, 6]);
      expect(tileLabel(dealt.board.hub!.tile)).toBe('6–6');
      const game = startBlockPractice(deal);
      const all = [...game.hands.flat(), ...game.boneyard, ...boardToChain(game.board).map(piece => piece.tile)];
      expect(all).toHaveLength(28);
      expect(new Set(all.map(t => t.id)).size).toBe(28);
      expect(getChainEnds(game.board)).toEqual({ left: 2, right: 5 });
      expect(game.currentPlayer).toBe(1);
      expect(practiceOpponentMove(game)).toBeNull();
      expect(takePracticeTurn({ game, log: [] }, null).game.suspectedLack[1]).toEqual([2, 5]);
    }
  });

  it.each([
    { deal: 0 as const, scores: [-6, 21, -3] },
    { deal: 1 as const, scores: [-9, -23, 4] },
  ])('changes the best opening in deal $deal, counting every possible player continuation', ({ deal, scores }) => {
    const turn = takePracticeTurn({ game: startBlockPractice(deal), log: [] }, null);
    const { game } = turn;
    const openingMoves = getValidMoves(game.hands[0], game.board, 'block');
    expect(openingMoves.map(move => [tileLabel(game.hands[0].find(t => t.id === move.tileId)!), move.end])).toEqual([
      ['2–5', 'left'], ['2–5', 'right'], ['5–6', 'right'],
    ]);
    expect(openingMoves.map(move => playToBestFinish(takePracticeTurn(turn, move)))).toEqual(scores);
  });
});
