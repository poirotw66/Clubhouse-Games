import { test, expect } from '@playwright/test';

/**
 * Selective PR CI sets CI_GAME_FILTER to a space/comma-separated list of
 * Games/<folder> names. `__none__` skips per-game loads/deep tests but keeps
 * site-shell coverage. Unset / empty / `full` / `*` → every workspace game.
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

test.beforeEach(() => test.skip(!includesGame('Wall-Flip'), 'selective CI'));

test('Wall Flip 2D ignores the former 3D preference and never initializes WebGL', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('wallflip.viewMode', '3d');
    const getContext = HTMLCanvasElement.prototype.getContext;
    window.webglRequests = 0;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type.includes('webgl')) window.webglRequests++;
      return getContext.call(this, type, ...args);
    };
  });
  await page.goto('./Games/Wall-Flip/');
  await expect(page.locator('#launchStart')).toBeVisible();
  await expect(page).toHaveTitle('牆上翻滾 2D · Wall Flip');
  expect(await page.evaluate(() => window.webglRequests)).toBe(0);
  expect(await page.evaluate(() => performance.getEntriesByType('resource').some(r => /three\.module|postfx-3d|vfx-3d|vehicle-mesh/.test(r.name)))).toBe(false);
  await page.locator('.wf-launch-lang').click();
  await expect(page).toHaveTitle('Wall Flip 2D');
  await page.locator('#launchStart').click();
  await expect(page.locator('#c')).toBeVisible();
  await expect(page.locator('#viewSwitch')).toHaveCount(0);
});

test('Wall Flip editions use distinct URLs and keyboard-accessible links', async ({page}) => {
  test.setTimeout(60000);
  await page.goto('./Games/Wall-Flip/?sample=1');
  const link = page.getByTestId('start-mode-3d');
  await link.focus();
  await page.keyboard.press('Space');
  await expect(page.locator('#launchStart')).toBeVisible();
  await link.press('Enter');
  await expect(page).toHaveURL(/index-3d\.html\?sample=1/);
  await expect(page.locator('#stage canvas')).toBeVisible({timeout:15000});
  await expect(page).toHaveTitle('牆上翻滾 3D · Wall Flip');
  await page.locator('.wf-launch-lang').click();
  await expect(page).toHaveTitle('Wall Flip 3D');
  await page.getByTestId('start-mode-2d').click();
  await expect(page.locator('#launchStart')).toBeVisible();
  await expect(page).toHaveURL(/Wall-Flip\/\?sample=1/);
});

test('Wall Flip falls back to 2D when WebGL is unavailable', async ({page}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.includes('webgl') ? null : original.call(this, type, ...args);
    };
  });
  await page.goto('./Games/Wall-Flip/index-3d.html');
  await expect(page.locator('#launchStart')).toBeVisible();
  await expect(page.locator('#viewToast')).toContainText('WebGL');
});

test('Wall Flip API input keeps keyboard focus', async ({page}) => {
  await page.goto('./Games/Wall-Flip/');
  // API URL input owns the keyboard while focused (HUD gear is hidden on start).
  await page.evaluate(() => {
    document.getElementById('apiPanel')?.classList.add('on');
  });
  const apiInput = page.locator('#apiInput');
  await expect(apiInput).toBeVisible();
  await apiInput.focus();
  await page.keyboard.type(' ');
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await expect(page.locator('#launchStart')).toBeVisible();
  await expect(page.locator('#apiPanel')).toHaveClass(/on/);
  await expect(apiInput).toHaveValue(/ /);
});
