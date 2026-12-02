#!/usr/bin/env node
/**
 * Static integrity checks for Games/Cinder-Keep.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { build, GAME_ROOT } from '../build.mjs';

const CODE_CDN =
  /https?:\/\/(unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|jspm\.dev|ga\.jspm\.io)\//;

const distDir = path.join(GAME_ROOT, 'dist');
const distIndex = path.join(distDir, 'index.html');
if (!fs.existsSync(distIndex)) {
  build(GAME_ROOT);
}

const html = fs.readFileSync(distIndex, 'utf8');
assert.ok(html.length > 500_000, 'dist/index.html should contain the bundled Three.js + game code');
assert.ok(!html.includes('/*__THREE__*/'), 'THREE placeholder must be replaced');
assert.ok(!html.includes('/*__GAME__*/'), 'GAME placeholder must be replaced');
assert.ok(!CODE_CDN.test(html), 'dist/index.html must not contain external CDN links');

for (const file of ['LICENSE', 'LICENSE-three.txt', 'NOTICE.txt']) {
  const full = path.join(distDir, file);
  assert.ok(fs.existsSync(full), `Missing license/notice file in dist/: ${file}`);
}

const notice = fs.readFileSync(path.join(distDir, 'NOTICE.txt'), 'utf8');
assert.match(notice, /https:\/\/github\.com\/kevintngo\/cinderwatch/);
assert.match(notice, /MIT/);
assert.match(notice, /three\.js r170/i);

console.log('check-cinder: ok (dist/index.html, zero CDN links, MIT/Three.js notices verified)');
