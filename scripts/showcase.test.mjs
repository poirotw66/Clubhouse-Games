import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const { categories } = JSON.parse(read('data/games.json'));
const games = categories.flatMap((category) => category.games);
const folders = games.map((game) => game.gameFolder).sort();
const details = JSON.parse(read('data/showcase.json'));

function checkCopy(value, label) {
  assert.equal(typeof value, 'string', label);
  assert.match(value, /\S/u, label);
}

test('every catalog entry has distinct controls, highlights and complete detail copy', () => {
  assert.ok(folders.length > 0, 'Empty catalog');
  assert.equal(new Set(folders).size, folders.length, 'Duplicate game folder');
  assert.deepEqual(Object.keys(details).sort(), folders);
  for (const folder of folders) {
    const entry = details[folder];
    checkCopy(entry.overview, folder + ' overview');
    checkCopy(entry.technology, folder + ' technology');
    if (entry.resume !== null) checkCopy(entry.resume, folder + ' resume');
    for (const field of ['controls', 'highlights']) {
      const list = entry[field];
      const label = folder + ' ' + field;
      assert.ok(Array.isArray(list) && list.length >= 2 && list.length <= 3, label);
      list.forEach((item) => checkCopy(item, label));
      assert.equal(new Set(list.map((item) => item.trim())).size, list.length, label);
    }
  }
});

test('gallery and lab link to every detail page, playable entry and specification', () => {
  const html = read('index.html') + read('lab.html');
  const cards = [...html.matchAll(/data-preview="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(cards.sort(), folders);
  assert.ok(statSync(new URL('game.html', root)).isFile());
  for (const { gameFolder, playPath, specPath } of games) {
    const destination = playPath || `Games/${gameFolder}/`;
    assert.ok(html.includes(`href="game.html?id=${gameFolder}"`), gameFolder);
    assert.ok(html.includes(`href="${destination}"`) || html.includes(`href="./${destination}"`), destination);
    const source = playPath ? playPath + 'index.html' : destination + 'package.json';
    for (const file of [source, specPath]) {
      const url = new URL(file, root);
      assert.ok(url.href.startsWith(root.href) && statSync(url).isFile(), file);
    }
  }
});

test('every catalog cover has a readable local master and a responsive card reference', async () => {
  const html = read('index.html') + read('lab.html');
  for (const folder of folders) {
    // Match build-covers.mjs without requiring generated images in a fresh checkout.
    const source = [
      `scripts/cover-art/${folder}.webp`,
      `assets/spotlight/${folder.toLowerCase()}.webp`,
      `assets/covers/${folder}.jpg`,
    ].find((file) => existsSync(new URL(file, root)));
    assert.ok(source, 'Missing cover for ' + folder);
    const image = await sharp(readFileSync(new URL(source, root))).metadata();
    assert.ok(image.width >= 320 && image.height >= 180, source);
    assert.ok(html.includes(`assets/covers/optimized/${folder}-640.webp`), folder);
  }
});

test('every game has a WebP gameplay still and a WebM video preview', async () => {
  for (const folder of folders) {
    const base = `assets/previews/${folder}`;
    const still = readFileSync(new URL(base + '.webp', root));
    const clip = readFileSync(new URL(base + '.webm', root));
    assert.ok(still.length >= 1024 && still.length <= 512 * 1024, base + '.webp size');
    assert.ok(clip.length >= 4096 && clip.length <= 2 * 1024 * 1024, base + '.webm size');
    const image = await sharp(still).metadata();
    assert.equal(image.format, 'webp', base);
    assert.ok(image.width >= 640 && image.height >= 360, base);
    assert.equal(clip.readUInt32BE(0), 0x1a45dfa3, base + ' EBML header');
    assert.ok(clip.subarray(0, 128).includes('webm'), base + ' WebM document type');
    assert.match(clip.subarray(0, 4096).toString('latin1'), /V_(VP8|VP9|AV1)/, base + ' video track');
  }
});
