import { test, expect } from '@playwright/test';

test('highlight reel plays the six featured challenges in order, releases media and restores focus', async ({ page }) => {
  test.setTimeout(65000);
  const requests = [];
  page.on('request', request => {
    if (request.url().endsWith('.webm')) requests.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const reel = page.locator('[data-reel]');
  await expect(reel).toHaveCount(6);
  const start = page.getByRole('button', { name: '連播六段' });
  await start.scrollIntoViewIfNeeded();
  expect(requests).toHaveLength(0);
  await start.click();
  const dialog = page.locator('#game-preview');
  const video = dialog.locator('video');
  const folders = ['Brick-Kart-Racing', 'Roguelike-Snake', 'Big-Two', 'Sailing', 'Block-the-smash', 'Clockwork-Keep'];
  for (const [i, folder] of folders.entries()) {
    await expect(video).toHaveAttribute('src', 'assets/previews/' + folder + '.webm');
    await expect(dialog.locator('.hall-play')).toHaveAttribute('href', './Games/' + folder + '/');
    await expect(dialog.locator('.reel-controls')).toContainText((i + 1) + ' / 6');
    await expect.poll(() => video.evaluate(el => el.currentTime)).toBeGreaterThan(0);
    // Let the browser dispatch the real ended event after decoding the tail.
    await video.evaluate(el => { el.currentTime = el.duration - .18; });
  }
  await expect.poll(() => video.evaluate(el => el.ended)).toBe(true);
  await dialog.getByRole('button', { name: '上一段' }).click();
  await expect(dialog).toContainText('拍面慢放');
  await dialog.getByRole('button', { name: '下一段' }).click();
  await expect(dialog).toContainText('鐘樓攻防');
  await page.keyboard.press('Escape');
  await expect(video).not.toHaveAttribute('src');
  await expect(start).toBeFocused();
  await reel.nth(2).click();
  await expect(dialog).toContainText('金雀盃');
  await expect(video).toHaveJSProperty('loop', true);
});

test('collection filters keep keyboard focus, game volume and available titles in sync', async ({ page }) => {
  await page.goto('./');
  const cards = page.locator('.flagship-card:visible');
  for (const shelf of ['2', '1', '3', 'all']) {
    await page.locator('[data-shelf="' + shelf + '"]').click();
    await expect(cards).toHaveCount(shelf === 'all' ? 18 : 6);
    if (shelf !== 'all') await expect(cards.first()).toHaveAttribute('data-edition', shelf);
    await page.keyboard.press('ArrowDown');
    await expect(cards.first()).toHaveClass(/is-matrix-focused/);
    await page.keyboard.press('Escape');
  }
  const level = page.getByRole('slider', { name: '鎮館遊戲音量' });
  await level.press('Home');
  await expect(level).toHaveAttribute('aria-valuetext', '靜音');
  await level.press('ArrowRight');
  await page.reload();
  await expect(level).toHaveValue('5');
  await expect(page.locator('.sound-toggle')).toHaveAttribute('aria-pressed', 'false');
});

test('highlight reel preserves the still and game link when the clip cannot load', async ({ page }) => {
  await page.route('**/assets/previews/Big-Two.webm', route => route.abort());
  await page.goto('./');
  await page.locator('[data-reel="Big-Two"]').click();
  const dialog = page.locator('#game-preview');
  await expect(dialog.locator('img')).toBeVisible();
  await expect(dialog.locator('.hall-play')).toHaveAttribute('href', './Games/Big-Two/');
  await dialog.getByRole('button', { name: '下一段' }).click();
  await expect.poll(() => dialog.locator('video').evaluate(el => el.currentTime)).toBeGreaterThan(0);
});

test('reel skips unavailable footage and the volume control reports storage errors', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse:game-volume', 'invalid');
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'clubhouse:game-volume') throw new DOMException('Unavailable', 'QuotaExceededError');
      return save.call(this, key, value);
    };
  });
  await page.route('**/assets/previews/Brick-Kart-Racing.webm', route => route.abort());
  await page.goto('./');
  const level = page.getByRole('slider', { name: '鎮館遊戲音量' });
  await expect(level).toHaveValue('100');
  await level.press('Home');
  await expect(level).toHaveValue('100');
  await expect(page.locator('.hall-notice')).toContainText('無法儲存音量');
  await page.getByRole('button', { name: '連播六段' }).click();
  await expect(page.locator('#game-preview video')).toHaveAttribute('src', 'assets/previews/Roguelike-Snake.webm');
});
