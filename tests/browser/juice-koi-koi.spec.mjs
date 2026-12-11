import { test, expect } from '@playwright/test';
import fs from 'node:fs';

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

// Touch games.json so selective CI still treats this file as game-aware.
void fs.readFileSync(new URL('../../data/games.json', import.meta.url));

/** Touch vs click — same helper shape as site.spec.mjs. */
function activate(locator, isMobile) {
  return isMobile ? locator.tap() : locator.click();
}

function monthFromAlt(alt) {
  const m = String(alt || '').match(/^(\d+)月/);
  return m ? Number(m[1]) : null;
}

/**
 * Play one capturing hand card (and field pick when two options).
 * Avoids `.animate-pulse` — hint marks both hand and field, and field is first in DOM.
 */
async function playOneCapture(page, isMobile) {
  const fieldImgs = page.locator('[data-kk-table="1"] img[alt]');
  const fieldMonths = await fieldImgs.evaluateAll((els) =>
    els.map((el) => {
      const m = (el.getAttribute('alt') || '').match(/^(\d+)月/);
      return m ? Number(m[1]) : null;
    }).filter((n) => n != null),
  );
  const counts = new Map();
  for (const month of fieldMonths) counts.set(month, (counts.get(month) || 0) + 1);

  const handPanel = page.locator('.wafu-panel').filter({ has: page.getByText('你的手牌', { exact: true }) });
  const handImgs = handPanel.locator('img[alt]');
  const n = await handImgs.count();

  let pick = -1;
  let pickMonth = null;
  // Prefer single/triple field matches so playSfx('match') fires on the hand click.
  for (let prefer of [1, 3, 2]) {
    for (let i = 0; i < n; i++) {
      const alt = await handImgs.nth(i).getAttribute('alt');
      const month = monthFromAlt(alt);
      if (month != null && counts.get(month) === prefer) {
        pick = i;
        pickMonth = month;
        break;
      }
    }
    if (pick >= 0) break;
  }
  if (pick < 0) throw new Error('no hand/field month match available');

  await activate(handImgs.nth(pick).locator('xpath=..'), isMobile);

  if (counts.get(pickMonth) === 2) {
    const fieldCard = page.locator(`[data-kk-table="1"] img[alt^="${pickMonth}月"]`).first();
    await activate(fieldCard.locator('xpath=..'), isMobile);
  }
}

test.beforeEach(async ({ page, baseURL }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && message.location().url.startsWith(new URL(baseURL).origin)) {
      errors.push(message.text());
    }
  });
  page.on('response', (response) => {
    if (response.url().startsWith(new URL(baseURL).origin) && response.status() >= 400) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on('requestfailed', (request) => {
    if (request.url().startsWith(new URL(baseURL).origin) && !request.failure()?.errorText.includes('ERR_ABORTED')) {
      errors.push(`${request.failure()?.errorText} ${request.url()}`);
    }
  });
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
    route.fulfill({ body: '', contentType: 'text/css' }),
  );
  page.__runtimeErrors = errors;
});

test.afterEach(async ({ page }) => {
  expect(page.__runtimeErrors || []).toEqual([]);
});

test('koi-koi: juice settings panel in rules modal', async ({ page, isMobile }) => {
  test.skip(!includesGame('Koi-Koi'), 'selective CI');
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-koi-koi-howto-seen', '1');
  });
  await page.goto('./Games/Koi-Koi/');
  await activate(page.getByRole('button', { name: '由來與規則圖鑑' }), isMobile);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await activate(dialog.getByRole('tab', { name: '局況與手感設定' }), isMobile);
  const panel = dialog.locator('[data-juice-settings="1"]');
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel('觸覺震動')).toBeVisible();
  await expect(panel.getByRole('group', { name: '特效強度' })).toBeVisible();
});

test('koi-koi: three public-card decisions keep the match and review separate', async ({ page, isMobile }) => {
  test.skip(!includesGame('Koi-Koi'), 'selective CI');
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-koi-koi-howto-seen', '1');
  });
  await page.goto('./Games/Koi-Koi/');
  await activate(page.getByRole('button', { name: '開始對局' }), isMobile);

  const hand = page.locator('.kk-hand-cards');
  const field = page.locator('[data-kk-table="1"]');
  const cardArt = locator => locator.locator('img').evaluateAll(images => images.map(image => image.getAttribute('src')));
  await expect(hand.locator('img[alt]')).toHaveCount(8);
  const [initialHand, initialField] = await Promise.all([cardArt(hand), cardArt(field)]);

  const launch = page.getByRole('button', { name: '來來決策練習' });
  await activate(launch, isMobile);
  const dialog = page.getByRole('dialog', { name: '來來決策練習' });
  const chooseStop = dialog.getByRole('button', { name: '勝負（結算）' });
  const chooseContinue = dialog.getByRole('button', { name: '來來（繼續）' });
  const review = dialog.getByText('展開復盤', { exact: true });
  const next = dialog.getByRole('button', { name: '下一局' });
  const practiceField = dialog.getByRole('region', { name: '場牌' });
  const opponentCaptures = dialog.getByRole('region', { name: '對手取牌' });

  await expect(dialog.getByText('第 1 / 3 局')).toBeVisible();
  await expect(practiceField.getByAltText('6月 牡丹與蝶')).toBeVisible();
  await expect(dialog.getByText('菓子 · 1 役分')).toBeVisible();
  await expect(review).toHaveCount(0);
  await page.keyboard.press('1');
  await page.keyboard.press('h');
  await activate(chooseContinue, isMobile);
  await expect(dialog.getByText(/六月青短能配走它/)).not.toBeVisible();
  await activate(review, isMobile);
  await expect(dialog.getByText(/收手可得 6 分/)).toBeVisible();
  await activate(next, isMobile);

  await expect(dialog.getByText('第 2 / 3 局')).toBeVisible();
  await expect(opponentCaptures.getByAltText('6月 牡丹與蝶')).toBeVisible();
  await expect(dialog.getByText('菓子 · 1 役分')).toBeVisible();
  await activate(chooseStop, isMobile);
  await expect(review).toBeVisible();
  await activate(next, isMobile);

  await expect(dialog.getByText('第 3 / 3 局')).toBeVisible();
  await expect(dialog.getByText('月見酒 · 5 役分')).toBeVisible();
  await expect(dialog.getByRole('region', { name: '你的手牌' }).getByRole('button')).toHaveCount(0);
  await expect(dialog.getByText(/對手手牌 3 張/)).toBeVisible();
  await activate(chooseStop, isMobile);
  const confirm = dialog.getByRole('button', { name: '確認我的判斷' });
  await expect(confirm).toBeDisabled();

  const curtain = practiceField.getByRole('button', { name: '3月 櫻與幕' });
  const swallow = practiceField.getByRole('button', { name: '11月 柳與燕' });
  await activate(curtain, isMobile);
  await expect(curtain).toHaveAttribute('aria-pressed', 'true');
  await activate(swallow, isMobile);
  await expect(curtain).toHaveAttribute('aria-pressed', 'false');
  await expect(swallow).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByLabel('繼續可能的收益').fill('如果櫻與幕留在場上，可以配來加分。');
  await dialog.getByLabel('繼續可能的風險').fill('對手先拿柳與燕，可能湊成第五張種牌。');
  await activate(confirm, isMobile);
  await expect(dialog.getByText('如果櫻與幕留在場上，可以配來加分。')).toBeVisible();
  await expect(dialog.getByText('對手先拿柳與燕，可能湊成第五張種牌。')).toBeVisible();
  await expect(dialog.getByText(/可結算 32 分/)).not.toBeVisible();
  await activate(review, isMobile);
  await expect(dialog.getByText(/可結算 32 分/)).toBeVisible();
  await activate(dialog.getByRole('button', { name: '完成練習' }), isMobile);
  await expect(dialog.getByText('三局練習完成')).toBeVisible();
  await activate(dialog.getByRole('button', { name: '結束練習' }), isMobile);

  await expect(dialog).toHaveCount(0);
  await expect(launch).toBeEnabled();
  expect(await cardArt(hand)).toEqual(initialHand);
  expect(await cardArt(field)).toEqual(initialField);
});

test('koi-koi: juice match place+sparkle vibrate stub', async ({ page, isMobile }) => {
  test.skip(!includesGame('Koi-Koi'), 'selective CI');
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-koi-koi-howto-seen', '1');
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Koi-Koi/');

  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  // Restart deals until a month match exists (most deals do).
  let captured = false;
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt === 0) {
      await activate(page.getByRole('button', { name: '開始對局' }), isMobile);
    } else {
      // Undo is unavailable at open; start a fresh deal via idle restart.
      await page.goto('./Games/Koi-Koi/');
      await activate(page.getByRole('button', { name: '開始對局' }), isMobile);
    }
    await expect(page.locator('[data-kk-table="1"]')).toBeVisible();
    if (isMobile && attempt === 0) {
      await expect(page.locator('.kk-hand-cards')).toBeInViewport({ ratio: 1 });
    }
    try {
      await playOneCapture(page, isMobile);
      await expect(page.getByText('配對成功', { exact: false })).toBeVisible({ timeout: 3_000 });
      captured = true;
      break;
    } catch {
      // try another deal
    }
  }
  expect(captured).toBe(true);

  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBeGreaterThan(0);
  await expect(page.locator('[data-clubhouse-juice="particles"]')).toHaveCount(1);
});

test('koi-koi: juice respects reduced-motion and haptics off', async ({ page, isMobile }) => {
  test.skip(!includesGame('Koi-Koi'), 'selective CI');
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('clubhouse-koi-koi-howto-seen', '1');
    localStorage.setItem('clubhouse:juice', JSON.stringify({ haptics: false, fx: 'full' }));
    window.__vibrateCalls = [];
    navigator.vibrate = (pattern) => {
      window.__vibrateCalls.push(pattern);
      return true;
    };
  });
  await page.goto('./Games/Koi-Koi/');

  let captured = false;
  for (let attempt = 0; attempt < 12; attempt++) {
    if (attempt === 0) {
      await activate(page.getByRole('button', { name: '開始對局' }), isMobile);
    } else {
      await page.goto('./Games/Koi-Koi/');
      await activate(page.getByRole('button', { name: '開始對局' }), isMobile);
    }
    try {
      await playOneCapture(page, isMobile);
      await expect(page.getByText('配對成功', { exact: false })).toBeVisible({ timeout: 3_000 });
      captured = true;
      break;
    } catch {
      // try another deal
    }
  }
  expect(captured).toBe(true);

  await expect(page.locator('[data-kk-table="1"]')).not.toHaveAttribute('data-juice-shake', '1');
  const vibrateCount = await page.evaluate(() => window.__vibrateCalls.length);
  expect(vibrateCount).toBe(0);
});
