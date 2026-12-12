import { test, expect } from '@playwright/test';
import { includesAstra } from './astra-filter.mjs';

/**
 * Astra Dust Riot / Borderland — daily mutation + meta unlocks.
 * Runs under both desktop and mobile Playwright projects.
 * Three.js boot is slow on CI shards; keep generous timeouts.
 */
test.describe('Astra Borderland (Dust Riot)', () => {
  test.skip(!includesAstra('borderland'), 'selective CI');
  test.beforeEach(async ({ page }) => {
    test.setTimeout(60_000);
  });

  async function bootMenu(page, isMobile) {
    await page.goto(
      'gpt6-astra/borderland/?test=1' + (isMobile ? '&touch=1' : ''),
      { waitUntil: 'domcontentloaded' },
    );
    await expect(page.locator('#start')).toBeVisible({ timeout: 45_000 });
    await expect
      .poll(() => page.evaluate(() => !!window.__dustRiotTest), { timeout: 45_000 })
      .toBe(true);
  }

  async function activate(locator, isMobile) {
    if (isMobile) await locator.tap();
    else await locator.click();
  }

  test('menu shows daily mutation and meta shop', async ({ page, isMobile }) => {
    await bootMenu(page, isMobile);
    if (isMobile) await expect(page.locator('#start')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('[data-mode="daily"]')).toBeVisible();
    await expect(page.locator('#openMeta')).toBeVisible();
    await expect(page.locator('#scrapDisplay')).toContainText('廢鐵');

    await activate(page.locator('[data-mode="daily"]'), isMobile);
    await expect(page.locator('#dailyCard')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#dailyCard')).toContainText('今日突變');
    await expect(page.locator('#dailyCard')).toContainText('禁用');
    await expect(page.locator('[data-mode="daily"]')).toHaveAttribute('aria-pressed', 'true');
    if (isMobile) {
      await expect(page.locator('.launch-summary')).toContainText('每日突變');
      await expect(page.locator('#start')).toBeInViewport({ ratio: 1 });
    }

    const banned = await page.evaluate(() => window.__dustRiotTest.getDaily().bannedWeapon);
    await expect(page.locator(`[data-weapon="${banned}"]`)).toBeDisabled();

    await activate(page.locator('#openMeta'), isMobile);
    await expect(page.getByRole('heading', { name: '永久解鎖' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('[data-unlock="startBandage"]')).toBeVisible();
    await activate(page.locator('#metaBack'), isMobile);
    await expect(page.locator('#start')).toBeVisible();
  });

  test('daily run records best + share text; meta unlock persists', async ({ page, isMobile }) => {
    await bootMenu(page, isMobile);

    await page.evaluate(() => {
      const t = window.__dustRiotTest;
      t.setStats({
        scrap: 100,
        unlocked: {},
        bestByMode: {},
        clearsByMode: {},
        weaponClears: {},
        dailyPlayDates: [],
      });
    });

    await activate(page.locator('#openMeta'), isMobile);
    await expect(page.locator('[data-unlock="scavKit"]')).toBeVisible({ timeout: 15_000 });
    await activate(page.locator('[data-unlock="scavKit"]'), isMobile);
    await expect(page.locator('[data-unlock="scavKit"]')).toHaveClass(/owned/);
    await activate(page.locator('#metaBack'), isMobile);

    await activate(page.locator('[data-mode="daily"]'), isMobile);
    await expect(page.locator('#dailyCard')).toBeVisible({ timeout: 15_000 });
    await activate(page.locator('#start'), isMobile);

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const t = window.__dustRiotTest;
            if (!t) return null;
            if (t.getUi() !== 'playing') t.beginRun();
            t.enableUnlockPlay();
            return { ui: t.getUi(), mode: t.getMode() };
          }),
        { timeout: 20_000 },
      )
      .toEqual({ ui: 'playing', mode: 'daily' });

    const state = await page.evaluate(() => {
      const t = window.__dustRiotTest;
      return {
        mutation: t.getRunMutation()?.id || null,
        banned: t.getActiveDaily()?.bannedWeapon || null,
        weapon: t.getWeapon(),
      };
    });
    expect(state.mutation).toBeTruthy();
    expect(state.weapon).not.toBe(state.banned);

    if (isMobile) {
      await expect(page.locator('#touchUI.show')).toBeVisible();
      await expect(page.locator('#btnFire')).toBeVisible();
    }

    await page.evaluate(() => {
      window.__dustRiotTest.finishRun('victory');
    });
    await expect(page.locator('#again')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#shareText')).toBeVisible();
    await expect(page.locator('#shareText')).not.toHaveValue('');
    await expect(page.locator('#copyShare')).toBeVisible();

    const storage = await page.evaluate(() => {
      const raw = localStorage.getItem('dust-riot-v3');
      return raw ? JSON.parse(raw) : null;
    });
    expect(storage).toBeTruthy();
    expect(storage.unlocked.scavKit).toBe(true);
    expect(storage.bestDaily?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(storage.dailyPlayDates?.length).toBeGreaterThan(0);
    expect(storage.clearsByMode?.daily).toBeGreaterThan(0);
  });

  test('classic easy start still works with weapons', async ({ page, isMobile }) => {
    await bootMenu(page, isMobile);
    await activate(page.locator('[data-mode="easy"]'), isMobile);
    await activate(page.locator('[data-weapon="shotgun"]'), isMobile);
    await activate(page.locator('#start'), isMobile);

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const t = window.__dustRiotTest;
            if (!t) return null;
            if (t.getUi() !== 'playing') t.beginRun();
            t.enableUnlockPlay();
            return { ui: t.getUi(), weapon: t.getWeapon() };
          }),
        { timeout: 20_000 },
      )
      .toEqual({ ui: 'playing', weapon: 'shotgun' });

    const state = await page.evaluate(() => {
      const t = window.__dustRiotTest;
      return { wave: t.getWave(), kinds: t.getEnemyKinds().length };
    });
    expect(state.wave).toBeGreaterThanOrEqual(1);
    expect(state.kinds).toBeGreaterThan(0);
  });

  test('defeat keeps other tab progress and retries unsaved earnings exactly once', async ({ page, isMobile }) => {
    await bootMenu(page, isMobile);
    await activate(page.locator('[data-mode="normal"]'), isMobile);
    await activate(page.locator('#start'), isMobile);
    const key = 'dust-riot-v3';
    const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
    await page.evaluate(key => {
      const t = window.__dustRiotTest;
      // Another tab ended a daily run while this one was playing.
      const other = t.getStats();
      other.scrap = 60;
      other.dailyPlayDates = ['2026-10-21'];
      other.bestDaily = { date: '2026-10-21', wave: 3, score: 900, win: false };
      other.unlocked.startBandage = true;
      localStorage.setItem(key, JSON.stringify(other));
      t.finishRun('defeat');
      t.finishRun('defeat');
    }, key);
    await expect(page.locator('#again')).toBeVisible();
    await expect(page.locator('#stats')).toContainText('最佳波 1');
    await expect(page.locator('#stats')).toContainText('廢鐵 62');
    expect(await saved()).toMatchObject({
      scrap: 62, dailyPlayDates: ['2026-10-21'], bestDaily: { score: 900 },
      unlocked: { startBandage: true }, bestByMode: { normal: { wave: 1 } },
    });
    await activate(page.locator('#again'), isMobile);
    await expect(page.locator('#hpText')).toHaveText('115');
    await page.evaluate(() => {
      const write = Storage.prototype.setItem;
      try {
        Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
        window.__dustRiotTest.finishRun('defeat');
      } finally {
        Storage.prototype.setItem = write;
      }
    });
    await expect(page.locator('#status')).toContainText('暫存於此分頁');
    expect((await saved()).scrap).toBe(62);
    await activate(page.locator('#again'), isMobile);
    await expect(page.locator('#stats')).toContainText('廢鐵 64');
    await page.evaluate(() => window.__dustRiotTest.finishRun('defeat'));
    await expect(page.locator('#status')).toContainText('已寫入本機');
    expect((await saved()).scrap).toBe(66);
    await page.reload();
    await expect(page.locator('#scrapDisplay')).toContainText('廢鐵 66');
  });
});
