import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  analyzeCheckersTactics,
  applyMove,
  countPieces,
  createInitialBoard,
  getCapturedSquaresForMove,
  getDifficultyConfig,
  getHopSteps,
  getLegalMoves,
  getLegalMovesFrom,
  getWinner,
  isDarkSquare,
  isProgressMove,
  isCaptureMove,
  captureHopCount,
  createEmptyBoard,
  pickBotMove,
  DIFFICULTY_BLURBS,
  DRAW_NO_PROGRESS_PLIES,
  DRAW_REPETITION_COUNT,
  type Board,
  type Move,
  type Piece,
} from './checkersLogic';

function emptyBoard(): Board {
  return Array.from({ length: 8 }, () => Array(8).fill(null));
}

function place(board: Board, cells: Array<[number, number, Piece]>): Board {
  const next = board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
  for (const [r, c, piece] of cells) next[r][c] = piece;
  return next;
}

function moveKey(m: Move): string {
  return `${m.from[0]},${m.from[1]}→${m.path.map(([r, c]) => `${r},${c}`).join('|')}`;
}

function sameMoveSet(a: Move[], b: Move[]): boolean {
  if (a.length !== b.length) return false;
  const keys = new Set(a.map(moveKey));
  return b.every((m) => keys.has(moveKey(m)));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createInitialBoard', () => {
  it('starts 12/12 on dark squares only', () => {
    const board = createInitialBoard();
    expect(countPieces(board)).toEqual({ black: 12, white: 12 });
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (board[r][c]) expect(isDarkSquare(r, c)).toBe(true);
      }
    }
  });
});

describe('opening legality', () => {
  it('gives black seven quiet forward steps from row 5', () => {
    const board = createInitialBoard();
    const moves = getLegalMoves(board, 'black');
    expect(moves).toHaveLength(7);
    expect(moves.every((m) => m.path.length === 2)).toBe(true);
    for (const m of moves) {
      expect(m.from[0]).toBe(5);
      expect(m.path[1][0]).toBe(4);
    }
  });

  it('returns a stable opening move set', () => {
    const a = getLegalMoves(createInitialBoard(), 'black');
    const b = getLegalMoves(createInitialBoard(), 'black');
    expect(sameMoveSet(a, b)).toBe(true);
  });
});

describe('forced capture / multi-jump', () => {
  it('forces the only available single jump and clears the jumped piece', () => {
    const board = place(emptyBoard(), [
      [5, 2, { color: 'black', king: false }],
      [4, 3, { color: 'white', king: false }],
    ]);
    const moves = getLegalMoves(board, 'black');
    expect(moves).toHaveLength(1);
    expect(moves[0].from).toEqual([5, 2]);
    expect(moves[0].path).toEqual([
      [5, 2],
      [3, 4],
    ]);

    const after = applyMove(board, moves[0]);
    expect(after[5][2]).toBeNull();
    expect(after[4][3]).toBeNull();
    expect(after[3][4]).toEqual({ color: 'black', king: false });
    expect(countPieces(after)).toEqual({ black: 1, white: 0 });
  });

  it('finds a double-jump sequence and continuation hops after a partial apply', () => {
    const board = place(emptyBoard(), [
      [5, 2, { color: 'black', king: false }],
      [4, 3, { color: 'white', king: false }],
      [2, 5, { color: 'white', king: false }],
    ]);
    const first = getLegalMoves(board, 'black');
    expect(first.length).toBeGreaterThanOrEqual(1);
    const long = first.reduce((a, b) => (a.path.length >= b.path.length ? a : b));
    expect(long.path).toHaveLength(3);

    const midBoard = applyMove(board, {
      captures: 1,
      from: long.from,
      path: long.path.slice(0, 2),
    });
    const [midR, midC] = long.path[1];
    const cont = getLegalMovesFrom(midBoard, 'black', midR, midC);
    expect(cont.length).toBeGreaterThanOrEqual(1);
    expect(
      cont.every((m) => m.path.length >= 2 && Math.abs(m.path[1][0] - m.from[0]) === 2),
    ).toBe(true);
  });

  it('crowns a man that lands on the last rank', () => {
    const board = place(emptyBoard(), [[1, 2, { color: 'black', king: false }]]);
    const move: Move = { captures: 0, from: [1, 2], path: [[1, 2], [0, 3]] };
    const after = applyMove(board, move);
    expect(after[0][3]).toEqual({ color: 'black', king: true });
  });
});

describe('terminal phase', () => {
  it('awards the win when the opponent has no pieces', () => {
    const board = place(emptyBoard(), [[7, 0, { color: 'black', king: false }]]);
    expect(getWinner(board, 'white')).toBe('black');
  });

  it('awards the win when the side to move has pieces but no legal moves', () => {
    const board = place(emptyBoard(), [
      [7, 0, { color: 'white', king: false }],
      [5, 2, { color: 'black', king: false }],
    ]);
    expect(getLegalMoves(board, 'white')).toEqual([]);
    expect(getWinner(board, 'white')).toBe('black');
    expect(getWinner(board, 'black')).toBeNull();
  });
});

describe('pickBotMove (adversarial bot)', () => {
  it('returns null when the side to move has no legal plays', () => {
    const board = place(emptyBoard(), [[7, 0, { color: 'white', king: false }]]);
    expect(pickBotMove(board, 'white', null, 'hard')).toBeNull();
  });

  it('returns the only legal move without searching', () => {
    const board = place(emptyBoard(), [
      [5, 2, { color: 'black', king: false }],
      [4, 3, { color: 'white', king: false }],
    ]);
    const only = getLegalMoves(board, 'black');
    expect(only).toHaveLength(1);
    expect(pickBotMove(board, 'black', null, 'easy')).toEqual(only[0]);
  });

  it('prefers the longest capture chain when captures are forced', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const board = place(emptyBoard(), [
      [5, 2, { color: 'black', king: false }],
      [4, 3, { color: 'white', king: false }],
      [2, 5, { color: 'white', king: false }],
      // Alternate single-jump target that is shorter if chosen alone.
      [4, 1, { color: 'white', king: false }],
    ]);
    const picked = pickBotMove(board, 'black', null, 'hard');
    expect(picked).not.toBeNull();
    expect(picked!.path.length).toBe(3);
  });

  it('hard AI runs minimax on multiple captures and avoids a counter-capture trap', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    // Black at (5,4) has two 1-hop captures:
    // - (5,4)->(3,2) capturing (4,3): safe.
    // - (5,4)->(3,6) capturing (4,5): walks into White (2,7) double-jump (3,6)->(4,5)->(5,6)->(6,7), wiping Black out!
    const board = place(emptyBoard(), [
      [5, 4, { color: 'black', king: false }],
      [5, 6, { color: 'black', king: false }],
      [4, 3, { color: 'white', king: false }],
      [4, 5, { color: 'white', king: false }],
      [2, 7, { color: 'white', king: false }],
    ]);
    const picked = pickBotMove(board, 'black', null, 'hard');
    expect(picked).not.toBeNull();
    expect(picked!.path[picked!.path.length - 1]).toEqual([3, 2]);
  });

  it('detects 40-move no-progress and 3-fold repetition draws in getWinner without overriding checkmate', () => {
    const drawBoard = place(emptyBoard(), [
      [0, 1, { color: 'black', king: true }],
      [7, 6, { color: 'white', king: true }],
    ]);
    expect(
      getWinner(drawBoard, 'black', 'american', {
        noProgressPlies: DRAW_NO_PROGRESS_PLIES - 1,
      }),
    ).toBeNull();
    expect(
      getWinner(drawBoard, 'black', 'american', {
        noProgressPlies: DRAW_NO_PROGRESS_PLIES,
      }),
    ).toBe('draw');
    expect(
      getWinner(drawBoard, 'black', 'american', {
        positionCount: DRAW_REPETITION_COUNT,
      }),
    ).toBe('draw');

    const kingMove: Move = { captures: 0, from: [0, 1], path: [[0, 1], [1, 2]] };
    expect(isProgressMove(drawBoard, kingMove)).toBe(false);

    const manBoard = place(emptyBoard(), [[5, 2, { color: 'black', king: false }]]);
    const manMove: Move = { captures: 0, from: [5, 2], path: [[5, 2], [4, 3]] };
    expect(isProgressMove(manBoard, manMove)).toBe(true);

    // No legal moves still awards the win even if draw counters hit the threshold.
    const trapped = place(emptyBoard(), [
      [7, 0, { color: 'white', king: false }],
      [5, 2, { color: 'black', king: false }],
    ]);
    expect(
      getWinner(trapped, 'white', 'american', {
        noProgressPlies: DRAW_NO_PROGRESS_PLIES,
        positionCount: DRAW_REPETITION_COUNT,
      }),
    ).toBe('black');
  });
});

describe('difficulty tiers', () => {
  it('spreads depth and blunderRate across easy < normal < hard discipline', () => {
    const easy = getDifficultyConfig('easy');
    const normal = getDifficultyConfig('normal');
    const hard = getDifficultyConfig('hard');
    expect(easy.depth).toBeLessThan(normal.depth);
    expect(normal.depth).toBeLessThan(hard.depth);
    expect(easy.blunderRate).toBeGreaterThan(normal.blunderRate);
    expect(normal.blunderRate).toBeGreaterThan(hard.blunderRate);
    expect(hard.blunderRate).toBe(0);
    // Forced-capture draughts: easy must look at least two plies.
    expect(easy.depth).toBeGreaterThanOrEqual(2);
  });

  it('keeps three distinct blurbs', () => {
    const blurbs = (['easy', 'normal', 'hard'] as const).map((id) => DIFFICULTY_BLURBS[id]);
    expect(new Set(blurbs).size).toBe(3);
    for (const blurb of blurbs) expect(blurb.trim().length).toBeGreaterThan(0);
  });

  it('easy can blunder on a quiet position; hard stays on the searched move', () => {
    // Opening-like quiet side: black has two forward steps from the start array.
    const board = createInitialBoard();
    const legal = getLegalMoves(board, 'black');
    expect(legal.length).toBeGreaterThan(1);

    vi.spyOn(Math, 'random').mockReturnValue(0);
    const easyMove = pickBotMove(board, 'black', null, 'easy');
    expect(easyMove).not.toBeNull();
    // Forced blunder picks legal[0] via Math.floor(0 * n).
    expect(moveKey(easyMove!)).toBe(moveKey(legal[0]));

    vi.spyOn(Math, 'random').mockReturnValue(0);
    const hardMove = pickBotMove(board, 'black', null, 'hard');
    expect(hardMove).not.toBeNull();
    // Hard never takes the blunder path; it may still pick legal[0] by search,
    // but the tiers stay policy-apart via blunderRate (pinned above). What we
    // require here is that hard returns a legal quiet move.
    expect(legal.some((m) => moveKey(m) === moveKey(hardMove!))).toBe(true);
  });
});

describe('analyzeCheckersTactics', () => {
  it('computes balanced evaluation on initial board', () => {
    const board = createInitialBoard();
    const analysis = analyzeCheckersTactics(board, 'black', 'american');
    expect(analysis.blackMen).toBe(12);
    expect(analysis.whiteMen).toBe(12);
    expect(analysis.blackKings).toBe(0);
    expect(analysis.whiteKings).toBe(0);
    expect(analysis.blackBackRankGuard).toBe(4);
    expect(analysis.whiteBackRankGuard).toBe(4);
    expect(analysis.blackAdvantagePct).toBe(50);
    expect(analysis.evaluationText).toBe('勢均力敵');
    expect(analysis.isCaptureMandatory).toBe(false);
    expect(analysis.canMultiJump).toBe(false);
  });

  it('detects mandatory capture and double jump opportunities', () => {
    // Setup a double jump scenario for black:
    // Black man at (5, 2) jumps white at (4, 3) to (3, 4), then jumps white at (2, 5) to (1, 6)
    let board = emptyBoard();
    board = place(board, [
      [5, 2, { color: 'black', king: false }],
      [4, 3, { color: 'white', king: false }],
      [2, 5, { color: 'white', king: false }],
    ]);

    const analysis = analyzeCheckersTactics(board, 'black', 'american');
    expect(analysis.isCaptureMandatory).toBe(true);
    expect(analysis.maxJumpHops).toBe(2);
    expect(analysis.canMultiJump).toBe(true);
    expect(analysis.threatAlert).toContain('⚡ 絕殺連跳');
  });

  it('detects opponent counter threats', () => {
    // White at (3, 4) threatens to jump black at (4, 5) landing on (5, 6).
    // Black at (4, 5) cannot jump backward or into blocked (2, 3) where another piece sits.
    let board = emptyBoard();
    board = place(board, [
      [3, 4, { color: 'white', king: false }],
      [4, 5, { color: 'black', king: false }],
      [2, 3, { color: 'black', king: false }], // blocks black from jumping white
    ]);

    const analysis = analyzeCheckersTactics(board, 'black', 'american');
    expect(analysis.isCaptureMandatory).toBe(false);
    expect(analysis.oppCanCapture).toBe(true);
    expect(analysis.threatAlert).toContain('防守警戒');
    expect(analysis.threatenedPieces).toEqual([[4, 5]]);
    expect(analysis.oppLandingThreats).toEqual([[5, 6]]);
  });

  it('tracks keystone baseline defenders', () => {
    const board = createInitialBoard();
    const analysis = analyzeCheckersTactics(board, 'black', 'american');
    expect(analysis.keystoneGuards).toHaveLength(4);
    for (const [r, c] of analysis.keystoneGuards) {
      expect(r).toBe(7);
      expect(isDarkSquare(r, c)).toBe(true);
    }
  });
});

describe('getHopSteps and getCapturedSquaresForMove', () => {
  it('extracts multi-hop segments and jumped coordinates', () => {
    let board = emptyBoard();
    board = place(board, [
      [5, 2, { color: 'black', king: false }],
      [4, 3, { color: 'white', king: false }],
      [2, 5, { color: 'white', king: false }],
    ]);

    const move: Move = {
      captures: 2,
      from: [5, 2],
      path: [
        [5, 2],
        [3, 4],
        [1, 6],
      ],
    };

    const steps = getHopSteps(board, move);
    expect(steps).toHaveLength(2);
    expect(steps[0]).toEqual({
      from: [5, 2],
      to: [3, 4],
      captured: [4, 3],
    });
    expect(steps[1]).toEqual({
      from: [3, 4],
      to: [1, 6],
      captured: [2, 5],
    });

    const captured = getCapturedSquaresForMove(board, move);
    expect(captured).toEqual([
      [4, 3],
      [2, 5],
    ]);
  });
});


describe('complete capture paths', () => {
  it('counts long international slides as quiet moves for draws and hints', () => {
    const board = place(createEmptyBoard(10), [
      [7, 2, {color:'black', king:true}],
      [0, 1, {color:'white', king:true}],
    ]);
    const moves = getLegalMoves(board, 'black', 'international');
    expect(moves.some(m => m.path[1][0] === 0)).toBe(true);
    for (const move of moves) {
      expect(isCaptureMove(move)).toBe(false);
      expect(captureHopCount(move)).toBe(0);
      expect(isProgressMove(board, move)).toBe(false);
    }
  });

  it('ends an American turn on promotion even if a new king could jump back', () => {
    const board = place(emptyBoard(), [
      [2, 1, {color:'black', king:false}],
      [1, 2, {color:'white', king:false}],
      [1, 4, {color:'white', king:false}],
    ]);
    const [move] = getLegalMoves(board,'black');
    expect(move.path).toEqual([[2,1],[0,3]]);
    expect(applyMove(board,move)[0][3]?.king).toBe(true);
  });

  it('keeps jumped pieces in the way until an international flying capture ends', () => {
    const board = place(createEmptyBoard(10), [
      [5, 4, {color:'black', king:true}],
      [4, 5, {color:'white', king:false}],
      [6, 3, {color:'white', king:false}],
    ]);
    const moves = getLegalMoves(board,'black','international');
    expect(moves.length).toBeGreaterThan(1);
    for (const move of moves) {
      expect(move.captures).toBe(1);
      expect(countPieces(applyMove(board,move,'international')).white).toBe(1);
    }
  });
});
