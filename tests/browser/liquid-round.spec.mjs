import { expect, test } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && !['*', 'full'].includes(filter.toLowerCase()) && !filter.split(/[\s,]+/).includes('Mystery-Liquid-Sort')), 'selective CI');

async function openStage(page, isMobile, stage, progress) {
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(saved => {
    localStorage.setItem('mls-howto-seen', '1');
    if (saved) localStorage.setItem('mls-mechanism-pack-v1', JSON.stringify(saved));
  }, progress);
  await page.goto('./Games/Mystery-Liquid-Sort/');
  const press = async name => {
    const button = page.getByRole('button', { name, exact: true });
    await (isMobile ? button.tap() : button.click());
  };
  await press('機制挑戰');
  await press(stage);
  const pour = async (source, target) => {
    await press('試管 ' + source);
    await press('試管 ' + target);
  };
  return { press, pour, tubes: page.locator('.mls-racks [aria-label^="試管 "]') };
}

test('liquid: a paid hint is reusable, delivery undoes with the pour and six pours earn three stars', async ({ page, isMobile }) => {
  const { press, pour, tubes } = await openStage(page, isMobile, '封鎖初見');
  const coins = page.locator('.mls-coins');
  await press('揭開');
  await expect(coins).toHaveText('1200');
  await press('提示');
  await expect(page.getByText('已選試管 1，請點試管 4')).toBeInViewport();
  await press('提示');
  await expect(coins).toHaveText('1175');
  await press('試管 4');
  await pour(2, 1);
  await pour(2, 4);
  await pour(1, 2);
  await expect(tubes).toHaveCount(3);
  await expect(page.getByText('4步', { exact: true }).first()).toBeVisible();
  await press('復原');
  await expect(tubes).toHaveCount(4);
  await expect(page.getByRole('button', { name: '試管 3，尚未解鎖' })).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await press('重新開始');
  await pour(1, 4);
  await pour(2, 1);
  await pour(2, 4);
  await pour(1, 2);
  await expect(tubes).toHaveCount(3);
  await pour(1, 2);
  await pour(2, 3);
  await expect(page.getByText('★★★', { exact: true })).toBeVisible();
  const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('mls-mechanism-pack-v1')));
  expect(progress.bestMoves['block-intro']).toBe(6);
  expect(progress.bestStars['block-intro']).toBe(3);
  expect(progress.clearedCount).toBe(1);
});

test('liquid: retry a failed order and win on the last permitted pour', async ({ page, isMobile }) => {
  // An earlier three-star run should not change this attempt's one-star rating.
  const { press, pour, tubes } = await openStage(page, isMobile, '封鎖限步', {
    clearedCount: 5, bestMoves: { 'block-limit': 6 }, bestStars: { 'block-limit': 3 },
  });
  const spend = async count => {
    for (let i = 0; i < count; i++) await pour(i % 2 ? 5 : 4, i % 2 ? 4 : 5);
  };
  await pour(1, 4);
  await spend(11);
  await expect(page.getByText('挑戰失敗', { exact: true })).toBeVisible();
  await press('再來一局 (Space / Enter / R)');
  await expect(page.getByText('剩餘步數 12')).toBeVisible();
  await pour(1, 4);
  await spend(6);
  await pour(2, 1);
  await pour(2, 4);
  await pour(1, 2);
  await expect(tubes).toHaveCount(4);
  await pour(1, 2);
  await expect(page.getByText('剩餘步數 1', { exact: true })).toBeVisible();
  await pour(2, 3);
  await expect(page.getByText('完成訂單！', { exact: true })).toBeVisible();
  await expect(page.getByText('★☆☆', { exact: true })).toBeVisible();
  await expect(page.locator('.result-overlay__stars')).toBeHidden();
  const previousBest = await page.evaluate(() => JSON.parse(localStorage.getItem('mls-mechanism-pack-v1')));
  expect(previousBest.bestStars['block-limit']).toBe(3);
  expect(previousBest.bestMoves['block-limit']).toBe(6);
});
