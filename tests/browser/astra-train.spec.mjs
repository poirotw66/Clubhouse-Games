import { expect, test } from '@playwright/test';
import { includesAstra } from './astra-filter.mjs';

test('train: choose difficulty, depart, pause and return on a small phone', async ({ page, isMobile }) => {
  test.skip(!isMobile || !includesAstra('train'));
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('./gpt6-astra/train/');
  for (const id of ['solo', 'duo', 'daily']) {
    await expect(page.locator('#' + id)).toBeInViewport({ ratio: 1 });
  }
  const mode = page.locator('#dialog [data-mode]').first();
  await mode.tap();
  await expect(mode).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#solo').tap();
  await expect(page.locator('#touchActions')).toBeVisible();
  await page.locator('#pause').tap();
  await page.locator('#pauseMenu').tap();
  await expect(page.locator('#solo')).toBeInViewport({ ratio: 1 });
});

test('train: daily derailment settles the last metre, retries the crew and survives a stale tab', async ({ page, context, isMobile }) => {
  test.skip(!includesAstra('train'));
  test.setTimeout(100_000);
  const press = locator => isMobile ? locator.tap() : locator.click();
  const route = './gpt6-astra/train/';
  const key = 'unstoppable-train-v2';
  const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);

  // Keep the real update and draw loop, using the game's maximum 50ms frame step.
  const noon = new Date(2026, 11, 12, 12);
  await page.clock.install({ time: noon });
  await page.clock.pauseAt(new Date(noon.getTime() + 30_000));
  await page.addInitScript(() => {
    window.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 50);
    window.cancelAnimationFrame = clearTimeout;
  });
  const stale = await context.newPage();
  await stale.goto(route);
  await expect(stale.locator('#solo')).toBeVisible();
  await page.bringToFront();
  await page.goto(route);
  await press(page.locator('[data-mode="hard"]'));
  await press(page.locator('#duo'));
  await expect(page.locator('#players .player')).toHaveCount(2);
  await page.reload();
  await press(page.locator('#daily'));
  await expect(page.locator('#players .player')).toHaveCount(2);
  const meta = page.locator('#metaHud');
  await expect(meta).toContainText('高壓 · 今日');
  const original = await meta.textContent();
  await page.clock.runFor(43_000);
  await expect(page.locator('#again')).toBeVisible();
  await expect(page.locator('.result-score')).toHaveText('160 m');
  await expect(page.locator('#distance')).toHaveText('160 m');
  await expect(page.locator('#best')).toHaveText('160 m');
  const finished = await saved();
  expect(finished).toMatchObject({
    bestByMode: { hard: 160 }, bestDaily: { score: 160, mode: 'hard' }, lastPlayers: 2,
  });
  await press(page.locator('#again'));
  await expect(meta).toHaveText(original);
  await expect(page.locator('#players .player')).toHaveCount(2);
  await expect(page.locator('#pause')).toBeEnabled();
  await press(page.locator('#pause'));
  await expect(page.locator('#resume')).toBeVisible();

  await stale.bringToFront();
  await press(stale.locator('#solo'));
  await expect(stale.locator('#players .player')).toHaveCount(1);
  expect(await saved()).toMatchObject({
    bestByMode: finished.bestByMode, bestDaily: finished.bestDaily, lastPlayers: 1,
  });
  await stale.close();
});
