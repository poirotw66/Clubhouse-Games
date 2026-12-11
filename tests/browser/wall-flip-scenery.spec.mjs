import { test, expect } from '@playwright/test';

const filter = process.env.CI_GAME_FILTER?.trim();
test.skip(!!filter && !['full', '*', 'Wall-Flip'].some(id => filter.split(/[\s,]+/).includes(id)), 'selective CI');

for (const mode of ['2d', '3d']) {
  test('wall-flip scenery: ' + mode + ' previews, locks, and shuffles on retry', async ({ page }) => {
    test.setTimeout(90000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(mode => localStorage.setItem('wallflip.viewMode', mode), mode);
    await page.goto('./Games/Wall-Flip/' + (mode === '3d' ? 'index-3d.html' : ''));
    const select = page.locator('.wf-scene-select');
    const scene = () => page.locator('body').getAttribute('data-scenery');
    const launch = page.locator('.wf-launch-action button').first();
    for (const id of ['city', 'alpine', 'canyon']) {
      await select.selectOption(id);
      await expect.poll(scene).toBe(id);
      await expect(launch).toBeVisible();
    }
    await launch.click();
    await expect(page.getByTestId('flight-coach')).toBeVisible();
    await page.keyboard.press('r');
    expect(await scene()).toBe('canyon');
    await page.locator(mode === '3d' ? '#btnToTitle3d' : '#btnToTitle').click();
    await expect(select).toBeVisible();
    await select.selectOption('alpine');
    await launch.click();
    await expect(page.getByTestId('flight-coach')).toBeVisible();
    expect(await scene()).toBe('alpine');
    await page.reload();
    await expect(select).toHaveValue('alpine');
    await select.selectOption('shuffle');
    const preview = await scene();
    await launch.click();
    await expect(page.getByTestId('flight-coach')).toBeVisible();
    expect(await scene()).toBe(preview);
    await page.keyboard.press('r');
    await expect.poll(scene).not.toBe(preview);
    expect(errors).toEqual([]);
  });
}
