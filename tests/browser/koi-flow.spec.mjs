import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && !['*', 'full'].includes(filter.toLowerCase()) && !filter.split(/[\s,]+/).includes('Koi-Koi')), 'selective CI');

// Fix only this deal's Fisher-Yates draws. The UI, rules and opponent run unmodified.
async function openTable(page, isMobile, field, draw) {
  return dealTable(page, isMobile, [32, 28, 2, 6, 13, 17, 20, 25], [0, 4, 12, 15, 16, 21, 24, 36], field, [41, 44, draw]);
}

async function dealTable(page, isMobile, hand, opponent, field, back) {
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await page.addInitScript(() => localStorage.setItem('clubhouse-koi-koi-howto-seen', '1'));
  await page.goto('./Games/Koi-Koi/');
  const front = [...hand, ...opponent, ...field];
  const deck = Array.from({ length: 48 }, (_, i) => i);
  const order = [...front, ...deck.filter(n => !front.includes(n) && !back.includes(n)), ...back];
  expect(new Set(order).size).toBe(48);
  const random = [];
  for (let i = 47; i > 0; i--) {
    const j = deck.indexOf(order[i]);
    random.push((j + 0.5) / (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const start = page.getByRole('button', { name: '開始對局' });
  await start.evaluate((button, values) => {
    button.addEventListener('click', () => {
      const original = Math.random;
      Math.random = () => {
        const next = values.shift();
        if (!values.length) Math.random = original;
        return next;
      };
    }, { once: true });
  }, random);
  await (isMobile ? start.tap() : start.click());
  await expect(page.locator('.kk-hand-cards button')).toHaveCount(8);
}

test('koi-koi: a revealed card does not open a second hand play before the yaku check', async ({ page, isMobile }) => {
  await openTable(page, isMobile, [33, 8, 29, 37, 14, 18, 23, 26], 10);
  const press = locator => isMobile ? locator.tap() : locator.click();
  await press(page.locator('.kk-hand-cards button').first());
  await expect(page.locator('.kk-table-status')).toContainText(/翻開了/);
  await expect(page.locator('.kk-hand-cards button')).toHaveCount(0, { timeout: 500 });
  await page.keyboard.press('1');
  await expect(page.locator('.kk-hand-cards img')).toHaveCount(7);
  await expect(page.getByRole('dialog', { name: '組成役！' })).toContainText('花見酒');
});

test('koi-koi: pick a drawn match, call, win on the next turn and replay', async ({ page, isMobile }) => {
  test.setTimeout(45_000);
  await openTable(page, isMobile, [33, 8, 9, 29, 14, 18, 23, 26], 10);
  const press = locator => isMobile ? locator.tap() : locator.click();
  const hand = page.locator('.kk-hand-cards button');
  const targets = page.locator('.kk-field-cards button');
  await press(hand.first());
  await expect(targets).toHaveCount(2);
  await expect(page.locator('.kk-table-status img')).toHaveAttribute('alt', /3月/);
  await expect(targets.first()).toHaveAccessibleName(/1.*櫻與幕/);
  if (isMobile) await press(targets.first());
  else await page.keyboard.press('1');
  const decision = page.getByRole('dialog', { name: '組成役！' });
  await expect(decision).toContainText('現在結算可得 5 分');
  await press(decision.getByRole('button', { name: /繼續/ }));
  await expect(decision).toBeHidden({ timeout: 600 });
  await press(page.getByRole('button', { name: '役種圖鑑', exact: true }));
  const status = page.locator('.kk-table-status');
  const message = await status.textContent();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(1900);
  await expect(status).toHaveText(message);
  await page.keyboard.press('Escape');
  await expect(hand).toHaveCount(7, { timeout: 10_000 });
  await press(hand.first());
  await expect(decision).toContainText('現在結算可得 20 分');
  await press(decision.getByRole('button', { name: /勝負/ }));
  const won = page.getByRole('dialog', { name: /恭喜獲勝/ });
  await expect(won).toContainText('獲得 20 分');
  await press(won.getByRole('button', { name: /再來一局/ }));
  await expect(hand).toHaveCount(8);
  await expect(page.locator('.kk-match-header')).toContainText('第 1 局');
});

test('koi-koi: a yaku on the last card can settle but cannot give away the turn', async ({ page, isMobile }) => {
  test.setTimeout(90_000);
  // Each side plays disjoint months until the player's last chrysanthemum cup.
  // The computer can choose its own order without affecting the human's matches.
  await dealTable(page, isMobile,
    [11, 44, 46, 4, 6, 12, 14, 32],
    [0, 2, 16, 18, 20, 22, 24, 26],
    [8, 9, 10, 33, 34, 35, 40, 41],
    [42, 1, 45, 3, 47, 17, 5, 19, 7, 21, 13, 23, 15, 25, 43, 27].reverse(),
  );
  const press = locator => isMobile ? locator.tap() : locator.click();
  const hand = page.locator('.kk-hand-cards button');
  await press(hand.first());
  await expect(page.locator('.kk-field-cards button')).toHaveCount(2);
  await press(page.locator('.kk-field-cards button').last());
  for (let left = 7; left >= 1; left--) {
    await expect(hand).toHaveCount(left, { timeout: 10_000 });
    await press(hand.first());
  }
  const decision = page.getByRole('dialog', { name: '組成役！' });
  await expect(decision).toContainText('最後一張手牌');
  await expect(decision.getByRole('button', { name: /繼續/ })).toHaveCount(0);
  await page.keyboard.press('k');
  await expect(decision).toBeVisible();
  await press(decision.getByRole('button', { name: /勝負/ }));
  await expect(page.getByRole('dialog', { name: /恭喜獲勝/ })).toBeVisible();
});
