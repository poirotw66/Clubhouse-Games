import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const includes = game => !filter || /^(full|\*)$/i.test(filter) || filter.split(/[\s,]+/).includes(game);

async function freezeTime(page, isMobile) {
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T12:00:02Z'));
}

test('tetris round: reading stats freezes gravity, top out and retry without held input', async ({page, isMobile}) => {
  test.skip(!includes('Tetris'), 'selective CI');
  await freezeTime(page, isMobile);
  await page.goto('./Games/Tetris/');
  const button = name => page.getByRole('button', {name, exact:true});
  const press = name => isMobile ? button(name).tap() : button(name).click();
  const board = page.locator('[data-tetris-board="1"]');
  await expect(board).toBeVisible();
  const cells = () => board.locator('.tetris-well-pit > .aspect-square').evaluateAll(nodes =>
    nodes.flatMap((n, i) => n.classList.contains('tetris-resin-cell') ? [i] : []));
  await page.clock.runFor(1050);
  const start = await cells();
  expect(start).toHaveLength(4);
  await press('牌局統計');
  await page.keyboard.press('ArrowLeft');
  await page.clock.runFor(2500);
  await expect(button('關閉牌局統計')).toBeVisible();
  await press('關閉牌局統計');
  await page.clock.runFor(150);
  expect(await cells()).toEqual(start);
  await page.clock.runFor(600);
  expect(await cells()).toEqual(start.map(i => i + 10));
  await press('暫停遊戲');
  await page.keyboard.down('ArrowDown');
  await press('繼續遊戲');
  await page.clock.runFor(250);
  await page.keyboard.up('ArrowDown');
  expect(await cells()).toEqual(start.map(i => i + 10));
  const dialog = page.getByRole('dialog', {name:'遊戲結束'});
  await board.click({position:{x:8,y:8}});
  for (let i = 0; i < 25 && !(await dialog.isVisible()); i++) {
    if (isMobile) await press('瞬間落下');
    else await page.keyboard.press('Space');
  }
  await expect(dialog).toBeVisible();
  if (isMobile) await press('再玩一局');
  else await page.keyboard.press('r');
  await expect(dialog).toBeHidden();
  await page.clock.runFor(950);
  expect(await cells()).toHaveLength(4);
});

test('tetris round: CPU waits for setup and a completed series restarts at zero', async ({page, isMobile}) => {
  test.skip(!includes('Tetris'), 'selective CI');
  await freezeTime(page, isMobile);
  await page.goto('./Games/Tetris/');
  const press = name => {
    const button = page.getByRole('button', {name});
    return isMobile ? button.tap() : button.click();
  };
  const series = () => page.evaluate(() => JSON.parse(localStorage.getItem('clubhouse:tetris-versus-meta-v1')));
  await press(/切換模式/);
  const panel = page.getByRole('dialog', {name:'牌局統計與進階選單'});
  const versus = panel.getByRole('button', {name:/對戰 CPU/});
  if (isMobile) await versus.tap();
  else await versus.click();
  const cpu = page.locator('.tetris-well-pit').last();
  const grid = () => cpu.locator('.tetris-resin-cell').evaluateAll(cells =>
    cells.map(cell => Array.from(cell.parentElement.children).indexOf(cell)));
  await expect(page.locator('.tetris-well-pit')).toHaveCount(2);
  const before = await grid();
  await press(/BO3 系列賽/);
  await page.clock.runFor(3500);
  expect(await grid()).toEqual(before);
  await press(/關閉牌局統計/);
  for (const losses of [1,2]) {
    for (let i=0; i<25 && !await page.getByRole('dialog').isVisible(); i++) {
      if (isMobile) await press(/^瞬間落下$/);
      else await page.keyboard.press('Space');
    }
    await expect.poll(series).toMatchObject({bo3:true, seriesCpu:losses, seriesPlayer:0});
    await press(losses === 1 ? /^下一局$/ : /^新系列賽$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await expect.poll(series).toMatchObject({bo3:true, seriesCpu:0, seriesPlayer:0});
});

test('tetris round: daily score follows the seed through midnight and returns to menu', async ({page, isMobile}) => {
  test.skip(!includes('Tetris'), 'selective CI');
  await freezeTime(page, isMobile);
  await page.clock.setSystemTime(new Date('2026-01-01T15:59:59Z'));
  await page.goto('./Games/Tetris/');
  const press = name => {
    const button = page.getByRole('button', {name});
    return isMobile ? button.tap() : button.click();
  };
  await press(/切換模式/);
  await press(/每日 Ultra/);
  await page.clock.runFor(1800);
  for (let i = 0; i < 25 && !await page.getByRole('dialog').isVisible(); i++) {
    if (isMobile) await press(/^瞬間落下$/);
    else await page.keyboard.press('Space');
  }
  await expect(page.getByRole('button', {name:'複製分享'})).toBeVisible();
  await expect(page.getByRole('button', {name:'再玩一局'})).toBeFocused();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('clubhouse:tetris-daily-v1'))))
    .toMatchObject({days: [{date:'2026-01-01', ultra:{attempts:1}}]});
  await press(/^回到主選單$/);
  await expect(page.locator('[data-tetris-board="1"]')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('puyo round: undo restores the first move and its score before a two-move clear', async ({page, isMobile}) => {
  test.skip(!includes('Puyo-Puyo'), 'selective CI');
  await freezeTime(page, isMobile);
  await page.addInitScript(() => localStorage.setItem('clubhouse-puyo-stats', JSON.stringify({
    missionClears: {'m1-two':true,'m2-three':true,'m3-four':true},
  })));
  await page.goto('./Games/Puyo-Puyo/');
  const press = async (selector, key) => {
    if (isMobile) await page.locator(selector).tap();
    else if (key) await page.keyboard.press(key);
    else await page.locator(selector).click();
  };
  if (isMobile) await press('#mobile-settings');
  await page.locator('#match-mode').selectOption('mission');
  await page.locator('#mission-select').selectOption('m4-two-build');
  if (isMobile) await press('#mobile-settings');
  const progress = page.locator('#quest-progress');
  await expect(progress).toContainText('剩餘 2 手');
  const drop = () => press('#touch-drop', 'Space');
  await drop();
  await page.clock.runFor(900);
  await expect(progress).toContainText('剩餘 1 手');
  await press('#touch-undo','u');
  await expect(progress).toContainText('剩餘 2 手');
  await expect(page.locator('#p1-score')).toHaveText('0');
  for (let i = 0; i < 3; i++) await press('#touch-left','ArrowLeft');
  await drop();
  await page.clock.runFor(800);
  await press('#touch-left','ArrowLeft');
  await drop();
  await page.clock.runFor(2400);
  await expect(page.locator('#result-overlay')).toBeVisible();
  await expect(page.locator('#result-title')).toContainText('成功');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('clubhouse-puyo-stats')).missionClears['m4-two-build'])).toBe(true);
  await expect(page.locator('#result-next')).toBeVisible();
  await press('#result-restart');
  await expect(page.locator('#mission-select')).toHaveValue('m4-two-build');
  await expect(progress).toContainText('剩餘 2 手');
  await expect(page.locator('#p1-score')).toHaveText('0');
});

test('puyo round: timed quest stops for handbook, opens the next mission and returns to settings', async ({page, isMobile}) => {
  test.skip(!includes('Puyo-Puyo'), 'selective CI');
  await freezeTime(page, isMobile);
  if (!isMobile) await page.setViewportSize({width: 1080, height: 850});
  await page.goto('./Games/Puyo-Puyo/');
  await page.evaluate(() => {
    const ids = Array.from(document.querySelectorAll('#mission-select option'), node => node.value);
    localStorage.setItem('clubhouse-puyo-stats', JSON.stringify({
      lastMode:'mission', missionClears: Object.fromEntries(ids.slice(0,15).map(id => [id, true])),
    }));
  });
  await page.reload();
  const press = id => isMobile ? page.locator(id).tap() : page.locator(id).click();
  const progress = page.locator('#quest-progress');
  await expect(progress).toContainText('剩餘 45 秒');
  await press('#btn-open-handbook');
  await page.keyboard.press('ArrowLeft');
  await page.clock.runFor(2500);
  await expect(progress).toContainText('剩餘 45 秒');
  await press('#btn-handbook-done');
  await page.clock.runFor(1200);
  await expect(progress).toContainText('剩餘 44 秒');
  const drop = async () => {
    if (isMobile) await press('#touch-drop');
    else {
      await press('#btn-quest-hint');
      await expect(page.locator('#p1-field')).toBeFocused();
      await page.keyboard.press('Space');
    }
    await page.clock.runFor(2300);
  };
  await drop();
  await expect(page.locator('#result-next')).toBeVisible();
  await press('#result-next');
  await expect(page.locator('#mission-select')).toHaveValue('m17-clear-blue-timed');
  await drop();
  await press('#result-to-title');
  await expect(page.locator('#match-mode')).toBeVisible();
  await expect(page.locator('#result-overlay')).toBeHidden();
  await page.locator('#mission-select').selectOption('m1-two');
  await expect(page.locator('#quest-title')).toContainText('任務 1：');
});
