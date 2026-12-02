#!/usr/bin/env node
/**
 * Discover and run Node logic check scripts for registered gpt6-astra demos in parallel.
 *
 * Discovery reads registered Astra playPaths from data/games.json and looks for a single
 * `check-*.mjs` or `self-check.mjs` file inside each `gpt6-astra/<demo>/` directory.
 * Output is buffered per demo so parallel runs stay readable.
 *
 * Usage:
 *   node scripts/run-astra-checks.mjs [options] [demo-filter...]
 *
 * Options:
 *   --jobs N, -j N   Max concurrent checks (default: env CHECK_JOBS or 2)
 *   --fail-fast      Stop scheduling new checks after the first failure
 *
 * Environment:
 *   CI_ASTRA_FILTER  Optional JSON array of Astra demo directory names (same contract as
 *                    tests/browser/astra-filter.mjs). Unset or empty runs all checks;
 *                    `[]` runs none cleanly; invalid JSON throws.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { includesAstra } from '../tests/browser/astra-filter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const DEFAULT_JOBS = 2;

function isCheckEntrypoint(fileName) {
  return /^check-.*\.mjs$/.test(fileName) || fileName === 'self-check.mjs';
}

function parsePositiveInt(raw, label) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) {
    throw new Error(`Invalid ${label} value (need a positive integer): ${raw}`);
  }
  const value = Number.parseInt(raw.trim(), 10);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Invalid ${label} value (need a positive integer): ${raw}`);
  }
  return value;
}

export function listRegisteredAstraDemos(repoRoot = root) {
  const gamesJsonPath = path.join(repoRoot, 'data', 'games.json');
  const { categories } = JSON.parse(fs.readFileSync(gamesJsonPath, 'utf8'));
  const demos = new Set();
  for (const category of categories) {
    for (const game of category.games) {
      const demo = /^gpt6-astra\/([^/]+)\/$/.exec(game.playPath || '')?.[1];
      if (demo) demos.add(demo);
    }
  }
  return [...demos].sort((a, b) => a.localeCompare(b));
}

export function discoverAstraChecks(repoRoot = root) {
  const demos = listRegisteredAstraDemos(repoRoot);
  const discovered = [];

  for (const id of demos) {
    const demoDir = path.join(repoRoot, 'gpt6-astra', id);
    if (!fs.existsSync(demoDir)) {
      throw new Error(`Registered Astra demo directory not found: gpt6-astra/${id}`);
    }
    const matches = fs
      .readdirSync(demoDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && isCheckEntrypoint(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    if (matches.length > 1) {
      throw new Error(
        `Ambiguous Astra check entrypoints in gpt6-astra/${id}: ${matches.join(', ')}`,
      );
    }
    if (matches.length === 1) {
      discovered.push({
        id,
        scriptPath: path.join(demoDir, matches[0]),
        relativePath: path.posix.join('gpt6-astra', id, matches[0]),
      });
    }
  }

  return discovered;
}

export function selectAstraChecks(checks, { filters = [], astraFilter } = {}) {
  const hasEnvFilter = astraFilter !== undefined && astraFilter !== '';
  if (hasEnvFilter) {
    // Validate CI_ASTRA_FILTER up front so malformed JSON fails even when checks is empty.
    includesAstra('', astraFilter);
  }

  let selected = checks;
  if (hasEnvFilter) {
    selected = selected.filter((check) => includesAstra(check.id, astraFilter));
  }

  if (filters.length > 0) {
    for (const filter of filters) {
      const lower = filter.toLowerCase();
      if (!checks.some((check) => check.id.toLowerCase().includes(lower))) {
        throw new Error(`No Astra check matched filter: ${filter}`);
      }
    }
    selected = selected.filter((check) => {
      const lowerId = check.id.toLowerCase();
      return filters.some((filter) => lowerId.includes(filter.toLowerCase()));
    });
  }

  return selected;
}

export function parseArgs(argv, env = process.env) {
  const filters = [];
  let jobs = null;
  let failFast = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--fail-fast') {
      failFast = true;
      continue;
    }
    if (arg === '--jobs' || arg === '-j') {
      const raw = argv[i + 1];
      if (raw === undefined || raw.startsWith('-')) {
        throw new Error(`Missing value for ${arg}`);
      }
      jobs = parsePositiveInt(raw, '--jobs');
      i += 1;
      continue;
    }
    if (arg.startsWith('--jobs=')) {
      jobs = parsePositiveInt(arg.slice('--jobs='.length), '--jobs');
      continue;
    }
    if (arg.startsWith('-j') && arg.length > 2) {
      jobs = parsePositiveInt(arg.slice(2), '--jobs');
      continue;
    }
    if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    }
    filters.push(arg);
  }

  if (jobs === null) {
    const fromEnv = env.CHECK_JOBS;
    jobs = fromEnv !== undefined && fromEnv !== ''
      ? parsePositiveInt(fromEnv, 'CHECK_JOBS')
      : DEFAULT_JOBS;
  }

  return { filters, jobs, failFast };
}

function runCheckScript(scriptPath, cwd, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd,
      shell: false,
      env,
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      resolve({
        status: 1,
        stdout,
        stderr: `${stderr}${error.message}\n`,
      });
    });
    child.on('close', (code, signal) => {
      resolve({
        status: signal ? 1 : code ?? 1,
        stdout,
        stderr,
      });
    });
  });
}

function printCheckResult(check, result, durationSec) {
  console.log(`=== astra/${check.id}: node ${check.relativePath} (${durationSec.toFixed(2)}s) ===`);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) {
    console.log(`=== astra/${check.id}: FAILED (exit ${result.status}) ===`);
  }
}

export async function runAstraChecks({
  repoRoot = root,
  filters = [],
  astraFilter = process.env.CI_ASTRA_FILTER,
  jobs = DEFAULT_JOBS,
  failFast = false,
  env = process.env,
} = {}) {
  const discovered = discoverAstraChecks(repoRoot);
  const selected = selectAstraChecks(discovered, { filters, astraFilter });

  if (selected.length === 0) {
    console.log('No Astra logic checks selected.');
    return { ok: true, timings: [], failed: [] };
  }

  const concurrency = Math.min(jobs, selected.length);
  console.log(
    `Running Astra logic checks in ${selected.length} demo(s) with ${concurrency} job(s)` +
      `${failFast ? ' (fail-fast)' : ''}: ${selected.map((check) => check.id).join(', ')}\n`,
  );

  const failed = [];
  const timings = [];
  let nextIndex = 0;
  let stopScheduling = false;
  const wallStart = performance.now();

  async function worker() {
    while (true) {
      if (stopScheduling) return;
      const index = nextIndex;
      nextIndex += 1;
      if (index >= selected.length) return;

      const check = selected[index];
      const start = performance.now();
      const result = await runCheckScript(check.scriptPath, repoRoot, env);
      const durationSec = (performance.now() - start) / 1000;
      timings.push({ id: check.id, durationSec, ok: result.status === 0 });
      printCheckResult(check, result, durationSec);

      if (result.status !== 0) {
        failed.push(check.id);
        if (failFast) stopScheduling = true;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const wallSec = (performance.now() - wallStart) / 1000;
  timings.sort((a, b) => b.durationSec - a.durationSec);

  console.log('\n--- per-demo wall time (slowest first) ---');
  for (const row of timings) {
    const mark = row.ok ? 'ok' : 'FAIL';
    console.log(`${row.durationSec.toFixed(2).padStart(7)}s  ${mark.padEnd(4)}  ${row.id}`);
  }
  console.log(`wall ${wallSec.toFixed(2)}s across ${timings.length} demo(s), ${concurrency} job(s)`);

  if (failed.length > 0) {
    const skipped = stopScheduling
      ? selected
          .map((check) => check.id)
          .filter((id) => !timings.some((row) => row.id === id))
      : [];
    console.error(`\nAstra logic checks failed in: ${failed.join(', ')}`);
    if (skipped.length > 0) {
      console.error(`Not started (fail-fast): ${skipped.join(', ')}`);
    }
    return { ok: false, timings, failed };
  }

  console.log(`\nDone. Astra logic checks passed in ${timings.length} demo(s).`);
  return { ok: true, timings, failed: [] };
}

async function main() {
  try {
    const { filters, jobs, failFast } = parseArgs(process.argv.slice(2), process.env);
    const { ok } = await runAstraChecks({
      repoRoot: root,
      filters,
      astraFilter: process.env.CI_ASTRA_FILTER,
      jobs,
      failFast,
      env: process.env,
    });
    if (!ok) process.exit(1);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  await main();
}
