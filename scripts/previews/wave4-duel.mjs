// PREVIEW_BASE=http://127.0.0.1:3000/Clubhouse-Games/ node scripts/previews/wave4-duel.mjs [folder ...]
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

async function belt(page) {
  await page.addInitScript(() => localStorage.setItem('clubhouse-toy-boxing-howto-seen', '1'));
  await page.goto(new URL('Toy-Boxing/', base).href);
  await click(page.locator('.belt-gate'));
  await click(page.getByRole('button', { name: '登上擂台' }));
  const inputs = new Map([[12, 'ArrowUp'], [32, 'Space'], [61, 'ArrowDown'], [81, 'Space']]);
  return async (i) => {
    if (inputs.has(i)) await page.keyboard.press(inputs.get(i));
    await page.clock.runFor(50);
    if (i === 109) await page.getByText('晉級成功').waitFor();
  };
}

async function spirit(page) {
  await page.goto(new URL('Puyo-Puyo/', base).href);
  await click(page.locator('#spirit-gate'));
  await click(page.getByRole('button', { name: '彗尾龍' }));
  await click(page.locator('[data-stage="8"]'));
  return async (i) => {
    if (i === 7) await page.keyboard.press('3');
    if (i === 24) await page.keyboard.press('1');
    await page.clock.runFor(50);
    if (i === 109) await page.getByText(/破盾成功/).waitFor();
  };
}

const jobs = { 'Toy-Boxing': [belt, 30], 'Puyo-Puyo': [spirit, 58] };
const browser = await chromium.launch();
try {
  for (const folder of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(jobs)) {
    const [setup, cover] = jobs[folder];
    const temp = await mkdtemp(join(tmpdir(), 'duels-'));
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
