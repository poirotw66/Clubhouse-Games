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

test('lobby boutique stage mounts and respects juice fx off', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#dream-bg')).toBeVisible();
  await expect(page.locator('#hero-stage')).toBeVisible();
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
  await expect(page.locator('#flagship-showcase')).toBeVisible();
});

test('lobby respects prefers-reduced-motion on gallery and lab', { tag: '@mobile-smoke' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-juice-fx', 'off');
  await expect(page.locator('#lobby-fx')).toBeHidden();
  // Boutique gallery chrome must remain usable.
  await expect(page.locator('#flagship-showcase')).toBeVisible();
  await expect(page.locator('.flagship-card').first()).toBeVisible();

  // Lab chrome must also remain usable under reduced motion.
  await page.goto('./lab.html');
  await expect(page.locator('html')).toHaveAttribute('data-juice-fx', 'off');
  await expect(page.locator('#lobby-fx')).toBeHidden();
  await expect(page.locator('#game-search')).toBeVisible();
  await expect(page.locator('.game-tile').first()).toBeVisible();
});

test('lab search still works under boutique chrome', async ({ page }) => {
  await page.goto('./lab.html');
  await page.locator('#game-search').fill('記憶配對');
  await expect(page.locator('.game-tile:visible')).toHaveCount(1);
  await page.locator('#search-clear').click();
  await expect(page.locator('#game-search')).toHaveValue('');
});

test('lab searches introductions and actual same-device modes', async ({ page }) => {
  await page.goto('./lab.html');
  const search = page.locator('#game-search');
  const visibleNames = page.locator('.game-tile:visible .tile-name');

  await search.fill('傾倒彩色液體');
  await expect(visibleNames).toHaveText(['神秘液體排序']);

  for (const query of ['雙人', '兩人', '双人', '两人', '2 人', '2人']) {
    await search.fill(query);
    const matches = await page.locator('.game-tile:visible').evaluateAll((tiles) =>
      tiles.map((tile) => tile.dataset.folder));
    expect(matches).toEqual(['Checkers', 'Dominoes',
      'Instant-Flash', 'Astra-train']);
  }

  await search.fill('本机对战');
  await expect(visibleNames).toHaveCount(3);
  await expect(page.locator('[data-folder="Astra-train"]')).toBeHidden();

  await search.fill('1 人');
  await expect(page.locator('[data-folder="Fifteen-Puzzle"]')).toBeVisible();
  await expect(page.locator('[data-folder="Checkers"]')).toBeVisible();
});

test('lucky draw stays within the two filtered games, including on reroll', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  await page.goto('./lab.html?q=西洋');
  await expect(page.locator('.game-tile:visible')).toHaveCount(2);
  const dialog = page.locator('#roulette-dialog');
  const name = dialog.locator('.roulette-card-name');
  const result = dialog.locator('#roulette-result');
  const launch = dialog.locator('#roulette-launch-btn');
  const possibleNames = /^(西洋跳棋|西洋骨牌)$/;
  const possibleHrefs = /^Games\/(Checkers|Dominoes)\/$/;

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
  await page.goto('./lab.html?q=no-matching-game&cat=board');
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
    await page.goto('./lab.html?q=Checkers');
    await expect(hero).toHaveText(/玩《西洋跳棋》/);
    await expect(toolbar).toHaveText(/玩《西洋跳棋》/);
    // Observe the selected route without requiring the destination game to boot.
    await page.route('**/Games/Checkers/', (route) =>
      route.fulfill({ body: '<title>Connect Four</title>', contentType: 'text/html' }));
    if (entry === 'hero') await hero.click();
    else if (entry === 'toolbar') await toolbar.click();
    else await page.keyboard.press('r');
    await expect(page).toHaveURL(/\/Games\/Checkers\/$/);
    await expect(dialog).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('clubhouse:recent-games'))[0])).toEqual({
      name: '西洋跳棋', href: 'Games/Checkers/',
    });
  }
});

test('single-game lucky label fits alongside usable search on narrow phones', async ({ page }) => {
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto('./lab.html?q=FreeCell');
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

test('boutique gallery supports keyboard matrix navigation across the 25 curated titles', async ({ page }) => {
  await page.goto('./');
  const cards = page.locator('#flagship-showcase .flagship-card');
  await expect(cards).toHaveCount(25);

  // ArrowDown focuses first card
  await page.keyboard.press('ArrowDown');
  await expect(cards.nth(0)).toHaveClass(/is-matrix-focused/);

  // ArrowRight advances to next card
  await page.keyboard.press('ArrowRight');
  await expect(cards.nth(1)).toHaveClass(/is-matrix-focused/);

  // ArrowLeft moves back
  await page.keyboard.press('ArrowLeft');
  await expect(cards.nth(0)).toHaveClass(/is-matrix-focused/);

  // Escape clears matrix focus
  await page.keyboard.press('Escape');
  await expect(cards.nth(0)).not.toHaveClass(/is-matrix-focused/);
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

test('flagship showcase renders twenty-five curated previews with valid local art and direct play links', async ({ page }) => {
  await page.goto('./');
  const showcase = page.locator('#flagship-showcase');
  await expect(showcase).toBeVisible();
  await expect(showcase.getByRole('heading', { level: 2, name: '鎮館推薦' })).toBeVisible();

  const expected = [
    ...[
      ['Kuang-Zhan', '狂戰'],
      ['Toy-Boxing', '玩具拳擊'],
      ['Baseball-Life', '棒球人生'],
      ['Dynasty', '球團王朝'],
      ['Danmaku-Abyss', '彈幕深淵'],
      ['Switchpoint-Run', '岔道疾走'],
      ['Puyo-Puyo', '魔法氣泡'],
      ['Cyber-Neon-Rush', '霓虹疾馳'], ['Toy-Baseball', '玩具棒球'],
      ['Koi-Koi', '花牌 Koi-Koi'], ['Coin-Cascade', '幣潮'],
      ['Connect-Four', '四子棋'], ['Every-Corner', '走透透'],
      ['Brick-Kart-Racing', '積木賽車'], ['Roguelike-Snake', '蛇窟迴廊'],
      ['Big-Two', '大老二'], ['Sailing', '海灣帆航'],
      ['Block-the-smash', '羽毛球接殺訓練'], ['Clockwork-Keep', '發條守城'],
    ].map(([folder, title]) => ({ folder, title, href: './Games/' + folder + '/', img: 'assets/previews/' + folder + '.webp' })),
    { folder: 'Cinder-Keep', title: '燼火要塞', href: './Games/Cinder-Keep/', img: /assets\/flagship\/cinder-keep\.(webp|jpg)$/ },
    { folder: 'Clip-Clop', title: '達達馬蹄', href: './Games/Clip-Clop/', img: /assets\/flagship\/clip-clop\.(webp|jpg)$/ },
    { folder: 'Wall-Flip', title: '牆上翻滾', href: './Games/Wall-Flip/', img: /assets\/flagship\/wall-flip\.(webp|jpg)$/ },
    { folder: 'Blackjack-main', title: '二十一點', href: './Games/Blackjack-main/', img: /assets\/flagship\/blackjack\.(webp|jpg)$/ },
    { folder: 'Reversi', title: '黑白棋', href: './Games/Reversi/', img: /assets\/flagship\/reversi\.(webp|jpg)$/ },
    { folder: 'Tetris', title: '俄羅斯方塊', href: './Games/Tetris/', img: /assets\/flagship\/tetris\.(webp|jpg)$/ },
  ];

  await expect(showcase.locator('.flagship-card')).toHaveCount(expected.length);
  for (const item of expected) {
    const card = showcase.locator(`.flagship-card[data-flagship="${item.folder}"]`);
    await expect(card).toBeVisible();
    await expect(card.locator('.flagship-name')).toHaveText(item.title);
    const playLink = card.locator('a.flagship-play');
    await expect(playLink).toHaveAttribute('href', item.href);
    const img = card.locator('.flagship-media img');
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
    expect(await img.evaluate((el) => el.currentSrc)).toContain('/covers/optimized/' + item.folder + '-640.');
    await expect(card).toHaveAttribute('data-still', item.img);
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

test('mobile viewports have zero horizontal overflow across index and lab', async ({ page }) => {
  for (const viewport of [
    { width: 390, height: 664 },
    { width: 390, height: 844 },
    { width: 375, height: 667 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(viewport);
    for (const path of ['./', './lab.html']) {
      await page.goto(path);
      const isOverflowing = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(isOverflowing, `Horizontal overflow detected at ${path} on ${viewport.width}x${viewport.height}`).toBe(false);
    }
  }
});

test('purge verification: zero cockpit or sci-fi telemetry copy on index and lab', async ({ page }) => {
  for (const path of ['./', './lab.html']) {
    await page.goto(path);
    const text = await page.evaluate(() => document.body.innerText);
    expect(text).not.toContain('雙翼座艙');
    expect(text).not.toContain('雙翼電競座艙');
    expect(text).not.toContain('座艙');
    expect(text.toLowerCase()).not.toContain('cockpit');
  }
});

test('curator doorway on index links cleanly to lab.html and lab links back', async ({ page }) => {
  await page.goto('./');
  const doorwayCard = page.locator('#doorway-lab-link');
  await expect(doorwayCard).toBeVisible();

  await doorwayCard.click();
  await expect(page).toHaveURL(/lab\.html$/);
  await expect(page.locator('#lab-heading')).toBeVisible();
  await expect(page.locator('.game-tile')).toHaveCount(26);
  await expect(page.locator('.game-tile[data-folder="Vault-Slide"]')).toHaveCount(1);

  const backLink = page.locator('a.btn-back-gallery');
  await expect(backLink).toBeVisible();
  await backLink.click();
  await expect(page).toHaveURL(/\/(index\.html)?$/);
  await expect(page.locator('#flagship-showcase')).toBeVisible();
});

test('spotlight keeps artwork, previews and launch destinations in sync', { tag: ['@smoke', '@mobile-smoke'] }, async ({ page, isMobile }) => {
  await page.goto('./');
  const stage = page.locator('#hero-stage');
  const slide = stage.locator('.spotlight-slide:visible');
  const preview = page.getByRole('dialog');
  const titles = [
    ['燼火要塞', 'cinder-keep', './Games/Cinder-Keep/'],
    ['達達馬蹄', 'clip-clop', './Games/Clip-Clop/'],
    ['牆上翻滾', 'wall-flip', './Games/Wall-Flip/index-3d.html'],
  ];
  for (const [title, art, href] of titles) {
    await expect(slide.getByRole('heading')).toHaveText(title);
    await expect(slide.getByRole('link')).toHaveAttribute('href', href);
    await expect(stage.getByRole('button', { name: '展示' + title })).toHaveAttribute('aria-pressed', 'true');
    const image = slide.locator('picture img');
    await image.evaluate((el) => el.decode());
    expect(await image.evaluate((el) => el.currentSrc)).toContain('/spotlight/' + art + (isMobile ? '-mobile.webp' : '.webp'));
    await slide.getByRole('button', { name: '實機預覽' }).click();
    await expect(preview).toContainText(title);
    await expect(preview.locator('img')).toHaveAttribute('src', new RegExp('/flagship/' + art + '\\.(webp|jpg)$'));
    const clip = preview.locator('video');
    await expect(clip).toHaveAttribute('src', 'assets/previews/' + href.split('/')[2] + '.webm');
    await expect.poll(() => clip.evaluate((video) => video.currentTime)).toBeGreaterThan(0);
    await expect(preview.getByRole('link', { name: '立即開玩' })).toHaveAttribute('href', href);
    await page.keyboard.press('r');
    await expect(page.locator('#roulette-dialog')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(preview).toBeHidden();
    await stage.getByRole('button', { name: '下一款' }).click();
  }
  await expect(slide.getByRole('heading')).toHaveText('燼火要塞');
  await stage.getByRole('button', { name: '上一款' }).click();
  await expect(slide.getByRole('heading')).toHaveText('牆上翻滾');
  await stage.getByRole('button', { name: '展示燼火要塞' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(slide.getByRole('heading')).toHaveText('達達馬蹄');
  await expect(page.locator('.is-matrix-focused')).toHaveCount(0);
});

test('gallery preview launches the selected version and remembers it', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '預覽牆上翻滾實機畫面' }).click();
  const preview = page.getByRole('dialog');
  await expect(preview).toContainText('牆上翻滾 3D');
  await page.route('**/Games/Wall-Flip/index-3d.html', (route) =>
    route.fulfill({ body: '<title>Wall Flip 3D</title>', contentType: 'text/html' }));
  await preview.getByRole('link', { name: '立即開玩' }).click();
  await expect(page).toHaveURL(/\/Games\/Wall-Flip\/index-3d.html$/);
  await page.goto('./');
  await expect(page.locator('#recent-list').getByRole('link', { name: '牆上翻滾 3D' })).toBeVisible();
  await expect(page.locator('#recent-list a')).toHaveAttribute('href', 'Games/Wall-Flip/index-3d.html');
});

test('homepage navigation and game actions fit narrow and tablet widths', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 700, 701, 768, 1024]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 768 });
    const [brand, links, lucky] = await page.locator('.hall-header nav > *').evaluateAll((items) =>
      items.map((item) => item.getBoundingClientRect().toJSON()));
    expect(brand.right, 'brand at ' + width).toBeLessThan(links.left);
    expect(links.right, 'navigation at ' + width).toBeLessThan(lucky.left);
    expect(lucky.right).toBeLessThanOrEqual(width);
    await expect(page.locator('.spotlight-slide:visible .hall-play')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.preview-trigger:visible')).toBeInViewport({ ratio: 1 });
  }
});
