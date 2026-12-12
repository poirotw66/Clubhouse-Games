/**
 * Four Seasons and Aurora arena, recorded through the normal table controls.
 * PREVIEW_BASE=http://127.0.0.1:3186/Clubhouse-Games/ node scripts/previews/wave3-table.mjs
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
const browser = await chromium.launch();

async function seasons(page) {
  await page.addInitScript(() => localStorage.setItem('clubhouse-koi-koi-howto-seen', '1'));
  await page.goto(new URL('Koi-Koi/', base).href);
  await page.locator('.kk-travel-ticket').click();
  await page.locator('.kk-atlas').waitFor();
  await page.waitForTimeout(1900);
  return async frame => {
    if (frame === 9) await page.locator('.kk-atlas nav button').nth(2).click();
    if (frame === 24) {
      // Seed the shuffle so the maple deer has two matching choices.
      await page.evaluate(() => {
        let seed = 1;
        Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
      });
      await page.locator('.kk-atlas footer button').click();
    }
    const deer = page.locator('.kk-hand-cards button:has(img[src$="/10-1.jpg"])');
    if (frame === 35) await deer.hover();
    if (frame === 40) await deer.click();
    if (frame === 56) await page.locator('.kk-field-cards button:has(img[src$="/10-2.jpg"])').click();
    if (frame > 70 && frame % 8 === 0) {
      const match = page.locator('.kk-field-cards button').first();
      if (await match.isVisible()) await match.click();
    }
  };
}

async function aurora(page) {
  await page.goto(new URL('Connect-Four/', base).href);
  await page.locator('.aurora-link').click();
  const drop = col => page.locator('.au-board button').nth(col - 1).click();
  const ready = () => page.locator('.au-turn').filter({ hasText: '輪到你' }).waitFor();
  const next = () => page.locator('.au-next').click();
  await drop(5);
  await next();
  await drop(4);
  await ready();
  await drop(3);
  await next();
  return async frame => {
    if (frame === 5 || frame === 29 || frame === 53) {
      await ready();
      await drop(frame === 53 ? 3 : 4);
    }
    if (frame === 74) await page.locator('.au-wide').click();
    if (frame === 93) await page.locator('.au-steps button').nth(1).click();
  };
}

async function record(game, prepare, poster) {
  const frames = await mkdtemp(join(tmpdir(), game + '-'));
  const width = game === 'Koi-Koi' ? 1792 : 1440;
  const page = await browser.newPage({
    viewport: { width, height: width * 9 / 16 }, deviceScaleFactor: 960 / width, locale: 'zh-TW',
    serviceWorkers: 'block',
  });
  page.setDefaultTimeout(5000);
  try {
    await page.route('**/*', route => new URL(route.request().url()).origin === base.origin
      ? route.continue() : route.abort());
    const act = await prepare(page);
    await page.evaluate(() => document.fonts.ready);
    for (let frame = 0; frame < 110; frame++) {
      await act(frame);
      await page.waitForTimeout(19);
      const jpg = await page.screenshot({ path: join(frames, frame + '.jpg'), quality: 95 });
      if (frame === poster) await sharp(jpg).webp({ quality: 90 }).toFile(join(frames, 'still.webp'));
    }
    execFileSync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-framerate', '20',
      '-i', join(frames, '%d.jpg'), '-an', '-vf', 'scale=768:432:flags=lanczos',
      '-pix_fmt', 'yuv420p', '-c:v', 'libvpx-vp9', '-threads', '3', '-row-mt', '1',
      '-cpu-used', '3', '-crf', '30', '-b:v', '0', join(frames, 'clip.webm'),
    ]);
    await mkdir(output, { recursive: true });
    await copyFile(join(frames, 'clip.webm'), join(output, game + '.webm'));
    await copyFile(join(frames, 'still.webp'), join(output, game + '.webp'));
  } finally {
    await page.close();
    await rm(frames, { recursive: true, force: true });
  }
}

try {
  const wanted = process.argv.slice(2);
  if (!wanted.length || wanted.includes('Koi-Koi')) await record('Koi-Koi', seasons, 51);
  if (!wanted.length || wanted.includes('Connect-Four')) await record('Connect-Four', aurora, 68);
} finally {
  await browser.close();
}
