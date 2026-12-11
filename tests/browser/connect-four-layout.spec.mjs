import { expect, test } from '@playwright/test';

for (const [width, height] of [[360, 780], [390, 844]]) {
  test(`connect four: first move without scrolling at ${width}`, async ({ page, isMobile }) => {
    test.skip(!isMobile);
    await page.setViewportSize({ width, height });
    await page.goto('./Games/Connect-Four/');
    const board = page.locator('[data-c4-board]');
    await expect(board).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const box = await board.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for (const col of [1, 7, 4]) {
      const button = board.getByRole('button', { name: `投入第 ${col} 欄` });
      const point = await button.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
        return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
      });
      expect(point).toBeTruthy();
      if (col === 4) await page.touchscreen.tap(point.x, point.y);
    }
    const token = board.locator('[data-c4-cell="5,3"] .c4-token-red');
    await expect(token).toBeVisible();
    expect(await page.evaluate(() => scrollY)).toBe(0);
    const settings = page.getByRole('button', { name: '對局設定' });
    await settings.tap();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('棋盤大小').selectOption({ label: '9×7' });
    await dialog.getByText('取消').tap();
    await expect(settings).toBeFocused();
    await expect(token).toBeVisible();
    await settings.tap();
    await dialog.getByLabel('棋盤大小').selectOption({ label: '9×7' });
    await dialog.getByText('套用並開新局').tap();
    await expect(board.getByRole('button', { name: '投入第 9 欄' })).toBeVisible();
    await expect(token).toHaveCount(0);
    await board.getByRole('button', { name: '投入第 9 欄' }).tap();
    await page.getByRole('button', { name: /^謎題 / }).tap();
    await page.getByRole('button', { name: /雙殺兩步/ }).tap();
    await page.getByRole('button', { name: '回到主選單' }).tap();
    await expect(board.locator('[data-c4-cell="6,8"] .c4-token-red')).toBeVisible();
    await expect(board.getByRole('button', { name: '投入第 9 欄' })).toBeEnabled();
  });
}
