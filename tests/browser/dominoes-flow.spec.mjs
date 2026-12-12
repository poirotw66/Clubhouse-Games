import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && filter !== '*' && filter.toLowerCase() !== 'full' &&
  !filter.split(/[\s,]+/).includes('Dominoes')), 'selective CI');

async function deal(page, mode = 'two') {
  await page.addInitScript(mode => {
    // A fixed shuffle puts 6–6 on the table and leaves player two on turn.
    Math.random = () => 0.072;
    if (mode === 'two') localStorage.setItem('clubhouse-dominoes-howto-seen', '1');
    localStorage.setItem('clubhouse-dominoes-match', JSON.stringify({
      scores: [0, 0], target: 1, round: 1, gameMode: mode, difficulty: 'normal',
      ruleVariant: 'fives', playerCount: 2,
    }));
  }, mode);
  await page.goto('./Games/Dominoes/');
}

const handOf = page => page.getByRole('region', { name: '手牌', exact: true });
const endsOf = page => page.getByRole('group', { name: '選擇出牌端點' });

test('dominoes: hints and undo follow the active player', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  const press = loc => isMobile ? loc.tap() : loc.click();
  await deal(page);
  const hand = handOf(page);
  await expect(hand).toContainText('玩家 2 手牌');
  await press(page.getByRole('button', { name: '提示', exact: true }));
  await expect(hand.locator('[aria-pressed="true"]')).toHaveCount(1);
  await expect(endsOf(page).getByRole('button', { name: /建議/ })).toBeEnabled();
  await expect(endsOf(page).locator('button:enabled').first()).toBeVisible();
  await press(endsOf(page).locator('button:enabled').first());
  await expect(hand).toContainText('玩家 1 手牌');
  await press(page.getByRole('button', { name: '悔棋', exact: true }));
  await expect(hand).toContainText('玩家 2 手牌');
  await expect(hand.getByRole('button')).toHaveCount(7);
});

test('dominoes: a tied single round has no winner and can be replayed', async ({ page, isMobile }) => {
  test.setTimeout(55000);
  const press = loc => isMobile ? loc.tap() : loc.click();
  await deal(page);
  const hand = handOf(page);
  const line = '1-6左 0-6右 1-4左 0-5右 1-5右 1-1右 1-2右 2-2右 2-3右 0-3右 0-0右 0-4右';
  for (const play of line.split(' ')) {
    await press(hand.getByRole('button', { name: play.slice(0, -1), exact: true }));
    if (play === '1-5右') await expect(endsOf(page)).toContainText('+5 分');
    if (play === '0-4右') {
      await expect(endsOf(page)).toContainText('合計 0');
      await expect(endsOf(page)).toContainText('合計 8');
    }
    await press(endsOf(page).getByRole('button', { name: new RegExp('出在' + play.at(-1)) }));
  }
  const result = page.getByRole('dialog');
  await expect(result).toHaveAttribute('aria-label', /平手/);
  await expect(result).toContainText('5 — 5');
  await press(result.getByRole('button', { name: /再打一場/ }));
  await expect(result).toBeHidden();
  await expect(hand.getByRole('button')).toHaveCount(7);
});

test('dominoes: the CPU waits for the first-run guide', async ({ page, isMobile }) => {
  await deal(page, 'bot');
  const guide = page.getByRole('dialog');
  const board = page.locator('[data-dominoes-board]');
  const played = board.locator('[aria-label]');
  await expect(guide).toBeVisible();
  await expect(played).toHaveCount(1);
  await page.waitForTimeout(1000);
  await expect(played).toHaveCount(1);
  const close = guide.getByRole('button', { name: '知道了' });
  if (isMobile) await close.tap();
  else await close.click();
  await expect(played).toHaveCount(2);
});
