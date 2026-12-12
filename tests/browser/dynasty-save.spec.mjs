import { test, expect } from '@playwright/test';

test('Dynasty preserves a decision through menu, reload and cancelled replacement', async ({page}) => {
  const filter = (process.env.CI_GAME_FILTER || '').trim();
  test.skip(!!filter && !/^(full|\*)$/i.test(filter) && !filter.split(/[\s,]+/).includes('Dynasty'), 'selective CI');
  const button = name => page.getByRole('button', {name});
  const stored = () => page.evaluate(() => localStorage.getItem('clubhouse:dynasty:save'));
  await page.goto('./Games/Dynasty/?seed=dyn2026a');
  await button(/知道了/).click();
  await button(/接下總管職務/).click();
  const initial = await stored();
  expect(initial).toBeTruthy();
  await page.keyboard.press('1');
  await expect.poll(stored).not.toBe(initial);
  const save = JSON.parse(await stored());
  // Loading a report without a highlight normalizes that field to null.
  if (save.report) save.report.highlight ??= null;
  await button(/回到主選單/).click();
  await expect(button(/繼續上次的任期/)).toBeInViewport();
  await page.reload();
  await expect(button(/繼續上次的任期/)).toBeVisible();
  page.once('dialog', dialog => dialog.dismiss());
  await button(/接下總管職務/).click();
  await button(/繼續上次的任期/).click();
  const quit = button(/放棄目前進度/);
  await expect(quit).toBeVisible();
  expect(JSON.parse(await stored())).toEqual(save);
  page.once('dialog', dialog => dialog.dismiss());
  await quit.click();
  expect(JSON.parse(await stored())).toEqual(save);
  page.once('dialog', dialog => dialog.accept());
  await quit.click();
  await expect(button(/接下總管職務/)).toBeVisible();
  expect(await stored()).toBeNull();
  await expect(button(/繼續上次的任期/)).toHaveCount(0);
});

test('Dynasty replaces a free save with a challenge only after confirmation', async ({page}) => {
  const filter = (process.env.CI_GAME_FILTER || '').trim();
  test.skip(!!filter && !/^(full|\*)$/i.test(filter) && !filter.split(/[\s,]+/).includes('Dynasty'), 'selective CI');
  const button = name => page.getByRole('button', {name});
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('clubhouse:dynasty:save')));
  await page.goto('./Games/Dynasty/?seed=dyn2026a');
  await button(/知道了/).click();
  await button(/接下總管職務/).click();
  await button(/回到主選單/).click();
  await button(/開啟生涯挑戰/).click();
  page.once('dialog', dialog => dialog.accept());
  await button(/繼續生涯挑戰/).click();
  await expect(button(/放棄目前進度/)).toBeVisible();
  const challenge = await stored();
  expect(challenge.challengeId).toBeTruthy();
  await button(/回到主選單/).click();
  await page.goto('./Games/Dynasty/?seed=another');
  await button(/繼續上次的任期/).click();
  await expect(button(/放棄目前進度/)).toBeVisible();
  expect(new URL(page.url()).searchParams.get('seed')).toBe(challenge.seedCode);
  expect((await stored()).challengeId).toBe(challenge.challengeId);
});
