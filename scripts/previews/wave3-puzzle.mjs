// PREVIEW_BASE=http://127.0.0.1:3000/Clubhouse-Games/ node scripts/previews/wave3-puzzle.mjs [folder ...]
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const base = new URL('Games/', process.env.PREVIEW_BASE || 'http://127.0.0.1:3000/Clubhouse-Games/');
const output = fileURLToPath(new URL('../../assets/previews/', import.meta.url));
const click = (locator) => locator.evaluate((button) => button.click());

async function festival(page) {
  await page.goto(new URL('Coin-Cascade/', base).href);
  await click(page.locator('.festival-gate'));
  await page.clock.runFor(160);
  const table = await page.locator('.reef-table canvas').boundingBox();
  const aim = (fraction) =>
    page.mouse.move(table.x + table.width * fraction, table.y + table.height * 0.55);
  await aim(0.43);
  await page.mouse.down();
  return async (i) => {
    await aim(0.5 + Math.sin(i / 12) * 0.095);
    await page.clock.runFor(50);
  };
}

async function orbit(page) {
  await page.goto(new URL('Every-Corner/', base).href);
  await click(page.locator('.orbit-gate'));
  await click(page.getByRole('button', { name: '極光冰原 薄冰' }));
  const grid = page.locator('.orbit-grid');
  const trace = async (n) => {
    const b = await grid.boundingBox();
    return (c) =>
      page.mouse.move(
        b.x + (((c % n) + 0.5) * b.width) / n,
        b.y + ((Math.floor(c / n) + 0.5) * b.height) / n,
      );
  };
  const first = await trace(4);
  await first(7);
  await page.mouse.down();
  for (const c of [3, 2, 1, 0, 4, 8, 12, 13, 9, 5, 6, 10, 11, 15, 14]) await first(c);
  await page.mouse.up();
  await click(page.getByText('前往下一關 →'));
  const bridge = await trace(5);
  await bridge(8);
  await page.mouse.down();
  const route = [3, 4, 9, 14, 13, 12, 17, 18, 19, 24, 23, 22, 21, 20, 15, 16, 11, 6, 7, 2, 1, 0, 5];
  return async (i) => {
    if (i % 5 === 0) await bridge(route.shift());
    await page.clock.runFor(50);
  };
}

const jobs = { 'Coin-Cascade': [festival, 70], 'Every-Corner': [orbit, 89] };
const browser = await chromium.launch();
try {
  for (const folder of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(jobs)) {
    const [setup, cover] = jobs[folder];
    const temp = await mkdtemp(join(tmpdir(), 'puzzles-'));
    const page = await browser.newPage({
      viewport: { width: 1152, height: 648 },
      deviceScaleFactor: 5 / 6,
      locale: 'zh-TW',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(5000);
    try {
      await page.route('**/*', (route) =>
        new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort(),
      );
      await page.clock.install({ time: new Date('2026-02-02T00:00:00Z') });
      await page.clock.pauseAt(new Date('2026-02-02T00:00:01Z'));
      const advance = await setup(page);
      await page.evaluate(() => document.fonts.ready);
      for (let i = 0; i < 110; i++) {
        await advance(i);
        const frame = await page.screenshot({ path: join(temp, i + '.jpg'), quality: 95 });
        if (i === cover) await sharp(frame).webp({ quality: 90 }).toFile(join(temp, 'still.webp'));
      }
      execFileSync('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-framerate',
        '20',
        '-i',
        join(temp, '%d.jpg'),
        '-an',
        '-vf',
        'scale=768:432:flags=lanczos',
        '-pix_fmt',
        'yuv420p',
        '-c:v',
        'libvpx-vp9',
        '-threads',
        '3',
        '-row-mt',
        '1',
        '-cpu-used',
        '3',
        '-crf',
        '30',
        '-b:v',
        '0',
        join(temp, 'clip.webm'),
      ]);
      await copyFile(join(temp, 'clip.webm'), join(output, folder + '.webm'));
      await copyFile(join(temp, 'still.webp'), join(output, folder + '.webp'));
      console.log('Captured', folder);
    } finally {
      await page.close();
      await rm(temp, { recursive: true, force: true });
    }
  }
} finally {
  await browser.close();
}
