import { chromium } from 'playwright';
import sharp from 'sharp';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../../', import.meta.url));
const base = process.env.PREVIEW_BASE || 'http://127.0.0.1:3000/Clubhouse-Games/';
const output = join(root, 'assets/previews');

async function capture(browser, game, temp, play, url) {
  const context = await browser.newContext({
    locale: 'zh-TW',
    viewport: { width: 1152, height: 648 },
    recordVideo: { dir: temp, size: { width: 960, height: 540 } },
  });
  const page = await context.newPage();
  const video = page.video();
  page.setDefaultTimeout(5000);
  try {
    await page.goto(new URL(url(game), base).href, { waitUntil: 'load', timeout: 25000 });
    await page.waitForTimeout(740);
    const screenshot = (await play(page, game)) || await page.screenshot();
    await sharp(screenshot).resize(960, 540).webp({ quality: 86 }).toFile(join(output, game + '.webp'));
  } finally {
    await context.close();
  }
  const file = join(output, game + '.webm');
  await run('ffmpeg', [
    '-loglevel', 'error', '-y', '-sseof', '-4.6', '-i', await video.path(), '-an',
    '-vf', 'fps=20,scale=640:360:flags=lanczos', '-pix_fmt', 'yuv420p', '-c:v', 'libvpx-vp9',
    '-threads', '2', '-row-mt', '1', '-speed', '4', '-crf', '29', '-b:v', '680k', file,
  ]);
  console.log(game, (await stat(file)).size, 'bytes');
}

export async function record(games, play, url) {
  const jobs = process.argv.length > 2 ? process.argv.slice(2) : [...games];
  if (!jobs.every((name) => games.includes(name))) throw new Error('Use exact lab game folder names');
  await mkdir(output, { recursive: true });
  const temp = await mkdtemp(join(tmpdir(), 'lab-games-'));
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  async function worker() {
    while (jobs.length) {
      const game = jobs.shift();
      try {
        await capture(browser, game, temp, play, url);
      } catch (error) {
        process.exitCode = 1;
        console.error(game, error.message);
      }
    }
  }
  try {
    await worker();
  } finally {
    await browser.close();
    await rm(temp, { recursive: true, force: true });
  }
}
