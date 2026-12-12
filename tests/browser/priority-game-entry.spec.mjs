import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const includes = (folder) => !filter || filter === '*' || filter.toLowerCase() === 'full'
  || filter.split(/[\s,]+/).includes(folder);

async function expectNoHorizontalOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}

if (includes('Wall-Flip')) {
  test('wall-flip entry: guide and language controls preserve the launch screen', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('wallflip.viewMode', '2d'));
    await page.goto('./Games/Wall-Flip/');
    const launch = page.locator('#wfLaunch');
    await expect(launch).toBeVisible();
    await expectNoHorizontalOverflow(page);
    const guide = page.locator('.wf-launch-guide').filter({ has: page.locator('[data-copy="guide"]') });
    await guide.locator('summary').focus();
    await page.keyboard.press('Space');
    await expect(guide).toHaveAttribute('open', '');
    await expect(launch).toBeVisible();
    await page.locator('.wf-launch-lang').click();
    await expect(page.locator('#launchStart')).toHaveText('Launch this run →');
    await page.locator('#launchStart').click();
    await expect(launch).toBeHidden();
    await expect(page.locator('canvas#c')).toBeVisible();
  });
}

if (includes('Clip-Clop')) {
  test('clip-clop entry: keyboard gait rehearsal requires the two diagonal pairs', async ({ page }) => {
    test.setTimeout(45_000);
    await page.goto('./Games/Clip-Clop/');
    await expect.poll(() => page.evaluate(() => !!window.__ready), { timeout: 30_000 }).toBe(true);
    for (const key of ['q', 'w', 'o']) await page.keyboard.down(key);
    await expect(page.locator('#gaitProgress')).toHaveText('0 / 2');
    for (const key of ['q', 'w', 'o']) await page.keyboard.up(key);
    for (const key of ['q', 'p']) await page.keyboard.down(key);
    await expect(page.locator('#gaitProgress')).toHaveText('1 / 2');
    for (const key of ['q', 'p']) await page.keyboard.up(key);
    for (const key of ['w', 'o']) await page.keyboard.down(key);
    await expect(page.locator('#gaitProgress')).toHaveText('2 / 2');
    for (const key of ['w', 'o']) await page.keyboard.up(key);
  });

  test('clip-clop entry: learn both diagonal beats and start a real race', async ({ page }) => {
    test.setTimeout(45_000);
    await page.goto('./Games/Clip-Clop/');
    await expect.poll(() => page.evaluate(() => !!window.__ready), { timeout: 30_000 }).toBe(true);
    await expectNoHorizontalOverflow(page);
    await page.locator('#gaitBeatA').click();
    await expect(page.locator('#gaitProgress')).toHaveText('1 / 2');
    await page.locator('#gaitBeatB').click();
    await expect(page.locator('#gaitProgress')).toHaveText('2 / 2');
    await expect(page.locator('#gaitStage')).toHaveAttribute('data-progress', '2');
    // Training is optional and must not change the actual race state.
    expect(await page.evaluate(() => window.__game?.state)).not.toBe('run');
    await page.locator('#startBtn').click();
    await expect.poll(() => page.evaluate(() => window.__game?.state)).toBe('run');
  });
}

if (includes('Baseball-Life')) {
  test('baseball-life entry: optional guide, keyboard chapters and shared seed lead to player creation', async ({ page }) => {
    await page.goto('./Games/Baseball-Life/?seed=64aa2bl7');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    const firstChapter = page.getByRole('tab', { name: /高中篇/ });
    await firstChapter.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: /選秀篇/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#bl-chapter-panel')).toContainText('電話響起');
    await page.getByRole('button', { name: /第一次當球員/ }).click();
    await expect(page.getByRole('dialog', { name: '三步上手' })).toBeVisible();
    await page.getByRole('button', { name: '知道了' }).click();
    await page.locator('.bl-seed-settings summary').click();
    await expect(page.locator('#seed-input')).toHaveValue('64aa2bl7');
    await page.getByRole('button', { name: '開始新的棒球人生', exact: true }).click();
    await expect(page.getByRole('heading', { name: '建立球員', exact: true })).toBeVisible();
    await expect(page.getByText('64aa2bl7', { exact: true })).toBeVisible();
    await expect(page.locator('#name-input')).toBeVisible();
  });
}

if (includes('Blackjack-main')) {
  test('blackjack: practicing a missed decision leaves the table and save intact', async ({ page }) => {
    await page.goto('./Games/Blackjack-main/');
    const button = (scope, name) => scope.getByRole('button', { name, exact: true });
    await button(page, '$10').click();
    const saved = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    const before = await saved();
    await button(page, '五手決策練習').click();
    const practice = page.locator('dialog.bj-practice');
    for (const [index, action] of ['要牌', '要牌', '加倍', '分牌', '投降'].entries()) {
      if (index) await button(practice, '下一手').click();
      await button(practice, action).click();
    }
    await button(practice, '重練錯題（1）').click();
    await button(practice, '停牌').click();
    await button(practice, '回到牌桌').click();
    await expect(practice).toBeHidden();
    await expect(button(page, '發牌')).toBeEnabled();
    expect(await saved()).toEqual(before);
  });
}

if (includes('Reversi')) {
  test('reversi: trying another line preserves the live board', async ({ page }) => {
    await page.goto('./Games/Reversi/');
    await page.getByRole('button', { name: '雙人對戰', exact: true }).click();
    const board = page.locator('[data-reversi-cell]');
    for (let turn = 0; turn < 4; turn++) await page.locator('[data-reversi-cell]:enabled').first().click();
    const position = () => board.evaluateAll(cells => cells.map(cell => cell.getAttribute('aria-label')));
    const before = await position();
    await page.getByRole('button', { name: '對局分析', exact: true }).click();
    await page.getByText('對局複盤 · 試下另一手').click();
    const study = page.locator('dialog.rv-study');
    await study.locator('.rv-study-options button').last().click();
    await study.getByRole('button', { name: '回到落子前' }).click();
    await study.getByRole('button', { name: '關閉複盤' }).click();
    await page.getByRole('button', { name: '關閉對局分析' }).click();
    await expect(board).toHaveCount(64);
    expect(await position()).toEqual(before);
  });
}

if (includes('Tetris')) {
  test('tetris: a hinted orbit clear earns one persistent star', async ({ page }) => {
    await page.goto('./Games/Tetris/');
    const enter = () => page.getByRole('button', { name: '星軌全消', exact: true }).click();
    await enter();
    const puzzle = page.locator('dialog.orbit-dialog');
    await puzzle.getByRole('button', { name: '提示' }).click();
    await puzzle.getByRole('button', { name: '落下' }).click();
    await expect(puzzle.getByLabel('本次獲得 1 星')).toBeVisible();
    await page.reload();
    await enter();
    await expect(puzzle.getByRole('button', { name: /第 1 關 .*1 星/ })).toBeVisible();
  });
}

if (includes('Wall-Flip')) {
  test('wall-flip: skyline goals start fresh after a failed attempt', async ({ page }) => {
    await page.goto('./Games/Wall-Flip/');
    const option = page.locator('.wf-sky-option');
    await option.click();
    await expect(option).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#launchStart').click();
    await page.keyboard.down('Space');
    await page.evaluate(() => window.__wfStep(2));
    await page.keyboard.up('Space');
    await page.evaluate(() => window.__wfStep(12));
    await expect(page.locator('.wf-sky-report')).toContainText(/中斷|incomplete/i);
    await page.locator('[data-coach-retry]').click();
    await expect(page.locator('.wf-sky-live li.current')).toHaveCount(1);
    await expect(page.locator('.wf-sky-live li.done')).toHaveCount(0);
  });
}

if (includes('Clip-Clop')) {
  test('clip-clop: sunset cup starts with all five fences visible', async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript(() => { window.__manual = true; });
    await page.goto('./Games/Clip-Clop/');
    await page.waitForFunction(() => window.__ready);
    await page.locator('#cupStart').click();
    await page.evaluate(() => window.__tick(0.05, false));
    await expect(page.locator('.prog-hurdle:visible')).toHaveCount(5);
  });
}

const newCollection = [
  ['Toy-Boxing', '.belt-gate', '知道了', '登上擂台'],
  ['Baseball-Life', '.ninth-ticket'],
  ['Dynasty', '.winter-ticket', '知道了'],
  ['Danmaku-Abyss', '.eclipse-entry', '知道了', '挑戰織月蛾'],
  ['Switchpoint-Run', '.rift-entry', '進入調度指揮中心', '駛入琥珀港'],
  ['Puyo-Puyo', '#spirit-gate'],
];
for (const [id, gate, intro, start] of newCollection) {
  if (!includes(id)) continue;
  test('fourth collection: ' + id + ' opens its challenge from a fresh visit', async ({ page, isMobile }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const press = button => isMobile ? button.tap() : button.click();
    const button = name => page.getByRole('button', { name }).first();
    await page.goto('./');
    await press(page.locator('[data-shelf="4"]'));
    await press(page.locator('[data-flagship="' + id + '"] .flagship-play'));
    if (intro) await press(button(intro));
    await press(page.locator(gate));
    if (start) {
      await press(button(start));
      await press(page.getByRole('button', { name:'暫停', exact:true }).first());
      await expect(button('繼續')).toBeVisible();
    } else if (id === 'Baseball-Life') {
      await press(page.locator('.ninth-choice').first());
      await expect(page.locator('.ninth-swing')).toContainText('揮棒');
    } else if (id === 'Dynasty') {
      await press(page.locator('.winter-confirm'));
      await expect(page.locator('.winter-desk h2')).toContainText('交換提案');
    } else {
      await press(button('彗尾龍'));
      await press(page.locator('[data-stage="8"]'));
      await expect(page.locator('#spirit-court')).toContainText('星移');
    }
    await expectNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });
}
