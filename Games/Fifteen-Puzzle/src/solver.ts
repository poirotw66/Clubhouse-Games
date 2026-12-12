/**
 * IDA* sliding-puzzle solver with Manhattan + linear-conflict heuristic.
 * Exact on small / shallow boards; returns a bounded near-optimal length when
 * the node budget is exhausted (using scramble upper bound when available).
 */

import {
  emptyIndex,
  goalIndex,
  OBSTACLE_TILE,
  isSolved,
  manhattanSum,
  neighborsOfEmpty,
  slide,
  type Board,
  type BoardSize,
} from './fifteenLogic.ts';

export type SolveResult = {
  /** Best solution length found (optimal when `exact`). */
  moves: number;
  /** True when IDA* proved optimality (or board already solved). */
  exact: boolean;
  /** Optional tile indices of one optimal/near-optimal path (tap order). */
  path: number[] | null;
};

export type SolveOptions = {
  /** Hard ceiling — never search beyond this depth (e.g. known scramble length). */
  upperBound?: number | null;
  /** Stop after this many node expansions. */
  maxNodes?: number;
  /** Wall-clock budget in ms (best-effort). */
  timeMs?: number;
};

const DEFAULT_MAX_NODES = 250_000;
const DEFAULT_TIME_MS = 80;

// A tile that leaves its goal line can resolve several inversions at once.
// Count the minimum number that must leave, using the longest increasing subsequence.
export function linearConflict(board: Board, size: BoardSize): number {
  const obstacle = board.indexOf(OBSTACLE_TILE);
  const tails: number[] = [];
  let extra = 0;
  for (let axis = 0; axis < 2; axis++) {
    for (let line = 0; line < size; line++) {
      tails.length = 0;
      for (let pos = 0; pos < size; pos++) {
        const tile = board[axis ? pos * size + line : line * size + pos];
        if (tile === null || tile === OBSTACLE_TILE) continue;
        const goal = goalIndex(tile, obstacle);
        if ((axis ? goal % size : Math.floor(goal / size)) !== line) continue;
        let i = 0;
        while (i < tails.length && tails[i] < goal) i++;
        if (i < tails.length) extra += 2;
        tails[i] = goal;
      }
    }
  }
  return extra;
}

export function heuristic(board: Board, size: BoardSize): number {
  return manhattanSum(board, size, board.indexOf(OBSTACLE_TILE)) + linearConflict(board, size);
}

function encode(board: Board): string {
  return board.map((v) => (v === null ? '0' : String(v))).join(',');
}

/**
 * Find an optimal (or near-optimal) solution length.
 * When `upperBound` is known from a scramble walk, a failed/truncated search
 * still returns that bound as a conservative par.
 */
export function solvePuzzle(
  board: Board,
  size: BoardSize,
  options: SolveOptions = {},
): SolveResult {
  const obstacle = board.indexOf(OBSTACLE_TILE);
  if (isSolved(board, size, obstacle)) {
    return { moves: 0, exact: true, path: [] };
  }

  const maxNodes = options.maxNodes ?? DEFAULT_MAX_NODES;
  const timeMs = options.timeMs ?? DEFAULT_TIME_MS;
  const ceiling =
    options.upperBound != null && options.upperBound > 0
      ? options.upperBound
      : size <= 3
        ? 31
        : size === 4
          ? 80
          : size === 5
            ? 120
            : 160;

  const start = Date.now();
  let nodes = 0;
  let truncated = false;
  let bestPath: number[] | null = null;
  let bestLen = ceiling;

  const h0 = heuristic(board, size);
  let bound = h0;

  const path: number[] = [];

  const search = (state: Board, g: number, boundNow: number, prevEmpty: number): number => {
    if (nodes >= maxNodes || Date.now() - start > timeMs) {
      truncated = true;
      return Number.POSITIVE_INFINITY;
    }
    nodes++;
    const f = g + heuristic(state, size);
    if (f > boundNow) return f;
    if (isSolved(state, size, obstacle)) {
      bestPath = path.slice();
      bestLen = g;
      return -1;
    }

    let min = Number.POSITIVE_INFINITY;
    const opts = neighborsOfEmpty(state, size);
    // Order by ascending heuristic of the child (cheap tie-break).
    opts.sort((a, b) => {
      const na = slide(state, a, size)!;
      const nb = slide(state, b, size)!;
      return heuristic(na, size) - heuristic(nb, size);
    });

    for (const tileIdx of opts) {
      if (tileIdx === prevEmpty) continue; // don't undo
      const next = slide(state, tileIdx, size);
      if (!next) continue;
      path.push(tileIdx);
      const t = search(next, g + 1, boundNow, emptyIndex(state));
      path.pop();
      if (t === -1) return -1;
      if (t < min) min = t;
      if (truncated) return Number.POSITIVE_INFINITY;
    }
    return min;
  };

  while (bound <= ceiling) {
    const t = search(board, 0, bound, -1);
    if (t === -1) {
      return { moves: bestLen, exact: !truncated, path: bestPath };
    }
    if (truncated || !Number.isFinite(t)) break;
    bound = t;
  }

  // Truncated / unsolved within budget: use upper bound as near-optimal par.
  const fallback = options.upperBound != null && options.upperBound > 0 ? options.upperBound : bestLen;
  return {
    moves: fallback,
    exact: false,
    path: bestPath,
  };
}

/** Convenience: optimal moves only (for checks / UI). */
export function optimalMoves(
  board: Board,
  size: BoardSize,
  upperBound: number | null = null,
): SolveResult {
  // Scramble-bounded boards (easy/normal) get a larger budget so the result
  // screen can show a true optimal more often than "≤ scramble length".
  const bounded = upperBound != null && upperBound > 0;
  const maxNodes =
    size <= 3 ? 500_000 : size === 4 ? (bounded ? 600_000 : 250_000) : bounded ? 120_000 : 60_000;
  const timeMs = size <= 3 ? 250 : size === 4 ? (bounded ? 280 : 100) : bounded ? 90 : 50;
  return solvePuzzle(board, size, { upperBound, maxNodes, timeMs });
}

/** Verify a tap-path restores the board (used by checks). */
export function applyPath(board: Board, size: BoardSize, path: number[]): Board {
  let cur = board;
  for (const idx of path) {
    const next = slide(cur, idx, size);
    if (!next) throw new Error(`illegal slide at ${idx} from ${encode(cur)}`);
    cur = next;
  }
  return cur;
}
