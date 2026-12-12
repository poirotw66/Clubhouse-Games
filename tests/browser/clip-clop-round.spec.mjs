import { expect, test } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && !['*', 'full'].includes(filter.toLowerCase()) && !filter.split(/[\s,]+/).includes('Clip-Clop')), 'selective CI');

test('clip-clop: alternate to the finish, release aero, retry and time out in daily mode', async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await page.goto('./Games/Clip-Clop/');
  await page.waitForFunction(() => window.__ready);
  await page.evaluate(() => { window.__manual = true; });
  const press = id => isMobile ? page.locator(id).tap() : page.locator(id).click();
  const frames = n => page.evaluate(count => {
    for (let i = 0; i < count; i++) window.__tick(0.05, true);
  }, n);
  await press('#startBtn');
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => window.__game.vy)).toBe(0);
  await frames(64);
  const aero = page.locator('#actAero');
  if (isMobile) await aero.dispatchEvent('pointerdown', { pointerType: 'touch' });
  else await page.keyboard.down('Shift');
  await frames(2);
  await expect(aero).toHaveClass(/is-active/);
  if (isMobile) await aero.dispatchEvent('pointerup', { pointerType: 'touch' });
  else await page.keyboard.up('Shift');
  await frames(2);
  await expect(aero).not.toHaveClass(/is-active/);

  // Pump actual key events in-page to avoid a browser round trip for each hoof.
  const race = await page.evaluate(() => {
    const game = window.__game;
    let streak = 0;
    for (let beat = 0; beat < 360 && game.state === 'run'; beat++) {
      const pair = beat % 2 ? ['KeyQ', 'KeyP'] : ['KeyW', 'KeyO'];
      const signal = type => pair.forEach(code => document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })));
      signal('keydown');
      for (let i = 0; i < 5; i++) window.__tick(0.05, true);
      signal('keyup');
      streak = Math.max(streak, game.cadenceCombo);
    }
    return { state: game.state, dnf: game.dnf, time: game.finishTime, streak };
  });
  expect(race.state).toBe('done');
  expect(race.dnf).toBe(false);
  expect(race.streak).toBeGreaterThan(3);
  await page.keyboard.press('Space');
  await frames(12);
  await expect(page.locator('#stTime')).toHaveText(race.time.toFixed(1));
  await press('#resultToTitleBtn');
  await press('#dailyBtn');
  await frames(1900);
  await expect(page.locator('#dnfBadge')).toBeVisible();
  await expect(page.locator('#stTime')).toHaveText('90.0');
  await press('#retryBtn');
  await expect(page.locator('#resultScreen')).toBeHidden();
  expect(await page.evaluate(() => {
    const { state, daily, elapsed, steps, x, dnf, cadenceCombo, finishTime } = window.__game;
    return { state, daily, elapsed, steps, x, dnf, cadenceCombo, finishTime };
  })).toEqual({ state: 'run', daily: true, elapsed: 0, steps: 0, x: 0, dnf: false, cadenceCombo: 0, finishTime: 0 });
});
