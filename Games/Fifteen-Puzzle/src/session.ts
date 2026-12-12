import { BOARD_SIZES, SPRINT_LIMIT_SEC, defaultObstacleIndex, isSolved, multiSlide, scrambleFromSeed,
  type Board, type BoardSize, type PlayMode, type ScrambleTier, type VisualStyle } from './fifteenLogic.ts';
import { CAMPAIGN_STAGES, isStageUnlocked, moveLimitFor, stageSeed, type CampaignStage } from './campaign.ts';
import { dailyConfig, dailySeedNumber, dateKey } from './daily.ts';
import { optimalMoves } from './solver.ts';

export type Session = {
  dailyDate?: string;
  mode: PlayMode;
  size: BoardSize;
  tier: ScrambleTier;
  style: VisualStyle;
  board: Board;
  scrambleMoves: number | null;
  optimal: number;
  optimalExact: boolean;
  stageIndex: number | null;
  moveLimit: number | null;
  timeLimitSec: number | null;
  seed: number;
  hasObstacle?: boolean;
  obstacleIndex?: number | null;
};

export function buildSession(opts: {
  mode: PlayMode;
  size: BoardSize;
  tier: ScrambleTier;
  style: VisualStyle;
  seed: number;
  stageIndex?: number | null;
  stage?: CampaignStage | null;
  hasObstacle?: boolean;
}): Session {
  const hasObstacle = Boolean(opts.stage?.hasObstacle || opts.hasObstacle);
  const obstacleIndex = hasObstacle ? defaultObstacleIndex(opts.size) : null;
  const { board, scrambleMoves } = scrambleFromSeed(opts.size, opts.tier, opts.seed, obstacleIndex);
  // A fixed stage must have the same budget even on devices that time out during search.
  const solved = opts.stage?.limit.kind === 'moves'
    ? {moves: opts.stage.limit.par, exact: true}
    : optimalMoves(board, opts.size, scrambleMoves);
  let moveLimit: number | null = null;
  let timeLimitSec: number | null = null;
  if (opts.mode === 'sprint') timeLimitSec = SPRINT_LIMIT_SEC;
  if (opts.stage) {
    if (opts.stage.limit.kind === 'moves') {
      moveLimit = moveLimitFor(solved.moves, opts.stage.limit.slack);
    } else {
      timeLimitSec = opts.stage.limit.seconds;
    }
  }
  return {
    dailyDate: opts.mode === 'daily' ? dateKey() : undefined,
    mode: opts.mode,
    size: opts.size,
    tier: opts.tier,
    style: opts.style,
    board,
    scrambleMoves,
    optimal: solved.moves,
    optimalExact: solved.exact,
    stageIndex: opts.stageIndex ?? null,
    moveLimit,
    timeLimitSec,
    seed: opts.seed,
    hasObstacle,
    obstacleIndex,
  };
}

export type Progress = {
  session: Session;
  history: { board: Board; moves: number }[];
  board: Board;
  moves: number;
  ms: number;
};

const key = 'clubhouse:fifteen-puzzle:active-v1';

// Store only the seed and the empty cell after each push. Rebuild all scores and limits on load.
export function saveProgress(progress: Progress | null): boolean {
  try {
    if (!progress) localStorage.removeItem(key);
    else {
      const { session, history, board, ms } = progress;
      const { mode, size, tier, style, seed, hasObstacle, stageIndex, dailyDate } = session;
      const path = history.map((_, i) => (history[i + 1]?.board ?? board).indexOf(null));
      localStorage.setItem(key, JSON.stringify({mode, size, tier, style, seed, hasObstacle, stageIndex, dailyDate, path, ms}));
    }
    return true;
  } catch {
    return false;
  }
}

export function loadProgress(cleared: number): Progress | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const { mode, size, tier, style, seed, hasObstacle, stageIndex, path, ms, dailyDate } = JSON.parse(raw);
    if (!BOARD_SIZES.includes(size) || !['easy','normal','hard'].includes(tier) ||
        !['number','picture'].includes(style) || typeof hasObstacle !== 'boolean' ||
        !Number.isInteger(seed) || (seed >>> 0) !== seed || !Number.isFinite(ms) || ms < 0 ||
        !Array.isArray(path) || path.length > 100000) return null;
    let session: Session;
    if (mode === 'campaign') {
      const stage = CAMPAIGN_STAGES[stageIndex];
      if (!Number.isInteger(stageIndex) || !stage || !isStageUnlocked(stageIndex, cleared) || seed !== stageSeed(stage)) return null;
      session = buildSession({mode, ...stage, stage, stageIndex, seed});
    } else if (mode === 'daily') {
      if (dailyDate !== dateKey() || seed !== dailySeedNumber(dailyDate)) return null;
      session = buildSession({mode, ...dailyConfig(dailyDate), seed});
    } else if (mode === 'classic' || mode === 'sprint') {
      session = buildSession({mode, size, tier, style, seed, hasObstacle});
    } else return null;
    if (session.timeLimitSec != null && ms >= session.timeLimitSec * 1000) return null;
    const history: Progress['history'] = [];
    let board = session.board;
    let moves = 0;
    for (const cell of path) {
      if (!Number.isInteger(cell)) return null;
      const push = multiSlide(board, cell, session.size);
      if (!push || isSolved(push.nextBoard, session.size, session.obstacleIndex)) return null;
      history.push({board, moves});
      moves += push.movedCount;
      if (session.moveLimit != null && moves >= session.moveLimit) return null;
      board = push.nextBoard;
    }
    return {session, board, moves, history, ms};
  } catch {
    return null;
  }
}
