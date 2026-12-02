#!/usr/bin/env node
/**
 * Syntax validation for Games/Cinder-Keep:
 * - Parses build.mjs and scripts/*.mjs via Node's --check flag.
 * - Compiles the assembled src/*.js IIFE bundle via vm.Script to catch syntax errors early.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { assembleGameSource, GAME_ROOT } from '../build.mjs';

const scriptsDir = path.join(GAME_ROOT, 'scripts');
const mjsTargets = [
  path.join(GAME_ROOT, 'build.mjs'),
  ...fs
    .readdirSync(scriptsDir)
    .filter((name) => name.endsWith('.mjs'))
    .sort()
    .map((name) => path.join(scriptsDir, name)),
];

for (const file of mjsTargets) {
  const result = spawnSync(process.execPath, ['--check', file], {
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    console.error(`Syntax check failed for ${path.relative(GAME_ROOT, file)}:`);
    console.error(result.stderr || result.stdout);
    process.exit(1);
  }
}

const { code, files } = assembleGameSource(GAME_ROOT);
try {
  new vm.Script(code, { filename: 'cinder-keep-bundle.js' });
} catch (error) {
  console.error('Syntax check failed for assembled src/*.js bundle:');
  console.error(error);
  process.exit(1);
}

console.log(
  `lint: ok (${mjsTargets.length} ESM scripts + ${files.length} modular src/*.js files)`,
);
