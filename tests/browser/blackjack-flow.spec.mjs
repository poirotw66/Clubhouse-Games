import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const included = !filter || filter === '*' || filter.toLowerCase() === 'full' ||
  filter.split(/[\s,]+/).includes('Blackjack-main');

test.beforeEach(async ({ page, isMobile }) => {
  test.skip(!included, 'selective CI');
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
});

function table(page, isMobile) {
  const press = (name, area = page) => {
    const button = area.getByRole('button', { name, exact: typeof name === 'string' });
    return isMobile ? button.tap() : button.click();
  };
  const daily = async date => {
    await page.clock.setFixedTime(new Date(date + 'T04:00:00Z'));
    await page.goto('./Games/Blackjack-main/');
    await press('模式');
    await press('開始每日');
    await press('$50');
    await press('發牌');
  };
  return { press, daily, result: page.getByRole('dialog') };
}

async function standToResult(page, press, result) {
  // A peek can reveal a natural and end the hand before a stand is possible.
  const decision = name => page.getByRole('button', { name, exact: true }).and(page.locator(':enabled'));
  const insurance = decision('不保險');
  const evenMoney = decision('均分 1:1');
  const stand = decision('停牌');
  await expect(insurance.or(evenMoney).or(stand).or(result).first()).toBeVisible();
  if (await insurance.isVisible()) {
    await press('不保險');
    await expect(stand.or(result).first()).toBeVisible();
  }
  if (await evenMoney.isVisible()) await press('均分 1:1');
  else if (await stand.isVisible()) await press('停牌');
  await expect(result).toBeVisible({ timeout: 12_000 });
}

test('blackjack: insurance can offset dealer blackjack without repeating the payout', async ({ page, isMobile }) => {
  const { press, daily, result } = table(page, isMobile);
  // Taipei daily shoe starts with 6, A, 3, J. Insurance returns $75 on $25.
  await daily('2026-02-16');
  await press(/保險 \$25/);
  await page.keyboard.press('i');
  await expect(result).toBeVisible();
  await expect(result).toHaveAttribute('aria-label', '和局');
  await expect(result).toContainText('$1000');
  await expect(result).toContainText('每日 1/20');
  await press('下一局', result);
  await expect(page.getByRole('button', { name: '發牌' })).toBeVisible();
});

test('blackjack: a result menu can start another mode after a completed hand', async ({ page, isMobile }) => {
  const { press, daily, result } = table(page, isMobile);
  await daily('2026-01-03');
  await press('加倍');
  await page.keyboard.press('d');
  await expect(result).toHaveAttribute('aria-label', '你輸了');
  await expect(result).toContainText('$900');
  await press('遊戲選單', result);
  await press(/返回生涯桌/);
  await press('$10');
  await press('發牌');
  await standToResult(page, press, result);
  await press('遊戲選單', result);
  await expect(result).toBeHidden();
  await press('開始每日');
  await expect(page.getByText('每日 0/20', { exact: true })).toBeVisible();
});

test('blackjack: complete twenty daily hands once and return with career chips intact', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  const { press, daily, result } = table(page, isMobile);
  await daily('2026-01-03');
  const career = () => page.evaluate(() => localStorage.getItem('clubhouse-blackjack-balance'));
  const before = await career();
  expect(before).toBeTruthy();
  await press('模式');
  await expect(page.getByRole('button', { name: /返回生涯桌/ })).toBeDisabled();
  await press('關閉');
  for (let hand = 1; hand <= 20; hand++) {
    await standToResult(page, press, result);
    if (hand === 20) break;
    await expect(result).toContainText('每日 ' + hand + '/20');
    await press('下一局', result);
    await press('發牌');
  }
  await expect(result).toHaveAttribute('aria-label', '每日牌靴完成');
  await press('返回生涯桌', result);
  await expect(page.getByRole('button', { name: '$10', exact: true })).toBeVisible();
  expect(await career()).toEqual(before);
  await page.reload();
  const day = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('clubhouse-blackjack-daily:v1')).days['2026-01-03']);
  expect(day).toMatchObject({ completed: true, attempts: 1, handsPlayed: 20 });
  expect(await career()).toEqual(before);
});

test('blackjack: settle all fifteen Tin Cup hands and keep the exact result after re-entry', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  const { press, result } = table(page, isMobile);
  const standings = page.locator('[aria-label="錫標賽排名"]');
  const balance = () => page.evaluate(() => Number(localStorage.getItem('clubhouse-blackjack-balance')));
  const entry = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('clubhouse-blackjack-tournament:v1')));
  const buyIn = async () => {
    await press('買入 $500');
    await expect(page.getByText('錫標 0/15', { exact: true })).toBeVisible();
    await expect(standings.locator(':scope > *').filter({ hasText: /\$1000$/ })).toHaveCount(5);
  };

  await page.clock.setFixedTime(new Date('2026-01-03T04:00:00Z'));
  await page.goto('./Games/Blackjack-main/');
  await press('模式');
  await buyIn();
  expect(await balance()).toBe(500);
  await press('$25');
  for (let hand = 1; hand <= 15; hand++) {
    await press('發牌');
    await standToResult(page, press, result);
    if (hand === 15) break;
    await expect(result).toContainText('錫標 ' + hand + '/15');
    expect(await balance()).toBe(500);
    await press('下一局', result);
  }

  await expect(standings).toContainText('#4 你 $937.5');
  await expect(result).toHaveAttribute('data-variant', 'lose');
  await expect(result).toContainText('淨損 $375');
  await expect(result.locator('dd')).toHaveText(['第 4', '$937.5', '$125', '$625']);
  await press('返回生涯桌', result);
  expect(await balance()).toBe(625);
  await page.reload();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async text => { window.copiedResult = text; } },
  }));
  await press('模式');
  const cup = page.locator('section').filter({ has: page.getByRole('heading', { name: '錫標賽' }) });
  await press('複製分享', cup);
  await expect.poll(() => page.evaluate(() => window.copiedResult)).toContain('終點籌碼 $937.5');
  await buyIn();
  expect(await balance()).toBe(125);
  expect(await entry()).toMatchObject({ entries: 1, bestRank: 4, bestBalance: 937.5, wins: 0 });
  await press('模式');
  await press(/返回生涯桌/);
  await expect(page.getByRole('button', { name: '$10', exact: true })).toBeVisible();
  expect(await balance()).toBe(125);
});
