import { test, expect } from '@playwright/test';

/**
 * Selective PR CI sets CI_GAME_FILTER to a space/comma-separated list of
 * Games/<folder> names. `__none__` skips per-game loads/deep tests but keeps
 * site-shell coverage. Unset / empty / `full` / `*` → every workspace game.
 * (Same helper shape as site.spec.mjs — keep in sync for filter semantics.)
 */
function resolveGameFilter() {
  const raw = (process.env.CI_GAME_FILTER || '').trim();
  if (!raw || raw === '*' || raw.toLowerCase() === 'full') return null;
  if (raw === '__none__') return new Set();
  return new Set(raw.split(/[\s,]+/).filter(Boolean));
}

const gameFilter = resolveGameFilter();
function includesGame(folder) {
  return !gameFilter || gameFilter.has(folder);
}

function activate(locator, isMobile) {
  return isMobile ? locator.tap() : locator.click();
}

test('puyo-puyo: juice settings persist under clubhouse:juice', async ({ page }) => {
  test.skip(!includesGame('Puyo-Puyo'), 'selective CI');
  await page.goto('./Games/Puyo-Puyo/');
  const menu = page.locator('#mobile-settings');
  if (await menu.isVisible()) await menu.click();
  await expect(page.getByRole('heading', { name: /魔法氣泡/ })).toBeVisible();
  const settings = page.locator('[data-juice-settings="1"]');
  await expect(settings).toBeVisible();

  await page.locator('#juice-haptics').uncheck();
  await page.locator('#juice-fx').selectOption('low');
  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('clubhouse:juice') || '{}'),
  );
  expect(stored.haptics).toBe(false);
  expect(stored.fx).toBe('low');
});

test('puyo-puyo: move taps vibrate; mission win shakes field', async ({ page, isMobile }) => {
  test.skip(!includesGame('Puyo-Puyo'), 'selective CI');
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    window.__vibrateCalls = [];
    window.__juiceShakeHits = 0;
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Puyo-Puyo/');
  const menu = page.locator('#mobile-settings');
  if (await menu.isVisible()) await menu.click();
  await page.locator('#match-mode').selectOption('mission');
  await page.locator('#mission-select').selectOption('m1-two');
  if (await menu.isVisible()) await menu.click();
  await expect(page.locator('#quest-panel')).toBeVisible();

  // Sideways move → tap haptic, then restore spawn column for the mission drop.
  await page.keyboard.press('ArrowLeft');
  await expect
    .poll(async () => page.evaluate(() => window.__vibrateCalls.length))
    .toBeGreaterThan(0);
  await page.keyboard.press('ArrowRight');

  // Mission-win shake is ~400ms and finishes before the result dialog stays up.
  // Observe the attribute (web-first expect alone can miss the brief pulse).
  await page.evaluate(() => {
    window.__juiceShakeHits = 0;
    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'data-juice-shake') {
          if (m.target.getAttribute('data-juice-shake') === '1') window.__juiceShakeHits += 1;
        }
      }
    });
    document.querySelectorAll('.field-frame, #p1-field').forEach((el) => {
      mo.observe(el, { attributes: true, attributeFilter: ['data-juice-shake'] });
    });
  });

  await activate(page.getByRole('button', { name: '顯示落點提示', exact: true }), isMobile);
  await page.keyboard.press(' ');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#result-title')).toContainText(/成功/);
  await expect
    .poll(async () => page.evaluate(() => window.__juiceShakeHits))
    .toBeGreaterThan(0);
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBeGreaterThan(1);
});

test('puyo-puyo: juice respects reduced-motion and haptics off', async ({ page, isMobile }) => {
  test.skip(!includesGame('Puyo-Puyo'), 'selective CI');
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse:juice', JSON.stringify({ haptics: false, fx: 'full' }));
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Puyo-Puyo/');
  const menu = page.locator('#mobile-settings');
  if (await menu.isVisible()) await menu.click();
  await page.locator('#match-mode').selectOption('mission');
  if (await menu.isVisible()) await menu.click();
  await activate(page.getByRole('button', { name: '顯示落點提示', exact: true }), isMobile);
  await page.keyboard.press(' ');
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-juice-shake="1"]')).toHaveCount(0);
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBe(0);
});

test('puyo-puyo: mobile field and drop button share the opening viewport', async ({ page, isMobile }) => {
  test.skip(!isMobile || !includesGame('Puyo-Puyo'));
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('./Games/Puyo-Puyo/');
  for (const id of ['p1-field', 'touch-drop', 'touch-hint']) {
    await expect(page.locator('#' + id)).toBeInViewport({ ratio: 1 });
  }
  await page.locator('#mobile-settings').tap();
  await expect(page.locator('#match-settings')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#match-settings')).toBeHidden();
  await page.locator('#touch-drop').tap();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});
