import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && !['*', 'full'].includes(filter.toLowerCase()) && !filter.split(/[\s,]+/).includes('Toy-Baseball')), 'selective CI');

test('toy-baseball: time a hit and recover from an early swing in regulation play', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('clubhouse-toy-baseball-howto-seen', '1'));
  const start = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 5000));
  await page.goto('./Games/Toy-Baseball/');
  const button = name => page.getByRole('button', { name, exact: true });
  const press = locator => isMobile ? locator.tap() : locator.click();
  // Seed 15 sends the first ball through the plate at about 2.35 seconds.
  const launch = button('開始比賽');
  await launch.evaluate(el => el.addEventListener('click', () => {
    const original = Math.random;
    Math.random = () => {
      Math.random = original;
      return (((Date.now() ^ 15) >>> 0) + 0.5) / 0xffffffff;
    };
  }, { once: true }));
  await press(launch);
  const cue = page.getByTestId('match-swing');
  const swing = button('揮棒');
  await page.clock.runFor(2352);
  await expect(cue).toHaveText('球近本壘時揮棒');
  await press(swing);
  await page.clock.runFor(64);
  await expect(cue).toContainText('出棒正好');
  await page.clock.runFor(3200);
  for (let i = 0; i < 24 && await cue.textContent() !== '球近本壘時揮棒'; i++) await page.clock.runFor(100);
  await press(swing);
  await page.clock.runFor(1350);
  await expect(cue).toContainText('偏早');
  for (let i = 0; i < 36 && await cue.textContent() !== '球近本壘時揮棒'; i++) await page.clock.runFor(100);
  await expect(cue).toHaveText('球近本壘時揮棒');
  await expect(swing).toBeInViewport();
});
