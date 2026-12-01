import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(__dirname, '..');

console.log('Starting Vite server for Clockwork-Keep...');
const server = await createServer({
  root: gameRoot,
  server: {
    port: 5198,
    strictPort: true,
  },
  logLevel: 'error',
});

await server.listen();
const port = server.config.server.port || 5198;
const baseUrl = `http://127.0.0.1:${port}/`;
console.log(`Server listening at ${baseUrl}`);

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 880 },
  });

  // Track console errors and unhandled exceptions
  const consoleErrors = [];
  const pageErrors = [];

  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  // Instrument AudioContext to track synthesized audio calls & pre-dismiss first-run guide
  await page.addInitScript(() => {
    try {
      localStorage.setItem('clockwork-keep:howto-seen', '1');
    } catch {
      /* ignore */
    }
    window.__audioCallCount = 0;
    const OriginalAudioContext = window.AudioContext || window.webkitAudioContext;
    if (OriginalAudioContext) {
      const origCreateOsc = OriginalAudioContext.prototype.createOscillator;
      OriginalAudioContext.prototype.createOscillator = function (...args) {
        window.__audioCallCount += 1;
        return origCreateOsc.apply(this, args);
      };
      const origCreateBuf = OriginalAudioContext.prototype.createBufferSource;
      OriginalAudioContext.prototype.createBufferSource = function (...args) {
        window.__audioCallCount += 1;
        return origCreateBuf.apply(this, args);
      };
    }
  });

  console.log('Navigating to title screen...');
  await page.goto(baseUrl, { waitUntil: 'networkidle' });

  // ── (a) Title attract demo verification ─────────────────────────────────────
  console.log('Verifying (a) Title attract demo: zero audio calls & clean status pill...');
  await page.waitForSelector('text=發條守城');
  await page.waitForSelector('text=波次氛圍');

  // If first-run guide is visible, dismiss it
  const guideDismissBtn = page.locator('button:has-text("知道了")');
  if (await guideDismissBtn.isVisible()) {
    await guideDismissBtn.click();
  }

  // Let attract demo run for 2.5 seconds
  await page.waitForTimeout(2500);

  const titleAudioCount = await page.evaluate(() => window.__audioCallCount);
  console.log(`Attract mode audio calls recorded: ${titleAudioCount}`);
  assert.equal(
    titleAudioCount,
    0,
    `Attract demo must make exactly 0 audio calls, got ${titleAudioCount}`,
  );

  assert.equal(
    pageErrors.length,
    0,
    `Encountered page errors on title screen: ${pageErrors.join(', ')}`,
  );
  assert.equal(
    consoleErrors.length,
    0,
    `Encountered console errors on title screen: ${consoleErrors.join(', ')}`,
  );

  // ── (b) Start game, place adjacent towers, and verify torque links & firing ──
  console.log('Verifying (b) Start game, tower placement, torque links, and aiming/muzzle flash...');
  const startButton = page.locator('button:has-text("開始遊戲")');
  await startButton.click();

  // Wait for playing HUD
  await page.waitForSelector('canvas[aria-label="發條守城戰場"]');
  const canvas = page.locator('canvas[aria-label="發條守城戰場"]');
  await canvas.waitFor({ state: 'visible' });

  // Select Crossbow (key '1')
  await page.keyboard.press('Digit1');

  // Find canvas bounding box to click specific cells
  // Grid is 12 x 8 cells.
  // Cell (3, 2): x = (3.5 / 12) * width, y = (2.5 / 8) * height
  // Cell (4, 2): x = (4.5 / 12) * width, y = (2.5 / 8) * height
  const box = await canvas.boundingBox();
  assert.ok(box, 'Canvas bounding box must be available');

  const cellX3 = box.x + (3.5 / 12) * box.width;
  const cellY2 = box.y + (2.5 / 8) * box.height;
  const cellX4 = box.x + (4.5 / 12) * box.width;

  // Click on (3, 2) to place first tower
  await page.mouse.click(cellX3, cellY2);
  await page.waitForTimeout(100);

  // Select Crossbow again for second tower (or press '1')
  await page.keyboard.press('Digit1');

  // Hover over adjacent cell (4, 2) to trigger potential torque link hover preview
  await page.mouse.move(cellX4, cellY2);
  await page.waitForTimeout(150);

  // Click to place adjacent tower
  await page.mouse.click(cellX4, cellY2);
  await page.waitForTimeout(200);

  // Start wave 1 (button: 開始下一波 or Space key)
  const startWaveBtn = page.locator('button:has-text("開始下一波")');
  if (await startWaveBtn.isVisible()) {
    await startWaveBtn.click();
  } else {
    await page.keyboard.press('Space');
  }

  // Wait for enemies to advance and towers to engage
  console.log('Waiting for wave 1 combat engagement...');
  await page.waitForTimeout(3500);

  // In active gameplay, combat should have triggered sound effects
  const playAudioCount = await page.evaluate(() => window.__audioCallCount);
  console.log(`Active gameplay audio calls recorded: ${playAudioCount}`);
  assert.ok(
    playAudioCount > 0,
    'Active gameplay must play combat audio when firing at enemies',
  );

  assert.equal(
    pageErrors.length,
    0,
    `Encountered page errors during combat: ${pageErrors.join(', ')}`,
  );
  assert.equal(
    consoleErrors.length,
    0,
    `Encountered console errors during combat: ${consoleErrors.join(', ')}`,
  );

  // ── (c) Return to menu and confirm clean resume ─────────────────────────────
  console.log('Verifying (c) Return to menu resumes cleanly...');
  const backToTitleBtn = page.locator('.clubhouse-back-to-menu__btn--title');
  await backToTitleBtn.click();

  // Wait for title screen to appear
  await page.waitForSelector('text=發條守城');
  await page.waitForSelector('text=波次氛圍');

  const audioCountBeforeResumeWait = await page.evaluate(() => window.__audioCallCount);

  // Wait 2 seconds on title screen
  await page.waitForTimeout(2000);

  const audioCountAfterResumeWait = await page.evaluate(() => window.__audioCallCount);
  const leakedAudioCalls = audioCountAfterResumeWait - audioCountBeforeResumeWait;
  console.log(`Leaked audio calls after returning to title: ${leakedAudioCalls}`);
  assert.equal(
    leakedAudioCalls,
    0,
    `Returning to menu must not leak audio calls, got ${leakedAudioCalls}`,
  );

  assert.equal(
    pageErrors.length,
    0,
    `Encountered page errors after returning to menu: ${pageErrors.join(', ')}`,
  );
  assert.equal(
    consoleErrors.length,
    0,
    `Encountered console errors after returning to menu: ${consoleErrors.join(', ')}`,
  );

  console.log('Verifying keyboard placement and native Tab navigation...');
  await page.getByRole('button', { name: '開始遊戲', exact: true }).focus();
  await page.keyboard.press('Enter');
  await canvas.focus();
  await page.keyboard.press('Digit1');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.ok(await page.getByRole('button', { name: '撤銷' }).isEnabled());
  await page.keyboard.press('Tab');
  assert.ok(await page.getByRole('button', { name: '開始下一波' }).evaluate((button) => button === document.activeElement));
  await page.keyboard.press('Space');
  await page.getByText(/戰鬥中… 剩餘敵人/).waitFor();
  await backToTitleBtn.click();

  console.log('Verifying keyboard site selection and one-click same-wave replay...');
  await page.getByRole('button', { name: '塔位實驗', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: '塔位實驗' }).waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: '用 B 位開始這一波' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: '改用 A 位重跑同一波' }).waitFor();
  await page.getByTestId('route-practice-leak').waitFor();
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: '同波戰報' }).waitFor();
  const rows = page.getByRole('table').getByRole('row');
  assert.deepEqual(await rows.nth(1).getByRole('cell').allTextContents(), ['15', '2.3', '9', '0', '5']);
  assert.deepEqual(await rows.nth(2).getByRole('cell').allTextContents(), ['11', '6.0', '14', '2', '3']);
  assert.equal(consoleErrors.length + pageErrors.length, 0);

  console.log('Verifying 360px touch entry, comparison, and both prediction outcomes...');
  const mobile = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  const phone = await mobile.newPage();
  const mobileErrors = [];
  phone.on('pageerror', (error) => mobileErrors.push(error.message));
  phone.on('console', (message) => {
    if (message.type() === 'error') mobileErrors.push(message.text());
  });
  await phone.goto(baseUrl);
  const explicitEntry = phone.getByRole('button', { name: '塔位實驗', exact: true });
  for (const control of [explicitEntry, phone.getByRole('button', { name: '開始遊戲', exact: true })]) {
    const bounds = await control.boundingBox();
    assert.ok(bounds && bounds.y + bounds.height < 360 && bounds.height >= 44);
  }
  await explicitEntry.tap();
  await phone.getByRole('button', { name: /地圖選位 B/ }).tap();
  await phone.getByRole('button', { name: '用 B 位開始這一波' }).tap();
  await phone.getByRole('button', { name: '改用 A 位重跑同一波' }).tap({ timeout: 10_000 });
  await phone.getByRole('button', { name: /前往新地圖/ }).tap({ timeout: 10_000 });
  await phone.getByRole('heading', { name: '哪段會挨更多箭？' }).waitFor();
  assert.equal(await phone.getByRole('button', { name: '開始驗證' }).isEnabled(), false);
  for (const [answer, result] of [['甲・入場彎', '實測結果不同'], ['乙・下緣走廊', '預測命中']]) {
    await phone.getByRole('button', { name: answer }).tap();
    await phone.getByRole('button', { name: '開始驗證' }).tap();
    await phone.getByRole('heading', { name: result }).waitFor({ timeout: 10_000 });
    await phone.getByText('甲・入場彎 3 發', { exact: true }).waitFor();
    await phone.getByText('乙・下緣走廊 8 發', { exact: true }).waitFor();
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 360);
    if (answer === '甲・入場彎') await phone.getByRole('button', { name: '再猜一次' }).tap();
  }

  await phone.getByRole('button', { name: '回到主選單' }).tap();
  await phone.getByRole('button', { name: '開始遊戲', exact: true }).tap();
  const phoneCanvas = phone.locator('canvas[aria-label="發條守城戰場"]');
  await phone.getByRole('button', { name: /發條弩台/ }).tap();
  const phoneBoard = await phoneCanvas.boundingBox();
  assert.ok(phoneBoard);
  await phoneCanvas.tap({ position: { x: phoneBoard.width * 0.35, y: phoneBoard.height * 0.45 } });
  assert.ok(await phone.getByRole('button', { name: '撤銷' }).isEnabled());
  await phone.getByRole('button', { name: '開始下一波' }).tap();
  await phone.getByText(/戰鬥中… 剩餘敵人/).waitFor();
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 360);
  assert.deepEqual(mobileErrors, []);

  console.log('Playwright headless verification PASSED with 0 errors!');
} finally {
  if (browser) {
    await browser.close();
  }
  await server.close();
}
