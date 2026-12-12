import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const includesGame = game => !filter || /^(full|\*)$/i.test(filter) || filter.split(/[\s,]+/).includes(game);
const before = new Date('2026-12-04T15:59:58Z');
const after = new Date('2026-12-04T16:00:03Z');
const activate = (locator, mobile) => mobile ? locator.tap() : locator.click();

for (const game of ['FreeCell', 'Klondike']) {
  const id = game.toLowerCase();
  test(`${id} round: finish yesterday's deal, then start today's challenge`, async ({ page, isMobile }) => {
    test.skip(!includesGame(game), 'selective CI');
    test.setTimeout(100_000);
    if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(before);
    await page.goto(`./Games/${game}/`);
    const button = name => page.getByRole('button', { name, exact: true });
    const press = locator => activate(locator, isMobile);
    const seed = page.locator(`#${id}-seed`);
    if (game === 'Klondike') {
      const cards = page.locator('[data-tableau-col] [data-face-up="true"]');
      await expect(cards).toHaveCount(7);
      const initial = await cards.allTextContents();
      await press(button('發此局'));
      await expect(cards).toHaveText(initial);
    }
    await press(page.locator(`#${id}-daily`));
    await expect(seed).toBeDisabled();
    const original = await seed.inputValue();
    await page.clock.setFixedTime(after);
    await press(button('重新發同局'));
    await expect(seed).toHaveValue(original);
    await expect(page.getByText(/挑戰（台北時間）/)).toContainText('2026-12-04');

    // Play the real seeded board through the built-in demo, including the final collection.
    await press(button(game === 'FreeCell' ? '自動解答' : '自動玩'));
    const result = page.locator('[data-result-overlay]');
    await expect(result).toHaveAttribute('data-variant', 'win', { timeout: 72_000 });
    const records = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), `clubhouse:${id}:daily`);
    await expect.poll(records).toEqual([expect.objectContaining({ date: '2026-12-04', won: true })]);
    await expect(result.getByRole('link', { name: '返回總覽' })).toHaveAttribute('href', '../../');
    await expect(result.getByRole('button').first()).toBeFocused();
    await page.keyboard.press('r');
    await expect(result).toHaveCount(0);
    await expect(seed).not.toHaveValue(original);
    await expect(page.getByText(/挑戰（台北時間）/)).toContainText('2026-12-05');
    expect(await records()).toHaveLength(1);
  });
}

test('freecell round: timeout and retry the same board from the result', async ({ page, isMobile }) => {
  test.skip(!includesGame('FreeCell'), 'selective CI');
  await page.clock.install({ time: before });
  await page.goto('./Games/FreeCell/');
  await activate(page.getByText('限時 5 分', { exact: true }), isMobile);
  const seed = page.locator('#freecell-seed');
  const original = await seed.inputValue();
  await page.clock.fastForward(301_000);
  const result = page.getByRole('dialog', { name: '時間到' });
  await expect(result).toBeVisible();
  const retry = result.getByRole('button', { name: '重新發同局' });
  if (isMobile) await retry.tap();
  else {
    await page.keyboard.press('Tab');
    await expect(retry).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(result).toHaveCount(0);
  await expect(seed).toHaveValue(original);
  await page.clock.fastForward(2000);
  await expect(page.locator('[data-result-overlay]')).toHaveCount(0);
});
