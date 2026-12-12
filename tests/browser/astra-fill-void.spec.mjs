import { test, expect } from '@playwright/test';
import { includesAstra } from './astra-filter.mjs';

test('fill the void: previewing another mode keeps the active puzzle and scoring', async ({ page, isMobile }) => {
  test.skip(!includesAstra('3d-fill-the-void'));
  test.setTimeout(60000);
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  const press = selector => isMobile ? page.locator(selector).tap() : page.locator(selector).click();
  await page.goto('./gpt6-astra/3d-fill-the-void/?debug=1');
  await expect(page.locator('#mode-campaign')).toBeFocused();
  await expect(page.locator('.level-btn').first()).toBeInViewport({ ratio: 1 });
  await press('#mode-daily');
  await expect(page.locator('#mode-daily')).toHaveAttribute('aria-pressed', 'true');
  await press('#close-hub');
  const state = () => page.evaluate(() => [window.__fillVoid.getMode(), window.__fillVoid.getPieces().filter(piece => piece.placed).length]);
  expect(await state()).toEqual(['campaign', 0]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (isMobile) {
    for (const id of ['canvas', 'pieces', 'rotate', 'flip']) {
      await expect(page.locator('#' + id)).toBeInViewport({ ratio: 1 });
    }
  }
  expect(await page.locator('#pieces .piece svg').evaluateAll(icons =>
    icons.every(icon => icon.getBoundingClientRect().height <= icon.parentElement.clientHeight)
  )).toBe(true);
  await press('#pieces .piece:first-child');
  await page.evaluate(() => window.__fillVoid.placePiece(-1, -1));
  expect(await state()).toEqual(['campaign', 0]);
  await expect(page.locator('#toast')).toContainText('Not quite');
  await press('#rotate');
  await expect(page.locator('#meter-rotations')).toContainText('Moves 1');
  await page.evaluate(() => window.__fillVoid.placePiece(0, 0));
  expect(await state()).toEqual(['campaign', 1]);
  await press('#open-hub');
  await press('#mode-daily');
  await page.keyboard.press('Escape');
  expect(await state()).toEqual(['campaign', 1]);
  await press('#undo');
  expect(await state()).toEqual(['campaign', 0]);
  await press('#open-hub');
  await press('#mode-daily');
  await press('#hub-body .level-btn');
  await expect(page.locator('#level-badge')).toContainText('Daily');
  await press('#open-hub');
  await press('#mode-campaign');
  await press('#close-hub');
  expect(await state()).toEqual(['daily', 0]);
});

test('fill the void: a par clear opens a usable map and resumes the next board', async ({ page, isMobile }) => {
  test.skip(!includesAstra('3d-fill-the-void'));
  test.setTimeout(60000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  const press = selector => isMobile ? page.locator(selector).tap() : page.locator(selector).click();
  await page.goto('./gpt6-astra/3d-fill-the-void/?debug=1');
  await press('#close-hub');
  // Restore the first board's five pieces at par. Use grid coordinates so
  // the same moves work across camera sizes without pixel-based aiming.
  const solution = [['A', 'FRF', 0, 0], ['B', 'F', 2, 0], ['C', 'F', 1, 1], ['D', '', 3, 1], ['E', 'R', 0, 3]];
  for (const [id, actions, x, z] of solution) {
    await press('#pieces [aria-label^="Piece ' + id + ',"]');
    for (const action of actions) await press(action === 'F' ? '#flip' : '#rotate');
    await page.evaluate(at => window.__fillVoid.placePiece(...at), [x, z]);
  }
  await expect(page.locator('#win-stars')).toHaveText('★★★');
  await expect(page.locator('#win-map')).toBeInViewport({ ratio: 1 });
  await press('#win-map');
  await expect(page.locator('.level-btn').nth(1)).toBeEnabled();
  await press('#close-hub');
  await expect(page.locator('#win-map')).toBeFocused();
  await press('#next');
  await expect(page.locator('#level-badge')).toContainText('02');
  await page.reload();
  await expect(page.locator('#level-badge')).toContainText('02');
  await expect(page.locator('#footer-stars')).toContainText('3 / 60');
  await expect(page.locator('#pieces .piece').first()).toBeEnabled();
});
