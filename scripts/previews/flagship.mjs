/**
 * Requires ffmpeg with libvpx-vp9 and Playwright Chromium. Build the games and start the local server first.
 * PREVIEW_BASE=http://127.0.0.1:3000/Clubhouse-Games/ node scripts/previews/flagship.mjs [gameFolder ...]
 * Playwright drives the unmodified builds. WebGL games run on their simulation
 * clock so software rendering speed does not determine the recorded frame rate.
 */
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const base = new URL('Games/', process.env.PREVIEW_BASE ?? 'http://127.0.0.1:3000/Clubhouse-Games/');
const output = fileURLToPath(new URL('../../assets/previews/', import.meta.url));
const fps = 20;
const frameCount = 110;

async function defend(page) {
  await page.goto(new URL('Cinder-Keep/#manual&ff=42&seed=25', base).href);
  return () => page.evaluate(() => window.__cw.tick(.05, true));
}

async function race(page) {
  await page.addInitScript(() => {
    window.__manual = true;
    localStorage.setItem('cc_perf', JSON.stringify('hi'));
  });
  await page.goto(new URL('Clip-Clop/', base).href);
  await page.locator('#startBtn').click();
  await page.evaluate(() => {
    window.__applyWeather('day');
    let step = 0;
    let jumped = false;
    function send(code, type) {
      document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    }
    window.stride = (render) => {
      const game = window.__game;
      const pair = Math.floor(step / 5) % 2 ? ['KeyQ', 'KeyP'] : ['KeyW', 'KeyO'];
      if (step % 5 === 0) pair.forEach((key) => send(key, 'keydown'));
      if (game.x >= 20.7 && !jumped) {
        send('Space', 'keydown');
        send('Space', 'keyup');
        jumped = game.jumpPending;
      }
      window.__tick(.05, !render);
      if (step % 5 === 4) pair.forEach((key) => send(key, 'keyup'));
      step++;
    };
    for (let i = 0; i < 64; i++) window.__tick(.05, true);
    while (window.__game.x < 17.8 && step < 600) window.stride(false);
    if (window.__game.x < 17.8) throw new Error('Could not reach the first obstacle');
    send('ShiftLeft', 'keydown');
  });
  await page.waitForTimeout(800);
  return () => page.evaluate(() => window.stride(true));
}

async function stunt(page) {
  await page.addInitScript(() => localStorage.setItem('wallflip.scenery.v1', 'city'));
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto(new URL('Wall-Flip/index-3d.html?demo=1', base).href);
  return () => page.clock.fastForward(1000 / fps);
}

async function flip(page) {
  await page.goto(new URL('Reversi/', base).href);
  await page.getByRole('button', { name: '雙人對戰' }).click();
  const moves = page.getByRole('button', { name: /可下於/ }).and(page.locator(':enabled'));
  async function move(turn) {
    await moves.first().waitFor();
    await moves.nth((turn * 7 + 1) % await moves.count()).click();
  }
  for (let i = 0; i < 11; i++) await move(i);
  return async (i) => {
    if (i % 15 === 4) await move(11 + Math.floor(i / 15));
    await page.waitForTimeout(22);
  };
}

async function stack(page) {
  await page.goto(new URL('Tetris/', base).href);
  await page.locator('[data-tetris-board]').waitFor();
  async function shift(offset) {
    for (let step = 0; step < Math.abs(offset); step++) {
      await page.keyboard.press(offset < 0 ? 'ArrowLeft' : 'ArrowRight');
    }
  }
  for (const offset of [-4, 3, 0, -3, 4, 0, -3, 3]) {
    await shift(offset);
    await page.keyboard.press('Space');
  }
  return async (i) => {
    if (i % 19 === 2) await page.keyboard.press('ArrowUp');
    if (i % 19 === 6) await shift([0, -3, 3, -2, 4, 0][Math.floor(i / 19)]);
    if (i % 19 === 11) await page.keyboard.press('Space');
    await page.waitForTimeout(24);
  };
}

async function deal(page) {
  await page.clock.setFixedTime(new Date('2026-01-20T04:00:00Z'));
  await page.goto(new URL('Blackjack-main/', base).href);
  const press = (name) => page.getByRole('button', { name, exact: true }).click();
  await press('模式');
  await press('開始每日');
  return async (i) => {
    if (i === 3 || i === 12) await press('$25');
    if (i === 20) await press('發牌');
    if (i === 58) await press('要牌');
    if (i === 90) await page.keyboard.press('s');
    await page.waitForTimeout(23);
  };
}

const games = new Map([
  ['Cinder-Keep', [defend, 45]], ['Clip-Clop', [race, 49]], ['Wall-Flip', [stunt, 23]],
  ['Reversi', [flip, 96]], ['Tetris', [stack, 67]], ['Blackjack-main', [deal, 84]],
]);
const selection = process.argv.length > 2 ? process.argv.slice(2) : [...games.keys()];
if (!selection.every((folder) => games.has(folder))) {
  throw new Error('Use exact flagship game folder names: ' + [...games.keys()].join(', '));
}
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  await mkdir(output, { recursive: true });
  for (const folder of selection) {
    const [setup, cover] = games.get(folder);
    const frames = await mkdtemp(join(tmpdir(), 'clubhouse-frames-'));
    const board = [flip, stack, deal].includes(setup);
    const page = await browser.newPage({
      viewport: board ? { width: 1440, height: 810 } : { width: 960, height: 540 },
      deviceScaleFactor: board ? 2 / 3 : 1, locale: 'zh-TW', serviceWorkers: 'block',
    });
    page.setDefaultTimeout(20000);
    try {
      await page.route('**/*', (route) => new URL(route.request().url()).origin === base.origin
        ? route.continue() : route.abort());
      const next = await setup(page);
      await page.evaluate(() => document.fonts.ready);
      for (let i = 0; i < frameCount; i++) {
        await next(i);
        const frame = await page.screenshot({ path: join(frames, i + '.jpg'), quality: 95 });
        if (i === cover) await sharp(frame).webp({ quality: 90 }).toFile(join(frames, 'still.webp'));
      }
      execFileSync('ffmpeg', [
        '-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(fps),
        '-i', join(frames, '%d.jpg'), '-an', '-vf', 'scale=768:432:flags=lanczos',
        '-pix_fmt', 'yuv420p', '-c:v', 'libvpx-vp9', '-threads', '3', '-row-mt', '1',
        '-cpu-used', '3', '-crf', board ? '30' : '34', '-b:v', board ? '0' : '950k',
        join(frames, 'clip.webm'),
      ]);
      await copyFile(join(frames, 'clip.webm'), join(output, folder + '.webm'));
      await copyFile(join(frames, 'still.webp'), join(output, folder + '.webp'));
      console.log('Captured', folder);
    } finally {
      await page.close();
      await rm(frames, { recursive: true, force: true });
    }
  }
} finally {
  await browser.close();
}
