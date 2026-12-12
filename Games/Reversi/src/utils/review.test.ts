import { describe, expect, it } from 'vitest';
import { appendReviewMove, buildGameReview, inspectTurn, previewMove, type PlacedMove } from './review';
import { applyMove, createInitialBoard, getLegalMoves, opponent, scoreMoves, type Piece } from './reversiLogic';

function recordedGame(): PlacedMove[] {
  let board = createInitialBoard();
  let color: Piece = 'black';
  let log: PlacedMove[] = [];
  for (let turn = 0; turn < 120; turn++) {
    const [move] = getLegalMoves(board, color);
    if (move) {
      log = appendReviewMove(log, board, color, move, color === 'black');
      board = applyMove(board, ...move, color);
    } else if (!getLegalMoves(board, opponent(color)).length) break;
    color = opponent(color);
  }
  return log;
}

describe('recorded position study', () => {
  const log = recordedGame();

  it('ranks by search value even when static square order prefers a worse choice', () => {
    const entry = log.find(({ boardBefore, side }) => {
      const scores = scoreMoves(boardBefore, side, 'normal');
      return scores.some((candidate) => candidate.score > scores[0].score);
    })!;
    const { ranked, suggestion } = inspectTurn(entry);
    expect(ranked[0].score).toBe(Math.max(...ranked.map((m) => m.score)));
    expect(ranked.find(({ move }) => move === suggestion)?.score).toBe(ranked[0].score);
  });

  it('does not penalize symmetric opening moves and ignores opponent turns', () => {
    expect(inspectTurn(log[0]).gap).toBe(0);
    expect(buildGameReview(log.filter((entry) => !entry.byPlayer)).mistakes).toEqual([]);
    const review = buildGameReview(log);
    expect(review.mistakes.length).toBeGreaterThan(0);
    expect(review.mistakes).toEqual(buildGameReview(log.filter((entry) => entry.byPlayer)).mistakes);
  });

  it('allows an alternative and a reply without mutating the game log', () => {
    const original = JSON.stringify(log);
    const entry = log[0];
    const { suggestion } = inspectTurn(entry);
    expect(suggestion).not.toEqual(entry.move);
    const trial = previewMove(entry.boardBefore, entry.side, suggestion);
    expect(trial.flips).toHaveLength(1);
    expect(trial.replies).toHaveLength(3);
    expect(trial.corners).toEqual([]);
    expect(previewMove(trial.after, opponent(entry.side), trial.replies[0]).terminal).toBe(false);
    expect(JSON.stringify(log)).toBe(original);
    expect(() => previewMove(entry.boardBefore, entry.side, [0, 0])).toThrow('Illegal review move');
  });

  it('recognizes corners, forced passes and terminal positions', () => {
    const previews = log.map((entry) => previewMove(entry.boardBefore, entry.side, entry.move));
    expect(previews.some((move) => move.corners.length > 0)).toBe(true);
    expect(previews.some((move) => !move.terminal && !move.replies.length)).toBe(true);
    expect(previews.at(-1)?.terminal).toBe(true);
    expect(inspectTurn(log.at(-1)!).exact).toBe(true);
  });
});
