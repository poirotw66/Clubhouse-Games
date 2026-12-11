import { test, expect } from '@playwright/test';

test('double-threat practice hides solutions until a win and continues on a different board', async ({ page }) => {
  await page.goto('./Games/Connect-Four/');
  await page.getByRole('button', { name: /^謎題 / }).click();
  await page.getByRole('button', { name: /雙殺兩步/ }).click();

  const board = page.locator('[data-c4-board]');
  const result = page.getByRole('dialog');
  const review = result.getByRole('table', { name: '雙威脅複盤棋面' });
  const playColumn = (column) => board.getByRole('button', { name: `投入第 ${column} 欄` }).click();
  const cell = (row, col) => board.locator(`[data-c4-cell="${row},${col}"]`);
  const storageKey = 'clubhouse:connect-four:puzzles:v1';

  await expect(page.getByRole('heading', { name: /第 1 \/ 2 題/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '提示', exact: true })).toHaveCount(0);
  await page.keyboard.press('h');
  await expect(board.locator('.c4-threat-laser, .ring-emerald-400')).toHaveCount(0);
  await expect(result).toHaveCount(0);

  await playColumn(1);
  await expect(result).toContainText('試著讓第一手同時留下兩個');
  await result.getByText('看剛才的棋局').click();
  await expect(result.getByRole('table', { name: '落子前的棋面' })).toBeVisible();
  await expect(result).toContainText('你選了第 1 欄');
  await expect(review).toHaveCount(0);
  await result.getByRole('button', { name: /再試一次/ }).click();
  await playColumn(4);
  await expect(cell(5, 0).locator('.c4-token-yellow')).toBeVisible();
  await expect(board.locator('.c4-threat-laser, .ring-emerald-400')).toHaveCount(0);
  await playColumn(5);
  await expect(result).toBeVisible();
  await expect(result).toContainText('你的第一手');
  await expect(result).toContainText('第 4 欄');
  await expect(result).toContainText('第 1 欄（從底數第 1 格）、第 5 欄（從底數第 1 格）');
  await expect(review.getByRole('cell', { name: '紅子，第一手', exact: true })).toHaveCount(1);
  await expect(review.getByRole('cell', { name: '空格，可立即連四', exact: true })).toHaveCount(2);
  await expect(result).not.toContainText('第 0 欄');
  await result.getByRole('button', { name: '擋第 1 欄' }).click();
  await expect(result).toContainText('紅方仍能在第 5 欄連四');
  await expect(review.getByRole('cell', { name: '黃子，防守' })).toHaveCount(1);
  await result.getByRole('button', { name: '擋第 5 欄' }).click();
  await expect(result).toContainText('紅方仍能在第 1 欄連四');
  await expect(review.getByRole('cell', { name: '空格，可立即連四' })).toHaveCount(1);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key))?.['p04-fork-2'], storageKey)).toBeUndefined();

  await result.getByRole('button', { name: /換盤練習/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /第 2 \/ 2 題/ })).toBeVisible();
  await expect(result).toHaveCount(0);
  await expect(cell(5, 0).locator('.c4-token-red')).toBeVisible();
  await playColumn(7);
  await expect(cell(4, 4).locator('.c4-token-yellow')).toBeVisible();
  await expect(board.locator('.c4-threat-laser, .ring-emerald-400')).toHaveCount(0);
  await playColumn(7);
  await expect(result).toContainText('第 5 欄（從底數第 2 格）、第 7 欄（從底數第 5 格）');
  await expect(review.getByRole('cell', { name: '紅子，第一手', exact: true })).toHaveCount(1);
  await expect(review.getByRole('cell', { name: '空格，可立即連四', exact: true })).toHaveCount(2);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key))?.['p04-fork-2']?.solved, storageKey)).toBe(true);
  await page.keyboard.press('r');
  await expect(page.getByRole('button', { name: '提示', exact: true })).toBeVisible();
  await expect(result).toHaveCount(0);
});
