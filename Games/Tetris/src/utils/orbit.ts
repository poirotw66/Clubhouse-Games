import { clearLines, findFullRows, getTrimmedShape, isBoardEmpty } from './tetrisLogic.ts';
import type { Cell, Position, Rotation, TetrominoType } from './tetrisLogic.ts';

export const EDGE = 6;
export const ORBIT_KEY = 'clubhouse:tetris-orbit-v1';

export interface Sector {
  id: string;
  title: string;
  rows: string[];
  queue: TetrominoType[];
}

export const SECTORS: Sector[] = [
  { id: 'horizon', title: '地平線', rows: ['##....'], queue: ['I'] },
  { id: 'beam', title: '光柱', rows: ['####.#', '####.#', '####.#', '####.#'], queue: ['I'] },
  { id: 'twins', title: '雙子環', rows: ['##....', '###...', '####.#'], queue: ['L', 'J'] },
  { id: 'arc', title: '彎月灣', rows: ['...#..', '.###.#', '####.#'], queue: ['L', 'J'] },
  { id: 'comet', title: '彗星尾', rows: ['.##..#', '.##.##', '###.##'], queue: ['J', 'S', 'L'] },
  { id: 'pillar', title: '天頂塔', rows: ['#.#...', '#.#...', '#.#..#', '#.####'], queue: ['L', 'O', 'I'] },
  { id: 'eclipse', title: '日蝕帶', rows: ['.....#', '.....#', '##...#', '###..#', '###.##'], queue: ['O', 'Z', 'S', 'L'] },
  { id: 'galaxy', title: '銀河心', rows: ['#.....', '#.....', '#..#.#', '#..###', '#.####'], queue: ['J', 'I', 'Z', 'T'] },
];

export function sectorBoard(rows: string[]): Cell[][] {
  const empty = Array<string>(EDGE - rows.length).fill('.'.repeat(EDGE));
  return [...empty, ...rows].map(row => [...row].map(cell => cell === '#' ? 'G' : null));
}

export interface Aim {
  col: number;
  rotation: Rotation;
}

export function centerAim(type: TetrominoType): Aim {
  return { col: Math.floor((EDGE - getTrimmedShape(type)[0].length) / 2), rotation: 0 };
}

export function aimPiece(type: TetrominoType, col: number, rotation: Rotation): Aim {
  const width = getTrimmedShape(type, rotation)[0].length;
  return { col: Math.max(0, Math.min(EDGE - width, col)), rotation };
}

/** No timer or side-sliding in this mode. A move is a straight drop into one of six columns. */
export function project(board: Cell[][], type: TetrominoType, aim: Aim): Position[] | null {
  const shape = getTrimmedShape(type, aim.rotation);
  if (aim.col < 0 || aim.col + shape[0].length > EDGE) return null;
  const slots: Position[] = [];
  shape.forEach((line, row) => line.forEach((filled, col) => {
    if (filled) slots.push({ row, col: aim.col + col });
  }));
  let offset = -shape.length;
  while (slots.every(({row, col}) => {
    const below = row + offset + 1;
    return below < 0 || (below < EDGE && !board[below][col]);
  })) offset++;
  if (offset < 0) return null;
  return slots.map(({ row, col }) => ({ row: row + offset, col }));
}

export function land(board: Cell[][], type: TetrominoType, slots: Position[]) {
  const next = board.map(row => row.slice());
  for (const { row, col } of slots) next[row][col] = type;
  return { ...clearLines(next), swept: findFullRows(next) };
}

/** Search from the actual board, allowing alternate solutions after an unexpected first move. */
export function findRoute(board: Cell[][], queue: TetrominoType[]): Aim[] | null {
  const dead = new Set<string>();
  function search(current: Cell[][], step: number): Aim[] | null {
    if (step === queue.length) return isBoardEmpty(current) ? [] : null;
    // Each occupied row needs a full line of material before it can disappear.
    const occupied = current.filter(row => row.some(Boolean));
    const blocks = occupied.reduce((n, row) => n + row.filter(Boolean).length, 0);
    if (occupied.length * EDGE > blocks + 4 * (queue.length - step)) return null;
    const key = step + ':' + current.map(row => row.map(c => c ? '1' : '0').join('')).join('');
    if (dead.has(key)) return null;
    const type = queue[step];
    const rotations = type === 'O' ? 1 : 'ISZ'.includes(type) ? 2 : 4;
    for (let r = 0; r < rotations; r++) {
      const rotation = r as Rotation;
      const width = getTrimmedShape(type, rotation)[0].length;
      for (let col = 0; col + width <= EDGE; col++) {
        const aim = { col, rotation };
        const slots = project(current, type, aim);
        if (!slots) continue;
        const route = search(land(current, type, slots).board, step + 1);
        if (route) return [aim, ...route];
      }
    }
    dead.add(key);
    return null;
  }
  return search(board, 0);
}

export type OrbitRecord = Record<string, number>;

export function loadOrbitRecord(): OrbitRecord {
  const record: OrbitRecord = {};
  try {
    const saved = JSON.parse(localStorage.getItem(ORBIT_KEY) || '{}');
    for (const { id } of SECTORS) {
      if ([1, 2, 3].includes(saved?.[id])) record[id] = saved[id];
    }
  } catch { /* Invalid or unavailable storage. */ }
  return record;
}

export function awardStars(record: OrbitRecord, id: string, stars: number): OrbitRecord {
  return { ...record, [id]: Math.max(record[id] ?? 0, stars) };
}
