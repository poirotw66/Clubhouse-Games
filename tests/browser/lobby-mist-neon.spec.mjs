import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && message.location().url.startsWith(new URL(baseURL).origin)) {
      errors.push(message.text());
    }
  });
  page.__runtimeErrors = errors;
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
    route.fulfill({ body: '', contentType: 'text/css' }),
  );
});

test.afterEach(async ({ page }) => {
  expect(page.__runtimeErrors, 'browser runtime / asset errors').toEqual([]);
});

test('lobby mist-neon stage mounts and respects juice fx off', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#dream-bg')).toBeVisible();
  await expect(page.locator('[data-lobby-sweep]')).toHaveCount(1);
  await expect(page.locator('[data-lobby-mesh]')).toHaveCount(1);
  await expect(page.locator('[data-hero-stage]')).toBeVisible();
  await expect(page.locator('.neon-tube')).toBeVisible();
  await expect(page.locator('.hero-prop')).toHaveCount(4);
  await expect(page.locator('#lobby-fx')).toHaveCount(1);
  await expect(page.locator('.dream-orb')).toHaveCount(3);
  await expect(page.locator('html')).toHaveAttribute('data-juice-fx', /^(full|low|off)$/);

  await page.addInitScript(() => {
    localStorage.setItem('clubhouse:juice', JSON.stringify({ haptics: true, fx: 'off' }));
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-juice-fx', 'off');
  // Canvas stays in DOM but CSS hides it when fx is off.
  await expect(page.locator('#lobby-fx')).toBeHidden();
  await expect(page.locator('.neon-tube')).toBeVisible();
});

test('lobby mist-neon respects prefers-reduced-motion', { tag: '@mobile-smoke' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-juice-fx', 'off');
  await expect(page.locator('#lobby-fx')).toBeHidden();
  // Core menu chrome must remain usable.
  await expect(page.locator('#game-search')).toBeVisible();
  await expect(page.locator('.game-tile').first()).toBeVisible();
});

test('lobby search still works under mist-neon chrome', async ({ page }) => {
  await page.goto('./');
  await page.locator('#game-search').fill('記憶配對');
  await expect(page.locator('.game-tile:visible')).toHaveCount(1);
  await page.locator('#search-clear').click();
  await expect(page.locator('#game-search')).toHaveValue('');
});

test('spotlight keeps pagination focus and waits until both focus and hover leave', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  await page.goto('./');

  const spotlight = page.locator('#hero-spotlight');
  const pips = spotlight.getByRole('tab');
  const next = spotlight.locator('#spotlight-next');
  const play = spotlight.locator('#spotlight-play-link');
  const outside = page.locator('#game-search');
  const secondPip = pips.nth(1);
  const secondPipNode = await secondPip.elementHandle();
  const initialHref = await play.getAttribute('href');

  await secondPip.focus();
  await page.keyboard.press('Space');
  await page.clock.runFor(121);
  await expect(secondPip).toBeFocused();
  await expect(secondPip).toHaveAttribute('aria-selected', 'true');
  expect(await secondPip.evaluate((node, original) => node === original, secondPipNode)).toBe(true);
  await expect(play).not.toHaveAttribute('href', initialHref);

  await next.focus();
  await page.clock.runFor(6_200);
  await expect(secondPip).toHaveAttribute('aria-selected', 'true');

  // Model hover independently of focus, including browsers without a mouse.
  await spotlight.dispatchEvent('mouseenter');
  await outside.focus();
  await page.clock.runFor(6_200);
  await expect(secondPip).toHaveAttribute('aria-selected', 'true');

  await play.focus();
  await spotlight.dispatchEvent('mouseleave');
  await page.clock.runFor(6_200);
  await expect(secondPip).toHaveAttribute('aria-selected', 'true');

  await outside.focus();
  const secondHref = await play.getAttribute('href');
  await page.clock.runFor(6_000);
  await expect(pips.nth(2)).toHaveAttribute('aria-selected', 'true');
  const thirdHref = await play.getAttribute('href');
  expect(thirdHref).not.toBe(secondHref);
  await play.focus();
  await page.clock.runFor(120);
  await expect(play).toHaveAttribute('href', thirdHref);
});

test('lobby caches FX settings and refreshes after same-page, cross-page and motion changes', async ({ page, context }) => {
  await page.addInitScript(() => {
    window.juiceReads = 0;
    const getItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'clubhouse:juice') window.juiceReads += 1;
      return getItem.call(this, key);
    };
  });
  await page.goto('./');

  const html = page.locator('html');
  const canvas = page.locator('#lobby-fx');
  await expect(html).toHaveAttribute('data-juice-fx', 'full');
  const initialReads = await page.evaluate(() => window.juiceReads);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => window.juiceReads)).toBe(initialReads);

  await page.evaluate(() => {
    const settings = { haptics: true, fx: 'low' };
    localStorage.setItem('clubhouse:juice', JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('clubhouse:juice-change', { detail: settings }));
  });
  await expect(html).toHaveAttribute('data-juice-fx', 'low');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(html).toHaveAttribute('data-juice-fx', 'off');
  await expect(canvas).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(html).toHaveAttribute('data-juice-fx', 'low');
  await expect(canvas).toBeVisible();

  const other = await context.newPage();
  await other.goto(page.url());
  await other.evaluate(() => localStorage.setItem('clubhouse:juice', JSON.stringify({ fx: 'off' })));
  await expect(html).toHaveAttribute('data-juice-fx', 'off');
  await expect(canvas).toBeHidden();
  await other.evaluate(() => localStorage.clear());
  await expect(html).toHaveAttribute('data-juice-fx', 'full');
  await expect(canvas).toBeVisible();
});
