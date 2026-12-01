import { FIXED_DT } from './constants.ts';
import { resolveTowerStats } from './economy.ts';
import { buildOccupancy, createInitialState, placeTower, startNextWave, step, type CombatEvent } from './engine.ts';
import { reconstructPath } from './pathfinding.ts';
import type { Cell, GameState, Tower } from './types.ts';

export type SiteId = 'A' | 'B';
export type SegmentId = 'entry' | 'bottom';

export const SITE_LABELS: Record<SiteId, string> = { A: '中央閘口', B: '內側轉角' };
export const SEGMENTS = [
  { id: 'entry', label: '甲・入場彎', start: 0, end: 4 },
  { id: 'bottom', label: '乙・下緣走廊', start: 4, end: 8 },
] satisfies { id: SegmentId; label: string; start: number; end: number }[];

export const PRACTICE_SITES: Record<SiteId, Cell> = { A: { x: 4, y: 2 }, B: { x: 6, y: 2 } };
const TOWER_TYPE = 'crossbow';

const COMPARISON_MAP = {
  gridW: 10,
  gridH: 6,
  entrances: [{ x: 0, y: 2 }],
  exit: { x: 9, y: 2 },
  rocks: [
    { x: 4, y: 0 }, { x: 4, y: 1 },
    { x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }, { x: 6, y: 3 },
    { x: 3, y: 4 }, { x: 4, y: 4 }, { x: 5, y: 4 }, { x: 6, y: 4 },
  ],
};

const PREDICTION_MAP = {
  gridW: 8,
  gridH: 5,
  entrances: [{ x: 0, y: 1 }],
  exit: { x: 7, y: 3 },
  rocks: [
    { x: 3, y: 1 }, { x: 3, y: 2 }, { x: 3, y: 3 },
    { x: 5, y: 0 }, { x: 5, y: 1 }, { x: 5, y: 2 },
    { x: 6, y: 4 },
  ],
};

export type PracticeStage = { kind: 'comparison'; site: SiteId } | { kind: 'prediction'; choice: SegmentId | null };
type PathSection = { from: Cell; to: Cell };

export interface PracticeScenario {
  site: SiteId | null;
  state: GameState;
  tower: Tower;
  route: Cell[];
  range: number;
  covered: PathSection[];
  coveredLength: number;
  originalSteps: number;
}

type TimedEvent = CombatEvent & { time: number };
export interface PracticeRun {
  scenario: PracticeScenario;
  state: GameState;
  events: TimedEvent[];
}

export function cellCenter({ x, y }: Cell): Cell {
  return { x: x + 0.5, y: y + 0.5 };
}

function coverage(route: Cell[], tower: Tower, range: number): PathSection[] {
  const center = cellCenter(tower);
  return route.slice(1).flatMap((cell, index) => {
    const from = cellCenter(route[index]);
    const to = cellCenter(cell);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const projected = (center.x - from.x) * dx + (center.y - from.y) * dy;
    const perpendicular = (center.x - from.x) * dy - (center.y - from.y) * dx;
    if (Math.abs(perpendicular) >= range) return [];
    const halfChord = Math.sqrt(range ** 2 - perpendicular ** 2);
    const start = Math.max(0, projected - halfChord);
    const end = Math.min(1, projected + halfChord);
    if (start >= end) return [];
    return [{
      from: { x: from.x + dx * start, y: from.y + dy * start },
      to: { x: from.x + dx * end, y: from.y + dy * end },
    }];
  });
}

function getRoute(state: GameState): Cell[] {
  const result = reconstructPath(buildOccupancy(state), state.gridW, state.gridH, state.entrances[0], state.exit);
  if (!result) throw new Error('Practice map has no legal route');
  return result;
}

export function practiceScenario(stage: PracticeStage): PracticeScenario {
  const map = stage.kind === 'comparison' ? COMPARISON_MAP : PREDICTION_MAP;
  const state = { ...createInitialState('standard', 'open', false), ...map, winAtWave: 1 };
  const site = stage.kind === 'comparison' ? stage.site : null;
  const position = site ? PRACTICE_SITES[site] : { x: 4, y: 3 };
  const placement = placeTower(state, position.x, position.y, TOWER_TYPE);
  if (!placement.ok) throw new Error(`Invalid practice tower: ${placement.reason}`);
  const tower = placement.state.towers[0];
  const range = resolveTowerStats(tower).range;
  const route = getRoute(placement.state);
  const covered = coverage(route, tower, range);

  return {
    site,
    state: placement.state,
    tower,
    route,
    range,
    covered,
    coveredLength: covered.reduce((length, { from, to }) => length + Math.hypot(to.x - from.x, to.y - from.y), 0),
    originalSteps: getRoute(state).length - 1,
  };
}

export function startPractice(scenario: PracticeScenario): PracticeRun {
  return { scenario, state: startNextWave(scenario.state).state, events: [] };
}

export function advancePractice(run: PracticeRun, ticks: number): PracticeRun {
  let state = run.state;
  const events = [...run.events];
  for (let tick = 0; tick < ticks && state.phase === 'wave'; tick++) {
    const time = state.waveElapsed + FIXED_DT;
    state = step(state, FIXED_DT, (event) => events.push({ ...event, time }));
  }
  return { ...run, state, events };
}

export function practiceTotals(run: PracticeRun) {
  return {
    steps: run.scenario.route.length - 1,
    covered: run.scenario.coveredLength,
    shots: run.events.filter((event) => event.kind === 'shot').length,
    kills: run.state.kills,
    leaks: run.events.filter((event) => event.kind === 'leak').length,
  };
}

export function predictionTotals(run: PracticeRun): Record<SegmentId, number> {
  const counts = { entry: 0, bottom: 0 };
  // The engine fires at continuous positions, so compare to the same drawn path edges.
  for (const event of run.events) {
    if (event.kind !== 'shot') continue;
    const edge = run.scenario.route.findIndex((cell, index) => {
      if (index === run.scenario.route.length - 1) return false;
      const a = cellCenter(cell);
      const b = cellCenter(run.scenario.route[index + 1]);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const along = (event.x - a.x) * dx + (event.y - a.y) * dy;
      const cross = (event.x - a.x) * dy - (event.y - a.y) * dx;
      return Math.abs(cross) < 1e-6 && along >= 0 && along < 1;
    });
    const segment = SEGMENTS.find(({ start, end }) => edge >= start && edge < end);
    if (segment) counts[segment.id]++;
  }
  return counts;
}
