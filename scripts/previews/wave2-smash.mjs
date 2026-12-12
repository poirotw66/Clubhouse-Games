// Capture two real diagnostic flights by scrubbing the in-game replay timeline.
// Frame stepping preserves the shuttle's motion on slower software WebGL devices.
import { chromium } from 'playwright';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const base = process.env.PREVIEW_BASE || 'http://127.0.0.1:3000/Clubhouse-Games/';
const output = fileURLToPath(new URL('../../assets/previews/Block-the-smash', import.meta.url));
const work = await mkdtemp(join(tmpdir(), 'smash-replay-'));
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({
    locale: 'zh-TW', viewport: { width: 1080, height: 810 }, reducedMotion: 'reduce',
  });
  await page.goto(new URL('Games/Block-the-smash/', base).href);
  await page.getByRole('button', { name: /六球診斷/ }).click();
  const court = page.frameLocator('iframe[src*="game.html"]');
  await court.locator('#film-open').click({ timeout: 60000 });
  const studio = court.locator('#film-studio');
  const seek = studio.locator('#film-seek');
  const box = await studio.boundingBox();
  const clip = { x: 0, y: Math.round(box.y + box.height / 2 - 303.5), width: 1080, height: 607 };
  let frame = 0;
  for (const ball of [1, 2]) {
    await studio.locator('#film-list button').nth(ball).click();
    if (ball === 2) await studio.locator('#film-angle').click();
    for (let step = 0; step < 50; step++) {
      await seek.evaluate((input, t) => {
        input.value = Number(input.max) * Math.min(1, t / 42);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }, step);
      const still = await page.screenshot({ clip, path: join(work, frame++ + '.png') });
      if (ball === 1 && step === 41) {
        await sharp(still).resize(960, 540).webp({ quality: 90 }).toFile(output + '.webp');
      }
    }
  }
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '20', '-i', join(work, '%d.png'),
    '-an', '-vf', 'scale=640:360:flags=lanczos', '-pix_fmt', 'yuv420p', '-c:v', 'libvpx-vp9',
    '-threads', '2', '-speed', '4', '-crf', '26', '-b:v', '680k', output + '.webm']);
} finally {
  await browser.close();
  await rm(work, { recursive: true, force: true });
}
