#!/usr/bin/env node
/**
 * Static integrity, localization, default-biome, and Simplified Chinese guard checks
 * for Games/Cinder-Keep.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { build, GAME_ROOT } from '../build.mjs';

// Exercise the frame loop with reproducible timestamps independent of GPU speed.
function profileFrames(intervals, { reading = false, hidden = false, noscale = false } = {}) {
  const noop = () => {};
  const R = { quality: 1, fade: 1, renderer: { info: { render: { calls: 0 } } } };
  const context = {
    PI: Math.PI, THREE: { Vector3: class {}, Matrix4: class {}, Quaternion: class {} },
    R, G: { speed: 1, mons: [] }, HASH: { noscale }, document: { hidden },
    UI: { isGuideOpen: () => reading, resultOpen: () => false, draw: noop }, requestAnimationFrame: noop,
    renderFrame: noop, resizeRenderer: noop, noop,
  };
  const source = fs.readFileSync(path.join(GAME_ROOT, 'src/90-main.js'), 'utf8');
  vm.runInNewContext(source + '\napplyCamera = step = noop;', context);
  let now = 0;
  for (const ms of intervals) context.frame(now += ms);
  return R.quality;
}

const slow = Array(16).fill(300);
assert.equal(profileFrames([3000, ...Array(400).fill(16)]), 1);
assert.equal(profileFrames(slow, { hidden: true }), 1);
assert.equal(profileFrames(slow, { reading: true }), 1);
assert.equal(profileFrames(slow, { noscale: true }), 1);
assert.ok(profileFrames(slow) < 1, 'sustained slow frames should reduce render resolution');

const REPO_ROOT = path.resolve(GAME_ROOT, '..', '..');
const CODE_CDN =
  /https?:\/\/(unpkg\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|jspm\.dev|ga\.jspm\.io)\//;

// Unambiguous Simplified-only Han code points (never valid in Taiwan Traditional Chinese).
// Encoded as Unicode escapes so zero Simplified glyphs appear anywhere in source code.
const SIMPLIFIED_ONLY_RE = new RegExp(
  '[' +
    '\\u70ec\\u603b\\u89c8\\u51fb\\u7ea7\\u786e\\u8ba4\\u5173\\u95ed\\u7ee7\\u7eed' +
    '\\u968f\\u6218\\u654c\\u519b\\u62a4\\u95ea\\u7f13\\u9a91\\u5c38\\u866b\\u6cfd' +
    '\\u7075\\u5e08\\u8bf4\\u6743\\u65e0\\u542f\\u5f00\\u53d1\\u6761\\u7f51' +
    '\\u9635\\u52bf\\u636e\\u8fdb\\u70b9\\u8fd9\\u4e2a\\u4e3a\\u4e0e\\u5c06\\u5bf9' +
    '\\u4f1a\\u6765\\u65f6\\u8fd8\\u95e8\\u957f\\u95f4\\u52a8\\u573a\\u56fe' +
    '\\u73b0\\u7ecf\\u4ece\\u5e94\\u5b9e\\u673a\\u53d8\\u53f7\\u6807\\u7b7e\\u9009' +
    '\\u62e9\\u6362\\u8f6c\\u8f93\\u8fde\\u9501\\u5f39\\u94c1\\u94a2\\u94f6\\u5e01' +
    '\\u5b9d\\u5e93\\u6863\\u8bb0\\u5f55\\u7edf\\u8ba1\\u8bc4\\u4ef7\\u7ed3\\u6784' +
    ']',
  'g',
);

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

// License and notice files in dist/
for (const file of ['LICENSE', 'LICENSE-three.txt', 'NOTICE.txt']) {
  const full = path.join(distDir, file);
  assert.ok(fs.existsSync(full), `Missing license/notice file in dist/: ${file}`);
}
const notice = fs.readFileSync(path.join(distDir, 'NOTICE.txt'), 'utf8');
assert.match(notice, /https:\/\/github\.com\/kevintngo\/cinderwatch/);
assert.match(notice, /MIT/);
assert.match(notice, /three\.js r170/i);

// Default biome must be Ashen Pass (index 0) when neither #biome= nor #seed= is set
const mainSrc = fs.readFileSync(path.join(GAME_ROOT, 'src', '90-main.js'), 'utf8');
assert.ok(
  !mainSrc.includes('Math.floor(Math.random() * BIOMES.length)'),
  'src/90-main.js must default starting biome to Ashen Pass (0), not random',
);
assert.match(
  mainSrc,
  /BIOME\.start\s*=\s*\(bi\s*>=\s*0\s*\?\s*bi\s*:\s*HASH\.biome\s*!==\s*undefined\s*&&\s*isFinite\(\+HASH\.biome\)\s*\?\s*\+HASH\.biome\s*:\s*0\)\s*-\s*G\.boardIndex/,
  'src/90-main.js must preserve #biome= handling and default to 0 (ashen)',
);

// Native hub return link, biome switcher, and guide/lore modal in shell.html
const shellSrc = fs.readFileSync(path.join(GAME_ROOT, 'src', 'shell.html'), 'utf8');
assert.match(shellSrc, /<html lang="zh-Hant">/);
assert.match(shellSrc, /<title>燼火要塞｜Clubhouse Games<\/title>/);
assert.match(shellSrc, /id="hub-back"[^>]*href="\.\.\/\.\.\/"[^>]*aria-label="返回總覽"/);
assert.match(shellSrc, /id="ck-biome-btn"/);
assert.match(shellSrc, /id="ck-guide-btn"/);
assert.match(shellSrc, /role="dialog"[^>]*aria-modal="true"/);

// Traditional Chinese coverage for all 5 biomes, 4 towers, and 27 monsters/bosses
const i18nSrc = fs.readFileSync(path.join(GAME_ROOT, 'src', '71-i18n.js'), 'utf8');
for (const biome of ['灰燼山口', '霜降河谷', '微光泥沼', '熔火裂谷', '暮色台地']) {
  assert.ok(i18nSrc.includes(biome), `Missing Traditional Chinese biome label: ${biome}`);
  assert.ok(shellSrc.includes(biome), `Missing biome option in shell.html: ${biome}`);
}
for (const tower of ['火箭哨塔', '迫擊砲塔', '風暴尖塔', '衛兵營']) {
  assert.ok(i18nSrc.includes(tower), `Missing Traditional Chinese tower label: ${tower}`);
}
for (const boss of ['骸骨巨人', '食人魔', '霜巨人', '蛛后', '熔岩巨像', '埋骨之王']) {
  assert.ok(i18nSrc.includes(boss), `Missing Traditional Chinese boss label: ${boss}`);
}
const monstersSrc = fs.readFileSync(path.join(GAME_ROOT, 'src', '61-monsters.js'), 'utf8');
const monsterKeys = [...monstersSrc.matchAll(/^\s{2}([a-z]+):\s*\{\s*name:/gm)].map((m) => m[1]);
assert.ok(monsterKeys.length >= 25, `Expected 25+ monsters, found ${monsterKeys.length}`);
for (const key of monsterKeys) {
  assert.match(
    i18nSrc,
    new RegExp(`\\b${key}:\\s*\\[`),
    `Missing Traditional Chinese translation for monster key: ${key}`,
  );
}

// Campaign progression must not depend on free-play wave counters or a stored object shape.
const campaignSource = fs.readFileSync(path.join(GAME_ROOT, 'src/63-expedition-rules.js'), 'utf8');
const rules = vm.runInNewContext(campaignSource + '\nExpeditionRules');
assert.deepEqual(Array.from(rules.read('{"0":3}')), [0, 0, 0, 0, 0]);
assert.deepEqual(Array.from(rules.read('[')), [0, 0, 0, 0, 0]);
assert.deepEqual(Array.from(rules.read('[3,4,-1,"3",2]')), [3, 0, 0, 0, 2]);
assert.equal(rules.stages.length, 5);
assert.equal(new Set(rules.stages.map(s => s.seed)).size, 5);
for (const [index, stage] of rules.stages.entries()) {
  assert.equal(stage.waves.length, 3);
  for (const round of [0, 1, 2]) {
    const queue = rules.arrivals(index, round);
    assert.deepEqual(queue, rules.arrivals(index, round));
    assert.equal(queue.filter(e => e.type === stage.boss).length, round === 2 ? 1 : 0);
    assert.ok(queue.every((e, i) => monsterKeys.includes(e.type) && e.hpMul > 0 && e.t > (queue[i - 1]?.t ?? 0)));
  }
  const game = {
    expedition: { index, peak: 5, sold: false }, lives: 20, maxLives: 20, bossDown: true,
    towers: [{ kind: 'one', lvl: 2 }, { kind: 'two', lvl: 2 }],
  };
  const score = () => Array.from(rules.grade(game));
  assert.deepEqual(score(), [true, true, true]);
  game.lives = 15;
  game.expedition.peak = 6;
  game.expedition.sold = true;
  game.towers.pop();
  assert.deepEqual(score(), [true, false, false]);
  game.lives = 16;
  assert.deepEqual(score(), [true, true, false]);
  game.bossDown = false;
  assert.deepEqual(score(), [false, false, false]);
  game.bossDown = true;
  game.lives = 0;
  assert.deepEqual(score(), [false, false, false]);
}
assert.ok(fs.statSync(path.join(distDir, 'expedition.webp')).size > 1000);
assert.ok(!html.includes('/*__EXPEDITION_CSS__*/'));

// Strictly zero Simplified Chinese characters in customized Cinder-Keep files and spec
const filesToScan = [
  path.join(GAME_ROOT, 'src', '63-expedition-rules.js'),
  path.join(GAME_ROOT, 'src', '73-expedition.js'),
  path.join(GAME_ROOT, 'src', '71-i18n.js'),
  path.join(GAME_ROOT, 'src', 'shell.html'),
  path.join(GAME_ROOT, 'src', '72-ui.js'),
  path.join(GAME_ROOT, 'src', '62-game.js'),
  path.join(GAME_ROOT, 'src', '90-main.js'),
  path.join(GAME_ROOT, 'metadata.json'),
  path.join(REPO_ROOT, '05-puzzle', 'cinder-keep.md'),
];

for (const file of filesToScan) {
  const content = fs.readFileSync(file, 'utf8');
  const hits = content.match(SIMPLIFIED_ONLY_RE);
  assert.equal(
    hits,
    null,
    `Simplified Chinese character(s) found in ${path.relative(REPO_ROOT, file)}: ${hits ? [...new Set(hits)].join(', ') : ''}`,
  );
}

console.log(
  `check-cinder: ok (dist/index.html, zero CDN, MIT/Three.js notices, default ashen biome, 5 biomes / 4 towers / ${monsterKeys.length} monsters zh-Hant, zero Simplified Chinese)`,
);
