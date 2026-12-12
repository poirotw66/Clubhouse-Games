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
