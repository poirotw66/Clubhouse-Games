/**
 * Goldfinch Cup. Uses a fresh seeded deal and standard table actions.
 * PREVIEW_BASE=http://127.0.0.1:3186/Clubhouse-Games/ node scripts/previews/wave2-cup.mjs
 */
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const base = new URL('Games/Big-Two/', process.env.PREVIEW_BASE ?? 'http://127.0.0.1:3000/Clubhouse-Games/');
const output = fileURLToPath(new URL('../../assets/previews/', import.meta.url));
const frames = await mkdtemp(join(tmpdir(), 'goldfinch-'));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 / 3, locale: 'zh-TW',
    serviceWorkers: 'block',
  });
  await page.route('**/*', route => new URL(route.request().url()).origin === base.origin
    ? route.continue() : route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-big-two-howto-seen', '1');
    localStorage.setItem('big-two:goldfinch:v1', JSON.stringify({
      seed: '3buttons', rounds: [{ count: 0, moves: [] }],
    }));
  });
  await page.goto(base.href);
  await page.locator('#bt-goldfinch').click();
  await page.locator('.finch-guess').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const press = name => page.getByRole('button', { name, exact: true }).click();
  const cards = ['♥3', '♥4', '♥J', '♥K', '♥2'];
  for (let frame = 0; frame < 110; frame++) {
    if (frame >= 6 && frame <= 30 && frame % 6 === 0) await press(cards[frame / 6 - 1]);
    if (frame === 35) await press('會接');
    if (frame === 51) await press('預判並出牌');
    await page.waitForTimeout(19);
    const jpg = await page.screenshot({ path: join(frames, frame + '.jpg'), quality: 95 });
    if (frame === 43) await sharp(jpg).webp({ quality: 90 }).toFile(join(frames, 'still.webp'));
  }
  await page.locator('.finch-read b[role="status"]').filter({ hasText: '看準了' }).waitFor({ timeout: 1000 });
  execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-framerate', '20',
    '-i', join(frames, '%d.jpg'), '-an', '-vf', 'scale=768:432:flags=lanczos',
    '-pix_fmt', 'yuv420p', '-c:v', 'libvpx-vp9', '-threads', '3', '-row-mt', '1',
    '-cpu-used', '3', '-crf', '30', '-b:v', '0', join(frames, 'clip.webm'),
  ]);
  await mkdir(output, { recursive: true });
  await copyFile(join(frames, 'clip.webm'), join(output, 'Big-Two.webm'));
  await copyFile(join(frames, 'still.webp'), join(output, 'Big-Two.webp'));
} finally {
  await browser.close();
  await rm(frames, { recursive: true, force: true });
}
