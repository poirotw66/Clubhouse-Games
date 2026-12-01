import { TEMPLATE_BY_ID } from './branches';
import { createRun, placeBranch } from './engine';
import type { PlacedBranch, RunState } from './types';

const FIXED_JUNCTION = {
  seed: 'PURSUIT-MINE', distance: 0, left: 'gravel-run', right: 'short-spur',
};

const TRIALS = {
  comfortable: { junction: FIXED_JUNCTION, name: '礦區岔口', label: '寬裕車距', gap: 360 },
  tight: { junction: FIXED_JUNCTION, name: '礦區岔口', label: '緊迫車距', gap: 110 },
  transfer: {
    junction: { seed: 'PURSUIT-DEPOT', distance: 1400, left: 'sprint-track', right: 'brakeline' },
    name: '貨場岔口', label: '新岔口實測', gap: 160,
  },
};

export type PursuitTrialId = keyof typeof TRIALS;
export type PursuitRoute = 'left' | 'right';

export const PURSUIT_TRIAL_IDS: PursuitTrialId[] = ['comfortable', 'tight', 'transfer'];
export const PURSUIT_ROUTES: PursuitRoute[] = ['left', 'right'];
export const PURSUIT_ROUTE_LABEL = { left: '左線', right: '右線' };

export function pursuitTrial(id: PursuitTrialId) {
  const { junction, name, label, gap } = TRIALS[id];
  const lockDistance = junction.distance + 60;
  const routes: Record<PursuitRoute, PlacedBranch> = {
    left: placeBranch(TEMPLATE_BY_ID[junction.left], 0, lockDistance),
    right: placeBranch(TEMPLATE_BY_ID[junction.right], 2, lockDistance),
  };
  return { name, label, gap, lockDistance, routes };
}

export function createPursuitRun(id: PursuitTrialId, route: PursuitRoute): RunState {
  const { junction } = TRIALS[id];
  const { routes, gap, lockDistance } = pursuitTrial(id);
  const state = createRun(junction.seed, junction.distance);
  const branches = [routes.left, routes.right];
  return {
    ...state,
    buffer: gap,
    lane: routes[route].lane,
    pendingJunction: { id: 1, lockDistance, branches },
    offeredTemplateIds: branches.map((branch) => branch.templateId),
  };
}

export function predictClosingRoute(routes: Record<PursuitRoute, PlacedBranch>): PursuitRoute {
  return routes.left.speedMult < routes.right.speedMult ? 'left' : 'right';
}

export interface PursuitResult {
  caught: boolean;
  startGap: number;
  endGap: number;
  delta: number;
  hits: number;
}

export function pursuitResult(state: RunState, startGap: number): PursuitResult | null {
  const caught = state.phase === 'caught';
  if (!caught && state.branchesCleared === 0) return null;
  return {
    caught,
    startGap,
    endGap: state.buffer,
    delta: state.buffer - startGap,
    hits: state.hitsTotal,
  };
}
