import assert from 'node:assert/strict';
import test from 'node:test';
import { hasSavedGame } from '../assets/resume.js';
import { initialState } from '../gpt6-astra/webmcp-escape-room/rules.mjs';
import { emptyProgress } from '../gpt6-astra/webmcp-mini-factory/rules.mjs';

function storage(t, getItem) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
}

const match = {
  config: { seedCode: 'pw1', mode: 'hands', difficulty: 'normal', rules: { players: 4 } },
  phase: 'playing', balances: [0, 0, 0, 0], history: [], handIndex: 0,
};
const puzzle = {
  mode: 'classic', size: 4, tier: 'easy', style: 'picture', hasObstacle: false,
  seed: 19, path: [2], ms: 1520,
};
const progress = { path: [22], hintsUsed: 0, elapsedMs: 254, solved: false };
const game = { id: 'rr-0', homeId: 'bears', awayId: 'tigers', played: false };
const season = { version: 1, phase: 'regular', schedule: [game] };
const layout = {
  version: 1, credits: 400, conveyors: [],
  machines: [{ id: 'm1', type: 'miner', x: 1, y: 2, level: 1, online: true, recipe: null }],
};

const cases = [
  ['Pick-Red', 'pick-red:match:v1', match, { phase: 'matchOver' }, { balances: [] }],
  ['Big-Two', 'big-two:match:v1', { ...match, phase: 'handOver', handIndex: 1, history: [{}] },
    { phase: 'matchOver' }, { history: [] }],
  ['Baseball-Life', 'clubhouse:baseball-life:save', {
    seedCode: 'pw1', attrs: {}, finance: {}, proTurn: 0, handled: [], milestones: [], seenEvents: [],
  }, { retired: true }, { finance: null }],
  ['Dynasty', 'clubhouse:dynasty:save', {
    seedCode: 'pw1', teams: [{}], board: {}, finance: {}, deadlineShops: 0, history: [], ledgers: [],
    seenEvents: [], seenSituations: [], seenTrainingScenarios: [], seenBudgetScenarios: [],
  }, { over: true }, { teams: [] }],
  ['Fifteen-Puzzle', 'clubhouse:fifteen-puzzle:active-v1', puzzle, { mode: 'sprint', ms: 90000 },
    { path: [] }, { path: [16] }, { mode: 'daily', dailyDate: '2000-01-01' }],
  ['Every-Corner', 'clubhouse:every-corner:save', { seedCode: 'pw1', difficulty: 'easy', progress },
    { progress: { ...progress, solved: true } }, { progress: { ...progress, path: [] } }],
  ['Toy-Baseball', 'clubhouse-toy-baseball-season-v1', season, { phase: 'complete' }, { schedule: [] }],
  ['Toy-Baseball', 'clubhouse-toy-baseball-season-v1', { ...season, phase: 'finals', finals: game },
    { finals: { ...game, played: true } }],
  ['Astra-webmcp-escape-room', 'webmcp-escape-room.v3', { ...initialState(), startedAt: 123 },
    { escaped: true }, { startedAt: null }],
  ['Astra-webmcp-mini-factory', 'astra-webmcp-mini-factory:v1', {
    ...emptyProgress(), layouts: { L01: layout },
  }, { clears: { L01: { clears: 1 } } }, { layouts: {} }, { mode: 'daily' },
  { layouts: { L01: {
    ...layout, credits: 1000, machines: Array(4).fill(layout.machines[0]),
    conveyors: [3, 1, 2].map(level => ({ level })),
  } } }],
];

for (const [folder, key, active, ...invalid] of cases) {
  test(folder + ' supports only active saves ' + (active.phase ?? ''), t => {
    let raw = JSON.stringify(active);
    storage(t, requested => requested === key ? raw : null);
    assert.equal(hasSavedGame(folder), true);
    for (raw of [null, 'null', '{}', '{', ...invalid.map(fields => JSON.stringify({ ...active, ...fields }))]) {
      assert.equal(hasSavedGame(folder), false);
    }
  });
}

test('unknown games skip storage and blocked reads are safe', t => {
  let calls = 0;
  storage(t, () => { calls++; throw new Error('Storage denied'); });
  assert.equal(hasSavedGame('Tetris'), false);
  assert.equal(calls, 0);
  assert.equal(hasSavedGame('Pick-Red'), false);
  assert.equal(calls, 1);
});
