import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(Boolean(filter && filter !== '*' && filter.toLowerCase() !== 'full' &&
  !filter.split(/[\s,]+/).includes('Toy-Boxing')), 'selective CI');

test('toy boxing keeps a stun KO final and accepts punches after a rematch', async ({ page, isMobile }) => {
  test.setTimeout(80000);
  const activate = locator => isMobile ? locator.tap() : locator.click();
  const button = name => page.getByRole('button', { name });
  // The bear throws high hooks, filling the stun gauge before health runs out.
  await page.addInitScript(() => { Math.random = () => 0.34; });
  await page.goto('./Games/Toy-Boxing/');
  await activate(button('知道了'));
  await activate(button('自由對戰'));
  await activate(page.locator('.boxing-start'));

  const hud = page.locator('.boxing-hud');
  const clock = hud.locator('span.tabular-nums');
  const stamina = hud.locator('[title="耐力"] > div').first();
  const stun = hud.locator('[title="暈眩"] > div').first();
  const expectHook = () => expect.poll(() => stamina.evaluate(el => parseFloat(el.style.width))).toBeLessThan(90);

  if (!isMobile) await page.keyboard.down('s');
  await expect(clock).not.toHaveText('1:00', { timeout: 10000 });
  if (isMobile) {
    await activate(button('勾拳'));
  } else {
    // Put the release and tap between the same two animation frames.
    await page.evaluate(() => {
      for (const [type, code] of [['keyup', 'KeyS'], ['keydown', 'KeyK'], ['keyup', 'KeyK']]) {
        window.dispatchEvent(new KeyboardEvent(type, { code }));
      }
    });
    await page.keyboard.up('s');
  }
  await expectHook();

  const result = page.getByRole('dialog').filter({ hasText: '再來一局' });
  await expect(result).toBeVisible({ timeout: 23000 });
  await expect(result).toContainText('紅絨熊仔 獲勝');
  await expect(result).toContainText('頭擊ＫＯ');
  await expect(stun).toHaveAttribute('style', /width: 100%/);
  await expect(button('下一回合')).toHaveCount(0);

  if (isMobile) await activate(button(/再來一局/));
  else await page.keyboard.press('r');
  await expect(result).toBeHidden();
  await expect(clock).toHaveText('1:00');
  await expect(stun).toHaveAttribute('style', /width: 0%/);
  await expect(stamina).toHaveAttribute('style', /width: 100%/);
  await expect(hud.getByText('分數：0', { exact: true })).toHaveCount(2);
  await expect(clock).not.toHaveText('1:00', { timeout: 10000 });
  if (isMobile) await activate(button('勾拳'));
  else await page.keyboard.press('k');
  await expectHook();
});
