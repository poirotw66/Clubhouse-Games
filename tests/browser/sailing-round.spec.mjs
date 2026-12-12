import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const included = !filter || filter === '*' || filter.toLowerCase() === 'full' ||
  filter.split(/[\s,]+/).includes('Sailing');

test.use({ deviceScaleFactor: 1 });

test('sailing: steer through the harbor gates, save a best run and sail again', async ({ page, isMobile }) => {
  test.skip(!included, 'selective CI');
  test.setTimeout(240_000);
  await page.setViewportSize(isMobile ? { width: 360, height: 780 } : { width: 1024, height: 640 });
  const press = button => isMobile ? button.tap() : button.click();
  await page.clock.install();
  await page.goto('./Games/Sailing/');
  await press(page.locator('#btn-start'));
  await expect(page.locator('#tutorial-tip')).toBeVisible();
  await page.clock.pauseAt(new Date(Date.now() + 30_000));
  await press(page.locator('#btn-tutorial-ok'));
  for (let i = 0; i < 13; i++) await page.clock.fastForward(250);
  await expect(page.locator('#countdown')).toBeHidden();

  const touch = isMobile ? await page.context().newCDPSession(page) : null;
  const targets = {};
  if (touch) {
    for (const key of ['holdCourse', 'rudderLeft', 'rudderRight']) {
      const { x, y, width, height } = await page.locator('[data-hold="' + key + '"]').boundingBox();
      targets[key] = { x: x + width / 2, y: y + height / 2 };
    }
  } else await page.keyboard.down('ArrowUp');
  let previous;
  const gates = new Set();
  // Follow the helm cue with the same 250 ms reaction time on keyboard and touch.
  for (let i = 0; i < 600; i++) {
    const { degrees, gate } = await page.evaluate(() => ({
      degrees: parseFloat(document.querySelector('#cp-guide').style.transform.slice(7)),
      gate: document.querySelector('#hud-mark').textContent,
    }));
    if (gate === '完賽') break;
    gates.add(gate);
    const turn = Math.abs(degrees) > 28 ? Math.sign(degrees) : 0;
    if (turn !== previous) {
      if (touch) {
        if (previous !== undefined) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        const touchPoints = [{ ...targets.holdCourse, id: 1 }];
        if (turn) touchPoints.push({ ...(turn < 0 ? targets.rudderLeft : targets.rudderRight), id: 2 });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
      } else {
        if (previous) await page.keyboard.up(previous < 0 ? 'ArrowLeft' : 'ArrowRight');
        if (turn) await page.keyboard.down(turn < 0 ? 'ArrowLeft' : 'ArrowRight');
      }
      previous = turn;
    }
    await page.clock.fastForward(250);
  }
  if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else {
    await page.keyboard.up('ArrowUp');
    if (previous) await page.keyboard.up(previous < 0 ? 'ArrowLeft' : 'ArrowRight');
  }
  expect([...gates]).toEqual(['起航門', '檢查點 1', '檢查點 2', '檢查點 3', '檢查點 4', '終點門']);
  await expect(page.locator('#hud-progress')).toHaveText('6 / 6');
  const result = page.getByRole('dialog', { name: /完賽/ });
  await expect(result).toBeVisible();
  const final = await page.locator('#hud-time').textContent();
  await expect(page.locator('#hud-splits li').last()).toContainText(final);
  const { progress, ghost } = await page.evaluate(() => ({
    progress: JSON.parse(localStorage.getItem('sailing-progress-v5')),
    ghost: JSON.parse(localStorage.getItem('sailing-ghosts-v1'))['harbor:easy'],
  }));
  expect(progress.unlocked).toContain('beat');
  expect(progress.bests.harbor.easy).toBe(ghost.time);
  expect(ghost.samples.at(-1).t).toBeGreaterThan(ghost.time);
  expect(ghost.samples.every((s, i, all) => !i || s.t > all[i - 1].t)).toBe(true);
  await page.clock.resume();
  const retry = result.getByRole('button', { name: '再航一趟' });
  if (isMobile) await expect(retry).toBeInViewport({ ratio: 0.95 });
  await press(retry);
  await expect(page.locator('#hud-progress')).toHaveText('0 / 6');
  await expect(page.locator('#hud-mark')).toHaveText('起航門');
  await expect(page.locator('#hud-time')).toHaveText('0:00.0');
  await expect(page.locator('#hud-best')).toHaveText(final);
});
