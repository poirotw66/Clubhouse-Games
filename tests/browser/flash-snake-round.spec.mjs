import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const includes = game => !filter || filter === '*' || filter.toLowerCase() === 'full' ||
  filter.split(/[\s,]+/).includes(game);

async function openDaily(page, isMobile, game, key, prior) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-11-19T15:58:00Z') });
  // Start just before midnight in Taipei and finish after midnight.
  await page.clock.pauseAt(new Date('2026-11-19T15:59:59Z'));
  await page.addInitScript(({ key, prior }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ dailyRecords: [prior] }));
  }, { key, prior });
  await page.goto('./Games/' + game + '/');
  const press = (name, root = page) => {
    const button = root.getByRole('button', { name, exact: true });
    return isMobile ? button.tap() : button.click();
  };
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
  return { press, read, result: page.getByRole('dialog') };
}

test('Instant Flash counts the final miss and preserves earlier daily wins across retries', async ({ page, isMobile }) => {
  test.skip(!includes('Instant-Flash'), 'selective CI');
  const prior = { date: '2026-11-19', won: true, bestReactionMs: 51, rank: 'A' };
  const { press, read, result } = await openDaily(page, isMobile, 'Instant-Flash', 'clubhouse-instant-flash-ladder', prior);
  await press(/每日對決/);
  const health = page.getByLabel('剩餘體力');
  const lose = async () => {
    await expect(health).toHaveText('100');
    for (let i = 0; i < 60 && !(await result.isVisible()); i++) await page.clock.fastForward(600);
    await expect(result).toContainText('敗給');
    await expect(result.locator('dl div').filter({ has: page.getByText('失誤', { exact: true }) }).locator('dd')).toHaveText('4');
  };
  await lose();
  await expect(result).toContainText('每日對決 · 2026-11-19 · 連勝 1');
  expect((await read()).dailyRecords).toEqual([prior]);
  if (isMobile) await press(/^再挑戰/);
  else await page.keyboard.press('r');
  await expect(result).toBeHidden();
  await lose();
  await expect(result).toContainText('每日對決 · 2026-11-20 · 連勝 1');
  const ladder = await read();
  expect(ladder.dailyRecords).toEqual([prior, { date: '2026-11-20', won: false, bestReactionMs: null, rank: 'C' }]);
  expect(Object.values(ladder.opponentBests).reduce((sum, row) => sum + row.losses, 0)).toBe(2);
  await press('回到主選單', result);
  await expect(page.getByRole('button', { name: /每日對決/ })).toBeVisible();
});

test('Roguelike Snake replays the same daily map and returns to today without replacing the best', async ({ page, isMobile }) => {
  test.skip(!includes('Roguelike-Snake'), 'selective CI');
  const prior = { date: '20261119', cleared: true, score: 8000, floor: 5 };
  const { press, read, result } = await openDaily(page, isMobile, 'Roguelike-Snake', 'clubhouse:roguelike-snake:best', prior);
  await press('開始今日挑戰');
  const arena = page.locator('[data-seed]');
  const lose = async () => {
    await expect(arena).toHaveAttribute('data-seed', prior.date);
    await expect(page.getByLabel('生命 3/3')).toBeVisible();
    if (isMobile) await press('向右');
    else await page.keyboard.press('ArrowRight');
    for (let i = 0; i < 90 && !(await result.isVisible()); i++) await page.clock.fastForward(200);
    await expect(result).toContainText('今日挑戰結束');
    await expect(result).toContainText('20261119 最佳 8000 分・連勝 1 天');
    await expect(result.getByRole('button', { name: '複製分享結果' })).toBeVisible();
    expect((await read()).dailyRecords).toEqual([prior]);
  };
  await lose();
  if (isMobile) await press('原地圖再試');
  else await page.keyboard.press('r');
  await expect(result).toBeHidden();
  await lose();
  await press('回到主選單', result);
  await press('開始今日挑戰');
  await expect(arena).toHaveAttribute('data-seed', '20261120');
});
