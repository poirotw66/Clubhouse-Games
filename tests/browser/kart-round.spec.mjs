import {test, expect} from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const included = !filter || filter === '*' || filter.toLowerCase() === 'full' ||
  filter.split(/[\s,]+/).includes('Brick-Kart-Racing');

// Drive the entry oval using only the red kart's position on the visible radar.
function readRadar(canvas) {
  const {width, height} = canvas;
  const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  let x = 0, y = 0, count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] > 180 && pixels[i + 1] < 100 && pixels[i + 2] < 100) {
      x += (i / 4) % width;
      y += Math.floor(i / 4 / width);
      count++;
    }
  }
  if (!count) throw new Error('Red kart missing from radar');
  return {x: x / count + 0.5 - width / 2, y: y / count + 0.5 - height / 2};
}

test('brick kart: escape the verge, finish a time trial and race the best ghost', async ({page, isMobile}) => {
  test.skip(!included, 'selective CI');
  test.setTimeout(120_000);
  const activate = button => isMobile ? button.tap() : button.click();
  const button = name => page.getByRole('button', {name, exact: true});
  await page.goto('./Games/Brick-Kart-Racing/');
  await activate(page.getByRole('dialog', {name: '操作教學'}).getByRole('button'));
  await activate(button('計時賽'));
  await page.clock.install();
  await activate(button('開始計時'));
  const speed = page.locator('.kart-speed strong');
  await expect(speed).toBeAttached();
  await page.clock.pauseAt(new Date(Date.now() + 30_000));
  const touch = isMobile ? await page.context().newCDPSession(page) : null;
  const points = {};
  if (touch) {
    for (const [key, name] of Object.entries({ArrowUp: '加速', ArrowDown: '煞車', ArrowLeft: '左轉', ArrowRight: '右轉'})) {
      const {x, y, width, height} = await button(name).boundingBox();
      points[key] = {x: x + width / 2, y: y + height / 2};
    }
  }
  let held = [];
  async function drive(...keys) {
    if (keys.join() === held.join()) return;
    if (touch) {
      if (held.length) await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
      if (keys.length) await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: keys.map((key, id) => ({...points[key], id})),
      });
    } else {
      for (const key of held) if (!keys.includes(key)) await page.keyboard.up(key);
      for (const key of keys) if (!held.includes(key)) await page.keyboard.down(key);
    }
    held = keys;
  }

  // Use the race's maximum frame delta to avoid drawing thousands of extra Mode 7 frames.
  const advance = async ms => {
    for (let i = 0; i < ms; i += 50) await page.clock.fastForward(50);
  };
  await drive('ArrowUp');
  await advance(8900);
  await drive('ArrowDown');
  await advance(3000);
  expect(Number(await speed.textContent())).toBeLessThan(-50);
  await drive('ArrowUp');
  await advance(750);
  const radar = page.locator('.kart-radar canvas');
  const result = page.getByRole('dialog', {name: '計時完賽'});
  let prev = await radar.evaluate(readRadar);
  for (let tick = 0; tick < 1100 && !await result.count(); tick++) {
    await advance(100);
    const {x, y} = await radar.evaluate(readRadar);
    const heading = Math.atan2(y - prev.y, x - prev.x);
    // Follow the tangent, steering inward beyond the oval's mean radius (48 radar pixels).
    const desired = Math.atan2(y, x) - Math.PI / 2 - (Math.hypot(x, y) - 48) / 13;
    const turn = Math.sin(desired - heading);
    if (Math.abs(turn) < 0.21) await drive('ArrowUp');
    else await drive('ArrowUp', turn < 0 ? 'ArrowLeft' : 'ArrowRight');
    prev = {x, y};
  }
  await drive();
  await expect(result).toContainText('幽靈車已更新');
  const {best, ghost} = await page.evaluate(() => ({
    best: JSON.parse(localStorage.getItem('brick-kart-racing:best-laps'))['brick-park:tt'],
    ghost: JSON.parse(localStorage.getItem('brick-kart-racing:progress:v1')).ghosts['brick-park:tt'],
  }));
  expect(ghost.duration).toBe(best);
  expect(ghost.samples.at(-1).t).toBeCloseTo(best);
  await page.clock.resume();
  await activate(result.getByRole('button', {name: /再玩一局/}));
  await expect(result).toBeHidden();
  await expect(page.locator('.kart-lap p').nth(1)).toHaveText('1/3');
  await expect(speed).toHaveText('0');
  await expect(page.locator('.kart-place')).toContainText(/幽靈 \+0\./, {timeout: 10_000});
});
