import { expect, test } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && !['*', 'full'].includes(filter.toLowerCase()) && !filter.split(/[\s,]+/).includes('Coin-Cascade')), 'selective CI');

test('coin-cascade: settle a full challenge, retry without a queued coin and reload its best score', async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  if (isMobile) await page.setViewportSize({width:360, height:780});
  const press = locator => isMobile ? locator.tap() : locator.click();
  const advance = async frames => {
    for (let i = 0; i < frames; i++) await page.clock.fastForward(125);
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const start = new Date('2026-03-03T12:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 5000));
  await page.goto('./Games/Coin-Cascade/');
  const modes = page.getByRole('button', { name: /^挑戰／模式包/ });
  await press(modes);
  await press(page.getByRole('button', { name: '開始第一關' }));
  const canvas = page.locator('canvas[aria-label="幣潮台面"]');
  const credits = page.locator('.cc-hud .cc-hud-chip').filter({ hasText: /^投幣\s*\d+$/ }).locator('b');
  await expect(credits).toHaveText('100');
  await press(page.locator('.cc-fiend-chip'));
  await page.keyboard.press('3');
  await press(canvas);
  await advance(2);
  await expect(credits).toHaveText('94');
  await press(canvas);
  await advance(2);
  await expect(credits).toHaveText('94');

  const retry = page.getByRole('button', { name: '再挑戰' });
  for (let i = 0; i < 30 && !await retry.isVisible(); i++) {
    await advance(7);
    if (await credits.textContent() === '0' || await retry.isVisible()) break;
    await press(canvas);
  }
  await advance(35);
  await expect(retry).toBeInViewport();
  await expect(page.getByText('新紀錄', { exact: true })).toBeVisible();
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('coin-cascade:meta-v1')));
  const saved = await progress();
  expect(saved.tokens).toBeGreaterThan(0);
  await expect(page.getByRole('dialog')).toContainText('+' + saved.tokens + ' 潮幣');
  expect(saved.tableBest.classic).toBeGreaterThan(0);
  await page.keyboard.press('p');
  await expect(page.locator('.cc-pause-card')).toBeHidden();
  await press(retry);
  await advance(3);
  await expect(credits).toHaveText('100');
  expect(await progress()).toEqual(saved);
  await page.reload();
  await press(modes);
  const first = page.getByRole('dialog').getByRole('button').filter({ hasText: '1. 分數入門' });
  await expect(first).toContainText('最佳 ' + saved.tableBest.classic.toLocaleString('zh-Hant'));
});
