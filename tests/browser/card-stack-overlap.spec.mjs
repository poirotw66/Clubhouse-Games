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
