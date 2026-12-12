// Run with PREVIEW_BASE pointing to the local site after building both games.
// Use the same simulation steps as the input replay, even on software WebGL.
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const base = new URL('Games/', process.env.PREVIEW_BASE ?? 'http://127.0.0.1:3000/Clubhouse-Games/');
const output = fileURLToPath(new URL('../../assets/previews/', import.meta.url));
const fps = 20;
const size = {width: 960, height: 540};

async function drive(page) {
  const button = name => page.getByRole('button', {name, exact: true});
  await button('知道了').click();
  await page.locator('.storm-feature >button').click();
  await button('競速胎 · 乾地更快').click();
  await page.clock.pauseAt(new Date(Date.now() + 10000));
  await button('挑戰風暴').evaluate(el => el.click());
  await page.locator('main .aspect-video .kart-lap').waitFor();
  const box = await page.locator('main .aspect-video').boundingBox();
  const clip = {x: Math.round(box.x + (box.width - 960) / 2), y: Math.round(box.y + (box.height - 540) / 2), ...size};
  // Brick Park, clockwise. A right turn off the grid followed by short taps through the bends.
  const left = new Set([80,83,85,88,90,93,95,98,102,106,109,114,119,127,136,149,156,160,165,169,
    172,175,178,181,185,188,192,196,199,203,207,210,214,219,223,228,234,241,248,255,262,266,270]);
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('ArrowRight');
  let frame = 0;
  async function step() {
    if (frame === 78) await page.keyboard.up('ArrowRight');
    if (left.has(frame - 1)) await page.keyboard.up('ArrowLeft');
    if (left.has(frame++)) await page.keyboard.down('ArrowLeft');
    await page.clock.fastForward(1000 / fps);
  }
  while (frame < 152) await step();
  await page.locator('.storm-bar').waitFor();
  return {step, clip, cover: 38};
}

async function sail(page) {
  await page.locator('[data-play-mode=voyage]').click();
  await page.locator('.journey-option').first().click();
  await page.locator('#btn-start').click();
  await page.locator('#tutorial-tip').waitFor();
  await page.clock.pauseAt(new Date(Date.now() + 10000));
  await page.locator('#btn-tutorial-ok').evaluate(el => el.click());
  for (let i = 0; i < 13; i++) await page.clock.fastForward(250);
  await page.keyboard.down('ArrowUp');
  let last = 0;
  async function step(ms = 1000 / fps) {
    const angle = await page.locator('#cp-guide').evaluate(el => parseFloat(el.style.transform.slice(7)));
    const turn = Math.abs(angle) > 28 ? Math.sign(angle) : 0;
    if (turn !== last) {
      if (last) await page.keyboard.up(last < 0 ? 'ArrowLeft' : 'ArrowRight');
      if (turn) await page.keyboard.down(turn < 0 ? 'ArrowLeft' : 'ArrowRight');
      last = turn;
    }
    await page.clock.fastForward(ms);
  }
  for (let i = 0; i < 31; i++) await step(250);
  return {step, cover: 89};
}

export async function recordSports(games) {
  const jobs = process.argv.length > 2 ? process.argv.slice(2) : [...games.keys()];
  if (!jobs.every(folder => games.has(folder))) throw new Error('Expected ' + [...games.keys()].join(' or '));
  const browser = await chromium.launch({args: ['--enable-unsafe-swiftshader']});
  try {
    for (const folder of jobs) {
      const {setup, viewport = size} = games.get(folder);
      const frames = await mkdtemp(join(tmpdir(), 'sports-frames-'));
      const page = await browser.newPage({
        viewport,
        locale: 'zh-TW', serviceWorkers: 'block',
      });
      try {
        await page.route('**/*', route => new URL(route.request().url()).origin === base.origin
          ? route.continue() : route.abort());
        await page.clock.install();
        await page.goto(new URL(folder + '/', base).href);
        const {step, clip, cover} = await setup(page);
        for (let i = 0; i < 110; i++) {
          await step();
          const frame = await page.screenshot({path: join(frames, i + '.jpg'), quality: 95, clip});
          if (i === cover) await sharp(frame).resize(960,540).webp({quality: 90}).toFile(join(frames, 'still.webp'));
        }
        execFileSync('ffmpeg', [
          '-loglevel', 'error', '-y', '-framerate', String(fps), '-i', join(frames, '%d.jpg'),
          '-an', '-vf', 'scale=768:432:flags=lanczos', '-pix_fmt', 'yuv420p', '-c:v', 'libvpx-vp9',
          '-threads', '3', '-row-mt', '1', '-cpu-used', '3', '-crf', '34', '-b:v', '950k',
          join(frames, 'clip.webm'),
        ]);
        await copyFile(join(frames, 'clip.webm'), join(output, folder + '.webm'));
        await copyFile(join(frames, 'still.webp'), join(output, folder + '.webp'));
        console.log('Captured', folder);
      } finally {
        await page.close();
        await rm(frames, {recursive: true, force: true});
      }
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await recordSports(new Map([
    ['Brick-Kart-Racing', {setup:drive, viewport:{width:1640,height:930}}],
    ['Sailing', {setup:sail}],
  ]));
}
