// Use the normal career choices, timing meter and trade controls. No saved games required.
import { recordSports } from './wave2-racing.mjs';

const viewport = { width: 1280, height: 720 };

async function ninth(page) {
  await page.locator('.ninth-ticket').click();
  await page.locator('.ninth-choice').first().waitFor();
  await page.clock.pauseAt(new Date(Date.now() + 10000));
  const key = (code) => page.keyboard.press(code);
  // Read pitches in the school years, then chase the pennant.
  for (const [decision, delay] of [
    ['1', 825],
    ['2', 510],
  ]) {
    await key(decision);
    await page.clock.runFor(delay);
    await key('Space');
    await page.locator('.ninth-call h2').filter({ hasText: '再見' }).waitFor();
    await key('Enter');
    await page.clock.runFor(100);
  }
  let frame = 0;
  async function step() {
    if (frame === 14) await key('3');
    if (frame === 23) await key('2');
    // Hit the returning pass through the gold zone.
    if (frame === 47) await key('Space');
    if (frame === 82) await key('Enter');
    if (frame === 109) await page.getByText(/九局傳奇/).waitFor();
    await page.clock.runFor(50);
    frame++;
  }
  return { step, cover: 42 };
}

async function winter(page) {
  await page.getByRole('button', { name: /知道了/ }).click();
  await page.locator('.winter-ticket').click();
  await page.locator('.winter-options').waitFor();
  const decisions = new Map([
    [7, '3'],
    [15, '1'],
    [24, 'Enter'],
    [35, 'ArrowRight'],
    [43, '2'],
    [51, 'ArrowLeft'],
    [54, '1'],
    [64, 'Enter'],
    [72, '3'],
    [86, 'Enter'],
  ]);
  let frame = 0;
  async function step() {
    if (decisions.has(frame)) await page.keyboard.press(decisions.get(frame));
    if (frame === 109) await page.getByText(/飛鷹奪冠/).waitFor();
    await page.waitForTimeout(16);
    frame++;
  }
  return { step, cover: 60 };
}

await recordSports(
  new Map([
    ['Baseball-Life', { setup: ninth, viewport }],
    ['Dynasty', { setup: winter, viewport }],
  ]),
);
