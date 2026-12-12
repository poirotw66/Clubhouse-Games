import { buildNeighbours } from './grid';
import { motionAtCell } from './hamiltonian';
import type { CellId, Puzzle } from './types';

// All input paths, including a fast drag crossing several cells, obey the solver's rules.
export function checkRoute(puzzle: Puzzle, path: CellId[]) {
  const neighbours = buildNeighbours(puzzle.size, puzzle.walls, puzzle.blocked);
  const seen = new Set<CellId>();
  let expected = 1;
  for (let i = 0; i < path.length; i++) {
    const cell = path[i];
    const last = path[i - 1];
    const number = puzzle.checkpoints[cell];
    if (i === 0 && number !== 1) return { keep: i, message: '從數字 1 開始。' };
    if (seen.has(cell) || (i > 0 && !neighbours[last]?.includes(cell))) {
      return { keep: i, message: '只能走到相鄰的空格，不能穿牆。' };
    }
    const rule = puzzle.waypoints?.[last];
    if (i >= 2 && rule && motionAtCell(puzzle.size, path[i - 2], last, cell) !== rule) {
      return { keep: i, message: rule === 'straight' ? '這格必須直走。' : '這格必須轉彎。' };
    }
    if (number !== undefined) {
      if (number !== expected) return { keep: i, message: '請先經過數字 ' + expected + '。' };
      if (number === puzzle.checkpointCount && i + 1 !== puzzle.solution.length) {
        return { keep: i, message: '先走完其他格子，再進入終點。' };
      }
      expected++;
    }
    seen.add(cell);
  }
  return { keep: path.length, message: null };
}
