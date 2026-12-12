import { test, expect } from '@playwright/test';

async function navigate(page, path) {
  const menu = page.locator('.nav-toggle');
  if (await menu.isVisible()) await menu.click();
  await page.locator('.hall-pages a[href="' + path + '"]').click();
}

test('showcase details play a clip and persist a favorite across pages', {
  tag: ['@smoke', '@mobile-smoke'],
}, async ({ page }) => {
  await page.goto('./lab.html');
  await page.locator('[data-preview="Koi-Koi"] .cover-link').click();
  await expect(page.locator('#detail h1')).toContainText('花牌');
  const clip = page.locator('#detail video');
  await clip.evaluate((video) => video.play());
  await expect.poll(() => clip.evaluate((video) => video.currentTime)).toBeGreaterThan(0);
  await page.locator('[data-media="still"]').click();
  await expect(clip).toBeHidden();
  await expect(page.locator('.detail-still')).toHaveAttribute('src', 'assets/previews/Koi-Koi.webp');
  await page.locator('[data-media="cover"]').click();
  await expect(page.locator('.detail-still')).toHaveAttribute('src', /Koi-Koi-640.webp/);
  await page.locator('#detail .favorite').click();
  await navigate(page, 'library.html');
  await expect(page.locator('#favorites .tile-play')).toHaveAttribute('href', 'Games/Koi-Koi/');
  await page.reload();
  const favorite = page.locator('#favorites .favorite');
  await expect(favorite).toHaveAttribute('aria-pressed', 'true');
  await favorite.click();
  await expect(page.locator('#favorites .library-empty')).toBeVisible();
  await expect(page.locator('#continue')).toBeHidden();
});

test('card previews load on demand and respect touch and reduced motion', async ({ page, isMobile }) => {
  const clips = [];
  page.on('request', (req) => { if (req.url().endsWith('.webm')) clips.push(req.url()); });
  await page.goto('./');
  await page.goto('./lab.html');
  const card = page.locator('[data-preview="Koi-Koi"]');
  await card.scrollIntoViewIfNeeded();
  expect(clips).toEqual([]);
  if (!isMobile) {
    await card.hover();
    const video = card.locator('video.playing');
    await expect(video).toBeVisible();
    expect(await video.evaluate((el) => el.muted && el.loop)).toBe(true);
    await page.mouse.move(1, 1);
    await expect(card.locator('video')).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
  const count = clips.length;
  await card.hover();
  // Wait beyond the intentional hover delay to verify no request is scheduled.
  await page.waitForTimeout(550);
  expect(clips).toHaveLength(count);
  await expect(page.locator('.preview-loop')).toHaveCount(0);
});

test('navigation and opt-in sound remain usable at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto('./');
  await expect(page.locator('.nav-toggle svg')).toBeVisible();
  const sound = page.locator('.sound-toggle');
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await navigate(page, 'about.html');
  await expect(page.locator('h1')).toHaveText('製作幕後');
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await sound.click();
  await navigate(page, 'library.html');
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#favorites .library-empty')).toBeVisible();
});

test('unavailable storage, missing titles and failed clips have recoverable fallbacks', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Blocked', 'SecurityError'); },
  }));
  await page.goto('./game.html?id=unknown');
  await expect(page.locator('#catalogue-status')).toContainText('找不到');
  await page.route('**/previews/*.webm', (route) => route.abort());
  await page.goto('./game.html?id=Wall-Flip');
  await expect(page.locator('.detail-still')).toBeVisible();
  await page.locator('.favorite').click();
  await expect(page.locator('.hall-notice')).toContainText('無法儲存');
  await expect(page.locator('.alternate')).toHaveAttribute('href', /Wall-Flip\/index-3d.html/);
});

test('library opens a real saved Every Corner path and keeps recent play separate', async ({ page }) => {
  const games = (process.env.CI_GAME_FILTER || '').trim().split(/[\s,]+/);
  test.skip(!games.some((id) => ['', 'full', '*', 'Every-Corner'].includes(id)), 'selective CI');
  await page.goto('./Games/Every-Corner/');
  await page.getByRole('button', { name: /輕鬆/ }).click();
  await page.locator('#seed-input').fill('pw1');
  await page.getByRole('button', { name: '用這組種子碼開始' }).click();
  const board = page.getByRole('img', { name: /的盤面/ });
  await expect(board).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(board).toHaveAttribute('aria-label', /已走 1 格/);
  await page.goto('./library.html');
  await page.locator('#continue .tile-play').click();
  await page.getByRole('button', { name: '繼續上次那一題' }).click();
  await expect(board).toHaveAttribute('aria-label', /已走 1 格/);
  await page.goto('./library.html');
  await expect(page.locator('#recent-list a')).toHaveAttribute('href', 'Games/Every-Corner/');
  await page.locator('#recent-clear').click();
  await expect(page.locator('#recent-section')).toBeHidden();
  await expect(page.locator('#continue .tile-play')).toBeVisible();
});
