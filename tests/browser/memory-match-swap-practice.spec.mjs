import { expect, test } from '@playwright/test';

const countPairs = (page) => page.getByText(/已配對 0 ／ 12/, { exact: true });
const practiceBoard = (page) => page.getByRole('group', { name: '六張牌' });
const coveredCards = (page) => practiceBoard(page).getByRole('img', { name: /背面牌/ });
const practiceButton = (page, name) => page.getByRole('button', { name, exact: true });

async function activate(locator, isMobile) {
  if (isMobile) await locator.tap();
  else {
    await locator.focus();
    await locator.press('Enter');
  }
}

test.beforeEach(async ({ page, isMobile }) => {
  const filter = (process.env.CI_GAME_FILTER ?? '').trim().toLowerCase();
  test.skip(filter && !['*', 'full'].includes(filter) && !filter.split(/[\s,]+/).includes('memory-match'), 'selective CI');
  if (isMobile) await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./Games/Memory-Match/');
});

test('guided round swaps and flips real cards; replay preserves historical visibility', async ({ page, isMobile }) => {
  const formal = page.getByRole('group', { name: '正式對局牌桌' });
  await expect(countPairs(page)).toBeVisible();
  const formalFirst = formal.getByRole('button').first();
  await activate(formalFirst, isMobile);
  const slab = formalFirst.locator('.mm-card-slab');
  await expect.poll(() => slab.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m11)).toBeLessThan(-0.9);
  const recordedCard = await formalFirst.getAttribute('aria-label');
  const formalHud = page.locator('.mm-hud');
  const recordedHud = await formalHud.innerText();
  const formalStorage = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.includes('memory-match')));

  await activate(practiceButton(page, '換位練習'), isMobile);
  await expect(practiceBoard(page).getByRole('img', { name: '1 號位，風箏' })).toBeVisible();
  await expect(practiceBoard(page).getByRole('img', { name: '5 號位，風箏' })).toBeVisible();
  await expect(coveredCards(page)).toHaveCount(2);
  await expect(practiceBoard(page).getByRole('img', { name: '6 號位，背面牌' })).not.toContainText(/風箏|梨子|貝殼/);
  await activate(practiceButton(page, '蓋牌'), isMobile);
  await expect(coveredCards(page)).toHaveCount(6);
  await activate(practiceButton(page, '觀看交換'), isMobile);
  await expect(page.getByText('1 號位 → 6 號位')).toBeVisible();
  await expect(page.getByText('6 號位 → 1 號位')).toBeVisible();
  const moved = await practiceBoard(page).evaluate(async (board) => {
    const cards = [...board.querySelectorAll('.mm-practice-card--travel')];
    await Promise.all(cards.flatMap((card) => card.getAnimations().map((animation) => animation.finished)));
    const bounds = [...board.querySelectorAll('[role="img"]')].map((card) => card.getBoundingClientRect());
    return cards.map((card, i) => {
      const from = bounds[i === 0 ? 0 : 5];
      const destination = bounds[i === 0 ? 5 : 0];
      const landed = card.getBoundingClientRect();
      const center = (box) => [box.x + box.width / 2, box.y + box.height / 2];
      const [x, y] = center(landed);
      const [dx, dy] = center(destination);
      return from.y !== destination.y && Math.abs(x - dx) < 1 && Math.abs(y - dy) < 1;
    });
  });
  expect(moved).toEqual([true, true]);
  await activate(practiceButton(page, '交換完成，繼續'), isMobile);
  await activate(practiceButton(page, '6 號位，背面牌'), isMobile);
  await expect(practiceBoard(page).getByRole('img', { name: '6 號位，風箏' })).toBeVisible();
  await expect(coveredCards(page)).toHaveCount(5);
  await expect(page.getByText(/5 號位和6 號位能確定成對/)).toBeVisible();

  await activate(practiceButton(page, '逐步回放'), isMobile);
  await expect(coveredCards(page)).toHaveCount(2);
  await expect(practiceBoard(page).getByRole('img', { name: '6 號位，背面牌' })).not.toContainText(/風箏/);
  await activate(practiceButton(page, '下一步'), isMobile);
  await expect(coveredCards(page)).toHaveCount(6);
  await activate(practiceButton(page, '下一步'), isMobile);
  await expect(page.getByText('1 號位 → 6 號位')).toBeVisible();
  await expect(coveredCards(page)).toHaveCount(6);
  await activate(practiceButton(page, '下一步'), isMobile);
  await expect(coveredCards(page)).toHaveCount(5);
  await expect(practiceBoard(page).getByRole('img', { name: '6 號位，風箏' })).toBeVisible();
  expect(await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.includes('memory-match')))).toEqual(formalStorage);

  await activate(practiceButton(page, '正式對局'), isMobile);
  await expect(formal.getByRole('button').first()).toHaveAttribute('aria-label', recordedCard);
  await expect(formal.locator('.is-flipped')).toHaveCount(1);
  await expect(countPairs(page)).toBeVisible();
  expect(await formalHud.innerText()).toBe(recordedHud);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(isMobile ? 360 : 1280);
});

test('transfer accepts either plausible slot or uncertainty and verifies only one flip', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await activate(practiceButton(page, '換位練習'), isMobile);
  await activate(practiceButton(page, '直接做陌生局'), isMobile);
  for (const candidate of ['1 號位', '3 號位', '位置不確定', '5 號位']) {
    await expect(practiceBoard(page).getByRole('img', { name: '2 號位，燈籠' })).toBeVisible();
    await activate(practiceButton(page, '蓋牌'), isMobile);
    await activate(practiceButton(page, '觀看交換'), isMobile);
    await expect(page.getByText('2 號位 → 5 號位')).toBeVisible();
    await expect(page.getByText('5 號位 → 2 號位')).toBeVisible();
    expect(await practiceBoard(page).locator('.mm-practice-card--travel').first().evaluate((card) => card.getAnimations().length)).toBe(0);
    await activate(practiceButton(page, '交換完成，繼續'), isMobile);
    await activate(practiceButton(page, '4 號位，背面牌'), isMobile);
    await activate(practiceButton(page, '5 號位，背面牌'), isMobile);
    const radio = page.getByRole('radio', { name: candidate, exact: true });
    if (isMobile) await radio.tap();
    else {
      await radio.focus();
      await radio.press('Space');
    }
    await activate(practiceButton(page, '確認判斷'), isMobile);
    await activate(practiceButton(page, '1 號位，背面牌'), isMobile);
    await expect(practiceBoard(page).getByRole('img', { name: '1 號位，鑰匙' })).toBeVisible();
    await expect(coveredCards(page)).toHaveCount(5);
    await expect(practiceBoard(page).getByRole('button')).toHaveCount(0);
    await expect(page.getByText(/確定配對答對了/)).toBeVisible();
    await expect(page.getByText(candidate === '5 號位' ? /你選的位置已有看過的牌/ : /你對可能位置的判斷符合線索/)).toBeVisible();
    await expect(page.getByText(/另一張楓葉只能在 3 號位/)).toBeVisible();
    if (candidate !== '5 號位') await activate(practiceButton(page, '同局再練'), isMobile);
  }
  await activate(practiceButton(page, '下一個陌生局'), isMobile);
  await expect(practiceBoard(page).getByRole('img', { name: '1 號位，燈籠' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(isMobile ? 360 : 1280);
});
