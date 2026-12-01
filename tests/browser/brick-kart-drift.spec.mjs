import {test, expect} from '@playwright/test';

test('drift release timing reverses across the two corners and keeps separate traces', async ({page, isMobile}) => {
  test.setTimeout(60_000);
  await page.goto('./Games/Brick-Kart-Racing/');
  await page.getByRole('dialog', {name: '操作教學'}).getByRole('button').click();
  await page.clock.install();
  await page.getByRole('button', {name: '彎道飄移練習'}).click();
  await page.clock.pauseAt(new Date(Date.now() + 1500));
  const hold = page.getByRole('button', {name: /按住飄移/});
  const retry = page.getByRole('button', {name: '重跑此彎'});
  const result = page.getByRole('region', {name: '過線成績'});
  const touch = isMobile ? await page.context().newCDPSession(page) : null;
  async function start() {
    if (touch) {
      await hold.scrollIntoViewIfNeeded();
      const {x, y, width, height} = await hold.boundingBox();
      await touch.send('Input.dispatchTouchEvent', {type: 'touchStart',
        touchPoints: [{x: x + width / 2, y: y + height / 2}]});
    } else {
      await page.keyboard.down('Shift');
    }
  }
  async function release() {
    if (touch) await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    else await page.keyboard.up('Shift');
  }
  async function finishAfter(ms) {
    await retry.click();
    await start();
    await page.clock.runFor(ms);
    await release();
    await page.clock.runFor(3700);
  }

  await finishAfter(910);
  await expect(result).toContainText('藍噴');
  await finishAfter(1860);
  await expect(result).toContainText(/橘噴.*上趟.*藍噴.*這趟慢了/);
  const narrow = await result.innerText();
  await page.getByRole('button', {name: '寬口迴旋彎'}).click();
  await expect(result).toHaveCount(0);
  await finishAfter(910);
  await finishAfter(1860);
  await expect(result).toContainText(/橘噴.*上趟.*藍噴.*這趟快了/);
  await page.getByRole('button', {name: '窄口直角彎'}).click();
  await expect(result).toHaveText(narrow, {useInnerText: true});

  await start();
  await page.clock.runFor(7300);
  await release();
  await expect(page.getByRole('status')).toContainText(/時間到|仍在飄移/);
  await retry.click();
  await start();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await release();
  await expect(hold).toBeEnabled();
  await expect(result).toHaveText(narrow, {useInnerText: true});
  await page.getByRole('button', {name: '返回賽車選單'}).click();
  await expect(page.getByRole('button', {name: '彎道飄移練習'})).toBeVisible();
  await page.clock.resume();
  await page.getByRole('button', {name: /^開始(比賽|大獎賽|計時)$/}).click();
  await expect(page.locator('main canvas').first()).toBeVisible();
  await expect(page.getByText('正在拼砌賽道…')).toHaveCount(0);
});
