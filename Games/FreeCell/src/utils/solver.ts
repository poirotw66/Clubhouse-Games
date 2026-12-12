import type { Card, GameState, Position } from '../types.ts';
import {
  canMove,
  checkWin,
  executeMove,
  getSafeFoundationMoves,
  isValidSequence,
} from './gameLogic.ts';
import type { Difficulty } from './storage.ts';

export type SolveOptions = {
  maxNodes?: number;
};

export type SolveResult = {
  path: { source: Position; dest: Position }[];
  nodes: number;
};

function emptyState(tableaus: Card[][]): GameState {
  return {
    freeCells: [null, null, null, null],
    foundations: { spades: 0, hearts: 0, diamonds: 0, clubs: 0 },
    tableaus: tableaus.map((col) => col.map((c) => ({ ...c }))),
    history: [],
  };
}

function hashState(state: GameState, symmetric: boolean): string {
  const fc = state.freeCells.map((c) => c?.id ?? '');
  const tab = state.tableaus.map((col) => col.map((c) => c.id).join(','));
  // Slot and column permutations have identical continuations. Only sort the
  // search key so returned moves still refer to the player's actual columns.
  if (symmetric) {
    fc.sort();
    tab.sort();
  }
  const fd = `${state.foundations.spades},${state.foundations.hearts},${state.foundations.diamonds},${state.foundations.clubs}`;
  return `${fc.join(',')}#${fd}#${tab.join('|')}`;
}

function getAllValidMoves(state: GameState): { source: Position; dest: Position }[] {
  const sources: Position[] = [];
  for (let i = 0; i < 4; i++) {
    if (state.freeCells[i] !== null) sources.push({ zone: 'freeCell', index: i });
  }
  for (let i = 0; i < 8; i++) {
    const col = state.tableaus[i]!;
    if (col.length > 0) {
      for (let j = col.length - 1; j >= 0; j--) {
        if (isValidSequence(col.slice(j))) {
          sources.push({ zone: 'tableau', index: i, cardIndex: j });
        } else {
          break;
        }
      }
    }
  }

  const destinations: Position[] = [
    ...[0, 1, 2, 3].map((i) => ({ zone: 'foundation' as const, index: i })),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ zone: 'tableau' as const, index: i })),
    ...[0, 1, 2, 3].map((i) => ({ zone: 'freeCell' as const, index: i })),
  ];

  const validMoves: { source: Position; dest: Position }[] = [];
  for (const source of sources) {
    for (const dest of destinations) {
      if (source.zone === dest.zone && source.index === dest.index) continue;
      if (canMove(state, source, dest)) {
        if (source.zone === 'freeCell' && dest.zone === 'freeCell') continue;
        if (
          source.zone === 'tableau' &&
          dest.zone === 'tableau' &&
          source.cardIndex === 0 &&
          state.tableaus[dest.index]!.length === 0
        ) {
          continue;
        }
        validMoves.push({ source, dest });
      }
    }
  }
  return validMoves;
}

function getHeuristic(state: GameState): number {
  let score = 0;
  score += Object.values(state.foundations).reduce((a, b) => a + b, 0) * 100;
  score += state.freeCells.filter((c) => c === null).length * 20;
  score += state.tableaus.filter((t) => t.length === 0).length * 50;
  return score;
}

// Prefer uncovering cards that can go home next.
function buriedCost(state: GameState): number {
  let cost = 0;
  for (const column of state.tableaus) {
    for (let i = 0; i < column.length; i++) {
      const card = column[i]!;
      if (card.rank === state.foundations[card.suit] + 1) cost += column.length - 1 - i;
    }
  }
  return cost;
}

// Bucket equal heuristic scores in insertion order. The rating search keeps
// its original tie order and node budget, even on deals with a wide frontier.
function* search(initialState: GameState, maxNodes: number, symmetric: boolean): Generator<number, SolveResult | null> {
  type Node = { state: GameState; path: SolveResult['path'] };
  const buckets = new Map<number, Node[]>();
  const seen = new Set<string>();
  const enqueue = (node: Node) => {
    const score = getHeuristic(node.state) - (symmetric ? 12 * buriedCost(node.state) : 0);
    const bucket = buckets.get(score);
    if (bucket) bucket.push(node);
    else buckets.set(score, [node]);
  };
  enqueue({ state: initialState, path: [] });
  if (symmetric) seen.add(hashState(initialState, true));

  for (let nodes = 1; nodes <= maxNodes && buckets.size; nodes++) {
    if (nodes % 100 === 0) yield nodes;
    const score = Math.max(...buckets.keys());
    const bucket = buckets.get(score)!;
    const { state, path } = bucket.shift()!;
    if (!bucket.length) buckets.delete(score);
    if (checkWin(state)) return { path, nodes };

    if (!symmetric) {
      const key = hashState(state, false);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    const safe = getSafeFoundationMoves(state);
    for (const move of safe ? [safe] : getAllValidMoves(state)) {
      const next = executeMove(state, move.source, move.dest);
      const key = hashState(next, symmetric);
      if ((symmetric || !safe) && seen.has(key)) continue;
      if (symmetric) seen.add(key);
      enqueue({ state: next, path: [...path, move] });
    }
  }
  return null;
}

export function solveSync(initialState: GameState, options: SolveOptions = {}): SolveResult | null {
  const steps = search(initialState, options.maxNodes ?? 8_000, false);
  let step = steps.next();
  while (step.done !== true) step = steps.next();
  return step.value;
}

export async function solveGame(
  initialState: GameState,
  onProgress: (nodes: number) => void,
): Promise<SolveResult['path'] | null> {
  const steps = search(initialState, 15_000, true);
  let step = steps.next();
  while (step.done !== true) {
    onProgress(step.value);
    await new Promise((resolve) => setTimeout(resolve, 0));
    step = steps.next();
  }
  return step.value?.path ?? null;
}

/**
 * Estimate solver "par" (path length). Null when unsolved within the node budget.
 */
export function estimateParMoves(
  tableaus: Card[][],
  options: SolveOptions = {},
): number | null {
  const result = solveSync(emptyState(tableaus), options);
  return result ? result.path.length : null;
}

/**
 * Banding by solver path length. Unsolved → hard (treat as deep).
 * Typical FreeCell solutions cluster ~40–100 moves for this heuristic search.
 */
export function classifyDifficulty(parMoves: number | null): Difficulty {
  if (parMoves == null) return 'hard';
  if (parMoves <= 52) return 'easy';
  if (parMoves <= 78) return 'medium';
  return 'hard';
}

export function difficultyLabel(d: Difficulty): string {
  switch (d) {
    case 'easy':
      return '簡單';
    case 'medium':
      return '中等';
    case 'hard':
      return '困難';
    default:
      return '任意';
  }
}
