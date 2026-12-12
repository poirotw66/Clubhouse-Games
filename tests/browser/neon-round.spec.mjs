import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && filter !== '*' && filter.toLowerCase() !== 'full' &&
  !filter.split(/[\s,]+/).includes('Cyber-Neon-Rush')), 'selective CI');

test('neon rush records one crash, then restarts in the clear centre lane', async ({ page, isMobile }) => {
  test.setTimeout(90000);
  if (isMobile) await page.setViewportSize({width: 360, height: 780});
  const press = async name => {
    const button = page.getByRole('button', { name });
    if (isMobile) await button.tap();
    else await button.click();
  };
  // Keep the opening obstacles on the right, with distinct random IDs for Three.js.
  await page.addInitScript(() => {
    const random = Math.random;
    Math.random = () => 0.6 + random() * 0.02;
  });
  await page.goto('./Games/Cyber-Neon-Rush/');
  await press('狂飆');
  await press('開始疾馳');
  await press('知道了');
  if (isMobile) {
    await press('右切道');
    await press('衝刺');
  } else {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
  }

  const cell = label => page.locator('.score-cell').filter({ hasText: label }).locator('.score-value');
  const result = page.getByRole('dialog').filter({ hasText: '再試一次' });
  const stat = label => result.locator('.result-overlay__stat').filter({ hasText: label }).locator('dd');
  await expect(result).toBeVisible({ timeout: 30000 });
  await expect(result.getByRole('heading', { name: '衝撞出局' })).toBeVisible();
  await expect(stat('難度')).toHaveText('狂飆');
  await expect(stat('衝刺')).toHaveText('1');
  const distance = Number(await cell('距離').textContent());
  const score = Number(await cell('分數').textContent());
  expect(distance).toBeGreaterThanOrEqual(70);
  expect(distance).toBeLessThan(72);
  expect(score).toBeGreaterThan(0);
  await expect(stat('距離')).toHaveText(`${distance} m`);
  await expect(stat('分數')).toHaveText(String(score));

  const progress = () => page.evaluate(() => ({
    meta: JSON.parse(localStorage.getItem('cyber-neon-rush:meta-v1')),
    bests: JSON.parse(localStorage.getItem('cyber-neon-rush:bests-v2')),
  }));
  const saved = await progress();
  expect(saved.bests.rush).toEqual({ score, distance });
  expect(saved.bests.normal.score).toBe(0);
  expect(saved.meta).toMatchObject({ totalRuns: 1, lifetimeScore: score, credits: Math.floor(score / 45) });

  await expect(result.getByRole('button', {name: /再試一次/})).toBeInViewport({ratio: 1});
  if (isMobile) await press(/再試一次/);
  else await page.keyboard.press('r');
  await expect(result).toBeHidden();
  await expect(page.getByRole('button', { name: '暫停疾馳' })).toBeVisible();
  await expect.poll(async () => Number(await cell('距離').textContent())).toBeLessThan(distance);
  await expect.poll(async () => Number(await cell('距離').textContent()), { timeout: 30000 }).toBeGreaterThan(75);
  await expect(result).toBeHidden();
  expect(await progress()).toEqual(saved);
});
