import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && filter !== '*' && filter.toLowerCase() !== 'full' &&
  !filter.split(/[\s,]+/).includes('Danmaku-Abyss')), 'selective CI');

test('danmaku keeps the peak after the last hit and restores steering on retry', async ({ page, isMobile }) => {
  test.setTimeout(60000);
  if (isMobile) await page.setViewportSize({width:360, height:780});
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    // Open the fixed Bloom encounter. No player stats or combat timers are changed.
    localStorage.setItem('danmaku-abyss:modes-v1', JSON.stringify({ clearedCount: 9 }));
    localStorage.setItem('danmaku-abyss:howto-seen', '1');

    // The player hitbox is the last circle drawn on the battlefield, even while blinking.
    const arc = CanvasRenderingContext2D.prototype.arc;
    CanvasRenderingContext2D.prototype.arc = function (x, y, ...args) {
      if (this.canvas.getAttribute('aria-label') === '彈幕戰場') window.shipX = x;
      return arc.call(this, x, y, ...args);
    };
  });
  const press = name => {
    const button = page.getByRole('button', { name });
    return isMobile ? button.tap() : button.click();
  };
  await page.goto('./Games/Danmaku-Abyss/');
  await press(/模式.*關卡包/);
  await press('繼續模式關卡包');

  const lives = page.locator('[aria-label="殘機"]');
  const bombs = page.locator('[aria-label="靈擊數"]');
  await expect(lives).toHaveText('殘機 ♥♥♥');
  await expect(lives).toHaveText('殘機 ♥♥', { timeout: 15000 });
  await expect(lives).toHaveText('殘機 ♥', { timeout: 15000 });
  const result = page.getByRole('dialog').filter({ hasText: '再挑戰' });
  await expect(result.getByRole('heading', { name: '被吞沒' })).toBeVisible({ timeout: 15000 });
  const stat = label => result.locator('.result-overlay__stat').filter({ hasText: label }).locator('dd');
  await expect(lives).toHaveText('殘機 —');
  await expect(stat('模式')).toHaveText('符卡・花開');
  await expect(stat('最高倍率')).toHaveText('×1.17');
  await expect(stat('分數')).toHaveText('3,000');
  await expect(result.getByText('新紀錄', { exact: true })).toBeVisible();
  await expect(result.getByRole('button', {name:/再挑戰/})).toBeInViewport({ratio:1});
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('danmaku-abyss:modes-v1')));
  expect(saved.clearedCount).toBe(9);
  expect(saved.bestScore['spell-ember-bloom']).toBe(3000);

  if (isMobile) await press(/再挑戰/);
  else await page.keyboard.press('r');
  await expect(result).toBeHidden();
  await expect(lives).toHaveText('殘機 ♥♥♥');
  await expect(bombs).toHaveText('靈擊 ✦✦');
  await expect(page.locator('.da-hud-chip--mode')).toHaveText('符卡・花開');
  const shipX = () => page.evaluate(() => window.shipX);
  await expect.poll(shipX).toBe(200);

  if (isMobile) {
    const touch = await page.context().newCDPSession(page);
    const field = await page.getByLabel('彈幕戰場').boundingBox();
    const scale = Math.min(field.width / 400, field.height / 600);
    const finger = (id, x) => ({
      id, x: field.x + field.width / 2 + (x - 200) * scale,
      y: field.y + field.height / 2 + 200 * scale,
    });
    const left = finger(1, 105);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [left] });
    await expect.poll(shipX).toBeCloseTo(105, -1);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [left, finger(2, 310)] });
    // Keep the second finger down long enough for incorrect steering to move the ship.
    await page.waitForTimeout(300);
    expect(await shipX()).toBeCloseTo(105, -1);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await touch.detach();
  } else {
    await page.keyboard.down('ArrowLeft');
    await expect.poll(shipX).toBeLessThan(150);
    await page.keyboard.up('ArrowLeft');
  }
});
