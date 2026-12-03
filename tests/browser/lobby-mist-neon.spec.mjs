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

test('lobby searches introductions and actual same-device modes', async ({ page }) => {
  await page.goto('./');
  const search = page.locator('#game-search');
  const visibleNames = page.locator('.game-tile:visible .tile-name');

  await search.fill('同色四顆消除');
  await expect(visibleNames).toHaveText(['魔法氣泡']);

  for (const query of ['雙人', '兩人', '双人', '两人', '2 人', '2人']) {
    await search.fill(query);
    const matches = await page.locator('.game-tile:visible').evaluateAll((tiles) =>
      tiles.map((tile) => tile.dataset.folder));
    expect(matches).toEqual(['Reversi', 'Checkers', 'Connect-Four', 'Dominoes',
      'Clip-Clop', 'Puyo-Puyo', 'Instant-Flash', 'Astra-train']);
  }

  await search.fill('本机对战');
  await expect(visibleNames).toHaveCount(7);
  await expect(page.locator('[data-folder="Astra-train"]')).toBeHidden();

  await search.fill('1 人');
  await expect(page.locator('[data-folder="Toy-Baseball"]')).toBeVisible();
  await expect(page.locator('[data-folder="Connect-Four"]')).toBeVisible();
});

test('lucky draw stays within the two filtered games, including on reroll', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  await page.goto('./?q=玩具&cat=sports');
  await expect(page.locator('.game-tile:visible')).toHaveCount(2);
  const dialog = page.locator('#roulette-dialog');
  const name = dialog.locator('.roulette-card-name');
  const result = dialog.locator('#roulette-result');
  const launch = dialog.locator('#roulette-launch-btn');
  const possibleNames = /^(玩具拳擊|玩具棒球)$/;
  const possibleHrefs = /^Games\/Toy-(Boxing|Baseball)\/$/;

  await page.locator('#toolbar-lucky-btn').click();
  await expect(dialog).toBeVisible();
  await expect(name).toHaveText(possibleNames);
  await page.clock.runFor(2_500);
  await expect(result).toBeVisible();
  await expect(launch).toHaveAttribute('href', possibleHrefs);
  await page.keyboard.press('r');
  await expect(name).toHaveText(possibleNames);
  await page.clock.runFor(2_500);
  await expect(launch).toHaveAttribute('href', possibleHrefs);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('lucky controls reset empty filters, launch a single result, and draw from the full lobby', async ({ page }) => {
  await page.goto('./?q=no-matching-game&cat=board');
  const hero = page.locator('#hero-lucky-btn');
  const toolbar = page.locator('#toolbar-lucky-btn');
  const search = page.locator('#game-search');
  const dialog = page.locator('#roulette-dialog');
  await expect(hero).toHaveText(/重設篩選/);
  await expect(toolbar).toHaveText(/重設篩選/);
  await hero.click();
  await expect(search).toHaveValue('');
  await expect(page.locator('[data-filter="all"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(toolbar).toHaveText(/好手氣/);
  await expect(hero).toHaveText(/好手氣開局/);
  await hero.click();
  await expect(dialog).toBeVisible();
  await page.locator('#roulette-close').click();

  for (const entry of ['hero', 'toolbar', 'keyboard']) {
    await page.goto('./?q=Connect+Four');
    await expect(hero).toHaveText(/玩《四子棋》/);
    await expect(toolbar).toHaveText(/玩《四子棋》/);
    // Observe the selected route without requiring the destination game to boot.
    await page.route('**/Games/Connect-Four/', (route) =>
      route.fulfill({ body: '<title>Connect Four</title>', contentType: 'text/html' }));
    if (entry === 'hero') await hero.click();
    else if (entry === 'toolbar') await toolbar.click();
    else await page.keyboard.press('r');
    await expect(page).toHaveURL(/\/Games\/Connect-Four\/$/);
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('clubhouse:recent-games'))[0])).toEqual({
      name: '四子棋', href: 'Games/Connect-Four/',
    });
  }
});

test('single-game lucky label fits alongside usable search on narrow phones', async ({ page }) => {
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto('./?q=FreeCell');
    const search = page.locator('#game-search');
    const lucky = page.getByRole('button', { name: '玩《連環新接龍（FreeCell）》', exact: true }).last();
    await expect(lucky).toBeVisible();
    const input = await search.boundingBox();
    const button = await lucky.boundingBox();
    expect(input.width).toBeGreaterThanOrEqual(140);
    expect(button.x + button.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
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

test('flagship showcase renders three curated previews with valid local art and direct play links', async ({ page }) => {
  await page.goto('./');
  const showcase = page.locator('#flagship-showcase');
  await expect(showcase).toBeVisible();
  await expect(showcase.getByRole('heading', { level: 2, name: '鎮館推薦' })).toBeVisible();

  const expected = [
    { folder: 'Cinder-Keep', title: '燼火要塞', href: './Games/Cinder-Keep/', img: /assets\/flagship\/cinder-keep\.(webp|jpg)$/ },
    { folder: 'Clip-Clop', title: '達達馬蹄', href: './Games/Clip-Clop/', img: /assets\/flagship\/clip-clop\.(webp|jpg)$/ },
    { folder: 'Wall-Flip', title: '牆上翻滾', href: './Games/Wall-Flip/', img: /assets\/flagship\/wall-flip\.(webp|jpg)$/ },
  ];

  await expect(showcase.locator('.flagship-card')).toHaveCount(expected.length);
  for (const item of expected) {
    const card = showcase.locator(`.flagship-card[data-flagship="${item.folder}"]`);
    await expect(card).toBeVisible();
    await expect(card.locator('.flagship-name')).toHaveText(item.title);
    const playLink = card.locator('a.flagship-play');
    await expect(playLink).toHaveAttribute('href', item.href);
    const img = card.locator('.flagship-media img');
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
    expect(await img.evaluate((el) => el.currentSrc)).toMatch(item.img);
  }

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

  await page.route('**/Games/Cinder-Keep/', (route) =>
    route.fulfill({ body: '<title>Cinder Keep</title>', contentType: 'text/html' }),
  );
  await showcase.locator('.flagship-card[data-flagship="Cinder-Keep"] a.flagship-play').click();
  await expect(page).toHaveURL(/\/Games\/Cinder-Keep\/$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('clubhouse:recent-games'))[0])).toEqual({
    name: '燼火要塞',
    href: 'Games/Cinder-Keep/',
  });
});
