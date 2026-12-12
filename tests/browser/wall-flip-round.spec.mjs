import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const included = !filter || /^(full|\*)$/i.test(filter) || filter.split(/[\s,]+/).includes('Wall-Flip');
test.beforeEach(async ({ page }) => {
  test.skip(!included, 'selective CI');
  await page.addInitScript(() => localStorage.setItem('wallflip.vehicle.v1', 'mars'));
});

const records = page => page.evaluate(() => ({
  profile: JSON.parse(localStorage.getItem('wallflip.stuntClub.v1')),
  board: JSON.parse(localStorage.getItem('wallflip2.board.A.vehicle.mars')),
  best: Number(localStorage.getItem('wallflip2.best.A.vehicle.mars')),
  ghost: Number(localStorage.getItem('wallflip2.ghostBest.vehicle.mars')),
}));

// Hold both pad buttons simultaneously, then release and let the rover self-level.
async function land2D(page, touch) {
  if (touch) {
    const touchPoints = await page.locator('#pad [data-act="stick"], #pad [data-act="drive"]').evaluateAll(
      buttons => buttons.map((button, id) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2, id };
      }));
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
  } else {
    await page.keyboard.down('Space');
    await page.keyboard.down('x');
  }
  await page.evaluate(() => window.__wfStep(2.5));
  if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else {
    await page.keyboard.up('x');
    await page.keyboard.up('Space');
  }
  return page.evaluate(() => {
    window.__wfStep(3.8);
    for (let i = 0; i < 20 && !window.__stats.win && !window.__stats.reason; i++) window.__wfStep(.1);
    return { ...window.__stats, screen: document.body.dataset.screen };
  });
}

test('Wall-Flip banks the landing before early retry and unlocks both liveries across contracts', async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem('wallflip.viewMode', '2d'));
  await page.goto('./Games/Wall-Flip/');
  await page.locator('.wf-challenges summary').click();
  await page.locator('[data-contract="precision"]').click();
  await page.locator('#launchStart').click();
  const touch = isMobile ? await page.context().newCDPSession(page) : null;
  if (touch) await expect(page.locator('#pad [data-act="drive"]')).toBeVisible();
  const first = await land2D(page, touch);
  expect(first).toMatchObject({ win: true, screen: 'play' });
  expect(first.rolls).toBeGreaterThan(0);
  expect(first.total).toBe(first.rolls * 50 + first.soft + first.level);
  await page.keyboard.press('r');
  expect(await page.evaluate(() => window.__stats.total)).toBe(0);
  const banked = await records(page);
  expect(banked).toMatchObject({ best: first.total, ghost: first.total,
    profile: { medals: { precision: 3 }, streak: 1 }, board: [{ s: first.total, r: first.rolls }] });

  await page.evaluate(() => window.__wfStep(.1));
  expect((await land2D(page, touch)).win).toBe(true);
  await page.evaluate(() => window.__wfStep(1));
  const options = page.locator('.wf-club-next summary');
  await options.focus();
  await page.keyboard.press('Enter');
  const review = page.locator('.wf-club-review');
  await expect(review.locator('[data-paint="amber"]')).toBeEnabled();
  await expect(review.locator('[data-paint="violet"]')).toBeDisabled();
  await review.locator('[data-contract="reserve"]').click();
  await page.locator('[data-coach-retry]').click();
  await expect(page.locator('.wf-club-live')).toContainText('省氣高手');
  expect((await land2D(page, touch)).win).toBe(true);
  await page.evaluate(() => window.__wfStep(2));
  await expect(page.locator('.wf-club-outcome')).toContainText('★★★');
  if (!await review.locator('[data-paint="violet"]').isVisible()) await options.click();
  await review.locator('[data-paint="violet"]').click();
  const earned = await records(page);
  expect(earned.profile).toMatchObject({ streak: 3, bestStreak: 3, medals: { precision: 3, reserve: 3 }, paint: 'violet' });
  expect(earned.board).toHaveLength(3);
  await page.reload();
  expect(await records(page)).toEqual(earned);
});

test('Wall-Flip 3D freezes flight time and distance at contact through rollout and translation', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('./Games/Wall-Flip/index-3d.html');
  await page.locator('#startBtn').click({ timeout: 15_000 });
  const landing = await page.evaluate(() => {
    const sim = window.__sim;
    for (let i = 0; i < 4800 && ['road', 'air'].includes(sim.state.mode); i++) {
      const drive = sim.state.mode === 'road';
      sim.step(1 / 240, { drive, suck: drive && sim.state.u > 0, left: false, right: false });
    }
    const launch = sim.state.events.find(e => e.type === 'launch');
    const { time, land, mode } = sim.state;
    // The UI processes physics events in batches, possibly after several rollout steps.
    for (let i = 0; i < 120; i++) sim.step(1 / 240, {});
    return { mode, time, distance: Math.round(Math.abs(land?.x - launch?.x)) };
  });
  expect(landing.mode).toBe('landed');
  await expect(page.getByTestId('flight-review')).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => window.__game.runTime)).toBeCloseTo(landing.time, 6);
  await expect(page.locator('#resReason')).toContainText(landing.distance + ' m');
  await page.locator('#langbtn').click();
  await expect(page.locator('#resReason')).toContainText(landing.distance + ' m');
  const board = await page.evaluate(() => JSON.parse(localStorage.getItem('wallflip3.board.vehicle.mars')));
  expect(board).toHaveLength(1);
});
