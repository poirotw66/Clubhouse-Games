(function (global) {
  'use strict';
  const L = global.PuyoLogic;
  // Stacks run from the floor upward. Each trial has exactly one winning sequence.
  const trials = [
    ['314 44 3214 34 34 22231', '2', 2],
    ['11 1441 22241 31 212 21', '2', 2],
    ['34342 11341 22 32323 2314 23', '3', 3],
    ['4421 332 24414 32244 32 34111', '32', 3],
    ['122 41432 2244 13134 31 1132', '31', 3],
    ['32113 22132 44323 12243 1421 13', '2', 4],
    ['234 332 4223 44122 22343 2331', '42', 4],
    ['211 4221 24 1112 24231 14112', '41', 4],
    ['32 22321 31124 42142 424 4123', '32', 5],
  ];

  function trial(index, misses) {
    const [stacks, hand, target] = trials[index];
    const enemy = Math.floor(index / 3);
    const mirror = enemy !== 1 && misses % 2 === 1;
    const map = digit => (+digit - 1 + (enemy === 0 ? 0 : misses)) % 4 + 1;
    const board = L.createBoard();
    stacks.split(' ').forEach((stack, column) => {
      Array.from(stack, map).forEach((color, height) => {
        board[L.ROWS - 1 - height][mirror ? 5 - column : column] = color;
      });
    });
    return {board, hand: Array.from(hand, map), target};
  }

  function drop(board, col, color) {
    let next = L.cloneBoard(board);
    const row = next.findIndex(line => line[col]) - 1;
    const landing = row < 0 ? L.ROWS - 1 : row;
    next[landing][col] = color;
    const placed = next;
    const waves = [];
    for (;;) {
      const groups = L.findGroups(next);
      if (!groups.length) break;
      const gravity = L.applyGravity(L.clearGroups(next, groups));
      waves.push({groups, ...gravity});
      next = gravity.board;
    }
    return {board: next, waves, placed, landing};
  }

  function solutions({ board, hand, target }) {
    if (!hand.length) return [];
    const paths = [];
    for (let c = 0; c < L.COLS; c++) {
      const result = drop(board, c, hand[0]);
      if (result.waves.length >= target) paths.push([c]);
      else for (const tail of solutions({ board: result.board, hand: hand.slice(1), target })) {
        paths.push([c, ...tail]);
      }
    }
    return paths;
  }

  global.SpiritRules = {trial, drop, solutions};
})(window);
