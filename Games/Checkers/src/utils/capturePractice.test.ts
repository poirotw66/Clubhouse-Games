import { describe, expect, it } from 'vitest';
import { CAPTURE_POSITIONS, PRACTICE_RULESET, moveName, squareName } from './capturePractice';
import { applyMove, captureHopCount, getLegalMoves, isCaptureMove } from './checkersLogic';
import { shortestWinIn } from './solver';

describe('capture and reply practice', () => {
  it.each(CAPTURE_POSITIONS)('$title offers exactly two legal opening captures', ({ board, branches }) => {
    const legal = getLegalMoves(board, 'black', PRACTICE_RULESET);
    expect(legal).toHaveLength(2);
    expect(legal.every(isCaptureMove)).toBe(true);
    expect(legal.map(moveName).sort()).toEqual(branches.map(({ move }) => moveName(move)).sort());
  });

  it.each(CAPTURE_POSITIONS)('$title holds up against every legal white response', ({ safer, exposed, winBy }) => {
    const safeReplies = getLegalMoves(safer.afterMove, 'white', PRACTICE_RULESET);
    const exposedReplies = getLegalMoves(exposed.afterMove, 'white', PRACTICE_RULESET);
    expect(safeReplies).toContainEqual(safer.reply);
    expect(safeReplies.every((reply) => !isCaptureMove(reply))).toBe(true);
    expect(exposedReplies).toEqual([exposed.reply]);
    expect(isCaptureMove(exposed.reply)).toBe(true);

    const safeLengths = safeReplies.map((reply) =>
      shortestWinIn(applyMove(safer.afterMove, reply, PRACTICE_RULESET), 'black', winBy - 1, PRACTICE_RULESET),
    );
    const shownLength = shortestWinIn(safer.afterReply, 'black', winBy - 1, PRACTICE_RULESET);
    expect(safeLengths).not.toContain(null);
    expect(shownLength).toBe(Math.max(...safeLengths.map((length) => length ?? 0)));
    expect(shortestWinIn(exposed.afterReply, 'black', winBy - 1, PRACTICE_RULESET)).toBeNull();
  });

  it('contrasts a shared landing, a double capture, and a single forecast landing', () => {
    const [shared, double, transfer] = CAPTURE_POSITIONS;
    expect(shared.safer.move.path.at(-1)).toEqual(shared.exposed.move.path.at(-1));
    expect(captureHopCount(double.exposed.reply)).toBe(2);
    expect(captureHopCount(transfer.exposed.reply)).toBe(1);
    const forecast = transfer.exposed.reply.path[1];
    expect(squareName(forecast)).toBe('B4');
    expect(transfer.exposed.afterMove[forecast[0]][forecast[1]]).toBeNull();
  });
});
