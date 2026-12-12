import { describe, expect, it } from 'vitest';
import { cups, opening, award, explain, playLine, recommend, records, rules, winningDrops } from './arena';
import { dropPiece, getLegalDropColumns, getWinningCells, hasConnectN, type Board } from './connect4Logic';

// Verify the puzzles independently of the search's ranking and tie-breaks.
function canForce(board: Board, col: number, left: number): boolean {
  const next = dropPiece(board, col, 'red', rules)!;
  if (hasConnectN(next, 'red', rules)) return true;
  if (left <= 1) return false;
  return getLegalDropColumns(next, rules).every(answer => {
    const reply = dropPiece(next, answer, 'yellow', rules)!;
    if (hasConnectN(reply, 'yellow', rules)) return false;
    return getLegalDropColumns(reply, rules).some(c => canForce(reply, c, left - 1));
  });
}

describe('Aurora arena', () => {
  for (const [track, cup] of cups.entries()) {
    for (const [stage, record] of cup.moves.entries()) {
      it(`track ${track + 1} stage ${stage + 1} is reachable and has a unique solution`, () => {
        expect(record.length % 2).toBe(0);
        for (let n = 1; n <= record.length; n++) expect(getWinningCells(opening(record.slice(0, n)), rules)).toBeNull();
        let position = opening(record);
        const first = recommend(position, stage + 1);
        const legal = getLegalDropColumns(position, rules);
        expect(legal.filter(c => canForce(position, c, stage + 1))).toEqual([first.col]);
        expect(first.score).toBe(1);
        if (stage === 2) expect(winningDrops(position, 'yellow')).toEqual([first.col]);
        for (let left = stage + 1; left > 0; left--) {
          const original = JSON.stringify(position);
          const line = playLine(position, recommend(position, left).col, left)!;
          expect(JSON.stringify(position)).toBe(original);
          expect(line.forced).toBe(true);
          expect(explain(line).length).toBeGreaterThan(0);
          if (stage === 1 && left === 2) expect(winningDrops(line.played, 'red')).toHaveLength(2);
          if (left === 1) {
            expect(line.result).toBe('won');
            expect(line.answerRow).toBeNull();
            expect(award(stage, false, line)).toBe(100 * (stage + 1));
            expect(award(stage, true, line)).toBe(50 * (stage + 1));
          } else expect(line.result).toBeNull();
          position = line.after;
        }
      });
    }
  }

  it('distinguishes a missed move limit from an immediate AI refutation', () => {
    const missed = playLine(opening(cups[0].moves[0]), 0, 1)!;
    expect(missed.result).toBe('expired');
    expect(award(0, false, missed)).toBe(0);
    const lost = playLine(opening(cups[0].moves[2]), 0, 3)!;
    expect(lost.answer).toBe(3);
    expect(lost.result).toBe('lost');
    expect(lost.forced).toBe(false);
    expect(explain(lost)).toContain('4');
  });

  it('rejects illegal columns and invalid records', () => {
    expect(playLine(opening('111111'), 0, 3)).toBeNull();
    expect(playLine(opening(''), -1, 2)).toBeNull();
    expect(records('bad')).toEqual([0, 0, 0]);
    expect(records('[600,601,-1]')).toEqual([600, 0, 0]);
    expect(records('[300,"400",40]')).toEqual([300, 0, 0]);
  });
});
