import { test, expect } from '@playwright/test';
import { includesAstra } from './astra-filter.mjs';

test.skip(!includesAstra('archer'), 'selective CI');
test.use({ timezoneId: 'Asia/Taipei' });
const url = './gpt6-astra/archer/';
const read = page => page.evaluate(() => JSON.parse(localStorage.getItem('stillshot-save-v3')));

test('archer: an older daily run retains its route without overwriting a newer result', async ({ page, context, isMobile }) => {
  test.setTimeout(60_000);
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  const press = selector => isMobile ? page.locator(selector).tap() : page.locator(selector).click();
  await page.clock.setFixedTime(new Date('2026-12-04T15:59:59Z'));
  await page.goto(url);
  await press('#pickDaily');
  await press('#start');
  await page.keyboard.press('Escape');
  await expect(page.locator('#resume')).toBeFocused();
  await page.clock.setFixedTime(new Date('2026-12-04T16:00:01Z'));
  const other = await context.newPage();
  await other.goto(url);
  await other.locator('#pickDaily').click();
  await other.locator('#start').click();
  // Exercise the existing end-of-run API without waiting through every room.
  await other.evaluate(() => window.__ASTRA_ARCHER__.finish(true));
  const newer = await read(other);
  expect(newer.bestDaily.date).toBe('2026-12-05');
  expect(newer.gold).toBeGreaterThan(0);
  await other.close();
  await page.bringToFront();
  await press('#leave');
  const saved = await read(page);
  expect(saved.bestDaily).toEqual(newer.bestDaily);
  expect(saved.gold).toBeGreaterThanOrEqual(newer.gold);
  expect(saved.clearsByMode.daily).toBe(1);
  await expect(page.locator('#again')).toBeFocused();
  await expect(page.locator('#again')).toContainText('2026-12-04');
  await press('#again');
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay')).toContainText('2026-12-04');
  await press('#leave');
  await press('#modes');
  await expect(page.locator('#start')).toContainText('2026-12-05');
});

test('archer: a failed save is visible and earnings are recovered once', async ({page}) => {
  await page.goto(url);
  await page.locator('#start').click();
  await page.evaluate(() => {
    window.originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
    window.__ASTRA_ARCHER__.finish(true);
  });
  await expect(page.locator('#overlay [role=status]')).toContainText('暫存');
  const earned = await page.evaluate(() => window.__ASTRA_ARCHER__.meta.gold);
  expect(earned).toBeGreaterThan(0);
  await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
  await page.locator('#home').click();
  await page.locator('#start').click();
  await page.keyboard.press('Escape');
  await page.locator('#leave').click();
  expect((await read(page)).gold).toBe(earned);
  await page.reload();
  expect((await read(page)).gold).toBe(earned);
});
