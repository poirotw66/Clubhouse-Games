// PREVIEW_BASE=http://127.0.0.1:3000/Clubhouse-Games/ node scripts/previews/wave2-night.mjs [folder ...]
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const base = new URL('Games/', process.env.PREVIEW_BASE || 'http://127.0.0.1:3000/Clubhouse-Games/');
const output = fileURLToPath(new URL('../../assets/previews/', import.meta.url));
const click = (locator) => locator.first().evaluate((button) => button.click());

async function keep(page) {
  // Continue a completed western branch, then play the final map's opening.
  await page.addInitScript(() =>
    localStorage.setItem('clubhouse:clockwork:midnight:v1', '[3,3,0,3,0,0]'),
  );
  await page.goto(new URL('Clockwork-Keep/', base).href);
  const press = (name) => click(page.getByRole('button', { name }));
  if (await page.getByText('知道了').isVisible()) await press('知道了');
  await press(/午夜鐘樓/);
  await click(page.locator('.midnight-chart button').last());
  await press(/鑽芯/);
  await press(/出發迎戰/);
  await page.clock.runFor(150);
  const canvas = page.locator('canvas[aria-label="發條守城戰場"]');
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const box = await canvas.boundingBox();
  for (const [key, x, y] of [
    [1, 9, 4],
    [6, 10, 4],
    [6, 9, 5],
    [4, 2, 2],
    [4, 10, 3],
    [1, 8, 2],
    [1, 5, 5],
  ]) {
    await page.keyboard.press('Digit' + key);
    await page.mouse.click(box.x + ((x + 0.5) * box.width) / 12, box.y + ((y + 0.5) * box.height) / 8);
    await page.clock.runFor(48);
  }
  await page.mouse.move(0, 0);
  await press('開始下一波');
  await page.clock.runFor(5600);
  return async (i) => {
    if (i === 30) await page.keyboard.press('w');
    await page.clock.runFor(50);
  };
}

async function snake(page) {
  await page.goto(new URL('Roguelike-Snake/', base).href);
  await page.locator('#seed-input').fill('1');
  await click(page.locator('.lunar-gate'));
  await click(page.locator('.lunar-path').last());
  const steer = (key) =>
    page.keyboard.press({ u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' }[key]);
  // Reproduce the spark route in the logic checks. Torpor changes the tick duration.
  for (const [commands, interval] of [
    ['uuuuuuuullllldddrrruurrrrrrrrdlllllllll', 150],
    ['uuuuuulurrdrdrdrrdddddlldllluuuuurddrrrruur', 163.52],
  ]) {
    await page.clock.runFor(64);
    for (const key of commands) {
      await steer(key);
      await page.clock.fastForward(Math.ceil(interval));
    }
    await click(page.locator('.lunar-choice'));
    await page.clock.runFor(48);
    await click(page.locator('.snake-relic-card'));
  }
  await page.clock.runFor(96);
  await page
    .getByText(/蝕月之眼/)
    .first()
    .waitFor();
  await page
    .locator('canvas')
    .first()
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const commands = [...'u*ldddldddddrdddlllu*uuuldllluuurrulluuurrrd*drrrrrrrrrrrruurr'];
  let turn = 0;
  async function advance(i) {
    if (turn * 159.04 <= i * 50) {
      if (commands[0] === '*') {
        commands.shift();
        await page.keyboard.press('e');
        await page.keyboard.press('Space');
      }
      await steer(commands.shift());
      turn++;
    }
    await page.clock.fastForward(50);
  }
  for (let i = 0; i < 43; i++) await advance(i);
  return (i) => advance(43 + i);
}

const jobs = { 'Clockwork-Keep': [keep, 74], 'Roguelike-Snake': [snake, 38] };
const browser = await chromium.launch();
try {
  for (const folder of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(jobs)) {
    const [setup, cover] = jobs[folder];
    const temp = await mkdtemp(join(tmpdir(), 'night-'));
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: setup === keep ? 1 : 0.75,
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
        const frame = await page.screenshot({
          path: join(temp, i + '.jpg'),
          quality: 95,
          clip: setup === keep ? { x: 160, y: 90, width: 960, height: 540 } : undefined,
        });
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
    } catch (error) {
      console.error(await page.locator('body').innerText());
      throw error;
    } finally {
      await page.close();
      await rm(temp, { recursive: true, force: true });
    }
  }
} finally {
  await browser.close();
}
