import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
test.skip(!!filter && !/^(full|\*)$/i.test(filter) && !filter.split(/[\s,]+/).includes('Baseball-Life'), 'selective CI');

function career(page, isMobile) {
  const button = name => page.getByRole('button', { name, exact: true });
  const press = name => isMobile ? button(name).tap() : button(name).click();
  const read = key => page.evaluate(k => JSON.parse(localStorage.getItem('clubhouse:baseball-life:' + k)), key);
  const save = () => read('save');
  const create = async () => {
    await page.goto('./Games/Baseball-Life/?seed=64aa2bl7');
    await press('開始新的棒球人生');
    await page.locator('#name-input').fill('先發球員');
    await press('建立球員並開始遊戲');
    await expect(button('放棄目前進度並回到標題')).toBeVisible();
  };
  return { button, press, read, save, create };
}

test('Baseball-Life resumes the latest choice and protects replacement and deletion', async ({ page, isMobile }) => {
  const { button, press, save, create } = career(page, isMobile);
  await create();
  await page.keyboard.press('1');
  await expect.poll(async () => (await save()).choices.length).toBeGreaterThan(0);
  const before = await save();
  await press('回到主選單');
  await expect(button('繼續上次的人生')).toBeVisible();
  await press('開始新的棒球人生');
  await page.locator('#name-input').fill('替補球員');
  page.once('dialog', dialog => dialog.dismiss());
  await press('建立球員並開始遊戲');
  await press('返回標題畫面');
  await press('繼續上次的人生');
  await expect(button('放棄目前進度並回到標題')).toBeVisible();
  expect(await save()).toEqual(before);
  page.once('dialog', dialog => dialog.dismiss());
  await press('放棄目前進度並回到標題');
  expect(await save()).toEqual(before);
  page.once('dialog', dialog => dialog.accept());
  await press('放棄目前進度並回到標題');
  await expect.poll(save).toBeNull();
  await expect(button('繼續上次的人生')).toHaveCount(0);
});

test('Baseball-Life plays through retirement, reloads the last report and replays the same seed', async ({ page, isMobile }) => {
  test.setTimeout(90000);
  const { button, press, read, save, create } = career(page, isMobile);
  await create();
  const seed = (await save()).seedCode;
  for (let step = 0; step < 450; step++) {
    const action = await page.evaluate(() =>
      document.querySelector('button[aria-label="繼續遊戲"], button[aria-label="看生涯總結"]')?.ariaLabel,
    );
    if (action === '繼續遊戲') await press(action);
    if (action === '看生涯總結') break;
    await page.keyboard.press('1');
  }
  await expect(button('看生涯總結')).toBeVisible();
  await page.reload();
  await press('繼續上次的人生');
  await press('看生涯總結');
  await expect(button('用同一組種子碼重新開始')).toBeVisible();
  expect(await save()).toBeNull();
  expect(await read('archive')).toMatchObject([{ name: '先發球員', seedCode: seed }]);
  await press('用同一組種子碼重新開始');
  await press('建立球員並開始遊戲');
  await expect.poll(save).toMatchObject({ seedCode: seed, choices: [], retired: false });
  expect(await read('archive')).toHaveLength(1);
});
