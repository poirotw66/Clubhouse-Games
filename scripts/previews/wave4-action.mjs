// Capture the live simulation at 20 fps. All actions use the public controls.
import { recordSports } from './wave2-racing.mjs';

async function start(page, entry, intro, play) {
  const button = (name) => page.getByRole('button', { name }).first();
  await button(intro).click();
  await page.locator(entry).click();
  await button(play).waitFor();
  await page.clock.pauseAt(new Date(Date.now() + 10000));
  await button(play).click();
  await page.clock.fastForward(60);
}

async function eclipse(page) {
  await start(page, '.eclipse-entry', '知道了', '挑戰織月蛾');
  let frame = 0;
  async function step() {
    if (frame % 28 === 0) {
      await page.keyboard.up('ArrowRight');
      await page.keyboard.down('ArrowLeft');
    }
    if (frame % 28 === 14) {
      await page.keyboard.up('ArrowLeft');
      await page.keyboard.down('ArrowRight');
    }
    if (frame === 89) await page.keyboard.press('Space');
    await page.clock.fastForward(50);
    frame++;
  }
  while (frame < 43) await step();
  return { step, cover: 34 };
}

async function rift(page) {
  await start(page, '.rift-entry', '進入調度指揮中心', '駛入琥珀港');
  let last = '';
  async function step() {
    const text = (await page.locator('.rf-hint').allTextContents())[0] || '';
    if (text.includes('已選左')) await page.keyboard.press('ArrowRight');
    if (text.includes('現在') && text !== last) {
      await page.keyboard.press(text.includes('跳過') ? 'ArrowUp' : 'ArrowDown');
      last = text;
    }
    if (!text) last = '';
    await page.clock.fastForward(50);
  }
  for (let i = 0; i < 16; i++) await step();
  return { step, cover: 14 };
}

await recordSports(
  new Map([
    ['Danmaku-Abyss', { setup: eclipse }],
    ['Switchpoint-Run', { setup: rift }],
  ]),
);
