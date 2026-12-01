import { expect, test } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER ?? '').trim();
test.skip(!!filter && filter !== '*' && filter.toLowerCase() !== 'full' && !filter.split(/[\s,]+/).includes('Toy-Baseball'), 'selective CI');

const activate = (locator, mobile) => mobile ? locator.tap() : locator.click();

async function freezeClock(page) {
  const start = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 5000));
}

test('Toy Baseball known pitches share a windup and report their actual crossing', async ({ page, isMobile }) => {
  await page.goto('./Games/Toy-Baseball/');
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  const matchStart = page.getByRole('button', { name: '開始比賽' });
  const entry = page.getByRole('button', { name: /打擊節奏練習/ });
  await expect(matchStart).toBeInViewport();
  await expect(entry).toBeInViewport();
  await activate(entry, isMobile);
  await expect(page.getByRole('heading', { name: '打擊節奏練習' })).toBeFocused();
  await freezeClock(page);

  const cue = page.getByTestId('practice-cue');
  const result = page.getByTestId('practice-result');
  const swing = page.getByRole('button', { name: /^揮棒/ });
  const crossing = [];

  for (const pitch of ['速球', '變速球']) {
    await activate(page.getByRole('button', { name: pitch, exact: true }), isMobile);
    await activate(page.getByRole('button', { name: '投球', exact: true }), isMobile);
    await expect(cue).toHaveText('投手起手');
    await expect(swing).toBeInViewport();
    await page.clock.runFor(pitch === '速球' ? 1130 : 1710);
    if (isMobile) await swing.tap();
    else await page.keyboard.press('Space');
    await expect(cue).toHaveText('已揮棒');
    await page.clock.runFor(420);
    await expect(result).toContainText(pitch);
    await expect(result).toContainText('擊中');
    const ms = await result.getByText(/進壘 \d+ 毫秒/).textContent();
    crossing.push(Number(ms.match(/\d+/)[0]));
  }

  expect(crossing[1] - crossing[0]).toBeGreaterThan(500);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBe(0);
  await activate(page.getByRole('button', { name: '回到主選單' }), isMobile);
  await page.clock.runFor(20);
  await expect(entry).toBeFocused();
  await activate(matchStart, isMobile);
  await expect(page.getByRole('button', { name: '揮棒', exact: true })).toBeInViewport();
});

test('Toy Baseball blind retry measures improvement on two misses and suspends timing while hidden', async ({ page, isMobile }) => {
  await page.addInitScript(() => { Math.random = () => 0.99; });
  await page.goto('./Games/Toy-Baseball/');
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  const storeBefore = await page.evaluate(() => ({ ...localStorage }));
  await activate(page.getByRole('button', { name: /打擊節奏練習/ }), isMobile);
  await activate(page.getByRole('button', { name: '混合盲測' }), isMobile);
  await freezeClock(page);
  await activate(page.getByRole('button', { name: '投球', exact: true }), isMobile);
  const cue = page.getByTestId('practice-cue');
  const result = page.getByTestId('practice-result');
  const swing = page.getByRole('button', { name: /^揮棒/ });
  const swingOnce = () => isMobile ? swing.tap() : page.keyboard.press('Space');
  const controlTop = () => swing.evaluate((element) => element.getBoundingClientRect().top + window.scrollY);
  const initialTop = await controlTop();

  await page.clock.runFor(600);
  await expect(cue).toHaveText('看球飛向本壘');
  await expect(result).toHaveCount(0);
  await swingOnce();
  await page.clock.runFor(1600);
  await expect(page.getByText('你覺得自己揮早了，還是揮晚了？')).toBeVisible();
  await expect(result).toHaveCount(0);
  await activate(page.getByRole('button', { name: '我揮早了' }), isMobile);
  const crossing = await result.getByText(/進壘 \d+ 毫秒/).textContent();
  await expect(result).toContainText('變速球');
  await expect(result).toContainText(/揮空 · 早 \d+ 毫秒/);
  expect(await controlTop()).toBe(initialTop);

  if (isMobile) await activate(page.getByRole('button', { name: '重投同一球' }), true);
  else await page.keyboard.press('r');
  await page.clock.runFor(250);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(3000);
  await expect(result).toHaveCount(0);
  await expect(cue).toHaveText('看球飛向本壘');
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(650);
  await swingOnce();
  await page.clock.runFor(1300);
  await expect(result).toContainText(crossing);
  await expect(result).toContainText(/揮空 · 早 \d+ 毫秒/);
  await expect(result).toContainText(/第一次 \d+ 毫秒/);
  await expect(page.getByTestId('practice-comparison')).toContainText(/比第一次更接近進壘 \d+ 毫秒/);
  await expect(page.getByText('完成 2 球 · 擊中 0 球')).toBeVisible();
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(storeBefore);
});
