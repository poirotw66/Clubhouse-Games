import { setupTwoPlayers } from './connect-four-controls.mjs';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { includesAstra } from './astra-filter.mjs';

const { categories } = JSON.parse(fs.readFileSync(new URL('../../data/games.json', import.meta.url)));
const games = categories.flatMap((category) => category.games);
// Workspace Vite games under Games/ — Astra static demos use playPath and may
// lack shared chrome / pull optional CDNs, so they are listed in the menu only.
const allWorkspaceGames = games.filter((game) => game.gameFolder && !game.playPath);

/**
 * Selective PR CI sets CI_GAME_FILTER to a space/comma-separated list of
 * Games/<folder> names. `__none__` skips per-game loads/deep tests but keeps
 * site-shell coverage. Unset / empty / `full` / `*` → every workspace game.
 */
function resolveGameFilter() {
  const raw = (process.env.CI_GAME_FILTER || '').trim();
  if (!raw || raw === '*' || raw.toLowerCase() === 'full') return null;
  if (raw === '__none__') return new Set();
  return new Set(raw.split(/[\s,]+/).filter(Boolean));
}

const gameFilter = resolveGameFilter();
function includesGame(folder) {
  return !gameFilter || gameFilter.has(folder);
}
const workspaceGames = allWorkspaceGames.filter((game) => includesGame(game.gameFolder));

// Track runtime exceptions and local asset errors throughout each interaction.
test.beforeEach(async ({ page, baseURL }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && message.location().url.startsWith(new URL(baseURL).origin)) {
      errors.push(message.text());
    }
  });
  page.on('response', (response) => {
    if (response.url().startsWith(new URL(baseURL).origin) && response.status() >= 400) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on('requestfailed', (request) => {
    if (request.url().startsWith(new URL(baseURL).origin) && !request.failure()?.errorText.includes('ERR_ABORTED')) {
      errors.push(`${request.failure()?.errorText} ${request.url()}`);
    }
  });
  // External fonts are optional. Avoid depending on Google's availability in CI.
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.fulfill({ body: '', contentType: 'text/css' }));
  page.__runtimeErrors = errors;
});

test.afterEach(async ({ page }) => {
  expect(page.__runtimeErrors, 'browser runtime / asset errors').toEqual([]);
});

test('artifact preview returns real 404s and survives malformed paths', { tag: '@smoke' }, async ({ request }) => {
  expect((await request.get('./Games/missing-game/')).status()).toBe(404);
  expect((await request.get('./Games/Memory-Match/missing.js')).status()).toBe(404);
  expect((await request.get('./%ZZ')).status()).toBe(400);
  expect((await request.get('./')).status()).toBe(200);
});

const BOUTIQUE_FOLDERS = new Set([
  'Kuang-Zhan', 'Toy-Boxing', 'Baseball-Life', 'Dynasty', 'Danmaku-Abyss', 'Switchpoint-Run', 'Puyo-Puyo',
  'Cyber-Neon-Rush', 'Toy-Baseball', 'Koi-Koi', 'Coin-Cascade', 'Connect-Four', 'Every-Corner',
  'Cinder-Keep', 'Clip-Clop', 'Wall-Flip', 'Blackjack-main', 'Reversi', 'Tetris',
  'Brick-Kart-Racing', 'Roguelike-Snake', 'Big-Two', 'Sailing', 'Block-the-smash', 'Clockwork-Keep']);
const labGames = games.filter((g) => !BOUTIQUE_FOLDERS.has(g.gameFolder));

test('menu search, shared URL, categories and responsive covers', { tag: ['@smoke', '@mobile-smoke'] }, async ({ page }) => {
  await page.goto('./lab.html');
  await expect(page.locator('.game-tile')).toHaveCount(labGames.length);
  await page.locator('#game-search').fill('記憶配對');
  await expect(page.locator('.game-tile:visible')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('#game-search')).toHaveValue('記憶配對');
  const cover = page.locator('.game-tile:visible img');
  await cover.scrollIntoViewIfNeeded();
  await expect.poll(() => cover.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await cover.evaluate((img) => img.currentSrc)).toMatch(/optimized\/Memory-Match-(320|640)\.webp$/);
  await page.locator('#search-clear').click();
  await page.locator('[data-filter="board"]').click();
  const labBoardCount = categories.find((c) => c.id === 'board').games.filter((g) => !BOUTIQUE_FOLDERS.has(g.gameFolder)).length;
  await expect(page.locator('.game-tile:visible')).toHaveCount(labBoardCount);
  await page.locator('#game-search').fill('no-such-game-xyz');
  await expect(page.locator('#empty-state')).toBeVisible();
  await page.locator('#reset-filters').click();
  await expect(page.locator('#game-search')).toHaveValue('');
  await expect(page.locator('.filter-pill.is-active')).toHaveAttribute('data-filter', 'all');
  await expect(page.locator('.game-tile:visible')).toHaveCount(labGames.length);
});

for (const game of workspaceGames) {
  test(`${game.gameFolder}: loads from the menu and returns`, { tag: '@smoke' }, async ({ page }) => {
    // Menu navigation + game bundle boot + return navigation needs headroom on 2-vCPU CI runners.
    test.setTimeout(60_000);
    const isBoutique = BOUTIQUE_FOLDERS.has(game.gameFolder);
    await page.goto(isBoutique ? './' : './lab.html');
    const playBtn = isBoutique
      ? page.locator(`.flagship-card[data-flagship="${game.gameFolder}"] a.flagship-play`)
      : page.locator(`.game-tile[data-folder="${game.gameFolder}"] .tile-play`);
    await playBtn.scrollIntoViewIfNeeded();
    await playBtn.click({ force: true });
    await expect(page).toHaveURL(new RegExp(`/Games/${game.gameFolder}/$`));
    // Prefer the shared chrome over networkidle — games that preload BGM/media
    // (e.g. Koi-Koi) never go idle, and the afterEach hooks already catch bad assets.
    if (game.gameFolder === 'Sailing') {
      // Assert the real title lobby (not just a blank canvas) before leaving.
      await expect(page.getByRole('heading', { name: '海灣帆航' })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole('button', { name: '開始航行' })).toBeVisible();
      await expect(page.getByRole('group', { name: '遊玩模式' })).toBeVisible();
    }
    if (game.gameFolder === 'Koi-Koi') {
      await page.getByRole('dialog').getByRole('button', { name: '開始對局' }).click();
    }
    if (game.gameFolder === 'Toy-Boxing') {
      await page.getByRole('dialog').getByRole('button', { name: '知道了' }).click();
    }
    const back = page.getByRole('link', { name: /返回總覽/ });
    await expect(back).toBeVisible({ timeout: 45_000 });
    await back.click();
    await expect(page.locator('#flagship-showcase, #game-search')).toBeVisible();
    await expect(page.locator('#recent-list')).toContainText(game.name);
  });
}

// Every affected static demo gets a navigation/runtime smoke check, including
// demos that do not yet have dedicated interaction specs.
for (const game of games.filter((game) => game.playPath
  && includesAstra(game.playPath.split('/')[1]))) {
  test(`${game.gameFolder}: static demo loads from the menu`, { tag: '@smoke' }, async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('./lab.html');
    const playBtn = page.locator(`.game-tile[data-folder="${game.gameFolder}"] .tile-play`);
    await playBtn.scrollIntoViewIfNeeded();
    await playBtn.click({ force: true });
    await expect(page).toHaveURL(new RegExp(`/${game.playPath}$`));
    await expect(page.locator('h1:visible, canvas:visible, main:visible').first()).toBeVisible();
    await expect(page).not.toHaveTitle('');
    await page.goBack();
    await expect(page.locator('#flagship-showcase, #game-search')).toBeVisible();
  });
}

test('Astra playPath tiles are listed and point at gpt6-astra/', { tag: '@smoke' }, async ({ page }) => {
  const astra = games.filter((game) => game.playPath);
  expect(astra.length).toBeGreaterThan(0);
  await page.goto('./lab.html');
  await page.locator('[data-filter="astra"]').click();
  await expect(page.locator('.game-tile:visible')).toHaveCount(astra.length);
  const first = astra[0];
  const tile = page.locator(`.game-tile[data-folder="${first.gameFolder}"]`);
  await expect(tile.locator('.tile-play')).toHaveAttribute('href', first.playPath);
});

test('homepage Astra zone and nav reach the gallery hub', { tag: ['@smoke', '@mobile-smoke'] }, async ({ page }) => {
  await page.goto('./lab.html');
  const navAstra = page.locator('.site-nav a[href="gpt6-astra/"]');
  await expect(navAstra).toBeVisible();
  const zone = page.locator('#astra-zone');
  await expect(zone).toBeVisible();
  await expect(zone.getByRole('link', { name: '進入畫廊' })).toHaveAttribute('href', 'gpt6-astra/');
  await expect(zone.getByRole('link', { name: '本頁清單' })).toHaveAttribute('href', '#category-astra');
  await expect(page.locator('#category-astra .group-hub')).toHaveAttribute('href', 'gpt6-astra/');
  await zone.getByRole('link', { name: '進入畫廊' }).click();
  await expect(page).toHaveURL(/\/gpt6-astra\/?$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('memory match: all 24 opening cards and controls fit a phone', async ({page, isMobile}) => {
  test.skip(!isMobile || !includesGame('Memory-Match'));
  await page.setViewportSize({width:360, height:780});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('./Games/Memory-Match/');
  const cards = page.locator('[data-mm-grid] .mm-card');
  await expect(cards).toHaveCount(24);
  await page.evaluate(() => document.fonts.ready);
  const firstY = (await cards.first().boundingBox()).y;
  await page.evaluate(() => localStorage.setItem('clubhouse-memory-match-best',
    JSON.stringify({'12': 17, 'time-12': 38, 'score-classic-classic-12': 300})));
  await page.reload();
  await expect(page.getByLabel('經典最佳紀錄')).toContainText('17');
  await expect(cards.first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect((await cards.first().boundingBox()).y).toBeCloseTo(firstY, 0);
  for (const [width, height] of [[360, 780], [390, 844]]) {
    await page.setViewportSize({width, height});
    await expect(page.locator('[data-mm-grid]')).toBeInViewport({ratio: 1});
    await expect(page.getByRole('button', {name: '重開一局', exact: true})).toBeInViewport({ratio: 1});
    expect(await cards.evaluateAll(nodes => nodes.every(node => {
      const box = node.getBoundingClientRect();
      return box.width >= 44 && box.height >= 44;
    }))).toBe(true);
  }
  const beforeHint = (await cards.last().boundingBox()).y;
  await page.getByRole('button', {name:'提示', exact:true}).tap();
  await expect(page.locator('.mm-board-heading')).toContainText('輔助局');
  await expect(cards.last()).toBeEnabled();
  expect((await cards.last().boundingBox()).y).toBeCloseTo(beforeHint, 0);
  await cards.last().tap();
  await expect(page.getByRole('button', {name: /，背面牌$/})).toHaveCount(23);
  await cards.first().tap();
  await expect(page.getByText(/翻牌\s*1/)).toBeVisible();
});

test('memory match: matching a pair preserves partial seconds on the game clock', async ({ page }) => {
  test.skip(!includesGame('Memory-Match'));
  await page.clock.install();
  await page.goto('./Games/Memory-Match/');
  const restart = page.getByRole('button', {name: '重開一局', exact:true});
  await expect(restart).toBeVisible();
  await page.clock.pauseAt(new Date(Date.now() + 1500));
  await restart.click();
  await page.getByRole('button', {name: '提示', exact: true}).click();
  const grid = page.locator('[data-mm-grid]');
  const pair = await grid.locator('.mm-card').evaluateAll(cards =>
    cards.flatMap((card, i) => card.classList.contains('is-flipped') ? [i] : []));
  expect(pair).toHaveLength(2);
  await page.clock.runFor(1100);
  const clock = page.locator('.mm-hud__cell').filter({hasText: '時間'});
  await expect(clock).toContainText('1s');
  for (const index of pair) await grid.locator('.mm-card').nth(index).click();
  await page.clock.runFor(550);
  await expect(grid.locator('.is-matched')).toHaveCount(2);
  await page.clock.runFor(450);
  await expect(clock).toContainText('2s');
  await restart.click();
  await expect(clock).toContainText('0s');
});

test('memory match: touch/click cards, change difficulty and restart', { tag: includesGame('Memory-Match') ? '@mobile-smoke' : [] }, async ({ page, isMobile }) => {
  test.skip(!includesGame('Memory-Match'), 'selective CI');
  await page.goto('./Games/Memory-Match/');
  const activate = (locator) => isMobile ? locator.tap() : locator.click();
  // PAIR_OPTIONS start at 6 pairs (depth update); HUD copy is "翻牌 N".
  await activate(page.getByRole('button', { name: /^設定 ·/ }));
  await activate(page.getByRole('button', { name: '簡單 · 6 對' }));
  await expect(page.getByRole('button', { name: /，背面牌$/ })).toHaveCount(12);
  await activate(page.getByRole('button', { name: /，背面牌$/ }).first());
  await expect(page.getByRole('button', { name: /，背面牌$/ })).toHaveCount(11);
  await activate(page.getByRole('button', { name: /，背面牌$/ }).first());
  await expect(page.getByText(/翻牌\s*1/)).toBeVisible();
  await activate(page.getByRole('button', { name: '重開一局', exact: true }));
  await expect(page.getByRole('button', { name: /，背面牌$/ })).toHaveCount(12);
  await expect(page.getByText(/翻牌\s*0/)).toBeVisible();
});

test('connect four: play a win and use the result overlay to restart', { tag: includesGame('Connect-Four') ? '@mobile-smoke' : [] }, async ({ page, isMobile }) => {
  test.skip(!includesGame('Connect-Four'), 'selective CI');
  await page.goto('./Games/Connect-Four/');
  const activateBtn = (locator) => (isMobile ? locator.tap() : locator.click());
  await setupTwoPlayers(page, isMobile);
  for (const column of [1, 2, 1, 2, 1, 2, 1]) {
    const button = page.getByRole('button', { name: `投入第 ${column} 欄`, exact: true });
    await activateBtn(button);
  }
  const result = page.getByRole('dialog');
  await expect(result).toBeVisible();
  await expect(result).toHaveCSS('position', 'fixed');
  const restart = result.getByRole('button', { name: '再玩一局' });
  await activateBtn(restart);
  await expect(result).toHaveCount(0);
  await expect(page.getByRole('button', { name: '投入第 1 欄', exact: true })).toBeEnabled();
});

test('connect four: popout, series target, personality, and puzzle smoke', async ({ page, isMobile }) => {
  test.skip(!includesGame('Connect-Four'), 'selective CI');
  await page.goto('./Games/Connect-Four/');
  const activateBtn = (locator) => (isMobile ? locator.tap() : locator.click());

  if (isMobile) {
    await page.getByRole('button', { name: '對局設定' }).tap();
    const settings = page.getByRole('dialog');
    await settings.getByLabel('規則變體').selectOption({ label: 'PopOut' });
    await settings.getByLabel('棋盤大小').selectOption({ label: '8×7' });
    await settings.getByLabel('賽制').selectOption({ label: '先取 5 勝' });
    await settings.getByLabel('對手個性').selectOption({ label: '鐵壁' });
    await expect(settings).toContainText('優先擋殺');
    await settings.getByText('套用並開新局').tap();
    await expect(page.getByRole('button', { name: '投下', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'PopOut 取出' })).toBeVisible();
    await expect(page.getByRole('button', { name: '投入第 8 欄' })).toBeVisible();
    await expect(page.getByText(/先取 5 勝/).first()).toBeVisible();
  } else {
    await activateBtn(page.getByRole('button', { name: '電腦（你執紅）' }));
    await activateBtn(page.getByRole('button', { name: 'PopOut', exact: true }));
    await expect(page.getByRole('button', { name: '投下', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'PopOut 取出', exact: true })).toBeVisible();
    await activateBtn(page.getByRole('button', { name: '8×7', exact: true }));
    await expect(page.getByRole('button', { name: '投入第 8 欄', exact: true })).toBeVisible();
    // Default is single; open「更多賽制」then pick 5 勝 for the series assertion.
    await activateBtn(page.getByText('更多賽制', { exact: true }));
    await activateBtn(page.getByRole('button', { name: '5 勝', exact: true }));
    await expect(page.getByText('目前：先取 5 勝', { exact: false })).toBeVisible();
    await activateBtn(page.getByRole('button', { name: '鐵壁', exact: true }));
    await expect(page.getByText('優先擋殺', { exact: false })).toBeVisible();
  }

  await activateBtn(page.getByRole('button', { name: /謎題/ }));
  await expect(page.getByRole('button', { name: /橫線一擊/ })).toBeVisible();
  await activateBtn(page.getByRole('button', { name: /橫線一擊/ }));
  await activateBtn(page.getByRole('button', { name: '投入第 4 欄', exact: true }));
  const puzzleResult = page.getByRole('dialog');
  await expect(puzzleResult).toBeVisible();
  await expect(puzzleResult.getByText('謎題完成', { exact: false })).toBeVisible();
  await activateBtn(puzzleResult.getByRole('button', { name: '下一題' }));
  await expect(page.getByText('步內取勝', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: '投入第 4 欄', exact: true })).toBeEnabled();
});

/** Touch vs click — same helper shape as Memory-Match / Connect-Four. */
function activate(locator, isMobile) {
  return isMobile ? locator.tap() : locator.click();
}



test('reversi: default series length is single under more modes', async ({ page, isMobile }) => {
  test.skip(!includesGame('Reversi'), 'selective CI');
  await page.goto('./Games/Reversi/');
  await activate(page.getByRole('button', { name: '對戰電腦' }), isMobile);
  await expect(page.getByText('目前：單局', { exact: false })).toBeVisible();
  await activate(page.getByText('更多賽制', { exact: true }), isMobile);
  await expect(page.getByRole('group', { name: '系列賽長度' })).toBeVisible();
  await activate(page.getByRole('button', { name: '三戰兩勝', exact: true }), isMobile);
  await expect(page.getByText('目前：三戰兩勝', { exact: false })).toBeVisible();
});

test('connect four: default lobby is single without series strip', async ({ page, isMobile }) => {
  test.skip(!includesGame('Connect-Four'), 'selective CI');
  await page.goto('./Games/Connect-Four/');
  if (isMobile) {
    await page.getByRole('button', { name: '對局設定' }).tap();
    await expect(page.getByRole('dialog').getByLabel('賽制').locator('option:checked')).toHaveText('單局');
    await page.getByText('取消', { exact: true }).tap();
    await expect(page.getByText(/系列賽 \d/)).toHaveCount(0);
    return;
  }
  await expect(page.getByText('目前：單局', { exact: false })).toBeVisible();
  // Collapsed by default: series progress pill (先取 N 勝) not on the HUD.
  await expect(page.locator('span').filter({ hasText: /系列賽 \d/ })).toHaveCount(0);
  await activate(page.getByText('更多賽制', { exact: true }), isMobile);
  await expect(page.getByRole('button', { name: '單局', exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: '系列賽目標' })).toBeVisible();
});

test('connect four: juice win shake and vibrate stub', async ({ page, isMobile }) => {
  test.skip(!includesGame('Connect-Four'), 'selective CI');
  await page.addInitScript(() => {
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Connect-Four/');
  await setupTwoPlayers(page, isMobile);
  // Observe the transient attribute while the winning move is resolving.
  await page.locator('[data-c4-board]').evaluate(board => {
    const observer = new MutationObserver(() => {
      if (board.dataset.juiceShake === '1') {
        window.__boardShook = true;
        observer.disconnect();
      }
    });
    observer.observe(board, { attributes: true, attributeFilter: ['data-juice-shake'] });
  });
  for (const column of [1, 2, 1, 2, 1, 2, 1]) {
    await activate(page.getByRole('button', { name: `投入第 ${column} 欄`, exact: true }), isMobile);
  }
  const result = page.getByRole('dialog');
  await expect(result).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__boardShook)).toBe(true);
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBeGreaterThan(0);
});

test('connect four: juice respects reduced-motion and haptics off', async ({ page, isMobile }) => {
  test.skip(!includesGame('Connect-Four'), 'selective CI');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse:juice', JSON.stringify({ haptics: false, fx: 'full' }));
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Connect-Four/');
  await setupTwoPlayers(page, isMobile);
  for (const column of [1, 2, 1, 2, 1, 2, 1]) {
    await activate(page.getByRole('button', { name: `投入第 ${column} 欄`, exact: true }), isMobile);
  }
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('[data-c4-board]')).not.toHaveAttribute('data-juice-shake', '1');
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBe(0);
});

test('dominoes: default target is single under more modes', async ({ page, isMobile }) => {
  test.skip(!includesGame('Dominoes'), 'selective CI');
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-dominoes-howto-seen', '1');
  });
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('./Games/Dominoes/');
  if (isMobile) {
    await expect(page.locator('.dm-hand button').last()).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByText('目前：單局', { exact: false })).toBeVisible();
  await activate(page.getByText('更多賽制', { exact: true }), isMobile);
  await expect(page.getByRole('group', { name: '比賽目標分' })).toBeVisible();
  await activate(page.getByRole('button', { name: '100 分', exact: true }), isMobile);
  await expect(page.getByText('目前：先達 100 分', { exact: false })).toBeVisible();
});

test('reversi: two-player mid-game, undo, and new-game menu', async ({ page, isMobile }) => {
  test.skip(!includesGame('Reversi'), 'selective CI');
  await page.goto('./Games/Reversi/');
  await activate(page.getByRole('button', { name: '雙人對戰' }), isMobile);
  const opening = page.getByRole('button', { name: '可下於第 3 列 4 欄', exact: true });
  await expect(opening).toBeVisible();
  await activate(opening, isMobile);
  await expect(page.getByRole('button', { name: '第 3 列 4 欄 黑', exact: true })).toBeVisible();
  await activate(page.getByRole('button', { name: '悔棋' }), isMobile);
  await expect(page.getByRole('button', { name: '可下於第 3 列 4 欄', exact: true })).toBeVisible();
  await activate(page.getByRole('button', { name: '新對局' }), isMobile);
  await expect(page.getByRole('button', { name: '雙人對戰' })).toBeVisible();
});

test('reversi: puzzle mode solves the first corner étude', async ({ page, isMobile }) => {
  test.skip(!includesGame('Reversi'), 'selective CI');
  await page.goto('./Games/Reversi/');
  await activate(page.getByRole('button', { name: '殘局謎題' }), isMobile);
  // Sequential unlock: only the first étude is open.
  await expect(page.getByRole('button', { name: /1\. 角地到手/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /2\. 右上角（鎖定）/ })).toBeDisabled();
  await activate(page.getByRole('button', { name: /1\. 角地到手/ }), isMobile);
  // Black to move takes a1 (row 1, col 1) — the only legal winning corner.
  const corner = page.getByRole('button', { name: '可下於第 1 列 1 欄', exact: true });
  await expect(corner).toBeVisible();
  await activate(corner, isMobile);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await expect(dialog).toHaveAttribute('aria-label', /謎題完成/);
  await activate(dialog.getByRole('button', { name: /下一題|再試一次/ }), isMobile);
  // Next étude is now playable (unlocked by clearing #1).
  await expect(page.getByRole('button', { name: '可下於第 1 列 8 欄', exact: true })).toBeVisible({
    timeout: 10_000,
  });
});

test('reversi: opponent ladder unlocks the first challenge', async ({ page, isMobile }) => {
  test.skip(!includesGame('Reversi'), 'selective CI');
  await page.goto('./Games/Reversi/');
  await activate(page.getByRole('button', { name: '對手名冊' }), isMobile);
  await expect(page.getByText('貪心小子')).toBeVisible();
  await expect(page.getByRole('button', { name: '挑戰' }).first()).toBeEnabled();
  await expect(page.getByRole('button', { name: '鎖定' }).first()).toBeVisible();
  await activate(page.getByRole('button', { name: '挑戰' }).first(), isMobile);
  await expect(page.getByText('貪心小子')).toBeVisible();
  await expect(page.getByRole('button', { name: '悔棋' })).toBeVisible();
});

test('blackjack: bet, resolve a hand, and restart from the result overlay', async ({ page, isMobile }) => {
  test.skip(!includesGame('Blackjack-main'), 'selective CI');
  test.setTimeout(45_000);
  await page.goto('./Games/Blackjack-main/');
  await activate(page.getByRole('button', { name: '$10', exact: true }), isMobile);
  await activate(page.getByRole('button', { name: '發牌' }), isMobile);

  // Insurance / even-money / stand / auto blackjack all lead to gameOver.
  const dialog = page.getByRole('dialog');
  await expect
    .poll(
      async () => {
        if (await dialog.isVisible().catch(() => false)) return 'done';
        const declineInsurance = page.getByRole('button', { name: '不保險', exact: true });
        if (await declineInsurance.isVisible().catch(() => false)) {
          await activate(declineInsurance, isMobile);
        }
        for (const name of ['均分 1:1', '繼續比牌']) {
          const btn = page.getByRole('button', { name, exact: true });
          if (await btn.isVisible().catch(() => false)) {
            await activate(btn, isMobile);
            return name;
          }
        }
        const standBtn = page.getByRole('button', { name: '停牌', exact: true });
        if (await standBtn.isVisible().catch(() => false)) {
          await activate(standBtn, isMobile);
          return 'stand';
        }
        return 'wait';
      },
      { timeout: 20_000 },
    )
    .not.toBe('wait');

  await expect(dialog).toBeVisible({ timeout: 20_000 });
  await expect(dialog).toHaveCSS('position', 'fixed');
  const next = dialog.getByRole('button', { name: /下一局|重新開始/ });
  await activate(next, isMobile);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: '發牌' })).toBeVisible();
});

test('blackjack: modes panel opens daily and tin tournament entries', async ({ page, isMobile }) => {
  test.skip(!includesGame('Blackjack-main'), 'selective CI');
  test.setTimeout(30_000);
  await page.goto('./Games/Blackjack-main/');
  await activate(page.getByRole('button', { name: '模式' }), isMobile);
  await expect(page.getByRole('heading', { name: '模式' })).toBeVisible();
  await expect(page.getByText('每日牌靴')).toBeVisible();
  await expect(page.getByText('錫標賽')).toBeVisible();
  await expect(page.getByRole('button', { name: '開始每日' })).toBeEnabled();
  await activate(page.getByRole('button', { name: '開始每日' }), isMobile);
  await expect(page.getByText('餘額 · 每日牌靴')).toBeVisible();
  await expect(page.getByText(/每日牌靴 \d{4}-\d{2}-\d{2}/)).toBeVisible();
  // Progress lives only in the header subtitle (exact text avoids duplicate matches).
  await expect(page.getByText('每日 0/20', { exact: true })).toBeVisible();
  await activate(page.getByRole('button', { name: '模式' }), isMobile);
  await activate(page.getByRole('button', { name: /返回生涯桌/ }), isMobile);
  await expect(page.getByRole('button', { name: '$10', exact: true })).toBeVisible();
});

test('pick-red: seeded hard deal, capture mid-game, and undo', async ({ page, isMobile }) => {
  test.skip(!includesGame('Pick-Red'), 'selective CI');
  test.setTimeout(45_000);
  await page.goto('./Games/Pick-Red/');
  await activate(page.getByRole('button', { name: /困難/ }), isMobile);
  // Default lobby is single; open「更多賽制」and pick fixed hands for this series check.
  await activate(page.getByText('更多賽制', { exact: true }), isMobile);
  await activate(page.getByRole('button', { name: /打四圈/ }), isMobile);
  await page.getByPlaceholder('例如 64aa2bl7').fill('pw1');
  await expect(page.locator('#pr-launch')).toContainText('困難');
  await expect(page.locator('#pr-launch')).toContainText('種子 pw1');
  await activate(page.getByRole('link', { name: '回到開局設定' }), isMobile);
  await expect(page.getByRole('button', { name: '開始系列賽' })).toBeInViewport({ ratio: 1 });
  await activate(page.getByRole('button', { name: '開始系列賽', exact: true }), isMobile);

  await expect(page.getByRole('region', { name: '系列賽計分板' })).toBeVisible();

  const hand = page.getByRole('region', { name: '你的手牌' });
  const queen = hand.getByRole('button', { name: '紅♦Q，10 分', exact: true });
  await expect(queen).toBeVisible();
  await activate(queen, isMobile);
  await activate(queen, isMobile);
  await expect(hand.getByRole('button')).toHaveCount(11);

  // Wait for both halves of the CPU turn before comparing the restored table.
  const undo = page.getByRole('button', { name: '復原', exact: true });
  await expect(undo).toBeEnabled({ timeout: 15_000 });
  const cards = region => page.getByRole('region', { name: region, exact: true })
    .locator('[role="img"], button').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label')));
  const table = await cards('桌面');
  const remaining = await cards('你的手牌');
  expect(table.length).toBeGreaterThan(0);
  await page.reload();
  const resume = page.getByRole('button', { name: '繼續未完成的對局' });
  await activate(resume, isMobile);
  await expect(hand.getByRole('button')).toHaveCount(11);
  expect(await cards('桌面')).toEqual(table);
  expect(await cards('你的手牌')).toEqual(remaining);
  await activate(page.getByRole('button', { name: '回到主選單' }), isMobile);
  await activate(resume, isMobile);
  await expect(undo).toBeEnabled();
  await activate(undo, isMobile);
  await expect(hand.getByRole('button', { name: '紅♦Q，10 分', exact: true })).toBeVisible();
  await expect(hand.getByRole('button')).toHaveCount(12);
});

test('pick-red: resume a four-seat flip choice and settle exactly once', async ({ page, isMobile }) => {
  test.skip(!includesGame('Pick-Red'), 'selective CI');
  test.setTimeout(105_000);
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('./Games/Pick-Red/');
  const press = locator => activate(locator, isMobile);
  const button = name => page.getByRole('button', { name });
  await press(button(/困難/));
  await press(button(/^4 人/));
  await page.getByPlaceholder('例如 64aa2bl7').fill('play28');
  await press(button('開始單局'));
  const hand = page.getByRole('region', { name: '你的手牌' }).getByRole('button');
  const targets = page.getByRole('region', { name: '桌面', exact: true }).getByRole('button');
  const resume = button('繼續未完成的對局');
  const labels = () => targets.evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label')));
  await expect(hand).toHaveCount(6);
  if (isMobile) {
    await expect(hand.last()).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('region', { name: '桌面', exact: true })).toBeInViewport({ ratio: 1 });
  }
  await press(hand.first());
  await expect(hand.first()).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await press(resume);
  await expect(hand.first()).toHaveAttribute('aria-pressed', 'true');
  await press(hand.first());
  await expect(targets).toHaveCount(2);
  const choices = await labels();
  await press(button('由來與規則圖鑑'));
  await page.keyboard.press('1');
  await page.waitForTimeout(1100);
  await page.keyboard.press('Escape');
  expect(await labels()).toEqual(choices);
  await page.reload();
  await press(resume);
  await expect(targets).toHaveCount(2);
  expect(await labels()).toEqual(choices);
  await press(targets.last());
  if (isMobile) {
    await press(button(/對手戰情/));
    const saved = () => page.evaluate(() => localStorage.getItem('pick-red:match:v1'));
    const paused = await saved();
    await page.waitForTimeout(1600);
    expect(await saved()).toEqual(paused);
    await page.keyboard.press('Escape');
  }

  const result = page.getByRole('dialog').filter({ has: button('再打一局') });
  for (let i = 0; i < 11; i++) {
    await expect(hand.or(targets).or(result).first()).toBeVisible({ timeout: 12_000 });
    if (await result.isVisible()) break;
    if (await hand.count()) await press(hand.first());
    if (await targets.count()) await press(targets.first());
    else await press(hand.first());
  }
  await expect(result).toBeVisible({ timeout: 12_000 });
  await expect(result.getByRole('button', { name: '再打一局' })).toBeVisible();
  await press(result.getByRole('button', { name: '設定' }));
  await expect(resume).toHaveCount(0);
  await page.reload();
  await expect(button('開始單局')).toBeVisible();
  await expect(resume).toHaveCount(0);
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('pick-red:stats:v1')));
  expect(stats.wins + stats.draws + stats.losses).toBe(1);
  expect(stats.formats.single.played).toBe(1);
});

test('pick-red: single mode starts without series scoreboard', async ({ page, isMobile }) => {
  test.skip(!includesGame('Pick-Red'), 'selective CI');
  test.setTimeout(30_000);
  await page.goto('./Games/Pick-Red/');
  // Open「更多賽制」and explicitly pick 單局 (still available after default change).
  await activate(page.getByText('更多賽制', { exact: true }), isMobile);
  await activate(page.getByRole('button', { name: /^單局/ }), isMobile);
  await page.getByPlaceholder('例如 64aa2bl7').fill('pw1');
  await activate(page.getByRole('button', { name: '開始單局', exact: true }), isMobile);

  await expect(page.getByRole('region', { name: '系列賽計分板' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: '你的手牌' })).toBeVisible();
  await expect(page.getByRole('button', { name: '紅♦Q，10 分', exact: true })).toBeVisible();
});

test('pick-red: default lobby is single without series scoreboard', async ({ page, isMobile }) => {
  test.skip(!includesGame('Pick-Red'), 'selective CI');
  test.setTimeout(30_000);
  await page.goto('./Games/Pick-Red/');
  await expect(page.getByRole('button', { name: '開始單局', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: '開始系列賽', exact: true })).toHaveCount(0);
  await page.getByPlaceholder('例如 64aa2bl7').fill('pw1');
  await activate(page.getByRole('button', { name: '開始單局', exact: true }), isMobile);
  await expect(page.getByRole('region', { name: '系列賽計分板' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: '你的手牌' })).toBeVisible();
  await expect(page.getByRole('button', { name: '紅♦Q，10 分', exact: true })).toBeVisible();
  await page.reload();
  const resume = page.getByRole('button', { name: '繼續未完成的對局' });
  await expect(resume).toBeInViewport({ ratio: 1 });
  await activate(resume, isMobile);
  await expect(page.getByRole('button', { name: '紅♦Q，10 分', exact: true })).toBeVisible();
});

test('pick-red: daily table entry and opponent ladder unlock', async ({ page, isMobile }) => {
  test.skip(!includesGame('Pick-Red'), 'selective CI');
  test.setTimeout(45_000);
  await page.goto('./Games/Pick-Red/');

  await expect(page.getByRole('region', { name: '每日牌桌' })).toBeVisible();
  await expect(page.getByRole('button', { name: '挑戰今日', exact: true })).toBeEnabled();
  await expect(page.getByText(/種子 pr-daily-\d{4}-\d{2}-\d{2}/)).toBeVisible();

  await activate(page.getByRole('button', { name: '挑戰今日', exact: true }), isMobile);
  await expect(page.getByRole('region', { name: '系列賽計分板' })).toBeVisible();
  await expect(page.getByText(/每日 \d／4 圈/)).toBeVisible();
  await expect(page.getByRole('region', { name: '你的手牌' })).toBeVisible();

  await page.goto('./Games/Pick-Red/');
  await activate(page.getByRole('tab', { name: '對手梯' }), isMobile);
  await expect(page.getByRole('region', { name: '具名對手解鎖梯' })).toBeVisible();
  await expect(page.getByRole('button', { name: /菜鳥阿明/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /？？？/ }).first()).toBeDisabled();

  await activate(page.getByRole('button', { name: /菜鳥阿明/ }), isMobile);
  await expect(page.getByText(/挑戰 菜鳥阿明/)).toBeVisible();
  await expect(page.getByRole('region', { name: '你的手牌' })).toBeVisible();
});

test('pick-red: juice settings panel on setup', async ({ page }) => {
  test.skip(!includesGame('Pick-Red'), 'selective CI');
  await page.goto('./Games/Pick-Red/');
  const panel = page.locator('[data-juice-settings="1"]');
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel('觸覺震動')).toBeVisible();
  await expect(panel.getByRole('group', { name: '特效強度' })).toBeVisible();
});

test('pick-red: juice flashy capture shake and vibrate stub', async ({ page, isMobile }) => {
  test.skip(!includesGame('Pick-Red'), 'selective CI');
  test.setTimeout(45_000);
  await page.addInitScript(() => {
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  // Hard lets the human lead; seed j0 opens with flashy double-red-5 (♥5 takes ♦5).
  await page.goto('./Games/Pick-Red/');
  await activate(page.getByRole('button', { name: /困難/ }), isMobile);
  await page.getByPlaceholder('例如 64aa2bl7').fill('j0');
  await activate(page.getByRole('button', { name: '開始單局', exact: true }), isMobile);

  const hand = page.getByRole('region', { name: '你的手牌' });
  const five = hand.getByRole('button', { name: '紅♥5，5 分', exact: true });
  await expect(five).toBeVisible();
  await activate(five, isMobile);
  await activate(five, isMobile);
  // Assert shake while the short juice window is still active.
  await expect(page.locator('[data-pr-felt="1"]')).toHaveAttribute('data-juice-shake', '1');
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBeGreaterThan(0);
  await expect(page.locator('[data-clubhouse-juice="particles"]')).toHaveCount(1);
  await expect(hand.getByRole('button')).toHaveCount(11);
});

test('pick-red: juice respects reduced-motion and haptics off', async ({ page, isMobile }) => {
  test.skip(!includesGame('Pick-Red'), 'selective CI');
  test.setTimeout(45_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse:juice', JSON.stringify({ haptics: false, fx: 'full' }));
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Pick-Red/');
  await activate(page.getByRole('button', { name: /困難/ }), isMobile);
  await page.getByPlaceholder('例如 64aa2bl7').fill('j0');
  await activate(page.getByRole('button', { name: '開始單局', exact: true }), isMobile);

  const hand = page.getByRole('region', { name: '你的手牌' });
  const five = hand.getByRole('button', { name: '紅♥5，5 分', exact: true });
  await activate(five, isMobile);
  await activate(five, isMobile);
  await expect(hand.getByRole('button')).toHaveCount(11);

  await expect(page.locator('[data-pr-felt="1"]')).not.toHaveAttribute('data-juice-shake', '1');
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBe(0);
});

test('big-two: seeded opener plays ♣3, then undo after the table updates', async ({ page, isMobile }) => {
  test.skip(!includesGame('Big-Two'), 'selective CI');
  test.setTimeout(45_000);
  // Skip the soft first-run guide so the lobby start button is the only match.
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-big-two-howto-seen', '1');
  });
  // Hold the CPU reply until we have observed the transient opening card.
  await page.clock.install({ time: new Date('2026-01-10T00:00:00Z') });
  await page.goto('./Games/Big-Two/');
  // Default lobby is single; open「更多賽制」and pick fixed hands for this series check.
  await activate(page.getByText('更多賽制', { exact: true }), isMobile);
  await activate(page.getByRole('button', { name: /打固定局數/ }), isMobile);
  await page.getByPlaceholder(/例如/).fill('abc');
  await activate(page.getByRole('button', { name: '開始系列賽', exact: true }), isMobile);

  const hand = page.getByRole('region', { name: '你的手牌' });
  const club3 = hand.getByRole('button', { name: '♣3', exact: true });
  await expect(club3).toBeVisible();
  await activate(club3, isMobile);
  const resume = page.getByRole('button', { name: '繼續未完的對局' });
  await page.reload();
  await activate(resume, isMobile);
  await expect(club3).toHaveAttribute('aria-pressed', 'true');
  await page.clock.pauseAt(new Date('2026-01-10T00:01:00Z'));
  await activate(page.getByRole('button', { name: '出牌', exact: true }), isMobile);

  const table = page.getByRole('region', { name: '檯面' });
  await expect(table.getByRole('img', { name: '♣3' })).toBeVisible({ timeout: 5_000 });
  await expect(hand.getByRole('button', { name: '♣3', exact: true })).toHaveCount(0);

  await page.clock.resume();
  const undo = page.getByRole('button', { name: '復原', exact: true });
  await expect(undo).toBeEnabled({ timeout: 15_000 });
  const tableCards = () => table.getByRole('img').evaluateAll(cards => cards.map(c => c.getAttribute('aria-label')));
  const before = await tableCards();
  await activate(page.getByRole('button', { name: '回到主選單' }), isMobile);
  await activate(resume, isMobile);
  await expect(undo).toBeEnabled();
  expect(await tableCards()).toEqual(before);
  await expect(club3).toHaveCount(0);
  await activate(undo, isMobile);
  await expect(hand.getByRole('button', { name: '♣3', exact: true })).toBeVisible();
});

test('big-two: finish a series hand and resume the next deal without replaying the score', async ({ page, isMobile }) => {
  test.skip(!includesGame('Big-Two'), 'selective CI');
  test.setTimeout(90000);
  await page.addInitScript(() => localStorage.setItem('clubhouse-big-two-howto-seen', '1'));
  const start = new Date('2026-01-10T00:00:00Z');
  await page.clock.install({ time: start });
  await page.goto('./Games/Big-Two/');
  const press = locator => activate(locator, isMobile);
  const button = name => page.getByRole('button', { name, exact: true });
  await press(page.getByText('更多賽制', { exact: true }));
  await press(page.getByRole('button', { name: /打固定局數/ }));
  await page.getByPlaceholder(/例如/).fill('abc');
  await press(button('開始系列賽'));
  await page.clock.pauseAt(new Date(+start + 60000));
  const result = page.getByRole('dialog').filter({ has: button('下一局') });
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('big-two:match:v1')));
  for (let step = 0; step < 208; step++) {
    if (await result.isVisible()) break;
    if (await button('提示').isEnabled()) {
      await press(button('提示'));
      await press(await button('出牌').isEnabled() ? button('出牌') : button('Pass'));
      if (step === 0) {
        await press(button(isMobile ? '戰情情報' : '牌型規則'));
        const frozen = await saved();
        await page.clock.fastForward(4000);
        expect(await saved()).toEqual(frozen);
        await page.keyboard.press('Escape');
      }
    } else await page.clock.fastForward(800);
  }
  await expect(result).toBeVisible();
  const settled = await saved();
  expect(settled.history).toHaveLength(1);
  expect(settled.phase).toBe('handOver');
  await page.clock.resume();
  await page.reload();
  await press(button('繼續未完的對局'));
  await expect(page.getByRole('region', { name: '你的手牌' })).toBeVisible();
  const next = await saved();
  expect(next.phase).toBe('playing');
  expect(next.handIndex).toBe(1);
  expect(next.history).toEqual(settled.history);
  expect(next.balances).toEqual(settled.balances);
});

test('big-two: default lobby is single without series scoreboard', async ({ page, isMobile }) => {
  test.skip(!includesGame('Big-Two'), 'selective CI');
  test.setTimeout(30_000);
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-big-two-howto-seen', '1');
  });
  await page.goto('./Games/Big-Two/');
  await expect(page.getByRole('button', { name: '開始單局', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '開始系列賽', exact: true })).toHaveCount(0);
  await page.getByPlaceholder(/例如/).fill('abc');
  await activate(page.getByRole('button', { name: '開始單局', exact: true }), isMobile);
  await expect(page.getByRole('region', { name: '系列賽計分板' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: '你的手牌' })).toBeVisible();
  await expect(page.getByRole('button', { name: '♣3', exact: true })).toBeVisible();
});

test('big-two: juice settings and play vibrate stub', async ({ page, isMobile }) => {
  test.skip(!includesGame('Big-Two'), 'selective CI');
  test.setTimeout(45_000);
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-big-two-howto-seen', '1');
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  // Hold the CPU reply until we have observed the transient opening card.
  await page.clock.install({ time: new Date('2026-01-10T00:00:00Z') });
  await page.goto('./Games/Big-Two/');
  await expect(page.locator('[data-juice-settings="1"]')).toBeVisible();
  await page.getByPlaceholder(/例如/).fill('abc');
  await activate(page.getByRole('button', { name: '開始單局', exact: true }), isMobile);
  const hand = page.getByRole('region', { name: '你的手牌' });
  await activate(hand.getByRole('button', { name: '♣3', exact: true }), isMobile);
  await page.clock.pauseAt(new Date('2026-01-10T00:01:00Z'));
  await activate(page.getByRole('button', { name: '出牌', exact: true }), isMobile);
  await expect(page.getByRole('region', { name: '檯面' }).getByRole('img', { name: '♣3' })).toBeVisible({
    timeout: 5_000,
  });
  await page.clock.resume();
  await expect(page.locator('[data-bt-felt="1"]')).toBeVisible();
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBeGreaterThan(0);
});

test('big-two: juice respects reduced-motion and haptics off', async ({ page, isMobile }) => {
  test.skip(!includesGame('Big-Two'), 'selective CI');
  test.setTimeout(45_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-big-two-howto-seen', '1');
    localStorage.setItem('clubhouse:juice', JSON.stringify({ haptics: false, fx: 'full' }));
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  // Hold the CPU reply until we have observed the transient opening card.
  await page.clock.install({ time: new Date('2026-01-10T00:00:00Z') });
  await page.goto('./Games/Big-Two/');
  await page.getByPlaceholder(/例如/).fill('abc');
  await activate(page.getByRole('button', { name: '開始單局', exact: true }), isMobile);
  const hand = page.getByRole('region', { name: '你的手牌' });
  await activate(hand.getByRole('button', { name: '♣3', exact: true }), isMobile);
  await page.clock.pauseAt(new Date('2026-01-10T00:01:00Z'));
  await activate(page.getByRole('button', { name: '出牌', exact: true }), isMobile);
  await expect(page.getByRole('region', { name: '檯面' }).getByRole('img', { name: '♣3' })).toBeVisible({
    timeout: 5_000,
  });
  await page.clock.resume();
  await expect(page.locator('[data-bt-felt="1"]')).not.toHaveAttribute('data-juice-shake', '1');
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBe(0);
});

test('fifteen-puzzle: slide a tile, undo, and restart', async ({ page, isMobile }) => {
  test.skip(!includesGame('Fifteen-Puzzle'), 'selective CI');
  await page.goto('./Games/Fifteen-Puzzle/');
  const classic = page.getByRole('button', { name: '經典模式', exact: true });
  await expect(classic).toBeInViewport({ ratio: 1 });
  await activate(page.getByRole('group', { name: '盤面大小' }).getByRole('button', { name: '3×3' }), isMobile);
  await expect(page.getByRole('heading', { name: '數字推盤' })).toBeVisible();
  await activate(page.getByRole('group', { name: '打亂難度' }).getByRole('button', { name: '簡單', exact: true }), isMobile);
  await expect(page.locator('[data-fp-summary]')).toContainText('3×3 · 簡單');
  await activate(classic, isMobile);
  await expect(page.getByText('經典', { exact: false })).toBeVisible();
  await expect(page.getByText('步數：0', { exact: false })).toBeVisible();
  await expect(page.getByRole('grid', { name: /乘 .* 推盤/ })).toBeVisible();

  // PuzzleBoard exposes tiles as gridcells with aria-label「第 N 格」(N = tile value).
  const movable = page.getByRole('gridcell', { name: /第 \d+ 格/ }).and(page.locator(':enabled'));
  await expect(movable.first()).toBeVisible();
  await activate(movable.first(), isMobile);
  await expect(page.getByText('步數：1', { exact: false })).toBeVisible();

  await activate(page.getByRole('button', { name: '復原', exact: true }), isMobile);
  await expect(page.getByText('步數：0', { exact: false })).toBeVisible();

  await activate(page.getByRole('button', { name: '重開', exact: true }), isMobile);
  await expect(page.getByText('步數：0', { exact: false })).toBeVisible();
  await expect(page.getByRole('gridcell', { name: /第 \d+ 格/ }).and(page.locator(':enabled')).first()).toBeVisible();
});


test('checkers: default is bot single; series lives under more modes', async ({ page, isMobile }) => {
  test.skip(!includesGame('Checkers'), 'selective CI');
  await page.goto('./Games/Checkers/');
  // Open the settings chevron (shows current mode like 對戰・電腦).
  await activate(page.getByRole('button', { name: /對戰・|雙人對戰|系列賽|謎題/ }).first(), isMobile);
  await expect(page.getByText('更多模式', { exact: true })).toBeVisible();
  await activate(page.getByText('更多模式', { exact: true }), isMobile);
  await expect(page.getByRole('button', { name: '系列賽', exact: true })).toBeVisible();
  // Default bot play has no series score strip.
  await expect(page.getByText(/系列 \d+:\d+/)).toHaveCount(0);
});

test('checkers: variants, two-player opening, undo, and new game', async ({ page, isMobile }) => {
  test.skip(!includesGame('Checkers'), 'selective CI');
  await page.goto('./Games/Checkers/');
  await expect(page.getByRole('heading', { name: '西洋跳棋', exact: true })).toBeVisible();

  if (isMobile) {
    await page.setViewportSize({ width: 360, height: 780 });
    await expect(page.locator('.ck-board-stage')).toBeInViewport({ ratio: 1 });
  }
  // International 10×10 uses A–J labels and 20 pieces per side.
  await activate(page.getByRole('button', { name: /國際式 10×10/ }), isMobile);
  await expect(page.getByRole('button', { name: 'black man at A3', exact: true })).toBeVisible();
  await expect(page.getByText('J', { exact: true }).first()).toBeVisible();

  // Back to American 8×8 for the opening sequence.
  await activate(page.getByRole('button', { name: /美式 8×8/ }), isMobile);

  // Switch to 雙人 so the bot does not race the undo assertion.
  await activate(page.getByRole('button', { name: /對戰・|雙人對戰|系列賽|謎題/ }).first(), isMobile);
  await activate(page.getByRole('button', { name: '雙人', exact: true }), isMobile);

  const opener = page.getByRole('button', { name: 'black man at A3', exact: true });
  await expect(opener).toBeVisible();
  await activate(opener, isMobile);
  await activate(page.getByRole('button', { name: 'Empty B4', exact: true }), isMobile);
  await expect(page.getByRole('button', { name: 'black man at B4', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'black man at A3', exact: true })).toHaveCount(0);

  await activate(page.getByRole('button', { name: '悔棋', exact: true }), isMobile);
  await expect(page.getByRole('button', { name: 'black man at A3', exact: true })).toBeVisible();

  await activate(page.getByRole('button', { name: '新遊戲', exact: true }), isMobile);
  await expect(page.getByRole('button', { name: 'black man at A3', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'black man at B4', exact: true })).toHaveCount(0);
});

for (const [size, moves] of [
  [8, '52-43 23-34 61-52 21-30 56-45 34-56 67-45 25-36 65-56 36-47 74-65 16-25 52-41 30-74 72-61 12-21 50-41 21-32 43-21 10-72 54-43 14-23 45-36 27-67 70-61 74-56 43-34 72-50 34-16 07-25 76-65 56-74'],
  [10, '63-54 34-45 72-63 23-34 61-52 36-47 54-58 30-41 52-30 12-23 30-12 03-21 63-54 32-41 58-49 27-36 49-45 34-56 67-45 21-32 69-58 23-34 45-23 01-12 23-01 25-34 01-45 14-23 45-12 10-21 12-52 32-43 52-34 18-27 34-67 09-18 81-72 05-14 78-69 27-36 67-12 14-23 12-05 29-38 05-49 18-29 58-47 29-38 49-16 07-25 72-61 25-36 47-25'],
]) {
  test('checkers: finish and replay on size ' + size, async ({ page, isMobile }) => {
    test.skip(!includesGame('Checkers'), 'selective CI');
    test.setTimeout(90000);
    await page.goto('./Games/Checkers/');
    if (size === 10) await activate(page.getByRole('button', { name: /國際式 10×10/ }), isMobile);
    await activate(page.getByRole('button', { name: /對戰・|雙人對戰|系列賽|謎題/ }).first(), isMobile);
    await activate(page.getByRole('button', { name: '雙人', exact: true }), isMobile);
    // Each pair is a zero-based row and column, first the origin and then the landing.
    for (const xy of moves.split(/[ -]/)) {
      await activate(page.locator('[data-ck-cell="' + xy.split('').join(',') + '"]'), isMobile);
    }
    const dialog = page.getByRole('dialog');
    await activate(dialog.getByRole('button', { name: /再玩一局/ }), isMobile);
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: /black man at/ })).toHaveCount(size === 10 ? 20 : 12);
  });
}

test('checkers: choose either jump route to the same destination', async ({ page, isMobile }) => {
  test.skip(!includesGame('Checkers'), 'selective CI');
  await page.goto('./Games/Checkers/');
  await activate(page.getByRole('button', { name: /對戰・|雙人對戰|系列賽|謎題/ }).first(), isMobile);
  await activate(page.getByRole('button', { name: '雙人', exact: true }), isMobile);
  const square = xy => page.locator('[data-ck-cell="' + xy.split('').join(',') + '"]');
  const move = async pair => {
    for (const xy of pair.split('-')) await activate(square(xy), isMobile);
  };
  for (const pair of '52-43 23-32 56-47 25-34 43-25 16-34 65-56 05-16 54-45 27-36 45-05'.split(' ')) {
    await move(pair);
  }
  const dialog = page.getByRole('dialog', { name: '選擇跳吃路線' });
  await activate(dialog.getByRole('button', { name: '取消' }), isMobile);
  await activate(square('05'), isMobile);
  await activate(dialog.getByRole('button', { name: /H6/ }), isMobile);
  await expect(square('34')).toHaveAttribute('aria-label', /white man at E5/);
  await expect(square('36')).toHaveAttribute('aria-label', /Empty G5/);
  await expect(square('05')).toHaveAttribute('aria-label', /black king at F8/);
  await activate(page.getByRole('button', { name: '悔棋', exact: true }), isMobile);
  await move('45-05');
  await activate(dialog.getByRole('button', { name: /D6/ }), isMobile);
  await expect(square('34')).toHaveAttribute('aria-label', /Empty E5/);
  await expect(square('36')).toHaveAttribute('aria-label', /white man at G5/);
});

test('reversi: solve all fourteen puzzles and recover from a counterplay', async ({ page, isMobile }) => {
  test.skip(!includesGame('Reversi'), 'selective CI');
  test.setTimeout(90000);
  await page.goto('./Games/Reversi/');
  await activate(page.getByRole('button', { name: '殘局謎題' }), isMobile);
  await activate(page.getByRole('button', { name: /1\. 角地到手/ }), isMobile);
  const play = (r, c) => activate(page.getByRole('button', {
    name: '可下於第 ' + r + ' 列 ' + c + ' 欄', exact: true,
  }), isMobile);
  const dialog = page.getByRole('dialog');
  const answers = ['11', '18', '88', '81', '75', '44 88', '27 44', '44 85',
    '17 82', '44 88', '56', '11 18', '28', '43 46'];
  for (const [index, answer] of answers.entries()) {
    if (index === 4) {
      await play(8, 5);
      await expect(dialog).toContainText(/E8.*E7/i);
      if (isMobile) await activate(dialog.getByRole('button', { name: /悔棋/ }), isMobile);
      else await page.keyboard.press('z');
      await expect(dialog).toBeHidden();
    }
    for (const cell of answer.split(' ')) await play(...cell);
    await expect(dialog).toHaveAttribute('aria-label', /謎題完成/);
    if (index < answers.length - 1) await activate(dialog.getByRole('button', { name: /下一題/ }), isMobile);
  }
});

test('checkers: a quiet step cannot capture again before the opponent moves', async ({ page, isMobile }) => {
  test.skip(!includesGame('Checkers'), 'selective CI');
  await page.goto('./Games/Checkers/');
  const press = name => activate(page.getByRole('button',{name,exact:true}),isMobile);
  await activate(page.getByRole('button', { name: /對戰・|雙人對戰|系列賽|謎題/ }).first(), isMobile);
  await press('雙人');
  await press('black man at A3');
  await press('Empty B4');
  await press('white man at D6');
  await press('Empty C5');
  // White could now jump back onto A3, but Black must have the next turn.
  await press('black man at B4');
  await press('Empty D6');
  await expect(page.getByRole('button',{name:'black man at D6'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Empty C5'})).toBeVisible();
  await press('悔棋');
  await expect(page.getByRole('button',{name:'white man at C5'})).toBeVisible();
  await expect(page.getByRole('button',{name:'black man at B4'})).toBeVisible();
});

test('checkers: puzzle mode unlock ladder and first puzzle board', async ({ page, isMobile }) => {
  test.skip(!includesGame('Checkers'), 'selective CI');
  await page.goto('./Games/Checkers/');
  await activate(page.getByRole('button', { name: /對戰・|雙人對戰|系列賽|謎題/ }).first(), isMobile);
  await activate(page.getByRole('button', { name: '謎題', exact: true }), isMobile);

  await expect(page.getByText(/殘局謎題（10 題/)).toBeVisible();
  await expect(page.getByRole('button', { name: /1\. 一擊必殺/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /2\. 🔒/ })).toBeDisabled();

  // First puzzle: black to jump the lone white man.
  await expect(page.getByRole('button', { name: /black man at/ }).first()).toBeVisible();
  await expect(page.getByText(/已解 0\/10/)).toBeVisible();
});

test('checkers: juice win shake and vibrate stub', async ({ page, isMobile }) => {
  test.skip(!includesGame('Checkers'), 'selective CI');
  await page.addInitScript(() => {
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Checkers/');
  // Puzzle 1 is a forced one-move win — ideal for win juice.
  await activate(page.getByRole('button', { name: /對戰・|雙人對戰|系列賽|謎題/ }).first(), isMobile);
  await activate(page.getByRole('button', { name: '謎題', exact: true }), isMobile);
  await activate(page.getByRole('button', { name: 'black man at C3', exact: true }), isMobile);
  await activate(page.getByRole('button', { name: 'Empty E5', exact: true }), isMobile);
  const result = page.getByRole('dialog');
  await expect(result).toBeVisible();
  await expect(page.locator('[data-ck-board]')).toHaveAttribute('data-juice-shake', '1');
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBeGreaterThan(0);
});

test('checkers: juice respects reduced-motion and haptics off', async ({ page, isMobile }) => {
  test.skip(!includesGame('Checkers'), 'selective CI');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse:juice', JSON.stringify({ haptics: false, fx: 'full' }));
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Checkers/');
  await activate(page.getByRole('button', { name: /對戰・|雙人對戰|系列賽|謎題/ }).first(), isMobile);
  await activate(page.getByRole('button', { name: '謎題', exact: true }), isMobile);
  await activate(page.getByRole('button', { name: 'black man at C3', exact: true }), isMobile);
  await activate(page.getByRole('button', { name: 'Empty E5', exact: true }), isMobile);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('[data-ck-board]')).not.toHaveAttribute('data-juice-shake', '1');
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBe(0);
});

test('dialed-color: single-color round through feedback, overlay, and replay', async ({ page, isMobile }) => {
  test.skip(!includesGame('Dialed-Color'), 'selective CI');
  test.setTimeout(45_000);
  await page.goto('./Games/Dialed-Color/');
  await expect(page.getByRole('heading', { name: '色感記憶' })).toBeVisible();
  await activate(page.getByRole('button', { name: '1 秒', exact: true }), isMobile);
  await activate(page.getByRole('button', { name: '單色挑戰', exact: true }), isMobile);

  const submit = page.getByRole('button', { name: '提交', exact: true });
  await expect(submit).toBeVisible({ timeout: 10_000 });
  await activate(submit, isMobile);

  // Per-round feedback with HSL distance bars, then results overlay.
  await expect(page.getByText('回合回饋', { exact: true })).toBeVisible();
  const feedbackScore = await page.locator('.brand-mark.tabular-nums').innerText();
  await activate(page.getByRole('button', { name: '重調這一色' }), isMobile);
  const practice = page.getByRole('dialog', { name: '重調這一色' });
  await expect(practice).toBeVisible();
  const firstLightness = await practice.getByRole('slider', { name: '明度' }).inputValue();
  await practice.getByRole('slider', { name: '明度' }).press(firstLightness === '0' ? 'End' : 'Home');
  await activate(practice.getByRole('button', { name: '比較重調結果' }), isMobile);
  const comparison = page.getByRole('dialog', { name: '重調前後' });
  await expect(comparison.getByText(/色彩吻合度 .* → .* 分/)).toBeVisible();
  await activate(comparison.getByRole('button', { name: '換一個新目標' }), isMobile);
  await activate(page.getByRole('button', { name: '藏起色票，開始回想' }), isMobile);
  await expect(page.getByRole('img', { name: '新目標色' })).toHaveCount(0);
  await activate(page.getByRole('button', { name: '檢視第一次調色' }), isMobile);
  await expect(practice).toBeVisible();
  await activate(practice.getByRole('button', { name: '返回回合' }), isMobile);
  await expect(page.locator('.brand-mark.tabular-nums')).toHaveText(feedbackScore);
  await activate(page.getByRole('button', { name: '看結果', exact: true }), isMobile);

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('position', 'fixed');
  await activate(dialog.getByRole('button', { name: '查看色差', exact: true }), isMobile);
  await expect(dialog).toHaveCount(0);

  // 再玩一次 restarts the same mode (showing → guessing), not the landing screen.
  await activate(page.getByRole('button', { name: '再玩一次', exact: true }), isMobile);
  await expect(page.getByRole('button', { name: '提交', exact: true })).toBeVisible({ timeout: 10_000 });
});

test('dialed-color: daily challenge landing, share copy, and stats', async ({ page, isMobile }) => {
  test.skip(!includesGame('Dialed-Color'), 'selective CI');
  test.setTimeout(90_000);
  await page.goto('./Games/Dialed-Color/');
  await activate(page.getByRole('button', { name: /每日挑戰/ }), isMobile);

  // Daily flashes 5 colors at 2s each before guessing.
  const submit = page.getByRole('button', { name: '提交', exact: true });
  await expect(submit).toBeVisible({ timeout: 20_000 });

  for (let i = 0; i < 5; i += 1) {
    await activate(page.getByRole('button', { name: '提交', exact: true }), isMobile);
    await expect(page.getByText('回合回饋', { exact: true })).toBeVisible();
    const nextLabel = i < 4 ? `下一輪（第 ${i + 2} / 5 回合）` : '看結果';
    await activate(page.getByRole('button', { name: nextLabel, exact: true }), isMobile);
  }

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await activate(dialog.getByRole('button', { name: '查看並分享', exact: true }), isMobile);
  await expect(page.getByRole('button', { name: /複製分享結果/ })).toBeVisible();

  const readRecords = () => page.evaluate(() => ['daily', 'stats', 'bests'].map(key =>
    localStorage.getItem('clubhouse-dialed-color-' + key)));
  const records = await readRecords();
  expect(records.every(Boolean)).toBe(true);
  await activate(page.getByRole('button', { name: '重調第 1 回合' }), isMobile);
  await activate(page.getByRole('button', { name: '比較重調結果' }), isMobile);
  await activate(page.getByRole('button', { name: '返回回合' }), isMobile);
  expect(await readRecords()).toEqual(records);

  await activate(page.getByRole('button', { name: '回首頁', exact: true }), isMobile);
  await activate(page.getByRole('button', { name: '統計', exact: true }), isMobile);
  await expect(page.getByRole('heading', { name: '統計與紀錄' })).toBeVisible();
  await activate(page.getByRole('button', { name: '回首頁', exact: true }), isMobile);
  await expect(page.getByRole('heading', { name: '色感記憶' })).toBeVisible();
});

test('every-corner: seeded easy mid-path, undo, and give-up overlay', async ({ page, isMobile }) => {
  test.skip(!includesGame('Every-Corner'), 'selective CI');
  test.setTimeout(45_000);
  await page.goto('./Games/Every-Corner/');
  await activate(page.getByRole('button', { name: /輕鬆/ }), isMobile);
  await page.locator('#seed-input').fill('pw1');
  await activate(page.getByRole('button', { name: '用這組種子碼開始', exact: true }), isMobile);

  const board = page.getByRole('img', { name: /的盤面/ });
  await expect(board).toBeVisible();
  await expect(board).toHaveAttribute('aria-label', /已走 0 格/);

  // First arrow places the path on checkpoint 1; second extends one cell when free.
  await page.keyboard.press('ArrowRight');
  await expect(board).toHaveAttribute('aria-label', /已走 1 格/, { timeout: 5_000 });
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(async () => (await board.getAttribute('aria-label')) ?? '', { timeout: 5_000 })
    .toMatch(/已走 [12] 格/);

  const stepped = /已走 2 格/.test((await board.getAttribute('aria-label')) ?? '');
  if (stepped) {
    await activate(page.getByRole('button', { name: '退回上一步', exact: true }), isMobile);
    await expect(board).toHaveAttribute('aria-label', /已走 1 格/);
  }

  await activate(page.getByRole('button', { name: '放棄並看答案', exact: true }), isMobile);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('position', 'fixed');
  await activate(dialog.getByRole('button', { name: '再試同一題', exact: true }), isMobile);
  await expect(dialog).toHaveCount(0);
  await expect(board).toHaveAttribute('aria-label', /已走 0 格/);
});

test('freecell: scoring HUD, seeded deal, daily, stats, hint, redeal', async ({ page, isMobile }) => {
  test.skip(!includesGame('FreeCell'), 'selective CI');
  // Keep headroom on busy CI shards (par rating + mode toggles).
  test.setTimeout(90_000);
  await page.goto('./Games/FreeCell/');
  await expect(page.getByRole('heading', { name: '空當接龍', exact: true })).toBeVisible();
  await expect(page.getByText(/分數\s+\d+/)).toBeVisible();

  await page.locator('#freecell-seed').fill('11982');
  await activate(page.getByRole('button', { name: '發此局', exact: true }), isMobile);
  await expect(page.locator('#freecell-seed')).toHaveValue('11982');

  await activate(page.getByRole('button', { name: '提示' }), isMobile);
  await expect(page.locator('.fc-board-status')).toContainText(/♠|♣|♦|♥/);
  await expect(page.locator('.fc-board-status')).toContainText('→');
  const hintButton = page.getByRole('button', { name: '提示' });
  await expect(hintButton).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(hintButton).toHaveAttribute('aria-pressed', 'false');
  await activate(hintButton, isMobile);
  await expect(page.locator('.fc-board-status')).toContainText('→');
  await activate(page.getByRole('button', { name: '重新發同局' }), isMobile);
  await expect(page.locator('#freecell-seed')).toHaveValue('11982');
  await expect(page.locator('.fc-board-status')).not.toContainText('→');

  await activate(page.locator('#freecell-daily'), isMobile);
  await expect(page.getByText(/今日挑戰/)).toBeVisible();
  await expect(page.locator('#freecell-seed')).toBeDisabled();
  await expect(page.locator('#freecell-seed')).not.toHaveValue('', { timeout: 20_000 });

  await activate(page.getByRole('button', { name: '戰績' }), isMobile);
  const stats = page.getByRole('dialog', { name: /戰績/ });
  await expect(stats).toBeVisible();
  await activate(stats.getByRole('button', { name: '關閉戰績' }), isMobile);
  await expect(stats).toHaveCount(0);

  // Leave daily before 2-cell / new-game so seed input is editable and deals stay light.
  await activate(page.locator('#freecell-daily'), isMobile);
  await expect(page.locator('#freecell-seed')).toBeEnabled({ timeout: 20_000 });

  await activate(page.getByRole('button', { name: '2 格', exact: true }), isMobile);
  await expect(page.getByText(/悔棋/)).toBeVisible();

  await activate(page.getByRole('button', { name: '新遊戲' }), isMobile);
  await expect(page.locator('#freecell-seed')).not.toHaveValue('', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: '提示' })).toBeEnabled();
});

test('klondike: scoring modes, seeded deal, daily toggle, hint, redeal', async ({ page, isMobile }) => {
  test.skip(!includesGame('Klondike'), 'selective CI');
  await page.goto('./Games/Klondike/');
  await expect(page.getByRole('heading', { name: '接龍', exact: true })).toBeVisible();

  await activate(page.getByRole('button', { name: '維加斯', exact: true }), isMobile);
  await expect(page.getByText(/維加斯\s+-52/)).toBeVisible();

  await activate(page.getByRole('button', { name: '標準', exact: true }), isMobile);
  await page.locator('#klondike-seed').fill('11982');
  await activate(page.getByRole('button', { name: '發此局', exact: true }), isMobile);
  await expect(page.locator('#klondike-seed')).toHaveValue('11982');

  await activate(page.getByRole('button', { name: '提示' }), isMobile);
  await expect(page.locator('.kl-board [role="status"]')).toContainText(/→|翻開牌庫|回收廢牌/);
  await activate(page.getByRole('button', { name: '重新發同局', exact: true }), isMobile);
  await expect(page.locator('#klondike-seed')).toHaveValue('11982');

  await activate(page.locator('#klondike-daily'), isMobile);
  await expect(page.getByText(/今日挑戰/)).toBeVisible();
  await expect(page.locator('#klondike-seed')).toBeDisabled();

  // Seed today's best + keep daily mode on across reload (do not re-toggle 每日).
  await page.evaluate(() => {
    const today = (() => {
      const shifted = new Date(Date.now() + 8 * 60 * 60_000);
      const y = shifted.getUTCFullYear();
      const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
      const d = String(shifted.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    })();
    localStorage.setItem(
      'clubhouse:klondike:daily',
      JSON.stringify([
        {
          date: today,
          won: true,
          score: 320,
          elapsedSec: 180,
          moves: 90,
          drawCount: 1,
          scoreMode: 'standard',
        },
      ]),
    );
    localStorage.setItem(
      'clubhouse:klondike:settings:v1',
      JSON.stringify({
        drawCount: 1,
        scoreMode: 'standard',
        solvableOnly: true,
        playDaily: true,
      }),
    );
  });
  await page.reload();
  await expect(page.getByText(/今日挑戰/)).toBeVisible();
  await expect(page.locator('#klondike-share')).toBeVisible();

  await activate(page.getByRole('button', { name: '戰績' }), isMobile);
  const stats = page.getByRole('dialog', { name: /戰績/ });
  await expect(stats).toBeVisible();
  await expect(stats.getByText(/今日挑戰/)).toBeVisible();
  await expect(stats.getByRole('button', { name: /複製分享結果/ })).toBeVisible();
  await activate(stats.getByRole('button', { name: '關閉戰績' }), isMobile);
  await expect(stats).toHaveCount(0);

  await activate(page.getByRole('button', { name: '新局' }), isMobile);
  await expect(page.getByRole('button', { name: '提示' })).toBeEnabled();
});

test('reversi: two-player completes a round through the result overlay', async ({ page, isMobile }) => {
  test.skip(!includesGame('Reversi'), 'selective CI');
  // Greedy play is fast alone; keep headroom when Clockwork shares the worker pool.
  test.setTimeout(120_000);
  await page.goto('./Games/Reversi/');
  await activate(page.getByRole('button', { name: '雙人對戰' }), isMobile);

  const dialog = page.getByRole('dialog');
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline && !(await dialog.isVisible().catch(() => false))) {
    const legal = page.getByRole('button', { name: /可下於/ }).and(page.locator(':enabled'));
    if ((await legal.count()) > 0) {
      await activate(legal.first(), isMobile);
      continue;
    }
    const pass = page.getByRole('button', { name: /Pass/ });
    if (await pass.isVisible().catch(() => false)) {
      await activate(pass, isMobile);
      continue;
    }
    await page.waitForTimeout(50);
  }

  await expect(dialog).toBeVisible({ timeout: 5_000 });
  await expect(dialog).toHaveCSS('position', 'fixed');
  await expect(dialog).toHaveAttribute('aria-label', /獲勝|和局|對局結束/);
  await activate(dialog.getByRole('button', { name: '再玩一局' }), isMobile);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: /可下於/ }).and(page.locator(':enabled')).first()).toBeVisible();
});

test('reversi: juice win shake and vibrate stub', async ({ page, isMobile }) => {
  test.skip(!includesGame('Reversi'), 'selective CI');
  await page.addInitScript(() => {
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Reversi/');
  await activate(page.getByRole('button', { name: '殘局謎題' }), isMobile);
  await activate(page.getByRole('button', { name: /1\. 角地到手/ }), isMobile);
  const corner = page.getByRole('button', { name: '可下於第 1 列 1 欄', exact: true });
  await expect(corner).toBeVisible();
  // Observe the transient attribute while the winning move is resolving.
  await page.locator('[data-reversi-board]').evaluate((board) => {
    window.__reversiBoardShook = board.dataset.juiceShake === '1';
    if (window.__reversiBoardShook) return;
    const observer = new MutationObserver(() => {
      if (board.dataset.juiceShake === '1') {
        window.__reversiBoardShook = true;
        observer.disconnect();
      }
    });
    observer.observe(board, { attributes: true, attributeFilter: ['data-juice-shake'] });
  });
  await activate(corner, isMobile);
  const result = page.getByRole('dialog');
  await expect(result).toBeVisible({ timeout: 10_000 });
  await expect(result).toHaveAttribute('aria-label', /謎題完成/);
  await expect.poll(() => page.evaluate(() => window.__reversiBoardShook)).toBe(true);
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBeGreaterThan(0);
  expect(page.__runtimeErrors).toEqual([]);
});

test('reversi: juice respects reduced-motion and haptics off', async ({ page, isMobile }) => {
  test.skip(!includesGame('Reversi'), 'selective CI');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse:juice', JSON.stringify({ haptics: false, fx: 'full' }));
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Reversi/');
  await activate(page.getByRole('button', { name: '殘局謎題' }), isMobile);
  await activate(page.getByRole('button', { name: /1\. 角地到手/ }), isMobile);
  const corner = page.getByRole('button', { name: '可下於第 1 列 1 欄', exact: true });
  await expect(corner).toBeVisible();
  await activate(corner, isMobile);
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-reversi-board]')).not.toHaveAttribute('data-juice-shake', '1');
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBe(0);
  expect(page.__runtimeErrors).toEqual([]);
});

test('clockwork-keep: place/undo, undefended lose overlay, and replay', async ({ page, isMobile }) => {
  test.skip(!includesGame('Clockwork-Keep'), 'selective CI');
  // Undefended harsh lose is ~50s of rAF time once waves keep advancing.
  test.setTimeout(120_000);
  // Skip the soft first-run guide so lobby「開始遊戲」is the only dialog CTA match.
  await page.addInitScript(() => {
    localStorage.setItem('clockwork-keep:howto-seen', '1');
  });
  await page.goto('./Games/Clockwork-Keep/');
  await activate(page.getByRole('button', { name: '嚴苛', exact: true }), isMobile);
  await activate(page.getByRole('button', { name: '開始遊戲', exact: true }), isMobile);

  // Prep: select the cheapest tower and click the canvas to place, then undo.
  // Palette is grid-cols-3 / sm:grid-cols-6 (six towers); target by tower name.
  const tower = page.getByRole('button', { name: /發條弩台/ }).first();
  await expect(tower).toBeEnabled();
  await activate(tower, isMobile);
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.5);
  const undo = page.getByRole('button', { name: '撤銷' });
  await expect(undo).toBeEnabled();
  await activate(undo, isMobile);
  await expect(undo).toBeDisabled();

  const dialog = page.getByRole('dialog');
  await activate(page.getByRole('button', { name: '開始下一波' }), isMobile);
  const waveDeadline = Date.now() + 90_000;
  while (Date.now() < waveDeadline && !(await dialog.isVisible())) {
    // count() is non-waiting — during a wave this control is replaced by 強行加壓.
    const next = page.getByRole('button', { name: '開始下一波' });
    if ((await next.count()) > 0 && (await next.isEnabled())) {
      await activate(next, isMobile);
    }
    await page.waitForTimeout(200);
  }

  await expect(dialog).toBeVisible({ timeout: 5_000 });
  await expect(dialog).toHaveCSS('position', 'fixed');
  await expect(dialog).toHaveAttribute('aria-label', '城池失守');
  await activate(dialog.getByRole('button', { name: '再玩一次' }), isMobile);
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: '開始下一波' })).toBeVisible();
});

test('clockwork-keep: map unlocks, branch panel, and mission pack size', async ({ page, isMobile }) => {
  test.skip(!includesGame('Clockwork-Keep'), 'selective CI');
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    localStorage.setItem('clockwork-keep:howto-seen', '1');
    // Seed enough clears to unlock fork/islands free-play and branch B.
    localStorage.setItem(
      'clockwork-keep:missions-v1',
      JSON.stringify({
        clearedCount: 2,
        cleared: { 'corridor-standard': true, 'corridor-harsh': true },
        bestScore: {},
        bestWave: {},
      }),
    );
  });
  await page.goto('./Games/Clockwork-Keep/');
  await expect(page.getByRole('heading', { name: '發條守城' })).toBeVisible();
  await expect(page.getByRole('button', { name: '分岔', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: '群島', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: /雙口/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /隘道/ })).toBeDisabled();
  await activate(page.getByRole('button', { name: '分岔', exact: true }), isMobile);
  await expect(page.getByRole('button', { name: '分岔', exact: true })).toHaveClass(/border-amber-400/);
  // Accessible name comes from aria-label「開啟任務包。…」, not the visible label.
  await activate(page.getByRole('button', { name: /開啟任務包.*2\s*\/\s*10/ }), isMobile);
  await expect(page.getByRole('dialog', { name: /任務包/ })).toBeVisible();
  await expect(page.getByText('07・分岔試煉')).toBeVisible();
  await expect(page.getByText('08・群島嚴苛')).toBeVisible();
  await expect(page.getByText('09・雙口夾擊')).toBeVisible();
  await expect(page.getByText('10・隘道重錘')).toBeVisible();
  await activate(page.getByRole('button', { name: '關閉任務包' }), isMobile);

  // Branch UI on open map so the click cell is never a rock.
  await activate(page.getByRole('button', { name: '開闊', exact: true }), isMobile);
  await activate(page.getByRole('button', { name: '開始遊戲', exact: true }), isMobile);
  const tower = page.getByRole('button', { name: /發條弩台/ }).first();
  await activate(tower, isMobile);
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.45);
  // Select placed tower → shared upgrade → exclusive branch chooser.
  await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.45);
  await activate(page.getByRole('button', { name: /基礎升級/ }), isMobile);
  const curBox = (await canvas.boundingBox()) ?? box;
  await page.mouse.click(curBox.x + curBox.width * 0.35, curBox.y + curBox.height * 0.45);
  await expect(page.getByRole('button', { name: /穿甲釘/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /連射弦/ })).toBeVisible();
  await activate(page.getByRole('button', { name: /穿甲釘/ }), isMobile);
  await expect(page.getByText(/穿甲釘/)).toBeVisible();
});

test('mystery-liquid-sort: howto seeded, mix challenge and hint on home/game', async ({ page, isMobile }) => {
  test.skip(!includesGame('Mystery-Liquid-Sort'), 'selective CI');
  test.setTimeout(45_000);
  // Seed howto so「知道了」cannot collide with other CTAs under strict mode.
  await page.addInitScript(() => {
    localStorage.setItem('mls-howto-seen', '1');
    localStorage.setItem('mls-mix-intro-seen', '1');
  });
  await page.goto('./Games/Mystery-Liquid-Sort/');
  await expect(page.getByRole('heading', { name: '神秘液體排序' })).toBeVisible();
  await expect(page.getByRole('button', { name: '混合墨水挑戰' })).toBeVisible();
  await activate(page.getByRole('button', { name: '混合墨水挑戰' }), isMobile);
  await expect(page.getByRole('dialog', { name: '混合墨水挑戰' })).toBeVisible();
  await activate(page.getByRole('button', { name: '開始第一關' }), isMobile);
  await expect(page.getByText('混色配方')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('button', { name: '提示' })).toBeVisible();
});

test('instant-flash: menu modes, ladder unlock, and practice HUD', async ({ page, isMobile }) => {
  test.skip(!includesGame('Instant-Flash'), 'selective CI');
  test.setTimeout(45_000);
  await page.goto('./Games/Instant-Flash/');
  await expect(page.getByRole('heading', { name: '剎那一閃' })).toBeVisible();
  await expect(page.getByRole('button', { name: '對決階梯' })).toBeVisible();
  await expect(page.getByRole('button', { name: /每日對決/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '雙人拔刀' })).toBeVisible();

  await activate(page.getByRole('button', { name: '對決階梯' }), isMobile);
  await expect(page.getByText('見習浪人')).toBeVisible();
  await expect(page.getByRole('button', { name: '挑戰' }).first()).toBeEnabled();
  await expect(page.getByRole('button', { name: '鎖定' }).first()).toBeVisible();
  await activate(page.getByRole('button', { name: '挑戰' }).first(), isMobile);
  await expect(page.getByText(/對決 · 見習浪人/)).toBeVisible();
  await expect(page.getByLabel('左斬')).toBeVisible();
  await expect(page.getByLabel('右斬')).toBeVisible();

  // Return via ending is hard mid-fight; reload menu for practice smoke.
  await page.goto('./Games/Instant-Flash/');
  await activate(page.getByRole('button', { name: '練習設定' }), isMobile);
  await activate(page.getByRole('button', { name: '飛刀特訓' }), isMobile);
  await activate(page.getByRole('button', { name: '開始練習' }), isMobile);
  await expect(page.getByText(/練習 ·/)).toBeVisible();
  await expect(page.getByRole('button', { name: '結束練習' })).toBeVisible();
  await activate(page.getByRole('button', { name: '結束練習' }), isMobile);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-label', '練習結束');
  await activate(dialog.getByRole('button', { name: '主選單' }), isMobile);
  await expect(page.getByRole('heading', { name: '剎那一閃' })).toBeVisible();
});

test('instant-flash: versus mode mounts split controls', async ({ page, isMobile }) => {
  test.skip(!includesGame('Instant-Flash'), 'selective CI');
  await page.goto('./Games/Instant-Flash/');
  await activate(page.getByRole('button', { name: '雙人拔刀' }), isMobile);
  await expect(page.getByText('雙人拔刀')).toBeVisible();
  await expect(page.getByLabel('玩家一待機／出刀')).toBeVisible();
  await expect(page.getByLabel('玩家二待機／出刀')).toBeVisible();
  await expect(page.getByRole('button', { name: '結束對戰' })).toBeVisible();
});

test('puyo-puyo: modes, mission ladder, tutorial panel, and nightmare difficulty', async ({ page, isMobile }) => {
  test.skip(!includesGame('Puyo-Puyo'), 'selective CI');
  test.setTimeout(45_000);
  await page.goto('./Games/Puyo-Puyo/');
  if (isMobile) await page.locator('#mobile-settings').tap();
  await expect(page.getByRole('heading', { name: /魔法氣泡/ })).toBeVisible();
  await expect(page.locator('#career-stats')).toBeVisible();

  const mode = page.locator('#match-mode');
  await expect(mode).toBeVisible();
  await mode.selectOption('mission');
  await expect(page.locator('#quest-panel')).toBeVisible();
  await expect(page.getByRole('heading', { name: /任務/ })).toBeVisible();
  await expect(page.locator('#mission-select')).toBeVisible();
  // Ladder has ≥20 quests (pack 1 + pack 2; later ones locked until earlier clears).
  await expect(page.locator('#mission-select option')).toHaveCount(22);
  await expect(page.locator('#career-stats')).toContainText(/任務\s*0\/22/);
  await expect(page.locator('#player-card-p2')).toBeHidden({ timeout: 5_000 });
  await expect(page.locator('#player-card-p2')).toHaveAttribute('hidden', '');
  await expect(page.getByRole('button', { name: '顯示落點提示', exact: true })).toBeVisible();
  await activate(page.getByRole('button', { name: '顯示落點提示', exact: true }), isMobile);
  await expect(page.locator('#p1-status')).toContainText('提示');

  await mode.selectOption('tutorial');
  await expect(page.locator('#quest-panel')).toBeVisible();
  // Stage 1 is「消除入門」; later stages keep「…教室」in the title.
  await expect(page.getByRole('heading', { name: /消除入門|教室/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '下一課', exact: true })).toBeVisible();
  await expect(page.locator('#p1-status')).toContainText('提示');

  await mode.selectOption('practice');
  await expect(page.locator('#quest-panel')).toBeHidden();
  await expect(page.locator('#mode-badge')).toContainText('自由練習');

  await mode.selectOption('cpu');
  await expect(page.locator('#difficulty-field')).toBeVisible();
  await page.locator('#cpu-difficulty').selectOption('nightmare');
  await expect(page.locator('#mode-badge')).toContainText('CPU');
  await expect(page.locator('#match-status')).toContainText('惡夢');
  await expect(page.locator('#match-status')).toContainText(/4\s*手前瞻|分帧/);
});

test('puyo-puyo: daily puzzle share + board theme unlock UI', async ({ page, isMobile }) => {
  test.skip(!includesGame('Puyo-Puyo'), 'selective CI');
  test.setTimeout(45_000);
  await page.goto('./Games/Puyo-Puyo/');
  if (isMobile) await page.locator('#mobile-settings').tap();
  const mode = page.locator('#match-mode');
  await mode.selectOption('daily');
  await expect(page.locator('#mode-badge')).toContainText('每日');
  await expect(page.locator('#quest-panel')).toBeVisible();
  await expect(page.locator('#daily-meta')).toBeVisible();
  await expect(page.locator('#daily-meta')).toContainText(/台北|連勝/);
  await expect(page.getByRole('button', { name: '複製分享', exact: true })).toBeVisible();
  await activate(page.getByRole('button', { name: '複製分享', exact: true }), isMobile);
  await expect(page.locator('#board-theme')).toBeVisible();
  await expect(page.locator('#board-theme option')).toHaveCount(4);
  await expect(page.locator('#board-theme option[value="classic"]')).not.toHaveAttribute('disabled');
  // Locked themes keep the HTML disabled attribute (Playwright's toBeDisabled is flaky on <option>).
  await expect(page.locator('#board-theme option[value="sunset"]')).toHaveAttribute('disabled', '');
  await expect(page.locator('#career-stats')).toContainText(/每日連勝/);
});

test('puyo-puyo: mission hint drop clears first quest overlay', async ({ page, isMobile }) => {
  test.skip(!includesGame('Puyo-Puyo'), 'selective CI');
  test.setTimeout(60_000);
  await page.goto('./Games/Puyo-Puyo/');
  if (isMobile) await page.locator('#mobile-settings').tap();
  await page.locator('#match-mode').selectOption('mission');
  await expect(page.locator('#quest-panel')).toBeVisible();
  if (isMobile) await page.locator('#mobile-settings').tap();
  // First mission is a one-move 2-chain; hard-drop the preloaded pair after aligning via hint.
  await activate(page.getByRole('button', { name: '顯示落點提示', exact: true }), isMobile);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  // Hint for m1 is col 2 rot 0 — spawn is already col 2; hard drop.
  await page.keyboard.press(' ');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog).toHaveCSS('position', 'fixed');
  await expect(page.locator('#result-title')).toContainText(/成功|再試/);
  await activate(dialog.getByRole('button', { name: '再玩一局', exact: true }), isMobile);
  await expect(dialog).toHaveCount(0);
});

test('danmaku-abyss: craft picker, mode pack, capture gallery, dive HUD', async ({ page, isMobile }) => {
  test.skip(!includesGame('Danmaku-Abyss'), 'selective CI');
  test.setTimeout(60_000);
  await page.goto('./Games/Danmaku-Abyss/');
  await expect(page.getByRole('heading', { name: '彈幕深淵', exact: true })).toBeVisible();

  // Dismiss first-run guide if present so title CTAs stay clickable.
  const howto = page.getByRole('dialog').filter({ hasText: '上手' });
  if (await howto.count()) {
    await activate(howto.getByRole('button', { name: '知道了' }), isMobile);
    await expect(howto).toHaveCount(0);
  }

  const craftBtn = page.getByRole('button', { name: /選擇機體/ });
  await expect(craftBtn).toBeVisible();
  await activate(craftBtn, isMobile);
  const crafts = page.getByRole('dialog', { name: /選擇機體/ });
  await expect(crafts).toBeVisible();
  await expect(crafts.getByText('迅羽')).toBeVisible();
  await expect(crafts.getByText('重炮')).toBeVisible();
  await expect(crafts.getByText('縫影')).toBeVisible();
  await activate(crafts.getByRole('button', { name: '關閉機體選擇' }), isMobile);
  await expect(crafts).toHaveCount(0);

  await activate(page.getByRole('button', { name: '符卡圖鑑' }), isMobile);
  const gallery = page.getByRole('dialog', { name: /符卡圖鑑/ });
  await expect(gallery).toBeVisible();
  await activate(gallery.getByRole('button', { name: '關閉符卡圖鑑' }), isMobile);
  await expect(gallery).toHaveCount(0);

  const modesBtn = page.getByRole('button', { name: /模式.*關卡包/ });
  await expect(modesBtn).toBeVisible();
  await activate(modesBtn, isMobile);
  const modes = page.getByRole('dialog', { name: /模式.*關卡包/ });
  await expect(modes).toBeVisible();
  await expect(modes.getByText('燈守演習')).toBeVisible();
  await expect(modes.getByText('雙弦')).toBeVisible();
  await expect(modes.getByText('裂壁')).toBeVisible();
  await activate(modes.getByRole('button', { name: '關閉模式關卡包' }), isMobile);
  await expect(modes).toHaveCount(0);

  await activate(page.getByRole('button', { name: '潛入深淵' }), isMobile);
  await expect(page.getByLabel('彈幕戰場')).toBeVisible();
  await expect(page.getByText(/機體/)).toBeVisible();
  await expect(page.getByRole('button', { name: /靈擊/ })).toBeVisible();
});

test('roguelike-snake: builds, Ironsnake warning, daily streak, and run HUD', async ({
  page,
  isMobile,
}) => {
  test.skip(!includesGame('Roguelike-Snake'), 'selective CI');
  await page.goto('./Games/Roguelike-Snake/');
  await expect(page.getByRole('heading', { name: '蛇窟迴廊' })).toBeVisible();
  await expect(page.getByRole('button', { name: '開始探索' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('heading', { name: '起始身分' })).toBeVisible();
  await expect(page.getByRole('button', { name: /青鱗幼蛇/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /未解鎖/ }).first()).toBeDisabled();
  await expect(page.getByRole('heading', { name: '每日挑戰' })).toBeVisible();
  await expect(page.getByText(/連勝\s*\d+/)).toBeVisible();
  await expect(page.getByRole('button', { name: '開始今日挑戰' })).toBeVisible();
  await expect(page.getByRole('button', { name: '複製每日挑戰分享文案' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Ironsnake/ })).toBeVisible();

  await activate(page.getByRole('button', { name: /Ironsnake/ }), isMobile);
  const warn = page.getByRole('dialog', { name: /Ironsnake 硬派模式/ });
  await expect(warn).toBeVisible();
  await expect(warn.getByText(/HP 固定為 1/)).toBeVisible();
  await expect(warn.getByText(/4 選 1/)).toBeVisible();
  await expect(warn.getByText(/加血|回血/)).toBeVisible();
  await activate(warn.getByRole('button', { name: '取消' }), isMobile);
  await expect(warn).toBeHidden();

  await activate(page.getByRole('button', { name: /^成就/ }), isMobile);
  await expect(page.getByRole('dialog', { name: '成就' })).toBeVisible();
  await activate(
    page.getByRole('dialog', { name: '成就' }).getByRole('button', { name: '關閉' }),
    isMobile,
  );

  await activate(page.getByRole('button', { name: '開始探索' }), isMobile);
  await expect(page.getByText('青鱗幼蛇')).toBeVisible();
  await expect(page.getByRole('button', { name: '暫停' })).toBeVisible();
  await expect(page.getByText(/第\s*1\s*層/)).toBeVisible();
  // Touch dash pad is md:hidden; assert it only on the mobile project.
  if (isMobile) {
    await expect(page.getByRole('button', { name: '衝刺' })).toBeVisible();
  }
});

test('koi-koi: default win score is shortest under more modes', async ({ page, isMobile }) => {
  test.skip(!includesGame('Koi-Koi'), 'selective CI');
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-koi-koi-howto-seen', '1');
  });
  await page.goto('./Games/Koi-Koi/');
  await expect(page.getByText('目前：先達 7', { exact: false })).toBeVisible();
  await activate(page.getByText('更多賽制', { exact: true }), isMobile);
  await expect(page.getByRole('group', { name: '對局長度' })).toBeVisible();
  await activate(page.getByRole('button', { name: '先達 12', exact: true }), isMobile);
  await expect(page.getByText('目前：先達 12', { exact: false })).toBeVisible();
});


test('big-two: enter the cup, inspect rules and return to the same deal', async ({ page, isMobile }) => {
  test.skip(!includesGame('Big-Two'), 'selective CI');
  await page.addInitScript(() => localStorage.setItem('clubhouse-big-two-howto-seen', '1'));
  await page.goto('./Games/Big-Two/');
  await activate(page.locator('#bt-goldfinch'), isMobile);
  await expect(page.getByRole('heading', { name: '金雀盃' })).toBeVisible();
  const hand = page.locator('.finch-hand button');
  await expect(hand).toHaveCount(13);
  const cards = () => hand.evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label')));
  const deal = await cards();
  await activate(page.getByRole('button', { name: '賽況與規則' }), isMobile);
  await activate(page.getByRole('button', { name: '回到賽場' }), isMobile);
  expect(await cards()).toEqual(deal);
});

test('brick-kart-racing: switch tires before the storm lap', async ({ page, isMobile }) => {
  test.skip(!includesGame('Brick-Kart-Racing'), 'selective CI');
  await page.addInitScript(() => localStorage.setItem('brick-kart-racing:howto-seen', '1'));
  await page.goto('./Games/Brick-Kart-Racing/');
  await activate(page.locator('.storm-feature > button'), isMobile);
  const slick = page.getByRole('button', { name: /競速胎/ });
  await activate(slick, isMobile);
  await expect(slick).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /雨胎/ })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: /挑戰風暴/ })).toBeEnabled();
});

test('sailing: change the island route and switch back to trial', async ({ page, isMobile }) => {
  test.skip(!includesGame('Sailing'), 'selective CI');
  await page.goto('./Games/Sailing/');
  await activate(page.locator('[data-play-mode="voyage"]'), isMobile);
  const routes = page.locator('.journey-option');
  await expect(routes).toHaveCount(3);
  await activate(routes.last(), isMobile);
  await expect(routes.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(routes.first()).toHaveAttribute('aria-pressed', 'false');
  await activate(page.locator('[data-play-mode="trial"]'), isMobile);
  await expect(routes.last()).toBeHidden();
});

test('clockwork-keep: inspect a locked city and deploy with the drill core', async ({ page, isMobile }) => {
  test.skip(!includesGame('Clockwork-Keep'), 'selective CI');
  await page.addInitScript(() => localStorage.setItem('clockwork-keep:howto-seen', '1'));
  await page.goto('./Games/Clockwork-Keep/');
  await activate(page.locator('.midnight-entry'), isMobile);
  const cities = page.locator('.midnight-chart button');
  await expect(cities).toHaveCount(6);
  const launch = page.getByRole('button', { name: /出發迎戰/ });
  await activate(cities.last(), isMobile);
  await expect(launch).toBeDisabled();
  await activate(cities.first(), isMobile);
  await activate(page.getByRole('button', { name: /鑽芯/ }), isMobile);
  await activate(launch, isMobile);
  await expect(page.locator('.midnight-bar')).toContainText('鑽芯');
});

test('roguelike-snake: start the eclipse with the spark pair', async ({ page, isMobile }) => {
  test.skip(!includesGame('Roguelike-Snake'), 'selective CI');
  await page.goto('./Games/Roguelike-Snake/');
  await activate(page.locator('.lunar-gate'), isMobile);
  await expect(page.locator('.lunar-path')).toHaveCount(2);
  await activate(page.getByRole('button', { name: /雷牙流/ }), isMobile);
  await expect(page.getByText(/月蝕秘境 · 雷牙流 · 1 \/ 3 層 · 月印 0 \/ 2/)).toBeVisible();
});
