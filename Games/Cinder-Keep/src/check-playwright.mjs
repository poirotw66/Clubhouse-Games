import assert from 'node:assert/strict';
import os from 'node:os';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { OrthographicCamera, Vector3 } from 'three';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = path.resolve(__dirname, '..');

console.log('Starting Vite server for Cinder-Keep on port 5199...');
const server = await createServer({
  root: gameRoot,
  server: {
    port: 5199,
    strictPort: true,
  },
  logLevel: 'error',
});

await server.listen();
const port = server.config.server.port || 5199;
const baseUrl = `http://127.0.0.1:${port}/?mode=maze`;
console.log(`Cinder-Keep server listening at ${baseUrl}`);

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });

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

  // Track WebAudio calls
  await page.addInitScript(() => {
    window.__audioCallCount = 0;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const origCreateOsc = AudioCtx.prototype.createOscillator;
      AudioCtx.prototype.createOscillator = function (...args) {
        window.__audioCallCount += 1;
        return origCreateOsc.apply(this, args);
      };
    }
  });

  console.log('1. Navigating to Cinder-Keep...');
  await page.goto(baseUrl, { waitUntil: 'networkidle' });

  // ── (1) Verify Three.js Canvas & AI Demo on Load ─────────────────────────
  console.log('2. Verifying live 3D battlefield canvas & AI Autonomous mode...');
  const canvas = page.locator('canvas');
  await canvas.waitFor({ state: 'visible', timeout: 10000 });
  assert.ok(await canvas.isVisible(), 'Three.js WebGL canvas must be visible');

  // Verify HUD elements
  await page.waitForSelector('text=灰燼山口', { timeout: 10000 });
  await page.waitForSelector('text=AI 巡航中', { timeout: 10000 });
  await page.getByRole('link', { name: /烽火戰役/ }).click({ trial: true });

  // Wait 3.5 seconds to let AI autonomous commander cruise & maze
  console.log('3. Waiting for AI Auto-Commander cruise ticks...');
  await page.waitForTimeout(3500);
  const bank = page.locator('.maze-bank b');
  assert.ok(Number(await bank.innerText()) < 420, 'The autonomous commander must spend gold building defenses');

  // Assert strictly ZERO audio calls during AI demo mode
  const demoAudioCount = await page.evaluate(() => window.__audioCallCount);
  console.log(`Demo mode audio calls: ${demoAudioCount}`);
  assert.equal(
    demoAudioCount,
    0,
    `AI demo mode must make strictly 0 audio calls, got ${demoAudioCount}`,
  );

  assert.equal(
    pageErrors.length,
    0,
    `Encountered page errors during demo: ${pageErrors.join(', ')}`,
  );
  assert.equal(
    consoleErrors.length,
    0,
    `Encountered console errors during demo: ${consoleErrors.join(', ')}`,
  );

  // Start a fresh board so the autonomous demonstration cannot spend the upgrade budget.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await canvas.waitFor({ state: 'visible' });
  await page.keyboard.press('KeyP');
  await page.getByRole('status').filter({ hasText: '戰鬥暫停' }).waitFor();
  console.log('4. Testing manual player takeover via keyboard [C] & [1]...');
  await page.keyboard.press('KeyC');
  await page.waitForSelector('text=玩家指揮中', { timeout: 5000 });

  await page.keyboard.press('Digit1');
  const box = await canvas.boundingBox();
  assert.ok(box, 'Canvas bounding box must be available');
  const aspect = box.width / box.height;
  const frustum = Math.max(12.35, 16.1 / aspect);
  const camera = new OrthographicCamera(-frustum * aspect / 2, frustum * aspect / 2, frustum / 2, -frustum / 2, 0.1, 150);
  camera.up.set(0, 0, 1);
  camera.position.set(5.5 - 14, 3.5 - 18, 18);
  camera.lookAt(5.5, 3.5, 0);
  camera.updateMatrixWorld();
  const point = new Vector3(1, 1, 0).project(camera);
  const clickX = box.x + (point.x + 1) * box.width / 2;
  const clickY = box.y + (1 - point.y) * box.height / 2;
  const goldBeforeBuild = Number(await bank.innerText());
  await page.mouse.move(clickX, clickY);
  await page.mouse.down();
  await page.mouse.move(clickX + 32, clickY + 14, { steps: 5 });
  await page.mouse.up();
  assert.equal(Number(await bank.innerText()), goldBeforeBuild, 'Camera drag must not build a tower');
  await page.keyboard.press('KeyF');
  await page.mouse.click(clickX, clickY);
  await bank.filter({ hasText: new RegExp(`^${goldBeforeBuild - 100}$`) }).waitFor();
  await page.mouse.click(clickX, clickY);
  const inspector = page.getByLabel('塔樓資訊');
  await inspector.getByText('1 階').waitFor();
  await page.keyboard.press('KeyU');
  await inspector.getByText('2 階').waitFor();
  await bank.filter({ hasText: new RegExp(`^${goldBeforeBuild - 230}$`) }).waitFor();
  await page.keyboard.press('KeyX');
  await inspector.getByRole('button', { name: /確認拆解/ }).waitFor();
  await page.keyboard.press('KeyX');
  await inspector.waitFor({ state: 'hidden' });
  await bank.filter({ hasText: new RegExp(`^${goldBeforeBuild - 69}$`) }).waitFor();

  console.log('5. Building a Guard Post and calling the next wave...');
  await page.keyboard.press('Digit4');
  await page.mouse.click(clickX, clickY);
  await bank.filter({ hasText: new RegExp(`^${goldBeforeBuild - 189}$`) }).waitFor();
  await page.keyboard.press('KeyP');
  await page.keyboard.press('Space');
  await page.getByText('守城中', { exact: true }).waitFor();
  await page.waitForFunction(() => window.__audioCallCount > 0);

  // In manual mode, combat sound should have been triggered
  const manualAudioCount = await page.evaluate(() => window.__audioCallCount);
  console.log(`Manual mode audio calls: ${manualAudioCount}`);

  // Test mobile viewport responsive layout
  console.log('6. Testing mobile viewport 390x844...');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  assert.ok(await canvas.isVisible(), 'Canvas must remain visible on mobile viewport');
  await page.getByRole('link', { name: /烽火戰役/ }).click({ trial: true });
  const cards = page.locator('.maze-card');
  assert.equal(await cards.count(), 4);
  for (const card of await cards.all()) {
    const bounds = await card.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 390 && bounds.y + bounds.height <= 844);
  }

  // Restore 1280x800 desktop viewport
  console.log('7. Restoring 1280x800 desktop viewport for diorama capture...');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(800);

  // Capture screenshot to os.tmpdir() or explicit path from env var
  const screenshotPath =
    process.env.PLAYWRIGHT_SCREENSHOT_PATH ||
    path.resolve(os.tmpdir(), 'cinder-keep-playwright.png');
  await page.screenshot({ path: screenshotPath });
  console.log(`Saved screenshot to ${screenshotPath}`);

  assert.equal(
    pageErrors.length,
    0,
    `Encountered page errors during manual play: ${pageErrors.join(', ')}`,
  );
  assert.equal(
    consoleErrors.length,
    0,
    `Encountered console errors during manual play: ${consoleErrors.join(', ')}`,
  );

  console.log('All Playwright tests PASSED flawlessly!');
} finally {
  if (browser) await browser.close();
  await server.close();
}
