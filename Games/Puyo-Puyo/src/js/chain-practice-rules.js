export const PRACTICE_BOARDS = [
  {
    id: 'a', title: '盤面 A', lines: ['..B...', '.BR.R.', 'BBGRR.'],
    axis: 'red', child: 'yellow', placement: { col: 3, rot: 0 },
  },
  {
    id: 'b', title: '盤面 B', lines: ['..B...', '.BG.R.', 'BBGRR.'],
    axis: 'red', child: 'yellow', placement: { col: 3, rot: 0 },
  },
  {
    id: 'challenge', title: '獨立挑戰', lines: ['....Y.', '....GY', '...GGY', '..BYRY'],
    axis: 'green', child: 'purple',
  },
];

export const cellKey = (row, col) => `${row}:${col}`;

export function settledPlacement(logic, board, pair) {
  const landing = logic.dropPair(board, pair);
  const settled = logic.applyGravity(logic.lockPair(board, landing));
  const child = logic.childPos(landing);
  const cells = [
    { r: landing.row, c: landing.col, kind: 'axis' },
    { r: child.row, c: child.col, kind: 'child' },
  ].map((cell) => {
    const move = settled.moves.find(({ fromRow, col }) => fromRow === cell.r && col === cell.c);
    return move ? { ...cell, r: move.toRow } : cell;
  });

  return { ...settled, cells };
}

export function tracePracticeMove(logic, placedBoard) {
  const first = logic.findGroups(placedBoard);
  const afterFirst = logic.clearGroups(placedBoard, first);
  const fall = logic.applyGravity(afterFirst);
  const second = logic.findGroups(fall.board);
  const afterSecond = logic.clearGroups(fall.board, second);
  const secondOrigins = second.flatMap(({ cells }) => cells.map(({ r, c }) => {
    const move = fall.moves.find(({ toRow, col }) => toRow === r && col === c);
    return cellKey(move ? move.fromRow : r, c);
  }));

  return {
    first,
    afterFirst,
    fall,
    second,
    afterSecond,
    expected: {
      first: first.flatMap(({ cells }) => cells.map(({ r, c }) => cellKey(r, c))),
      fall: fall.moves.map(({ fromRow, col }) => cellKey(fromRow, col)),
      second: secondOrigins,
    },
  };
}

export function predictionMatches(selected, expected) {
  return selected.size === expected.length && expected.every((key) => selected.has(key));
}
