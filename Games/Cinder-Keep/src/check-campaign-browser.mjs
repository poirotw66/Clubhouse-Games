import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { requestListener } from '../../../server.mjs';

// Exercise the same built assets and nested path the lobby serves.
const server = createServer(requestListener);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}/Clubhouse-Games/`;
let browser;

try {
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1120, height: 720 },
      isMobile: touch, hasTouch: touch,
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await page.locator('a.tile-play[href="Games/Cinder-Keep/"]').click();
    const iframe = page.locator('iframe[title*="烽火戰役"]');
    await iframe.waitFor();
    const frame = await (await iframe.elementHandle()).contentFrame();
    await frame.waitForFunction(() => window.__cw?.G.B.pads.some(pad => pad.tower) && window.__cw.G.mons.length > 0, null, { timeout: 90000 });

    // Freeze the camera so screen-space picking is deterministic on slower GPUs.
    await page.keyboard.press('p');
    assert.ok(await frame.evaluate(() => __cw.G.paused));
    const bounds = await iframe.boundingBox();
    async function activate(point) {
      const x = point.x + bounds.x, y = point.y + bounds.y;
      if (touch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    }
    const pad = await frame.evaluate(() => {
      const { G, UI, R } = __cw;
      return G.B.pads.filter(pad => !pad.tower).map(pad => {
        const p = UI.proj(pad.x, pad.y, pad.z);
        return { x: p.x / R.dpr, y: p.y / R.dpr };
      }).find(p => p.x > 12 && p.y > 100 && p.x < innerWidth - 12 && p.y < innerHeight - 75);
    });
    assert.ok(pad, 'A free tower pad is visible at the opening camera position');
    await activate(pad);
    await frame.waitForFunction(() => __cw.UI.manual && __cw.UI.menu?.pad && __cw.UI.btns.some(b => b.kind === 'archer'));
    const build = await frame.evaluate(() => {
      const { UI, R } = __cw;
      const b = UI.btns.find(button => button.kind === 'archer');
      return { x: (b.x + b.w / 2) / R.dpr, y: (b.y + b.h / 2) / R.dpr };
    });
    const count = await frame.evaluate(() => __cw.G.B.pads.filter(p => p.tower).length);
    await activate(build);
    if (touch) {
      await frame.waitForFunction(() => __cw.UI.menu?.sel === 'archer');
      await activate(build);
    }
    await frame.waitForFunction(n => __cw.G.B.pads.filter(p => p.tower).length === n + 1, count);
    await page.keyboard.press('c');
    assert.ok(await frame.evaluate(() => !__cw.UI.manual), 'AI has regained command');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), '返回遊戲總覽');
    await page.getByRole('link', { name: '築迷宮' }).click();
    await page.locator('canvas').first().waitFor();
    await page.getByRole('link', { name: '烽火戰役' }).click();
    await iframe.waitFor();
    assert.deepEqual(errors, []);
    console.log(`${touch ? 'Touch' : 'Mouse'}: lobby, AI defence, build, handback and both mode links passed`);
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  server.close();
}
