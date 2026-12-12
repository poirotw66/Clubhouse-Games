import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const included = !filter || filter === '*' || filter.toLowerCase() === 'full' ||
  filter.split(/[\s,]+/).includes('Block-the-smash');

test('block-the-smash: aim at the court, account for ten shuttles and retry', async ({ page, isMobile }) => {
  test.skip(!included, 'selective CI');
  test.setTimeout(90_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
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
  expect(errors).toEqual([]);
});

test('block-the-smash: review a measured shot and repeat it outside career play', async ({ page, isMobile }) => {
  test.skip(!included, 'selective CI');
  test.setTimeout(100_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./Games/Block-the-smash/');
  const game = page.frameLocator('iframe[src*="game.html"]');
  const start = page.getByRole('button', { name: /六球診斷/ });
  const press = control => isMobile ? control.tap() : control.click();
  const stats = () => page.evaluate(() => localStorage.getItem('clubhouse:block-the-smash-stats-v3'));
  const before = await stats();
  await press(start);
  const report = game.locator('#film-open');
  await expect(report).toBeVisible({ timeout: 42000 });
  await press(report);
  const shots = game.locator('#film-list button');
  await expect(shots).toHaveCount(6);
  await press(shots.nth(1));
  await expect(game.locator('#film-name')).toContainText('斜線殺');
  await press(game.locator('#film-angle'));
  await expect(game.locator('#film-angle')).toHaveText('切回正面');
  const canvas = game.locator('#film-view canvas');
  await expect(canvas).toBeVisible();
  // A paused replay must retain its own backing buffer after rotation.
  const original = page.viewportSize();
  await page.setViewportSize({ width: original.height, height: original.width });
  await expect.poll(() => canvas.evaluate(c =>
    Math.abs(c.width - c.parentElement.clientWidth * Math.min(devicePixelRatio, 2))
  )).toBeLessThan(2);
  await page.setViewportSize(original);
  await press(game.locator('#film-train'));
  await expect(game.locator('#film-studio')).toBeHidden();
  await expect(game.locator('#phase-banner')).toContainText('弱點特訓');
  await expect(report).toBeVisible({ timeout: 42000 });
  await press(report);
  await press(shots.last());
  await expect(game.locator('#film-name')).toHaveText('第 6 球 · 斜線殺');
  await press(game.locator('#film-close'));
  await press(game.locator('#menu-btn'));
  await expect(start).toBeVisible();
  expect(await stats()).toBe(before);
});
