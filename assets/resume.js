// Inspect only the selected game's save. Full replay and restoration belong to each game.
const seeded = save => typeof save?.seedCode === 'string' && save.seedCode.length > 0;
const populated = list => Array.isArray(list) && list.length > 0;
const taipeiDay = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

function activeMatch({ config, balances, history, handIndex, phase }, players) {
  return seeded(config) && config.rules && [2, 3, 4].includes(players) &&
    ['single', 'hands', 'target', 'daily'].includes(config.mode) &&
    ['easy', 'normal', 'hard'].includes(config.difficulty) &&
    Array.isArray(balances) && balances.length === players && balances.every(Number.isFinite) &&
    Array.isArray(history) && history.length === handIndex &&
    (phase === 'playing' || (phase === 'handOver' && handIndex > 0));
}

function activePuzzle({ mode, size, tier, style, seed, hasObstacle, stageIndex, dailyDate, path, ms }) {
  if (mode === 'daily' && dailyDate !== taipeiDay()) return false;
  if (mode === 'sprint' && ms >= 90000) return false;
  if (mode === 'campaign' && !(Number.isInteger(stageIndex) && stageIndex >= 0)) return false;
  return ['classic', 'sprint', 'daily', 'campaign'].includes(mode) && [3, 4, 5, 6].includes(size) &&
    ['easy', 'normal', 'hard'].includes(tier) && ['number', 'picture'].includes(style) &&
    typeof hasObstacle === 'boolean' && (seed >>> 0) === seed && Number.isFinite(ms) && ms >= 0 &&
    populated(path) && path.length <= 100000 &&
    path.every(i => Number.isInteger(i) && i >= 0 && i < size * size);
}

function activeSeason({ version, phase, schedule, finals }) {
  if (version !== 1 || !populated(schedule)) return false;
  const teams = ['tigers', 'bears', 'lizards', 'hares'];
  const playable = game => game?.played === false && typeof game.id === 'string' &&
    teams.includes(game.awayId) && teams.includes(game.homeId) &&
    [game.homeId, game.awayId].includes('tigers');
  return phase === 'regular' ? schedule.some(playable) : phase === 'finals' && playable(finals);
}

function activeFactory({ version, mode, daily, currentLevelId: id, layouts, clears }) {
  if (version !== 2) return false;
  let layout;
  if (mode === 'daily') {
    const today = taipeiDay();
    if (daily?.layoutDate !== today || daily.lastClearedDate === today || daily.byDate?.[today]?.clears) return false;
    layout = daily.layout;
  } else {
    if (mode !== 'campaign' || !/^L(0[1-9]|10)$/.test(id) || clears?.[id]?.clears) return false;
    layout = layouts?.[id];
  }
  if (layout?.version !== 1 || !Number.isInteger(layout.credits) || layout.credits < 0 ||
      layout.credits > 100000 || !populated(layout.machines) || !Array.isArray(layout.conveyors)) return false;
  // The factory also writes the untouched starting floor on beforeunload.
  const starter = mode === 'campaign' && id === 'L01' && layout.credits === 1000 &&
    layout.machines.length === 4 && layout.conveyors.length === 3 &&
    layout.machines.every(m => m.level === 1 && m.online) &&
    layout.conveyors.every((belt, i) => belt.level === [3, 1, 2][i]);
  return !starter && layout.machines.every(m => typeof m?.id === 'string' && typeof m.type === 'string');
}

const saves = new Map([
  ['Pick-Red', ['pick-red:match:v1', s => activeMatch(s, s.config?.rules?.players)]],
  ['Big-Two', ['big-two:match:v1', s => activeMatch(s, 4)]],
  ['Baseball-Life', ['clubhouse:baseball-life:save', s => seeded(s) && !s.retired &&
    s.attrs && s.finance && Number.isFinite(s.proTurn) &&
    [s.handled, s.milestones, s.seenEvents].every(Array.isArray)]],
  ['Dynasty', ['clubhouse:dynasty:save', s => seeded(s) && !s.over && populated(s.teams) &&
    s.board && s.finance && Number.isFinite(s.deadlineShops) && [s.history, s.ledgers, s.seenEvents,
      s.seenSituations, s.seenTrainingScenarios, s.seenBudgetScenarios].every(Array.isArray)]],
  ['Fifteen-Puzzle', ['clubhouse:fifteen-puzzle:active-v1', activePuzzle]],
  ['Every-Corner', ['clubhouse:every-corner:save', s => seeded(s) &&
    ['easy', 'normal', 'hard', 'expert'].includes(s.difficulty) &&
    populated(s.progress?.path) && s.progress.path.every(Number.isInteger) && !s.progress.solved &&
    Number.isFinite(s.progress.elapsedMs) && Number.isFinite(s.progress.hintsUsed)]],
  ['Toy-Baseball', ['clubhouse-toy-baseball-season-v1', activeSeason]],
  ['Astra-webmcp-escape-room', ['webmcp-escape-room.v3', s => s.version === 3 &&
    s.escaped === false && Number.isFinite(s.startedAt) && !s.finishedAt && s.objects && s.items &&
    s.puzzle && typeof s.currentRoom === 'string' && populated(s.roomsVisited) && Array.isArray(s.inventory)]],
  ['Astra-webmcp-mini-factory', ['astra-webmcp-mini-factory:v1', activeFactory]],
]);

const saveKeys = new Set([...saves.values()].map(([key]) => key));

export function isGameSaveKey(key) {
  return saveKeys.has(key);
}

export function hasSavedGame(folder) {
  const entry = saves.get(folder);
  if (!entry) return false;
  const [key, active] = entry;
  try {
    const save = JSON.parse(globalThis.localStorage.getItem(key));
    return Boolean(save && active(save));
  } catch {
    return false;
  }
}
