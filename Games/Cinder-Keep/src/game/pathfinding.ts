import { DIRECTIONS, ENTRANCES, EXIT, GRID_H, GRID_W, PRIMARY_ENTRANCE } from './constants.ts';
import type { Cell, FlowField } from './types.ts';

export function makeEmptyOccupancy(gridW: number = GRID_W, gridH: number = GRID_H): boolean[][] {
  return Array.from({ length: gridH }, () => Array(gridW).fill(false));
}

export function cloneOccupancy(grid: boolean[][]): boolean[][] {
  return grid.map((row) => row.slice());
}

export function inBounds(x: number, y: number, gridW: number = GRID_W, gridH: number = GRID_H): boolean {
  return x >= 0 && x < gridW && y >= 0 && y < gridH;
}

/**
 * BFS outward from exit to calculate distance & step direction for each walkable cell.
 */
export function computeFlowField(
  occupancy: boolean[][],
  gridW: number = GRID_W,
  gridH: number = GRID_H,
  exit: Cell = EXIT,
): FlowField {
  const distance: number[][] = Array.from({ length: gridH }, () => Array(gridW).fill(Infinity));
  const step: (({ dx: number; dy: number }) | null)[][] = Array.from({ length: gridH }, () =>
    Array(gridW).fill(null),
  );

  if (inBounds(exit.x, exit.y, gridW, gridH) && !occupancy[exit.y][exit.x]) {
    distance[exit.y][exit.x] = 0;
    const queue: Cell[] = [{ x: exit.x, y: exit.y }];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      const curDist = distance[cur.y][cur.x];

      for (const dir of DIRECTIONS) {
        const nx = cur.x + dir.dx;
        const ny = cur.y + dir.dy;

        if (inBounds(nx, ny, gridW, gridH) && !occupancy[ny][nx]) {
          if (distance[ny][nx] === Infinity) {
            distance[ny][nx] = curDist + 1;
            // From neighbor (nx, ny) stepping back to cur is (-dir.dx, -dir.dy)
            step[ny][nx] = { dx: -dir.dx, dy: -dir.dy };
            queue.push({ x: nx, y: ny });
          }
        }
      }
    }
  }

  return { distance, step };
}

export function distanceToExit(field: FlowField, x: number, y: number): number {
  if (y < 0 || y >= field.distance.length || x < 0 || x >= field.distance[0].length) {
    return Infinity;
  }
  return field.distance[y][x];
}

/**
 * Checks whether placing a blocker at (x, y) would cut off any entrance from reaching the exit.
 */
export function wouldSealExit(
  occupancy: boolean[][],
  x: number,
  y: number,
  gridW: number = GRID_W,
  gridH: number = GRID_H,
  entrances: readonly Cell[] = ENTRANCES,
  exit: Cell = EXIT,
): boolean {
  if (x === exit.x && y === exit.y) return true;
  for (const ent of entrances) {
    if (x === ent.x && y === ent.y) return true;
  }

  const trial = cloneOccupancy(occupancy);
  trial[y][x] = true;
  const field = computeFlowField(trial, gridW, gridH, exit);

  for (const ent of entrances) {
    if (distanceToExit(field, ent.x, ent.y) === Infinity) {
      return true;
    }
  }
  return false;
}

export function allEntrancesReachExit(
  occupancy: boolean[][],
  entrances: readonly Cell[] = ENTRANCES,
  gridW: number = GRID_W,
  gridH: number = GRID_H,
  exit: Cell = EXIT,
): boolean {
  const field = computeFlowField(occupancy, gridW, gridH, exit);
  return entrances.every((ent) => distanceToExit(field, ent.x, ent.y) !== Infinity);
}

/**
 * Reconstructs the shortest path from an entrance to exit following the flow field.
 */
export function reconstructPath(
  occupancy: boolean[][],
  gridW: number = GRID_W,
  gridH: number = GRID_H,
  entrance: Cell = PRIMARY_ENTRANCE,
  exit: Cell = EXIT,
): Cell[] | null {
  return reconstructFlowPath(computeFlowField(occupancy, gridW, gridH, exit), entrance, exit);
}

export function reconstructFlowPath(field: FlowField, entrance: Cell, exit: Cell = EXIT): Cell[] | null {
  if (distanceToExit(field, entrance.x, entrance.y) === Infinity) {
    return null;
  }

  const path: Cell[] = [{ x: entrance.x, y: entrance.y }];
  let cur = { x: entrance.x, y: entrance.y };
  let guard = field.distance.length * field.distance[0].length;

  while (!(cur.x === exit.x && cur.y === exit.y) && guard-- > 0) {
    const dir = field.step[cur.y][cur.x];
    if (!dir) return null;
    cur = { x: cur.x + dir.dx, y: cur.y + dir.dy };
    path.push({ x: cur.x, y: cur.y });
  }

  return cur.x === exit.x && cur.y === exit.y ? path : null;
}
