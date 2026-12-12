import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && filter !== '*' && filter.toLowerCase() !== 'full' &&
  !filter.split(/[\s,]+/).includes('Memory-Match')), 'selective CI');

async function openBoard(page, isMobile, sprint = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.addInitScript(() => {
    // Leave every pair adjacent in the shuffle, including after a retry.
    Math.random = () => 0.9999;
  });
  await page.goto('./Games/Memory-Match/');
  const activate = locator => isMobile ? locator.tap() : locator.click();
  const button = name => page.getByRole('button', { name, exact: true });
  await activate(button('關閉提示'));
  await activate(button(/^設定 ·/));
  await page.clock.pauseAt(new Date(Date.now() + 2000));
  await activate(button('簡單 · 6 對'));
  if (sprint) await activate(button('衝刺 45s'));

  const cards = page.locator('[data-mm-grid] .mm-card');
  const matched = page.locator('[data-mm-grid] .mm-card.is-matched');
  const showing = page.locator('[data-mm-grid] .mm-card.is-flipped:not(.is-matched)');
  const result = page.getByRole('dialog');
  const hud = label => page.locator('.mm-hud__cell').filter({ hasText: label }).locator('.mm-hud__value').first();
  const stat = label => result.locator('.result-overlay__stat').filter({ hasText: label }).locator('dd');
  const records = () => page.evaluate(() => JSON.parse(localStorage.getItem('clubhouse-memory-match-best')));
  const flip = i => activate(cards.nth(i));
  const match = async i => {
    await flip(i * 2);
    await flip(i * 2 + 1);
    await page.clock.runFor(500);
    await expect(matched).toHaveCount((i + 1) * 2);
  };
  const retry = async () => {
    if (isMobile) await activate(button(/再玩一局/));
    else await page.keyboard.press('r');
    await expect(result).toHaveCount(0);
    await expect(matched).toHaveCount(0);
    await expect(showing).toHaveCount(0);
    await expect(hud('翻牌')).toHaveText('0');
    await expect(hud('分數')).toHaveText('0');
  };
  await expect(cards).toHaveCount(12);
  return { activate, button, cards, showing, result, hud, stat, records, flip, match, retry };
}

test('memory match handles misses and hints, then saves only an unassisted best', async ({ page, isMobile }) => {
  test.setTimeout(75000);
  const { activate, button, cards, showing, result, hud, stat, records, flip, match, retry } =
    await openBoard(page, isMobile);
  const hint = button('提示');
  await flip(0);
  await expect(hint).toBeDisabled();
  if (isMobile) await flip(2);
  else {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(cards.nth(2)).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(showing).toHaveCount(2);
  await expect(cards.nth(3)).toBeDisabled();
  await page.clock.runFor(800);
  await expect(showing).toHaveCount(0);
  await expect(hud('翻牌')).toHaveText('1');
  await expect(hud('連擊')).toHaveText('0');
  await activate(hint);
  await expect(showing).toHaveCount(2);
  await expect(hint).toBeDisabled();
  await page.clock.runFor(950);
  await expect(showing).toHaveCount(0);
  await expect(hud('翻牌')).toHaveText('1');
  for (let i = 0; i < 6; i++) await match(i);
  await expect(stat('記憶模式')).toHaveText('輔助提示（不計紀錄）');
  await expect(stat('翻牌次數')).toHaveText('7');
  expect(await records()).toBeNull();

  await retry();
  for (let i = 0; i < 6; i++) await match(i);
  await expect(result.getByText('新紀錄', { exact: true })).toBeVisible();
  await expect(stat('翻牌次數')).toHaveText('6');
  await expect(stat('連擊分數')).toHaveText('2100');
  const saved = await records();
  expect(saved).toMatchObject({ '6': 6, 'score-classic-classic-6': 2100 });
  await retry();
  for (let i = 0; i < 6; i++) await match(i);
  await expect(result).toBeVisible();
  await expect(result.getByText('新紀錄', { exact: true })).toHaveCount(0);
  expect(await records()).toEqual(saved);
});

test('memory sprint uses the final flip time and settles only once at the deadline', async ({ page, isMobile }) => {
  test.setTimeout(75000);
  const { result, stat, records, hud, match, retry, flip } = await openBoard(page, isMobile, true);
  for (let i = 0; i < 5; i++) await match(i);
  await page.clock.runFor(42400);
  await expect(hud('剩餘')).toHaveText('1s');
  await match(5);
  await expect(result).toHaveCount(1);
  await expect(result.getByRole('heading', { name: '全部配對！' })).toBeVisible();
  await expect(stat('用時')).toHaveText('44s');
  const best = await records();
  expect(best['sprint-6']).toBe(44);
  await retry();
  await expect(hud('剩餘')).toHaveText('45s');
  await page.clock.runFor(44900);
  await flip(0);
  await flip(1);
  await page.clock.runFor(200);
  await expect(hud('剩餘')).toHaveText('0s');
  await expect(result).toHaveCount(0);
  await page.clock.runFor(600);
  await expect(result).toHaveCount(1);
  await expect(result.getByRole('heading', { name: '時間到' })).toBeVisible();
  await expect(stat('已配對')).toHaveText('1');
  await expect(stat('分數')).toHaveText('100');
  expect(await records()).toEqual(best);
});
