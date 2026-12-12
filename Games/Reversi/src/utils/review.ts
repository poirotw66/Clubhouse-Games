/** Analyze recorded turns without modifying the live game, its clock, or its score. */
import {
  CORNERS,
  applyMove,
  countEmpties,
  getDifficultyConfig,
  getFlips,
  getLegalMoves,
  opponent,
  scoreMoves,
  type Board,
  type Piece,
} from './reversiLogic';
import { toAlgebraic } from './tactics';

type Move = [number, number];

export interface PlacedMove {
  boardBefore: Board;
  side: Piece;
  move: Move;
  byPlayer: boolean;
}

export interface GameReview {
  mistakes: number[];
  summary: string;
}

export function sameMove(a: Move, b: Move): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

function isCorner(move: Move): boolean {
  return CORNERS.some((corner) => sameMove(move, corner));
}

/** Use the same bounded search for hints and grading. Only the final six empties are exact. */
export function inspectTurn(entry: PlacedMove) {
  const { boardBefore, side, move } = entry;
  const ranked = scoreMoves(boardBefore, side, 'normal').sort((a, b) => b.score - a.score);
  const played = ranked.find((candidate) => sameMove(candidate.move, move))!;
  const best = ranked[0];
  const exact = countEmpties(boardBefore) <= getDifficultyConfig('normal').exactEmpties;
  // Prefer a different equally rated move for exploration, but never mark ties as mistakes.
  const suggestion = ranked.find((candidate) => !sameMove(candidate.move, move) && candidate.score === best.score) ?? best;
  const gap = best.score - played.score;
  return { suggestion: suggestion.move, exact, gap, ranked };
}

export function previewMove(board: Board, side: Piece, move: Move) {
  const flips = getFlips(board, ...move, side);
  if (!flips.length) throw new Error('Illegal review move');
  const after = applyMove(board, ...move, side);
  const replies = getLegalMoves(after, opponent(side));
  const corners = replies.filter(isCorner).map((cell) => toAlgebraic(...cell));
  const terminal = replies.length === 0 && getLegalMoves(after, side).length === 0;
  return { after, flips, replies, corners, terminal };
}

/** Indices are relative to human turns, including both players in local matches. */
export function buildGameReview(history: PlacedMove[]): GameReview {
  const mistakes: number[] = [];
  history.filter((entry) => entry.byPlayer).forEach((entry, index) => {
    if (getLegalMoves(entry.boardBefore, entry.side).length < 2) return;
    const { exact, gap } = inspectTurn(entry);
    // A four-disc swing in an exact endgame, or a substantial heuristic gap.
    if (gap >= (exact ? 4000 : 30)) mistakes.push(index);
  });
  return {
    mistakes,
    summary: mistakes.length
      ? `有 ${mistakes.length} 手值得再想想。打開複盤，試試另一個落點。`
      : '沒有明顯失誤。打開複盤，看看其他走法。',
  };
}

/** Record a move onto a review log (copies the board). */
export function appendReviewMove(
  log: PlacedMove[],
  boardBefore: Board,
  side: Piece,
  move: Move,
  byPlayer: boolean,
): PlacedMove[] {
  return [...log, { boardBefore: boardBefore.map((row) => [...row]), side, move, byPlayer }];
}
