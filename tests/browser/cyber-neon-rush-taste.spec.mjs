import { test, expect } from '@playwright/test';

/**
 * Selective PR CI sets CI_GAME_FILTER to a space/comma-separated list of
 * Games/<folder> names. `__none__` skips per-game loads/deep tests but keeps
 * site-shell coverage. Unset / empty / `full` / `*` → every workspace game.
 */
function resolveGameFilter() {
  const raw = (process.env.CI_GAME_FILTER || '').trim();
  if (!raw || raw === '*' || raw.toLowerCase() === 'full') return null;
  if (raw === '__none__') return new Set();
  return new Set(raw.split(/[\s,]+/).filter(Boolean));
}

const gameFilter = resolveGameFilter();
function includesGame(folder) {
  return !gameFilter || gameFilter.has(folder);
}

test.describe('Cyber-Neon-Rush taste polish', () => {
  test.skip(!includesGame('Cyber-Neon-Rush'), 'selective CI');

  test('start poster, difficulty chips, and in-run HUD stay reachable', async ({ page }) => {
    await page.goto('./Games/Cyber-Neon-Rush/');
    await expect(page.locator('[data-ui="cyber-neon-start"]')).toBeVisible();
    await expect(page.getByRole('heading', { name: /霓虹疾馳/ })).toBeVisible();
    await expect(page.getByRole('button', { name: '開始疾馳' })).toBeVisible();

    const hard = page.getByRole('button', { name: '狂飆' });
    await hard.click();
    await expect(hard).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: '開始疾馳' }).click();
    await expect(page.getByLabel('動態計分板')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('canvas').first()).toBeVisible();

    // Dismiss first-run tip if present so the track stays readable.
    const tip = page.getByRole('button', { name: '知道了' });
    if (await tip.isVisible().catch(() => false)) {
      await tip.click();
    }

    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: '暫停' })).toBeVisible();
    await page.getByRole('button', { name: '繼續疾馳' }).click();
    await expect(page.getByLabel('動態計分板')).toBeVisible();
  });

  test('first-run instructions wait for the player and touch pause keeps distance', async ({ page, isMobile }) => {
    test.skip(!isMobile);
    test.setTimeout(60000);
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('./Games/Cyber-Neon-Rush/');
    await page.getByRole('button', { name: '開始疾馳' }).tap();
    const distance = page.locator('.score-cell').filter({ hasText: '距離' }).locator('.score-value');
    const tip = page.getByRole('button', { name: '知道了' });
    await expect(tip).toBeVisible();
    await expect(page.locator('canvas').first()).toBeVisible();
    await page.waitForTimeout(500);
    await expect(distance).toHaveText('0');
    await tip.tap();
    await expect(distance).not.toHaveText('0');
    const pause = page.getByRole('button', { name: '暫停疾馳' });
    await expect(pause).toBeInViewport({ ratio: 1 });
    await pause.tap();
    const resume = page.getByRole('button', { name: '繼續疾馳' });
    await expect(resume).toBeVisible();
    const stopped = await distance.textContent();
    await page.waitForTimeout(400);
    await expect(distance).toHaveText(stopped);
    await resume.tap();
    await expect(distance).not.toHaveText(stopped);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(resume).toBeVisible();
  });

  test('garage and howto panels open from the start poster', async ({ page }) => {
    await page.goto('./Games/Cyber-Neon-Rush/');
    await page.getByRole('button', { name: '操作教學' }).click();
    await expect(page.getByRole('dialog', { name: '操作教學' })).toBeVisible();
    await page.getByRole('button', { name: '知道了' }).click();
    await expect(page.getByRole('dialog', { name: '操作教學' })).toHaveCount(0);

    await page.getByRole('button', { name: /車庫與任務/ }).click();
    await expect(page.getByRole('dialog', { name: '車庫與任務' })).toBeVisible();
    await page.getByRole('button', { name: '返回選單' }).click();
    await expect(page.getByRole('dialog', { name: '車庫與任務' })).toHaveCount(0);
  });
});
