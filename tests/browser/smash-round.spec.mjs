import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const included = !filter || filter === '*' || filter.toLowerCase() === 'full' ||
  filter.split(/[\s,]+/).includes('Block-the-smash');

test('block-the-smash: aim at the court, account for ten shuttles and retry', async ({ page, isMobile }) => {
  test.skip(!included, 'selective CI');
  test.setTimeout(90_000);
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  // Pin the drill seed. Keep animation, physics and input running in real time.
  await page.clock.setFixedTime(new Date('2026-01-03T04:00:00Z'));
  await page.goto('./Games/Block-the-smash/');
  const activate = button => isMobile ? button.tap() : button.click();
  await expect(page.getByText(/外圈縮到靶心/)).toBeVisible();
  const court = page.locator('iframe[src*="game.html"]');
  await expect(court).toBeVisible({ timeout: 30_000 });
  await activate(page.getByRole('button', { name: /10 球/ }));
  const game = court.contentFrame();
  const result = game.getByRole('dialog');
  await expect(game.locator('#max-val')).toHaveText('10');
  await expect(game.locator('#tell-banner')).not.toHaveText('', { timeout: 15_000 });
  const bounds = await court.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  // Keep swinging down the middle. This seed also sends wide shots out of reach.
  while (!(await result.isVisible())) {
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(170);
  }
  const hits = Number(await game.locator('#score-val').textContent());
  const misses = Number(await game.locator('#miss-val').textContent());
  expect(hits).toBeGreaterThan(0);
  expect(misses).toBeGreaterThan(0);
  expect(hits + misses).toBe(10);
  await expect(game.locator('#final-hits')).toHaveText(hits + ' / 10');
  await expect(game.locator('#final-misses')).toHaveText(String(misses));
  await expect(game.locator('#final-accuracy')).toHaveText(hits * 10 + '%');
  await expect(game.locator('#final-avg-latency')).toHaveText(/^\d+ms$/);
  await activate(game.locator('#restart-btn'));
  await expect(result).toBeHidden();
  await expect(game.locator('#score-val')).toHaveText('0');
  await expect(game.locator('#miss-val')).toHaveText('0');
  await expect(game.locator('#cockpit-peak-speed')).toHaveText('峰值 0 KM/H');
  await expect(game.locator('#cockpit-last-offset')).toHaveText('—');
  await expect(game.locator('#tell-banner')).not.toHaveText('', { timeout: 15_000 });
});
