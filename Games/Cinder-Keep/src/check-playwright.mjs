import assert from 'node:assert/strict';
import os from 'node:os';
import { createServer } from 'vite';
import { chromium } from 'playwright';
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
const baseUrl = `http://127.0.0.1:${port}/`;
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

  // Wait 3.5 seconds to let AI autonomous commander cruise & maze
  console.log('3. Waiting for AI Auto-Commander cruise ticks...');
  await page.waitForTimeout(3500);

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

  // ── (2) Seamless Player Takeover & Tower Placement ──────────────────────
  console.log('4. Testing manual player takeover via keyboard [C] & [1]...');
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(200);

  // HUD should now say "玩家指揮中"
  await page.waitForSelector('text=玩家指揮中', { timeout: 5000 });
  console.log('Successfully switched to player manual control!');

  // Select Crossbow (key '1')
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(200);

  // Click on keep grid to place tower
  const box = await canvas.boundingBox();
  assert.ok(box, 'Canvas bounding box must be available');
  const clickX = box.x + box.width * 0.45;
  const clickY = box.y + box.height * 0.45;

  await page.mouse.click(clickX, clickY);
  await page.waitForTimeout(500);

  // Select Guard Post (key '4') and place
  console.log('5. Testing Guard Post build via key [4]...');
  await page.keyboard.press('Digit4');
  await page.waitForTimeout(200);
  await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.55);
  await page.waitForTimeout(500);

  // Call wave with Space key
  console.log('6. Calling wave via Space key...');
  await page.keyboard.press('Space');
  await page.waitForTimeout(2500);

  // In manual mode, combat sound should have been triggered
  const manualAudioCount = await page.evaluate(() => window.__audioCallCount);
  console.log(`Manual mode audio calls: ${manualAudioCount}`);

  // Test mobile viewport responsive layout
  console.log('7. Testing mobile viewport 390x844...');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  assert.ok(await canvas.isVisible(), 'Canvas must remain visible on mobile viewport');

  // Restore 1280x800 desktop viewport
  console.log('8. Restoring 1280x800 desktop viewport for diorama capture...');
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
