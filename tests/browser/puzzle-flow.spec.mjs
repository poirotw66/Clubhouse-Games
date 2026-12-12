import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const includes = folder => !filter || /^(full|\*)$/i.test(filter) || filter.split(/[\s,]+/).includes(folder);
const blur = page => page.evaluate(() => window.dispatchEvent(new Event('blur')));
const button = (page, name) => page.getByRole('button', { name });

test('Dialed-Color resumes the unused part of the second daily swatch', async ({page, isMobile}) => {
  test.skip(!includes('Dialed-Color'), 'selective CI');
  await page.clock.install();
  await page.goto('./Games/Dialed-Color/');
  await button(page, /每日挑戰/).click();
  await page.clock.fastForward(2050);
  const second = page.getByText(/記住這顏色 · 2 \/ 5/);
  await expect(second).toBeVisible();
  if (isMobile) await expect(button(page, /^雷達$/)).toBeDisabled();
  await page.clock.fastForward(1000);
  await blur(page);
  await expect(second).toBeHidden();
  await page.clock.fastForward(15000);
  await button(page, '繼續遊戲').click();
  await expect(second).toBeVisible();
  await page.clock.fastForward(1150);
  await expect(page.getByText(/記住這顏色 · 3 \/ 5/)).toBeVisible();
});

test('Dialed-Color blitz pauses for background time and expires once after resume', async ({page}) => {
  test.skip(!includes('Dialed-Color'), 'selective CI');
  await page.clock.install();
  await page.goto('./Games/Dialed-Color/');
  await button(page, /限時閃擊/).click();
  await page.clock.fastForward(1500);
  await expect(button(page, /^提交$/)).toBeVisible();
  await blur(page);
  await page.clock.fastForward(65000);
  await button(page, '繼續遊戲').click();
  await expect(page.getByText(/重現 · 剩 5[67-9]/)).toBeVisible();
  await button(page, /^提交$/).click();
  await page.clock.fastForward(60000);
  await expect(page.getByText('閃擊結束', {exact:true}).first()).toBeVisible();
});

test('Every-Corner resumes a touchscreen route and keeps direction rules on retry', async ({page, isMobile}) => {
  test.skip(!includes('Every-Corner'), 'selective CI');
  if (isMobile) await page.setViewportSize({width:360, height:780});
  await page.goto('./Games/Every-Corner/');
  await button(page, /打開本週挑戰/).click();
  await expect(page.getByRole('heading', {name:'本週挑戰'})).toBeVisible();
  await button(page, '回到主選單').click();
  await button(page, /輕鬆/).click();
  await page.getByRole('checkbox',{name:/方向約束/}).check();
  await page.locator('#seed-input').fill('pw1');
  await button(page, '用這組種子碼開始').click();
  const board = page.getByRole('img', {name:/的盤面/});
  const one = board.locator('text').filter({hasText:/^1$/}).last();
  await expect(one).toBeVisible();
  const rect = await one.boundingBox();
  const x = rect.x + rect.width/2, y = rect.y + rect.height/2;
  if (isMobile) await page.touchscreen.tap(x,y);
  else await page.mouse.click(x,y);
  await expect(board).toHaveAttribute('aria-label', /已走 1 格/);
  await button(page, '回到主選單').click();
  const resume = button(page, '繼續上次那一題');
  await expect(resume).toBeInViewport();
  await resume.click();
  await expect(board).toHaveAttribute('aria-label', /已走 1 格/);
  await page.reload();
  await resume.click();
  await expect(board).toHaveAttribute('aria-label', /已走 1 格/);
  await expect(page.getByText(/方向限制 ·/)).toBeVisible();
  await button(page, '放棄並看答案').click();
  await button(page, '再試同一題').click();
  await expect(board).toHaveAttribute('aria-label', /已走 0 格/);
  await expect(page.getByText(/方向限制 ·/)).toBeVisible();

  // Seed pw1 starts at cell 22. Heading north twice would skip 2 through 5.
  const cell = async number => {
    const box = await board.locator('text').filter({hasText:new RegExp('^' + number + '$')}).last().boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const origin = await cell(3);
  const step = ((await cell(1)).y - origin.y) / 4;
  const move = async id => {
    const cx = origin.x + (id % 5) * step;
    const cy = origin.y + Math.floor(id / 5) * step;
    if (isMobile) await page.touchscreen.tap(cx, cy);
    else await page.mouse.click(cx, cy);
  };
  for (const id of [22, 17, 12]) await move(id);
  await expect(board).toHaveAttribute('aria-label', /已走 2 格/);
  await expect(page.getByText('請先經過數字 2。')).toBeVisible();
  await button(page, '退回上一步').click();
  for (const id of [21,20,15,16,11,10,5,0,1,6,7,2,3,4,9,14,19,24,23,18,17,12,13,8]) await move(id);
  await expect(page.getByText('走透透了！').first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('clubhouse:every-corner:save'))).toBeNull();
});

test('Mystery-Liquid-Sort keeps both racks accessible for pour, undo and restart', async ({page,isMobile}) => {
  test.skip(!includes('Mystery-Liquid-Sort'), 'selective CI');
  await page.setViewportSize(isMobile ? {width:360,height:780} : {width:1280,height:720});
  await page.goto('./Games/Mystery-Liquid-Sort/');
  const press = async name => isMobile ? button(page,name).tap() : button(page,name).click();
  await press(/^知道了$/);
  await press(/^冒險模式$/);
  await expect(page.getByRole('heading',{name:'1',exact:true})).toBeInViewport();
  const tubes = page.locator('.mls-racks [aria-label^="試管 "]');
  await expect(tubes).toHaveCount(5);
  const checkLayout = async () => {
    for (const tube of await tubes.all()) await expect(tube).toBeInViewport({ratio:0.99});
    await expect(button(page,/^復原$/)).toBeInViewport({ratio:0.99});
    await expect(page.locator('.mls-coins')).toBeInViewport({ratio:0.99});
  };
  await checkLayout();
  if (isMobile) {
    await page.setViewportSize({width:844,height:390});
    await checkLayout();
    await page.setViewportSize({width:360,height:780});
    await checkLayout();
  }
  await press(/^試管 1$/);
  await press(/^試管 4$/);
  await expect(page.getByText('1步',{exact:true}).first()).toBeVisible();
  await press(/^復原$/);
  await expect(page.getByText('0步',{exact:true}).first()).toBeVisible();
  await press(/^試管 1$/);
  await press(/^試管 5$/);
  await expect(page.getByText('1步',{exact:true}).first()).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await press(/^重新開始$/);
  await expect(page.getByText('0步',{exact:true}).first()).toBeVisible();
  await checkLayout();
});

test('Mystery-Liquid-Sort timed orders pause inside settings and resume', async ({page}) => {
  test.skip(!includes('Mystery-Liquid-Sort'), 'selective CI');
  await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem('mls-howto-seen', '1');
    localStorage.setItem('mls-mix-intro-seen', '1');
  });
  await page.goto('./Games/Mystery-Liquid-Sort/');
  await button(page,/^快速遊玩$/).click();
  await button(page,/^限時$/).click();
  await button(page,/簡單/).first().click();
  const clock = page.getByText(/^剩餘 \d+:\d\d$/);
  await expect(clock).toBeVisible();
  await page.clock.fastForward(2300);
  await button(page,/^設定$/).click();
  const before = await clock.textContent();
  await page.clock.fastForward(15000);
  await expect(clock).toHaveText(before);
  await page.locator('button[aria-label="關閉"]').click();
  await page.clock.fastForward(2000);
  await expect(clock).not.toHaveText(before);
  await expect(clock).toBeInViewport();
});

test('Fifteen-Puzzle resumes a saved board with undo and confirms replacement', async ({page,isMobile}) => {
  test.skip(!includes('Fifteen-Puzzle'), 'selective CI');
  if (isMobile) await page.setViewportSize({width:360,height:780});
  const use = item => isMobile ? item.tap() : item.click();
  const press = name => use(page.getByRole('button',{name,exact:typeof name === 'string'}));
  const board = () => page.getByRole('gridcell').evaluateAll(cells => cells.map(el => el.getAttribute('aria-label')));
  await page.goto('./Games/Fifteen-Puzzle/');
  await press('經典模式');
  const tile = page.locator('[role="gridcell"]:enabled').first();
  await expect(tile).toBeVisible();
  const opening = await board();
  await use(tile);
  const changed = await board();
  expect(changed).not.toEqual(opening);
  await press('回到主選單');
  await press('經典模式');
  await press('取消');
  await page.reload();
  await press(/繼續上局/);
  expect(await board()).toEqual(changed);
  await press('復原');
  expect(await board()).toEqual(opening);
  await use(tile);
  await press('重開');
  await page.keyboard.press('Escape');
  expect(await board()).toEqual(changed);
  await press('重開');
  await press('確定重開');
  expect(await board()).toEqual(opening);
  await press('回到主選單');
  await press(/衝刺限時/);
  await press('開始新局');
  await expect(page.getByText(/剩餘 90s/).first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('Fifteen-Puzzle sprint pauses on blur, preserves fractions and retries the same layout', async ({page}) => {
  test.skip(!includes('Fifteen-Puzzle'), 'selective CI');
  await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});
  await page.goto('./Games/Fifteen-Puzzle/');
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await button(page,/衝刺限時/).click();
  const layout = () => page.getByRole('gridcell').evaluateAll(cells=>cells.map(el=>el.getAttribute('aria-label')));
  const start = await layout();
  const remaining = sec => expect(page.getByText('剩餘 '+sec+'s',{exact:false}).first()).toBeVisible();
  await remaining(90);
  await page.clock.fastForward(750);
  await blur(page);
  await page.clock.fastForward(100000);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('r');
  await button(page,/繼續遊戲/).click();
  expect(await layout()).toEqual(start);
  await page.clock.fastForward(250);
  await remaining(89);
  await page.clock.fastForward(89000);
  await expect(page.getByText('時間到',{exact:true}).first()).toBeVisible();
  await button(page,/原題再試/).click();
  expect(await layout()).toEqual(start);
  await remaining(90);
});

test('Fifteen-Puzzle campaign enforces remaining steps, retries, solves and unlocks', async ({page,isMobile}) => {
  test.skip(!includes('Fifteen-Puzzle'), 'selective CI');
  test.setTimeout(60000);
  await page.goto('./Games/Fifteen-Puzzle/');
  const use = item => isMobile ? item.tap() : item.click();
  const push = n => use(page.getByRole('gridcell',{name:new RegExp('^第 '+n+' 格')}));
  await use(button(page,/闖關階梯/));
  await expect(button(page,/專注 3×3/)).toBeDisabled();
  await use(button(page,/熱身 3×3/));
  for (let i=0; i<5; i++) { await push(1); await push(7); }
  await push(1);
  await expect(page.getByText(/剩下 1 步/)).toBeVisible();
  await push(7);
  await expect(page.getByText('步數用盡',{exact:true}).first()).toBeVisible();
  await use(button(page,/原題再試/));
  for (const n of [7,1,3,2,1]) await push(n);
  await page.reload();
  await use(button(page,/繼續上局/));
  for (const n of [5,8,7,4,1,2,3,6]) await push(n);
  await expect(page.getByText('完成！',{exact:true}).first()).toBeVisible();
  await use(button(page,/下一關/));
  await expect(page.getByRole('heading',{name:/專注 3×3/})).toBeVisible();
  await page.reload();
  await use(button(page,/闖關階梯/));
  await expect(button(page,/專注 3×3/)).toBeEnabled();
});
