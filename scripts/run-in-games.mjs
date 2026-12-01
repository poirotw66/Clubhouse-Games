#!/usr/bin/env node
/**
 * Run an npm script in every game that defines it, and fail if any of them do.
 * lint/check are required for every selected game. Missing optional scripts
 * are reported as skips, so full and selective runs expose the same coverage.
 *
 * Runs with bounded concurrency (default: CPU count). Output is buffered per
 * game so parallel runs stay readable. By default every matching game runs and
 * failures are collected at the end (same quality bar as serial CI).
 *
 * Usage:
 *   node scripts/run-in-games.mjs <script-name> [options] [game-filter...]
 *
 * Options:
 *   --jobs N, -j N   Max concurrent games (default: CPU count; env CHECK_JOBS)
 *   --fail-fast      Stop scheduling new games after the first failure
 *   --shard K/N      Run only the K-th of N partitions (1-based; even split by name)
 *   --exclude NAME   Skip games whose folder matches NAME (substring, repeatable)
 *
 * Positional filters (after options) match game folder names case-insensitively
 * as substrings. Example: node scripts/run-in-games.mjs check Coin Big-Two
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnNpm } from './lib/spawn-npm.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const testProfile = process.env.CLUBHOUSE_TEST_PROFILE || 'full';
if (testProfile !== 'quick' && testProfile !== 'full') {
  console.error('CLUBHOUSE_TEST_PROFILE must be quick or full.');
  process.exit(1);
}

function cpuCount() {
  if (typeof os.availableParallelism === 'function') {
    return os.availableParallelism();
  }
  return Math.max(1, os.cpus()?.length || 1);
}

function parseShard(raw) {
  const match = /^(\d+)\/(\d+)$/.exec(raw);
  if (!match) return null;
  const index = Number.parseInt(match[1], 10);
  const total = Number.parseInt(match[2], 10);
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 1 || index > total) {
    return null;
  }
  return { index, total };
}

function parseArgs(argv) {
  const positional = [];
  let jobs = null;
  let failFast = false;
  let shard = null;
  const excludes = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--fail-fast') {
      failFast = true;
      continue;
    }
    if (arg === '--jobs' || arg === '-j') {
      const raw = argv[i + 1];
      if (raw === undefined || raw.startsWith('-')) {
        console.error(`Missing value for ${arg}`);
        process.exit(1);
      }
      jobs = Number.parseInt(raw, 10);
      i += 1;
      continue;
    }
    if (arg.startsWith('--jobs=')) {
      jobs = Number.parseInt(arg.slice('--jobs='.length), 10);
      continue;
    }
    if (arg.startsWith('-j') && arg.length > 2) {
      jobs = Number.parseInt(arg.slice(2), 10);
      continue;
    }
    if (arg === '--shard') {
      const raw = argv[i + 1];
      if (raw === undefined || raw.startsWith('-')) {
        console.error(`Missing value for ${arg}`);
        process.exit(1);
      }
      shard = parseShard(raw);
      if (!shard) {
        console.error(`Invalid --shard value (want K/N): ${raw}`);
        process.exit(1);
      }
      i += 1;
      continue;
    }
    if (arg.startsWith('--shard=')) {
      shard = parseShard(arg.slice('--shard='.length));
      if (!shard) {
        console.error(`Invalid --shard value (want K/N): ${arg}`);
        process.exit(1);
      }
      continue;
    }
    if (arg === '--exclude') {
      const raw = argv[i + 1];
      if (raw === undefined || raw.startsWith('-')) {
        console.error(`Missing value for ${arg}`);
        process.exit(1);
      }
      excludes.push(raw);
      i += 1;
      continue;
    }
    if (arg.startsWith('--exclude=')) {
      excludes.push(arg.slice('--exclude='.length));
      continue;
    }
    if (arg.startsWith('-')) {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    }
    positional.push(arg);
  }

  const scriptName = positional[0];
  const filters = positional.slice(1);

  if (jobs === null) {
    const fromEnv = process.env.CHECK_JOBS;
    if (fromEnv !== undefined && fromEnv !== '') {
      jobs = Number.parseInt(fromEnv, 10);
    } else {
      jobs = cpuCount();
    }
  }

  if (!Number.isInteger(jobs) || jobs < 1) {
    console.error(`Invalid --jobs value (need a positive integer): ${jobs}`);
    process.exit(1);
  }

  return { scriptName, filters, jobs, failFast, shard, excludes };
}

function runNpmScript(gameDir, scriptName) {
  return new Promise((resolve) => {
    const child = spawnNpm(['run', scriptName], {
      cwd: gameDir,
      shell: false,
      env: process.env,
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

function printGameResult(name, scriptName, result, durationSec) {
  console.log(`=== ${name}: npm run ${scriptName} (${durationSec.toFixed(2)}s) ===`);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) {
    console.log(`=== ${name}: FAILED (exit ${result.status}) ===`);
  }
}

const { scriptName, filters, jobs, failFast, shard, excludes } = parseArgs(process.argv.slice(2));
if (!scriptName) {
  console.error(
    'Usage: node scripts/run-in-games.mjs <script-name> [--jobs N] [--shard K/N] [--exclude NAME] [--fail-fast] [game-filter...]',
  );
  process.exit(1);
}

const gamesDir = path.join(root, 'Games');
if (!fs.existsSync(gamesDir)) {
  console.log('No Games/ directory.');
  process.exit(0);
}

const packages = new Map();
let games = fs.readdirSync(gamesDir).filter((name) => {
  const pkgPath = path.join(gamesDir, name, 'package.json');
  if (!fs.existsSync(pkgPath)) return false;
  try {
    packages.set(name, JSON.parse(fs.readFileSync(pkgPath, 'utf8')));
  } catch (error) {
    console.error(`Invalid package.json in ${name}: ${error.message}`);
    process.exit(1);
  }
  return true;
});

if (filters.length > 0) {
  games = games.filter((name) => {
    const lower = name.toLowerCase();
    return filters.some((filter) => lower.includes(filter.toLowerCase()));
  });
  if (games.length === 0) {
    console.error(
      `No game matched filter(s): ${filters.join(', ')}`,
    );
    process.exit(1);
  }
}

if (excludes.length > 0) {
  games = games.filter((name) => {
    const lower = name.toLowerCase();
    return !excludes.some((exclude) => lower.includes(exclude.toLowerCase()));
  });
}

games.sort((a, b) => a.localeCompare(b));

if (shard) {
  games = games.filter((_, index) => index % shard.total === shard.index - 1);
  if (games.length === 0) {
    console.log(
      `Shard ${shard.index}/${shard.total}: no games left after split for "${scriptName}".`,
    );
    process.exit(0);
  }
}

const missing = games.filter((name) => !packages.get(name).scripts?.[scriptName]);
if (missing.length > 0) {
  const required = scriptName === 'lint' || scriptName === 'check';
  const message = `Missing npm "${scriptName}" script in: ${missing.join(', ')}`;
  if (required) {
    console.error(message);
    process.exit(1);
  }
  console.log(`Skipped (optional script): ${missing.join(', ')}`);
  games = games.filter((name) => !missing.includes(name));
}

if (games.length === 0) {
  console.log(`No selected game defines an npm "${scriptName}" script.`);
  process.exit(0);
}

const concurrency = Math.min(jobs, games.length);
if (scriptName === 'check') console.log(`Game check profile: ${testProfile}`);
const shardLabel = shard ? `, shard ${shard.index}/${shard.total}` : '';
console.log(
  `Running "${scriptName}" in ${games.length} game(s) with ${concurrency} job(s)` +
    `${shardLabel}${failFast ? ' (fail-fast)' : ''}: ${games.join(', ')}\n`,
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
    if (index >= games.length) return;

    const name = games[index];
    const start = performance.now();
    const result = await runNpmScript(path.join(gamesDir, name), scriptName);
    const durationSec = (performance.now() - start) / 1000;
    timings.push({ name, durationSec, ok: result.status === 0 });
    printGameResult(name, scriptName, result, durationSec);

    if (result.status !== 0) {
      failed.push(name);
      if (failFast) stopScheduling = true;
    }
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));

const wallSec = (performance.now() - wallStart) / 1000;
timings.sort((a, b) => b.durationSec - a.durationSec);

console.log('\n--- per-game wall time (slowest first) ---');
for (const row of timings) {
  const mark = row.ok ? 'ok' : 'FAIL';
  console.log(`${row.durationSec.toFixed(2).padStart(7)}s  ${mark.padEnd(4)}  ${row.name}`);
}
console.log(`wall ${wallSec.toFixed(2)}s across ${timings.length} game(s), ${concurrency} job(s)`);

if (failed.length > 0) {
  const skipped = stopScheduling
    ? games.filter((name) => !timings.some((row) => row.name === name))
    : [];
  console.error(`\n"${scriptName}" failed in: ${failed.join(', ')}`);
  if (skipped.length > 0) {
    console.error(`Not started (fail-fast): ${skipped.join(', ')}`);
  }
  process.exit(1);
}

console.log(`\nDone. "${scriptName}" passed in ${timings.length} game(s).`);
