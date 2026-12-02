import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { discoverAstraChecks, parseArgs, selectAstraChecks } from './run-astra-checks.mjs';

const runnerPath = fileURLToPath(new URL('./run-astra-checks.mjs', import.meta.url));
const repoRoot = path.resolve(path.dirname(runnerPath), '..');

const EXPECTED_REPO_CHECKS = [
  { id: '3d-fill-the-void', relativePath: 'gpt6-astra/3d-fill-the-void/check-fill-void.mjs' },
  { id: '3d-sailing', relativePath: 'gpt6-astra/3d-sailing/check-sailing.mjs' },
  { id: 'archer', relativePath: 'gpt6-astra/archer/check-archer.mjs' },
  { id: 'borderland', relativePath: 'gpt6-astra/borderland/check-borderland.mjs' },
  { id: 'loop-hero', relativePath: 'gpt6-astra/loop-hero/self-check.mjs' },
  { id: 'train', relativePath: 'gpt6-astra/train/check-train.mjs' },
  { id: 'webmcp-escape-room', relativePath: 'gpt6-astra/webmcp-escape-room/check-escape-room.mjs' },
  { id: 'webmcp-mini-factory', relativePath: 'gpt6-astra/webmcp-mini-factory/check-mini-factory.mjs' },
  { id: 'webmcp-mini-tactical-dungeon', relativePath: 'gpt6-astra/webmcp-mini-tactical-dungeon/check-tactical.mjs' },
  { id: 'webmcp-rubiks-cube', relativePath: 'gpt6-astra/webmcp-rubiks-cube/check-academy.mjs' },
];

function createFixture(demos) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'clubhouse-astra-runner-'));
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'tests/browser'), { recursive: true });
  fs.mkdirSync(path.join(root, 'data'), { recursive: true });
  fs.copyFileSync(runnerPath, path.join(root, 'scripts/run-astra-checks.mjs'));
  fs.copyFileSync(
    path.join(repoRoot, 'tests/browser/astra-filter.mjs'),
    path.join(root, 'tests/browser/astra-filter.mjs'),
  );

  const games = Object.keys(demos).map((id) => ({
    playPath: `gpt6-astra/${id}/`,
  }));
  fs.writeFileSync(path.join(root, 'data/games.json'), JSON.stringify({ categories: [{ games }] }));

  for (const [id, files] of Object.entries(demos)) {
    const dir = path.join(root, 'gpt6-astra', id);
    fs.mkdirSync(dir, { recursive: true });
    for (const [fileName, content] of Object.entries(files)) {
      fs.writeFileSync(path.join(dir, fileName), content);
    }
  }
  return root;
}

function runFixture(root, args = [], envOverrides = {}) {
  const env = { ...process.env, ...envOverrides };
  if (!Object.hasOwn(envOverrides, 'CI_ASTRA_FILTER')) {
    delete env.CI_ASTRA_FILTER;
  }
  const result = spawnSync(process.execPath, [path.join(root, 'scripts/run-astra-checks.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
    env,
  });
  assert.ifError(result.error);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test('discovers all 10 registered Astra check scripts in the repository', () => {
  const discovered = discoverAstraChecks(repoRoot);
  assert.deepEqual(
    discovered.map(({ id, relativePath }) => ({ id, relativePath })),
    EXPECTED_REPO_CHECKS,
  );
});

test('selective filtering handles empty arrays, named demos, CLI filters, and rejects invalid JSON', () => {
  const discovered = discoverAstraChecks(repoRoot);

  assert.equal(selectAstraChecks(discovered, { astraFilter: '' }).length, 10);
  assert.equal(selectAstraChecks(discovered, { astraFilter: undefined }).length, 10);
  assert.deepEqual(selectAstraChecks(discovered, { astraFilter: '[]' }), []);
  assert.deepEqual(
    selectAstraChecks(discovered, { astraFilter: '["train"]' }).map((check) => check.id),
    ['train'],
  );
  assert.deepEqual(
    selectAstraChecks(discovered, { filters: ['loop-hero', 'archer'] }).map((check) => check.id),
    ['archer', 'loop-hero'],
  );

  assert.throws(() => selectAstraChecks(discovered, { astraFilter: 'not-json' }));
  assert.throws(() => selectAstraChecks(discovered, { astraFilter: '{}' }));
  assert.throws(() => selectAstraChecks(discovered, { astraFilter: '[123]' }));
  assert.throws(
    () => selectAstraChecks(discovered, { filters: ['does-not-exist'] }),
    /No Astra check matched filter/,
  );
});

test('parseArgs defaults to 2 jobs, reads CHECK_JOBS, and rejects invalid options', () => {
  assert.deepEqual(parseArgs([], {}), { filters: [], jobs: 2, failFast: false });
  assert.deepEqual(parseArgs([], { CHECK_JOBS: '4' }), { filters: [], jobs: 4, failFast: false });
  assert.deepEqual(parseArgs(['--jobs', '3', '--fail-fast', 'train'], { CHECK_JOBS: '1' }), {
    filters: ['train'],
    jobs: 3,
    failFast: true,
  });
  assert.throws(() => parseArgs([], { CHECK_JOBS: '0' }), /Invalid CHECK_JOBS/);
  assert.throws(() => parseArgs(['--jobs', 'abc'], {}), /Invalid --jobs/);
  assert.throws(() => parseArgs(['--unknown'], {}), /Unknown option/);
});

test('temp fixture runs passing checks, handles empty filter, and propagates failures', () => {
  const root = createFixture({
    alpha: { 'check-alpha.mjs': 'console.log("alpha ok");\n' },
    beta: { 'self-check.mjs': 'console.error("beta exploded"); process.exit(1);\n' },
    gamma: { 'index.html': '<!doctype html>\n' },
  });
  try {
    const empty = runFixture(root, [], { CI_ASTRA_FILTER: '[]' });
    assert.equal(empty.status, 0, empty.stderr);
    assert.match(empty.stdout, /No Astra logic checks selected/);

    const passOnly = runFixture(root, [], { CI_ASTRA_FILTER: '["alpha"]' });
    assert.equal(passOnly.status, 0, passOnly.stderr);
    assert.match(passOnly.stdout, /alpha ok/);
    assert.match(passOnly.stdout, /passed in 1 demo/);

    const withFailure = runFixture(root, [], { CHECK_JOBS: '2' });
    assert.equal(withFailure.status, 1);
    assert.match(withFailure.stdout, /alpha ok/);
    assert.match(withFailure.stderr, /beta exploded/);
    assert.match(withFailure.stdout, /astra\/beta: FAILED \(exit 1\)/);
    assert.match(withFailure.stderr, /Astra logic checks failed in: beta/);

    const invalidFilter = runFixture(root, [], { CI_ASTRA_FILTER: '{bad' });
    assert.equal(invalidFilter.status, 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('fails loudly when a registered Astra demo has multiple ambiguous check entrypoints', () => {
  const root = createFixture({
    ambiguous: {
      'check-first.mjs': 'process.exit(0);\n',
      'self-check.mjs': 'process.exit(0);\n',
    },
  });
  try {
    assert.throws(
      () => discoverAstraChecks(root),
      /Ambiguous Astra check entrypoints in gpt6-astra\/ambiguous/,
    );
    const result = runFixture(root);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Ambiguous Astra check entrypoints in gpt6-astra\/ambiguous/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
