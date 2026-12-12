import {test, expect} from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const includes = folder => !filter || /^(full|\*)$/i.test(filter) || filter.split(/[\s,]+/).includes(folder);
const button = (page, name) => page.getByRole('button', {name});
const read = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const beforeMidnight = new Date('2026-06-15T23:58:00+08:00');
const afterMidnight = new Date('2026-06-16T00:00:10+08:00');

test('Dialed-Color keeps all five swatches on the starting date and refreshes on replay', async ({page}) => {
  test.skip(!includes('Dialed-Color'), 'selective CI');
  test.setTimeout(90000);
  await page.clock.setFixedTime(beforeMidnight);
  await page.goto('./Games/Dialed-Color/');
  await button(page, /^3 秒$/).click();
  await button(page, /每日挑戰/).click();
  for (let round = 1; round <= 2; round++) {
    for (let i = 1; i <= 5; i++) {
      await expect(page.getByText('記住這顏色 · ' + i + ' / 5')).toBeVisible();
    }
    if (round === 1) await page.clock.setFixedTime(afterMidnight);
    for (let i = 1; i <= 5; i++) {
      await button(page, /^提交$/).click();
      await button(page, i === 5 ? /^看結果$/ : /^下一輪/).click();
    }
    await expect(page.getByRole('dialog', {name:'每日挑戰完成'})).toBeVisible();
    await expect(page.getByText('2 秒', {exact:true}).first()).toBeVisible();
    const records = await read(page, 'clubhouse-dialed-color-daily');
    expect(records.map(r => r.date)).toEqual(round === 1 ? ['2026-06-15'] : ['2026-06-16', '2026-06-15']);
    expect(records[0].scores).toHaveLength(5);
    if (round === 1) {
      await button(page, /查看並分享/).click();
      await button(page, /再玩一次/).click();
    } else {
      expect(records[0].scores).not.toEqual(records[1].scores);
      await button(page.getByRole('dialog'), /回到主選單/).click();
      await page.reload();
      await expect(button(page, /每日挑戰.*已完成/)).toBeVisible();
      await expect(page.getByText(/每日連勝 2/).first()).toBeVisible();
    }
  }
});

test('Dialed-Color rejects a missed threshold, then awards all five ascent levels on retry', async ({page}) => {
  test.skip(!includes('Dialed-Color'), 'selective CI');
  test.setTimeout(45000);
  await page.goto('./Games/Dialed-Color/');
  // First generate a red target opposite the starting cyan. Retry with near-cyan.
  await page.evaluate(() => { Math.random = () => 0.01; });
  await button(page, /闖關模式/).click();
  await button(page, /^提交$/).click();
  await button(page, /未達 650 分.*看結果/).click();
  await expect(page.getByRole('dialog', {name:'闖關失敗 · 第 1 關'})).toBeVisible();
  const bests = () => read(page, 'clubhouse-dialed-color-bests');
  expect((await bests()).bestAscentLevel).toBe(0);
  await button(page, /查看色差/).click();
  await page.evaluate(() => { Math.random = () => 0.5; });
  await button(page, /再玩一次/).click();
  for (let i = 1; i <= 5; i++) {
    await button(page, /^提交$/).click();
    await button(page, i === 5 ? /^看結果$/ : /^下一輪/).click();
  }
  await expect(page.getByText('闖關成功').first()).toBeVisible();
  expect((await bests()).bestAscentLevel).toBe(5);
  expect((await read(page, 'clubhouse-dialed-color-stats')).modePlays.ascent).toBe(2);
});

test('Every-Corner daily retry survives midnight and records time and hints from one run', async ({page,isMobile}) => {
  test.skip(!includes('Every-Corner'), 'selective CI');
  test.setTimeout(45000);
  const daily = 'clubhouse:every-corner:daily';
  const save = 'clubhouse:every-corner:save';
  await page.clock.install({time: beforeMidnight});
  await page.goto('./Games/Every-Corner/');
  await button(page, /開始今日挑戰/).click();
  await button(page, /放棄並看答案/).click();
  await button(page, /再試同一題/).click();
  expect(await read(page, daily)).toBeNull();
  expect((await read(page, save)).seedCode).toBe('daily-2026-06-15');
  const board = page.getByRole('img', {name:/的盤面/});
  const solve = async () => {
    await board.scrollIntoViewIfNeeded();
    const box = await board.boundingBox();
    // June 15, 2026, classic 6x6. Follow the visible checkpoints in order.
    for (const id of [4,5,11,17,23,29,35,34,28,27,33,32,26,25,31,30,24,18,12,6,0,1,2,3,9,10,16,22,21,15,14,20,19,13,7,8]) {
      const x = box.x + (id % 6 + 0.5) * box.width / 6;
      const y = box.y + (Math.floor(id / 6) + 0.5) * box.height / 6;
      if (isMobile) await page.touchscreen.tap(x,y);
      else await page.mouse.click(x,y);
    }
    await expect(page.getByText('走透透了！').first()).toBeVisible();
    expect(await read(page, save)).toBeNull();
    await button(page.getByRole('dialog'), /回到主選單/).click();
  };
  await page.clock.fastForward(65000);
  await solve();
  const first = await read(page, daily);
  expect(first).toMatchObject([{date:'2026-06-15',hintsUsed:0}]);
  await page.clock.setSystemTime(new Date('2026-06-15T23:59:50+08:00'));
  await button(page, /今天已完成，再玩一次/).click();
  await button(page, /給我提示/).click();
  await page.clock.fastForward(15000);
  await solve();
  const best = await read(page, daily);
  expect(best).toMatchObject([{date:'2026-06-15',hintsUsed:1}]);
  expect(best[0].elapsedMs).toBeLessThan(first[0].elapsedMs);
  await page.keyboard.press('r');
  await button(page, /開始今日挑戰/).click();
  expect((await read(page, save)).seedCode).toBe('daily-2026-06-16');
});
