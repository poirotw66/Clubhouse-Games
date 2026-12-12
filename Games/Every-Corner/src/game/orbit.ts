import { generate } from './generate';
import { buildNeighbours } from './grid';
import { motionAtCell } from './hamiltonian';
import { checkRoute } from './route';
import { solve } from './solve';
import type { Puzzle } from './types';

export const realms = [
  {
    name: '逆風群島',
    tag: 'WIND',
    hint: '離開箭頭格時，必須順著箭頭走。',
    stages: ['啟航', '迴風', '高塔', '穿雲'],
  },
  {
    name: '晨曦沙海',
    tag: 'DAWN',
    hint: '先收集金鑰，再穿過金色鎖門。倒退會放回鑰匙。',
    stages: ['綠洲', '金鑰', '落日', '遺跡'],
  },
  {
    name: '極光冰原',
    tag: 'POLAR',
    hint: '順箭頭、先取鑰匙再開鎖。菱形格須轉彎，雙線格須直走。',
    stages: ['薄冰', '霜橋', '長夜', '北極光'],
  },
];
export interface Orbit {
  world: number;
  puzzle: Puzzle;
  wind: Record<number, number>;
  key: number;
  lock: number;
}
export function departure(o: Orbit, path: readonly number[], next: number) {
  if (next === o.lock && !path.includes(o.key)) return '先取得金鑰，才能通過鎖門。';
  const arrow = o.wind[path[path.length - 1]];
  if (arrow !== undefined && next !== arrow) return '順著箭頭離開這一格。';
  return null;
}
export function validate(o: Orbit, path: number[]) {
  const check = checkRoute(o.puzzle, path);
  for (let i = 1; i < check.keep; i++) {
    const message = departure(o, path.slice(0, i), path[i]);
    if (message) return { keep: i, message };
  }
  return check;
}

export function solutions(o: Orbit) {
  const p = o.puzzle;
  return solve({
    ...p,
    neighbours: buildNeighbours(p.size, p.walls, p.blocked),
    nodeLimit: 15000,
    allows: (path, next) => departure(o, path, next) === null,
  });
}

export function buildOrbit(world: number, index: number, date = ''): Orbit {
  const n = date ? (world === 2 ? 6 : 5) : [4, 5, 5, 6][index] + Number(world === 2 && index === 3);
  const seedCode = 'orbit-' + (date || 'story') + '-' + world + '-' + index;
  const config = {
    difficulty: n <= 5 ? ('easy' as const) : n === 6 ? ('normal' as const) : ('hard' as const),
    size: { rows: n, cols: n },
    seedCode,
    wallTarget: Math.round(n * n * 0.29),
    checkpointTarget: n + 1,
  };
  const p = generate(config);
  const path = p.solution;
  const free = path.filter((cell) => !p.checkpoints[cell]);
  const take = (fraction: number) => free.splice(Math.floor(free.length * fraction), 1)[0];
  const o: Orbit = { puzzle: p, world, key: -1, lock: -1, wind: {} };
  if (world !== 0) {
    o.key = take(0.2);
    o.lock = take(0.73);
  }
  if (world !== 1) {
    for (const phase of [0.1, 0.52, 0.85]) {
      const cell = take(phase);
      o.wind[cell] = path[path.indexOf(cell) + 1];
    }
  }
  if (world === 2) {
    p.waypoints = {};
    for (const phase of [0.27, 0.65, 0.91]) {
      const cell = take(phase);
      const i = path.indexOf(cell);
      p.waypoints[cell] = motionAtCell(p.size, path[i - 1], cell, path[i + 1]);
    }
  }
  // Keep fewer walls once the new rules can supply equivalent information.
  // Discard any trial that cannot prove uniqueness within a bounded search.
  for (const wall of [...p.walls]) {
    if (p.walls.length <= n - 2) break;
    const before = p.walls;
    p.walls = before.filter((w) => w !== wall);
    const test = solutions(o);
    if (!test.exhausted || test.solutions.length !== 1) p.walls = before;
  }
  return o;
}

export const orbitKey = 'every-corner:orbit:v1';
export type Chart = Record<string, number>;
export const mark = (index: number, day: string) => (day ? day + '/' + index : 'map/' + index);
export function readChart(raw: string | null): Chart {
  let value: unknown;
  try {
    value = JSON.parse(raw || '{}');
  } catch {
    return {};
  }
  if (typeof value !== 'object' || !value) return {};
  const chart: Chart = {};
  for (const [id, stars] of Object.entries(value)) {
    if (
      /^(map\/(?:[0-9]|1[01])|\d{4}-\d\d-\d\d\/[012])$/.test(id) &&
      Number.isInteger(stars) &&
      stars >= 1 &&
      stars <= 3
    )
      chart[id] = stars;
  }
  return chart;
}
export const starsFor = (hints: number, rewinds: number) =>
  1 + Number(!hints) + Number(!hints && !rewinds);
export const canVisit = (chart: Chart, i: number, day: string) =>
  i % (day ? 3 : 4) === 0 || !!chart[mark(i - 1, day)];
export function ledger(chart: Chart, index: number, day: string, stars: number): Chart {
  const id = mark(index, day);
  return { ...chart, [id]: Math.max(chart[id] || 0, stars) };
}
