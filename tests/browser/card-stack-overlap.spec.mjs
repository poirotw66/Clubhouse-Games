import { test, expect } from '@playwright/test';

/**
 * Regression: stacked solitaire cards must fully expose rank+suit corners.
 * FreeCell (空當接龍) and Klondike (接龍) both fan vertically; Klondike waste
 * also fans horizontally.
 */

const VIEWPORTS = [
  { width: 375, height: 720 },
  { width: 390, height: 844 },
  { width: 768, height: 900 },
  { width: 1280, height: 900 },
];

function includesGame(folder) {
  const raw = (process.env.CI_GAME_FILTER || '').trim();
  if (!raw || raw === '*' || raw.toLowerCase() === 'full') return true;
  if (raw === '__none__') return false;
  return new Set(raw.split(/[\s,]+/).filter(Boolean)).has(folder);
}

/**
 * Top-left corners in each tableau column.
 * `minClearance` = next.top - prev.bottom (positive = gap; negative = overlap).
 */
async function measureCornerOverlap(page) {
  return page.evaluate(() => {
    const cols = [...document.querySelectorAll('[data-tableau-col]')];
    let minClearance = Infinity;
    let pairs = 0;
    const samples = [];
    for (const col of cols) {
      const slots = [...col.querySelectorAll('[data-tableau-slot]')];
      const corners = slots
        .map((slot) => {
          const corner = slot.querySelector('[data-card-corner="top"]');
          if (!corner) return null;
          const r = corner.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return null;
          return { top: r.top, bottom: r.bottom, height: r.height, text: corner.textContent?.replace(/\s+/g, '') };
        })
        .filter(Boolean);
      for (let i = 0; i < corners.length - 1; i++) {
        const a = corners[i];
        const b = corners[i + 1];
        const clearance = b.top - a.bottom;
        pairs += 1;
        if (clearance < minClearance) minClearance = clearance;
        if (samples.length < 4) {
          samples.push({
            a: a.text,
            b: b.text,
            clearance: Math.round(clearance * 10) / 10,
            peek: Math.round((b.top - a.top) * 10) / 10,
            labelH: Math.round(a.height * 10) / 10,
          });
        }
      }
    }
    return {
      minClearance: minClearance === Infinity ? null : minClearance,
      pairs,
      samples,
    };
  });
}

/** Peek CSS var must be at least the measured corner label height. */
async function measurePeekVsCorner(page, peekVar) {
  return page.evaluate((varName) => {
    const col = document.querySelector('[data-tableau-col]');
    const corner = document.querySelector('[data-card-corner="top"]');
    if (!col || !corner) return null;
    // getPropertyValue returns the calc() source; resolve via a probe element.
    const probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = `position:absolute;left:0;top:0;width:1px;height:var(${varName});visibility:hidden;pointer-events:none`;
    col.appendChild(probe);
    const peekPx = probe.getBoundingClientRect().height;
    probe.remove();
    const labelH = corner.getBoundingClientRect().height;
    return {
      peekPx: Math.round(peekPx * 10) / 10,
      labelH: Math.round(labelH * 10) / 10,
    };
  }, peekVar);
}

for (const viewport of VIEWPORTS) {
  test(`freecell tableau corners do not overlap @${viewport.width}`, async ({ page }) => {
    test.skip(!includesGame('FreeCell'), 'selective CI');
    await page.setViewportSize(viewport);
    await page.goto('./Games/FreeCell/');
    await expect(page.getByRole('heading', { name: '空當接龍', exact: true })).toBeVisible();
    await page.locator('#freecell-seed').fill('11982');
    await page.getByRole('button', { name: '發此局', exact: true }).click();
    await expect(page.locator('[data-tableau-col]').first()).toBeVisible();

    const peek = await measurePeekVsCorner(page, '--fc-fan-peek');
    expect(peek, 'fan peek metrics').not.toBeNull();
    expect(peek.peekPx, `peek ${peek.peekPx} >= label ${peek.labelH}`).toBeGreaterThanOrEqual(peek.labelH - 0.5);

    const { minClearance, pairs, samples } = await measureCornerOverlap(page);
    expect(pairs, 'stacked corner pairs').toBeGreaterThan(10);
    // Require a clear gap so suit glyphs are not clipped (sub-pixel AA allowed).
    expect(
      minClearance,
      `minClearance ${minClearance}px samples=${JSON.stringify(samples)}`,
    ).toBeGreaterThanOrEqual(2);
  });

  test(`klondike fan peek covers corner @${viewport.width}`, async ({ page }) => {
    test.skip(!includesGame('Klondike'), 'selective CI');
    await page.setViewportSize(viewport);
    await page.goto('./Games/Klondike/');
    await expect(page.getByRole('heading', { name: '接龍', exact: true })).toBeVisible();
    await page.locator('#klondike-seed').fill('11982');
    await page.getByRole('button', { name: '發此局', exact: true }).click();
    await expect(page.locator('[data-tableau-col]').first()).toBeVisible();

    const peek = await measurePeekVsCorner(page, '--kl-fan-face-up');
    expect(peek, 'face-up peek metrics').not.toBeNull();
    expect(peek.peekPx, `peek ${peek.peekPx} >= label ${peek.labelH}`).toBeGreaterThanOrEqual(peek.labelH - 0.5);

    // The fixed deal opens with a black eight in column six and a red nine in two.
    const card = name => page.getByRole('button', { name, exact: true });
    await card('紅心 J').click();
    await card('紅心 9').click();
    await expect(page.locator('.kl-board [role="status"]')).toContainText('不同顏色');
    await card('黑桃 8').click();
    await card('紅心 9').click();
    await expect(page.locator('[data-tableau-col="1"] [data-face-up="true"]')).toHaveCount(2);
    const stacked = await measureCornerOverlap(page);
    expect(stacked.pairs).toBeGreaterThan(0);
    expect(stacked.minClearance).toBeGreaterThanOrEqual(2);
    await card('復原').click();
    await expect(page.locator('[data-tableau-col="5"] [aria-label="黑桃 8"]')).toBeVisible();
  });
}

test('klondike: last lane and all three waste corners stay usable on a small phone', async ({ page, isMobile }) => {
  test.skip(!isMobile || !includesGame('Klondike'));
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('./Games/Klondike/');
  await page.getByRole('button', { name: '翻 3', exact: true }).tap();
  await page.locator('#klondike-seed').fill('11982');
  await page.getByRole('button', { name: '發此局', exact: true }).tap();
  const last = page.locator('[data-tableau-col="6"] [data-face-up="true"]').last().getByRole('button');
  await expect(last).toBeInViewport({ ratio: 1 });
  await last.tap();
  await expect(last).toHaveAttribute('aria-pressed', 'true');
  await last.tap();
  await page.getByRole('button', { name: '從牌庫翻牌' }).tap();
  const waste = page.locator('[data-waste-fan]');
  await expect(waste).toHaveCount(3);
  await expect(waste.getByRole('button')).toHaveCount(1);
  const clearances = await waste.evaluateAll(cards => cards.map((card, i) => {
    const corner = card.querySelector('[data-card-corner="top"]').getBoundingClientRect();
    const next = cards[i + 1] ?? document.querySelector('.kl-reserve > div:last-child');
    return next.getBoundingClientRect().left - (i < 2 ? corner.right : card.getBoundingClientRect().right);
  }));
  expect(Math.min(...clearances)).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

for (const game of ['FreeCell', 'Klondike']) {
  test(game + ': reading the rules pauses the clock and closing them resumes it', async ({ page, isMobile }) => {
    test.skip(!includesGame(game), 'selective CI');
    await page.goto('./Games/' + game + '/');
    const rules = page.getByRole('button', { name: '規則', exact: true });
    if (isMobile) await rules.tap();
    else await rules.click();
    const time = () => page.locator('body').textContent().then(text => text.match(/時間\s*\d+:\d\d/)?.[0]);
    const before = await time();
    expect(before).toBeTruthy();
    await page.waitForTimeout(1400);
    expect(await time()).toBe(before);
    await page.keyboard.press('Escape');
    await expect.poll(time).not.toBe(before);
    // Simulate the browser visibility event without moving focus to another window.
    const hide = hidden => page.evaluate(value => {
      if (value) Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      else delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await hide(true);
    const background = await time();
    await page.waitForTimeout(1200);
    expect(await time()).toBe(background);
    await hide(false);
    await expect.poll(time).not.toBe(background);
  });
}

test('FreeCell: undo leaves the returned ace playable until the next move', async ({ page, isMobile }) => {
  test.skip(!includesGame('FreeCell'), 'selective CI');
  await page.goto('./Games/FreeCell/');
  const press = button => isMobile ? button.tap() : button.click();
  await page.locator('#freecell-seed').fill('1');
  await press(page.getByRole('button', { name: '發此局', exact: true }));
  const slots = page.locator('[data-tableau-slot]');
  await expect.poll(() => slots.count()).toBeLessThanOrEqual(49);
  const undo = page.getByRole('button', { name: /^復原/ }).first();
  for (let i = 0; i < 10 && await slots.count() < 52; i++) await press(undo);
  await page.waitForTimeout(600);
  await expect(slots).toHaveCount(52);
  await expect(page.getByText(/下一次移牌後會繼續自動收牌/)).toBeVisible();
  await press(page.locator('[data-tableau-col="0"] [data-tableau-slot]').last().getByRole('button'));
  await press(page.getByRole('button', { name: /空牌位.*暫存格/ }).first());
  await expect.poll(() => slots.count()).toBeLessThanOrEqual(48);
});

for (const [game, seed, dest, sources] of [
  ['FreeCell', '2395', 2, [6, 0, 5, 1, 6, 1, 4]],
  ['Klondike', '11964', 6, [4, 3, 2, 0, 2, 5]],
]) {
  test(game + ': build a long column, select a covered run and undo', async ({ page, isMobile }) => {
    test.skip(!includesGame(game), 'selective CI');
    if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
    const press = locator => isMobile ? locator.tap() : locator.click();
    await page.goto('./Games/' + game + '/');
    if (game === 'FreeCell') await press(page.getByRole('checkbox', { name: '自動收牌' }));
    await page.locator('#' + game.toLowerCase() + '-seed').fill(seed);
    await press(page.getByRole('button', { name: '發此局', exact: true }));
    const column = i => page.locator('[data-tableau-col="' + i + '"] [data-tableau-slot]');
    const last = i => column(i).last().getByRole('button');
    let count = 7;
    for (const source of sources) {
      await press(last(source));
      await press(last(dest));
      await expect(column(dest)).toHaveCount(++count);
    }
    const clearance = async () => (await measureCornerOverlap(page)).minClearance;
    await expect.poll(clearance).toBeGreaterThanOrEqual(-0.5);
    const run = column(dest).nth(count - 4);
    await press(run.locator('[data-card-corner="top"]'));
    await expect(run.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(clearance).toBeGreaterThanOrEqual(-0.5);
    await press(page.getByRole('button', { name: /^復原/ }).first());
    await expect(column(dest)).toHaveCount(count - 1);
    await expect(page.locator('[data-tableau-slot] [aria-pressed="true"]')).toHaveCount(0);
  });
}
