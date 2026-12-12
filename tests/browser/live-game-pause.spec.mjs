import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const includes = folder => !filter || filter === '*' || filter.toLowerCase() === 'full'
  || filter.split(/[\s,]+/).includes(folder);

test.beforeEach(async ({ page, isMobile }) => {
  test.setTimeout(60000);
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
});

async function frozen(page, clock, ms) {
  const before = await clock.textContent();
  await page.waitForTimeout(ms);
  await expect(clock).toHaveText(before);
  return before;
}

test('sailing holds the tutorial, pauses wind and race, then restarts practice', async ({ page, isMobile }) => {
  const press = id => isMobile ? page.locator(id).tap() : page.locator(id).click();
  test.skip(!includes('Sailing'), 'selective CI');
  await page.goto('./Games/Sailing/');
  await press('#btn-start');
  await expect(page.locator('#tutorial-tip')).toBeVisible();
  const countdown = page.locator('#countdown');
  await expect(countdown).toHaveText('3');
  await frozen(page, countdown, 1400);
  await press('#btn-tutorial-ok');
  await expect(countdown).toBeHidden({ timeout: 25000 });
  const clock = page.locator('#hud-time');
  await expect(clock).not.toHaveText('0:00.0');
  if (isMobile) {
    await expect(page.locator('#cockpit')).toBeHidden();
    await expect(page.locator('#compact-time')).toBeVisible();
  }
  await press('#btn-pause');
  const dialog = page.locator('#sailing-pause');
  await expect(dialog).toBeVisible();
  if (isMobile) {
    await press('#pause-gauges summary');
    await expect(dialog.locator('#cockpit-left')).toBeVisible();
  }
  await page.keyboard.press('r');
  const time = await frozen(page, clock, 550);
  await press('#pause-resume');
  await expect(clock).not.toHaveText(time);
  await press('#btn-help');
  await frozen(page, clock, 450);
  await press('#btn-help-close');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(dialog).toBeVisible();
  await press('#pause-menu');
  await press('[data-play-mode=practice]');
  await press('#btn-start');
  await expect(page.locator('#practice-hud')).toBeVisible();
  await page.keyboard.press('p');
  await expect(dialog).toBeVisible();
  await press('#pause-restart');
  await expect(dialog).toBeHidden();
  await expect(countdown).toBeHidden({ timeout: 18000 });
  await expect(page.locator('#practice-clock')).not.toHaveText('0:00.0');
});

test('toy boxing freezes countdown and round clock until explicit resume', async ({ page, isMobile }) => {
  const press = name => {
    const button = page.getByRole('button', { name, exact: true });
    return isMobile ? button.tap() : button.click();
  };
  test.skip(!includes('Toy-Boxing'), 'selective CI');
  await page.goto('./Games/Toy-Boxing/');
  await press('知道了');
  await page.locator('.boxing-start').click();
  await press('暫停');
  const dialog = page.getByRole('dialog', { name: '比賽暫停' });
  await expect(dialog).toBeVisible();
  const clock = page.locator('.boxing-hud span.tabular-nums');
  await expect(clock).toHaveText('1:00');
  await frozen(page, clock, 4300);
  await press('繼續比賽');
  await expect(clock).not.toHaveText('1:00', { timeout: 10000 });
  const stamina = page.locator('.boxing-hud [title="耐力"] > div').first();
  if (isMobile) await press('勾拳');
  else await page.keyboard.press('k');
  await expect.poll(async () => stamina.evaluate(el => el.clientWidth / el.parentElement.clientWidth)).toBeLessThan(0.95);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(dialog).toBeVisible();
  const time = await frozen(page, clock, 1250);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(clock).not.toHaveText(time);
  await page.keyboard.press('p');
  await press('返回選單');
  await expect(page.locator('.boxing-start')).toBeVisible();
});

test('brick kart freezes the race in the dossier and clears held throttle on blur', async ({ page, isMobile }) => {
  test.skip(!includes('Brick-Kart-Racing'), 'selective CI');
  await page.goto('./Games/Brick-Kart-Racing/');
  await page.getByRole('dialog', {name: '操作教學'}).getByRole('button').click();
  await page.getByText(/開始比賽/).first().click();
  const clock = page.locator('.kart-lap p').nth(2);
  await expect(clock).toHaveText(/\d+'\d+"/, {timeout: 20000});
  if (isMobile) {
    await page.getByText(/情資/).first().tap();
    await expect(page.getByRole('dialog', { name: '車隊情資檔案' })).toBeVisible();
    await frozen(page, clock, 500);
    await page.keyboard.press('Escape');
  }
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW' }));
    window.dispatchEvent(new Event('blur'));
  });
  const resume = page.getByRole('button', { name: '繼續比賽' });
  await expect(resume).toBeVisible();
  const time = await frozen(page, clock, 550);
  await resume.click();
  await expect(clock).not.toHaveText(time);
  await page.waitForTimeout(450);
  if (isMobile) await expect(page.locator('.kart-speed strong')).toHaveText('0');
  await page.keyboard.press('p');
  await expect(resume).toBeVisible();
  await page.getByRole('dialog').getByRole('button', {name:'回到主選單'}).click();
  await expect(page.getByText(/開始比賽/).first()).toBeVisible();
});

test('clip-clop pauses during a stride, keeps P for the hoof and retries practice', async ({page, isMobile}) => {
  test.skip(!includes('Clip-Clop'), 'selective CI');
  const press = id => isMobile ? page.locator(id).tap() : page.locator(id).click();
  await page.goto('./Games/Clip-Clop/');
  await page.waitForFunction(() => window.__ready);
  await press('#practiceBtn');
  const dialog = page.locator('#runPause');
  await press('#pauseBtn');
  await expect(dialog).toBeVisible();
  const frame = () => page.evaluate(() => window.__game.frame);
  const atPause = await frame();
  await page.keyboard.press('r');
  await page.waitForTimeout(450);
  expect(await frame()).toBe(atPause);
  await press('#langBtn');
  await expect(page.locator('#runResume')).toHaveText('Resume');
  await press('#runResume');
  await expect.poll(frame).toBeGreaterThan(atPause);
  await page.keyboard.down('p');
  await expect(page.locator('#key-KeyP')).toHaveClass(/down/);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(dialog).toBeVisible();
  await expect(page.locator('#key-KeyP')).not.toHaveClass(/down/);
  await page.keyboard.up('p');
  await press('#runRetry');
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => window.__game.practice)).toBe(true);
  await page.keyboard.press('b');
  await press('#runMenu');
  await expect(page.locator('#startBtn')).toBeVisible();
  await expect(page.locator('#corner #langBtn')).toBeVisible();
});

test('clockwork keep freezes prep while reading and ignores wave shortcuts while paused', async ({page}) => {
  test.skip(!includes('Clockwork-Keep'), 'selective CI');
  await page.goto('./Games/Clockwork-Keep/');
  await page.getByRole('button', {name:'開始遊戲', exact:true}).click();
  const timer = page.getByText(/^準備中…/);
  await expect(timer).toBeVisible();
  await page.locator('[title="快捷鍵小抄 (?)"]').click();
  const guide = page.getByRole('dialog', { name: '操作快捷鍵小抄' });
  await expect(guide).toBeVisible();
  const before = await frozen(page, timer, 1400);
  await page.keyboard.press('Escape');
  await expect(guide).toBeHidden();
  await expect(timer).not.toHaveText(before);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const pause = page.getByRole('dialog', {name: '已暫停'});
  await expect(pause).toBeVisible();
  await page.keyboard.press('t');
  await page.keyboard.press('1');
  await frozen(page, timer, 1200);
  await pause.getByText('繼續遊戲').click();
  await page.getByRole('button', {name: '開始下一波'}).click();
  await expect(page.getByText(/戰鬥中…/)).toBeVisible();
  await page.keyboard.press('p');
  await expect(pause).toBeVisible();
  await pause.getByText('回到主選單').click();
  await expect(page.getByRole('button', {name:'開始遊戲', exact:true})).toBeVisible();
});

test('cinder keep freezes waves during guide and requires resume after losing focus', async ({page,isMobile}) => {
  test.skip(!includes('Cinder-Keep'), 'selective CI');
  await page.goto('./Games/Cinder-Keep/#seed=4&ff=25', {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.__cw?.G.phase === 'play' && !document.getElementById('load'));
  const time = () => page.evaluate(() => window.__cw.G.t);
  await page.locator('#ck-guide-btn').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const guideTime = await time();
  await page.waitForTimeout(500);
  expect(await time()).toBe(guideTime);
  await page.keyboard.press('Escape');
  await expect.poll(time).toBeGreaterThan(guideTime);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const pausedTime = await time();
  await page.waitForTimeout(500);
  expect(await time()).toBe(pausedTime);
  if (isMobile) {
    const tapControl = async id => {
      const point = await page.evaluate(id => {
        const {UI,R} = window.__cw;
        const rect = UI.hud.find(item => item.id === id);
        return [(rect.x + rect.w / 2) / R.dpr, (rect.y + rect.h / 2) / R.dpr];
      }, id);
      await page.touchscreen.tap(...point);
    };
    await tapControl('speed');
    expect(await page.evaluate(() => window.__cw.G.speed)).toBe(2);
    expect(await time()).toBe(pausedTime);
    await tapControl('pause');
  } else await page.keyboard.press('p');
  await expect.poll(time).toBeGreaterThan(pausedTime);
});

test('switchpoint pauses the pursuit in the dispatch drawer and restores control', async ({ page, isMobile }) => {
  test.skip(!includes('Switchpoint-Run'), 'selective CI');
  await page.goto('./Games/Switchpoint-Run/');
  await page.getByText('進入調度指揮中心').click();
  await page.getByText(/扳道出發/).click();
  const distance = page.locator('.sr-hud-chip').first();
  await expect(distance).toContainText(/\d+m/);
  if (isMobile) {
    await page.getByText(/調度情報/).first().tap();
    await expect(page.getByRole('dialog')).toBeVisible();
    const readAt = await frozen(page, distance, 600);
    await page.keyboard.press('Escape');
    await expect(distance).not.toHaveText(readAt);
  }
  const pause = page.getByRole('button', {name:'暫停', exact:true});
  if (isMobile) await pause.tap();
  else await pause.click();
  const time = await frozen(page, distance, 500);
  await page.getByText('繼續遊戲').click();
  await expect(distance).not.toHaveText(time);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByText('調度運轉暫停')).toBeVisible();
});

test('danmaku pause prevents stock loss and ignores queued inputs', async ({ page, isMobile }) => {
  test.skip(!includes('Danmaku-Abyss'), 'selective CI');
  await page.goto('./Games/Danmaku-Abyss/');
  await page.getByText('知道了', {exact:true}).click();
  await page.getByRole('button', {name:'潛入深淵', exact:true}).click();
  const pause = page.getByRole('button', {name:'暫停', exact:true});
  const stock = page.locator('[aria-label="靈擊數"]');
  const action = page.getByRole('button', {name:'靈擊', exact:true});
  await page.waitForTimeout(2600);
  if (isMobile) await pause.tap();
  else await pause.click();
  await expect(action).toBeDisabled();
  await page.keyboard.press('z');
  const before = await frozen(page, stock, 500);
  await page.getByText('繼續遊戲').click();
  await expect(action).toBeEnabled();
  await page.waitForTimeout(300);
  await expect(stock).toHaveText(before);
  if (isMobile) await action.tap();
  else await page.keyboard.press('z');
  await expect(stock).not.toHaveText(before);
});

test('Instant-Flash freezes health during drawer and blur, clears hold and restarts with R', async ({page,isMobile}) => {
  test.skip(!includes('Instant-Flash'), 'selective CI');
  await page.goto('./Games/Instant-Flash/');
  const press = async name => {
    const item = page.getByRole('button',{name}).first();
    if (isMobile) await item.tap();
    else await item.click();
  };
  await press(/^對決階梯$/);
  await press(/^挑戰$/);
  const health = page.locator('[aria-label="剩餘體力"]');
  await expect(health).toHaveText('100');
  await press(/光譜$/);
  await frozen(page, health, 4500);
  await press(/^關閉$/);
  await page.keyboard.down('a');
  await expect(page.getByText(/集中·/).first()).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByRole('dialog',{name:'已暫停'})).toBeVisible();
  await page.keyboard.up('a');
  await frozen(page, health, 4500);
  await press(/^繼續遊戲$/);
  await expect(page.getByText(/集中·/)).toHaveCount(0);
  await expect(health).not.toHaveText('100',{timeout:10000});
  await page.keyboard.press('r');
  await expect(health).toHaveText('100');
  await press(/^暫停遊戲$/);
  await expect(page.getByRole('dialog',{name:'已暫停'})).toBeVisible();
  await press(/^繼續遊戲$/);
  if (isMobile) await page.setViewportSize({width:844,height:390});
  const actors = page.locator('.flash-actor img');
  await expect(actors).toHaveCount(2);
  for (const actor of await actors.all()) {
    await expect(actor).toBeInViewport({ratio:0.99});
    await expect.poll(() => actor.evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
  }
});
