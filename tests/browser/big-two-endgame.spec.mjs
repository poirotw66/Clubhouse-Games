import { expect, test } from '@playwright/test';

function activate(locator, isMobile) {
  return isMobile ? locator.tap() : locator.press('Enter');
}

test.beforeEach(async ({ page, isMobile }) => {
  const filter = (process.env.CI_GAME_FILTER || '').trim();
  test.skip(
    filter && filter !== '*' && filter.toLowerCase() !== 'full' && !filter.split(/[\s,]+/).includes('Big-Two'),
    'selective CI',
  );
  await page.addInitScript(() => localStorage.setItem('clubhouse-big-two-howto-seen', '1'));
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('./Games/Big-Two/');
});

test('big-two: compare leads, then judge a fresh table from public clues @smoke @mobile-smoke', async ({ page, isMobile }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const start = page.getByRole('button', { name: '開始單局', exact: true });
  const practice = page.getByRole('button', { name: '末盤練習', exact: true });
  await expect(start).toBeInViewport();
  await expect(practice).toBeInViewport();
  await activate(practice, isMobile);
  await expect(page.getByRole('heading', { name: '下家剩一張' })).toBeFocused();
  const opponents = page.getByRole('group', { name: '對手剩牌' });
  const hand = page.getByRole('region', { name: '練習手牌' });
  const review = page.getByRole('region', { name: '出牌回看' });
  const commit = page.getByRole('button', { name: '領出這手' });
  const next = page.getByRole('button', { name: '下一局' });
  const retry = page.getByRole('button', { name: '重試本局' });
  const select = (card) => activate(hand.getByRole('button', { name: card, exact: true }), isMobile);
  const handLabels = () => hand.getByRole('button').evaluateAll((cards) =>
    cards.map((card) => card.getAttribute('aria-label')));

  await expect(opponents).toContainText('下家剩 1 張');
  const matched = await handLabels();
  await expect(commit).toBeDisabled();
  await expect(page.getByText('♣Q')).toHaveCount(0);
  await select('♥7');
  await expect(hand.getByText(/這張違反頂大/)).toBeVisible();
  await activate(commit, isMobile);
  await expect(page.getByText('出牌前的剩牌')).toBeVisible();
  await expect(review.getByText(/頂大包賠：你付/)).toBeVisible();
  await activate(retry, isMobile);
  await select('♥7');
  await select('♠7');
  await activate(commit, isMobile);
  await expect(review.getByText('張數不足，無法接對子')).toBeVisible();
  await expect(review.getByText('你拿回領出權')).toBeVisible();
  await activate(next, isMobile);

  await expect(opponents).toContainText('下家剩 2 張');
  expect(await handLabels()).toEqual(matched);
  await expect(page.getByText('♦9 ♥9')).toHaveCount(0);
  await select('♥7');
  await select('♠7');
  await activate(commit, isMobile);
  await expect(review.getByText('接牌 · 對子 ♦9 ♥9')).toBeVisible();
  await expect(review.getByText('下家出完，牌局結束')).toBeVisible();
  await activate(retry, isMobile);
  await select('♦J');
  await activate(commit, isMobile);
  await expect(review.getByText('你拿回領出權')).toBeVisible();
  await activate(next, isMobile);

  await expect(page.getByRole('region', { name: '上輪出牌' })).toContainText('對家 ♣J');
  await expect(page.getByText('♦9 ♥9')).toHaveCount(0);
  await select('♦8');
  await select('♥8');
  await expect(commit).toBeDisabled();
  const danger = page.getByRole('radio', { name: '下家' });
  if (isMobile) await danger.tap();
  else await danger.press('Space');
  await page.getByLabel('你根據哪個線索？').selectOption('turn');
  await page.getByLabel('這手牌有什麼風險？').selectOption('pair');
  await activate(commit, isMobile);
  await expect(review.getByText('這個判斷有依據')).toBeVisible();
  await expect(review.getByText('對家出完，牌局結束')).toBeVisible();
  await expect(review.getByText('接牌 · 對子 ♦9 ♥9')).toBeVisible();
  await expect(page.getByRole('heading', { name: '出牌回看' })).toBeFocused();

  await activate(retry, isMobile);
  await select('♠10');
  const across = page.getByRole('radio', { name: '對家' });
  if (isMobile) await across.tap();
  else await across.press('Space');
  await page.getByLabel('你根據哪個線索？').selectOption('prior');
  await page.getByLabel('這手牌有什麼風險？').selectOption('single');
  await activate(commit, isMobile);
  await expect(review.getByText('這個判斷有依據')).toBeVisible();
  await expect(review.getByText('你拿回領出權')).toBeVisible();
  await activate(review.getByRole('button', { name: '返回選單', exact: true }), isMobile);
  await expect(practice).toBeFocused();

  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scroll).toBe(dimensions.width);
  expect(errors).toEqual([]);
});

test('big-two: practice can be opened from the main table and return to a selected hand', async ({ page, isMobile }) => {
  await page.getByPlaceholder(/例如/).fill('abc');
  await activate(page.getByRole('button', { name: '開始單局', exact: true }), isMobile);
  const liveCards = page.getByRole('region', { name: '你的手牌' }).getByRole('button');
  await expect(liveCards).toHaveCount(13);
  await expect(liveCards.first()).toBeInViewport({ ratio: 1 });
  await expect(liveCards.last()).toBeInViewport({ ratio: 1 });
  const card = page.getByRole('button', { name: '♣3', exact: true });
  await activate(card, isMobile);
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await activate(page.getByRole('button', { name: '末盤練習', exact: true }), isMobile);
  await expect(page.getByRole('heading', { name: '下家剩一張' })).toBeVisible();
  await activate(page.getByRole('button', { name: '← 回到對局', exact: true }), isMobile);
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '末盤練習', exact: true })).toBeFocused();
});
