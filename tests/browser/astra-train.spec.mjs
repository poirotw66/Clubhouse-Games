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
