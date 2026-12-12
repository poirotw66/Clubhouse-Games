#!/usr/bin/env node
/**
 * End-to-end Playwright verification for Games/Cinder-Keep across desktop (1280x800)
 * and mobile touch (390x844). Verifies lobby navigation, default Ashen Pass biome,
 * AI defense, manual tower build + handback to AI, 5-biome switcher, guide/lore modal,
 * hub return link non-overlap + navigation back to #flagship-showcase, and captures screenshots
 * into os.tmpdir().
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForServer(baseUrl) {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${baseUrl}/Games/Cinder-Keep/`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for server at ${baseUrl}`);
}

function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

async function waitGameReady(page) {
  await page.waitForFunction(
    () => !document.getElementById('load') && Boolean(window.__cw && window.__cw.G && window.__cw.G.B),
    undefined, { timeout: 30_000 },
  );
  await page.waitForTimeout(350);
}

async function collectHudGeometry(page) {
  return page.evaluate(() => {
    const dpr = window.__cw.R.dpr || 1;
    const toCss = (rect) =>
      rect
        ? {
            left: rect.x / dpr,
            top: rect.y / dpr,
            right: (rect.x + rect.w) / dpr,
            bottom: (rect.y + rect.h) / dpr,
            width: rect.w / dpr,
            height: rect.h / dpr,
          }
        : null;
    const backEl = document.getElementById('hub-back');
    const backBox = backEl ? backEl.getBoundingClientRect() : null;
    const ctrlEl = document.getElementById('ck-controls');
    const ctrlBox = ctrlEl ? ctrlEl.getBoundingClientRect() : null;
    return {
      back: backBox
        ? {
            left: backBox.left,
            top: backBox.top,
            right: backBox.right,
            bottom: backBox.bottom,
            width: backBox.width,
            height: backBox.height,
          }
        : null,
      controls: ctrlBox
        ? {
            left: ctrlBox.left,
            top: ctrlBox.top,
            right: ctrlBox.right,
            bottom: ctrlBox.bottom,
            width: ctrlBox.width,
            height: ctrlBox.height,
          }
        : null,
      stats: toCss(window.__cw.UI.statsRect),
      cmd: toCss(window.__cw.UI.cmdRect),
      wave: toCss(window.__cw.UI.waveRect),
    };
  });
}

async function findEmptyPadCssCoords(page) {
  return page.evaluate(() => {
    const { G, UI, R } = window.__cw;
    const dpr = R.dpr || 1;
    for (const pad of G.B.pads) {
      if (pad.tower) continue;
      const p = UI.proj(pad.x, pad.y, pad.z);
      const x = p.x / dpr;
      const y = p.y / dpr;
      if (x > 80 && x < window.innerWidth - 80 && y > 130 && y < window.innerHeight - 150) {
        return { x, y };
      }
    }
    return null;
  });
}

function attachErrorCollector(page, origin) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.url().startsWith(origin) && res.status() >= 400) {
      errors.push(`HTTP ${res.status()} ${res.url()}`);
    }
  });
  return errors;
}

async function runDesktopCheck(browser, baseUrl, outPath) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = attachErrorCollector(page, baseUrl);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
    route.fulfill({ body: '', contentType: 'text/css' }),
  );

  // 1. Navigate from main lobby to Games/Cinder-Keep/
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
  const tilePlay = page.locator('[data-flagship="Cinder-Keep"] .flagship-play');
  await tilePlay.scrollIntoViewIfNeeded();
  await tilePlay.click();
  await page.waitForURL(/\/Games\/Cinder-Keep\/$/);
  await waitGameReady(page);

  // 2. Verify default opening biome is ashen (灰燼山口)
  const initialBiome = await page.evaluate(() => ({
    key: window.__cw.G.B.bio.key,
    name: window.__cw.G.B.bio.name,
    label: document.getElementById('ck-biome-label')?.textContent?.trim(),
  }));
  assert.equal(initialBiome.key, 'ashen', 'Default biome key must be ashen');
  assert.equal(initialBiome.name, '灰燼山口', 'Default biome name must be 灰燼山口');
  assert.equal(initialBiome.label, '灰燼山口', 'Biome switcher button must display 灰燼山口');

  // 3. Verify AI builds & defends automatically
  await page.evaluate(() => {
    for (let i = 0; i < 60; i++) window.__cw.tick(1 / 30, i === 59);
  });
  const aiBuilt = await page.evaluate(() => window.__cw.G.towers.length);
  assert.ok(aiBuilt >= 1, `Expected AI to build at least 1 tower, got ${aiBuilt}`);

  // 4. Verify #hub-back visibility, size, and zero overlap with top-left resource plate
  const geom = await collectHudGeometry(page);
  assert.ok(geom.back && geom.back.height >= 44, '#hub-back must have >= 44px height');
  assert.ok(geom.stats, 'Top-left resource plate statsRect must exist');
  assert.equal(
    rectsOverlap(geom.back, geom.stats),
    false,
    `#hub-back (${JSON.stringify(geom.back)}) must not overlap resource plate (${JSON.stringify(geom.stats)})`,
  );
  if (geom.cmd) {
    assert.equal(rectsOverlap(geom.back, geom.cmd), false, '#hub-back must not overlap cmdRect');
    assert.equal(rectsOverlap(geom.stats, geom.cmd), false, 'statsRect must not overlap cmdRect');
  }

  // 5. Player clicks an empty pad and builds a tower
  const padPos = await findEmptyPadCssCoords(page);
  assert.ok(padPos, 'Should find a clickable empty pad on desktop');
  const towersBefore = await page.evaluate(() => {
    window.__cw.G.gold = Math.max(window.__cw.G.gold, 250);
    return window.__cw.G.towers.length;
  });
  await page.mouse.click(padPos.x, padPos.y);
  await page.waitForTimeout(120);
  const menuOpened = await page.evaluate(() => Boolean(window.__cw.UI.menu && window.__cw.UI.manual));
  assert.equal(menuOpened, true, 'Clicking an empty pad should open build menu and switch to manual');
  await page.keyboard.press('1');
  await page.waitForTimeout(150);
  const towersAfter = await page.evaluate(() => window.__cw.G.towers.length);
  assert.equal(towersAfter, towersBefore + 1, 'Pressing 1 on build menu should build an Archer tower');

  // 6. Hand control back to AI via top-right commander plate
  const cmdCenter = await page.evaluate(() => {
    const r = window.__cw.UI.cmdRect;
    const dpr = window.__cw.R.dpr || 1;
    return { x: (r.x + r.w / 2) / dpr, y: (r.y + r.h / 2) / dpr };
  });
  await page.mouse.click(cmdCenter.x, cmdCenter.y);
  await page.waitForTimeout(100);
  const manualAfterHandback = await page.evaluate(() => window.__cw.UI.manual);
  assert.equal(manualAfterHandback, false, 'Clicking commander plate should hand control back to AI');

  // 7. Switch biome via 5-biome switcher to frost (霜降河谷)
  await page.locator('#ck-biome-btn').click();
  await page.locator('#ck-biome-menu [data-biome="frost"]').click();
  await page.waitForTimeout(200);
  const switched = await page.evaluate(() => ({
    key: window.__cw.G.B.bio.key,
    name: window.__cw.G.B.bio.name,
    label: document.getElementById('ck-biome-label')?.textContent?.trim(),
  }));
  assert.equal(switched.key, 'frost', 'Biome switcher should switch to frost');
  assert.equal(switched.name, '霜降河谷');
  assert.equal(switched.label, '霜降河谷');

  // 8. Open and close guide/lore modal (via button and Esc)
  await page.locator('#ck-guide-btn').click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible' });
  const modalText = await dialog.textContent();
  assert.ok(modalText.includes('燼火要塞'), 'Guide modal should include 燼火要塞');
  assert.ok(modalText.includes('灰燼山口') && modalText.includes('埋骨之王'), 'Guide modal should list biomes and bosses');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });

  // 9. Capture active desktop battle screenshot (#seed=4&ff=25) on a clean boot
  await page.goto('about:blank');
  await page.goto(`${baseUrl}/Games/Cinder-Keep/#seed=4&ff=25`, { waitUntil: 'domcontentloaded' });
  await waitGameReady(page);
  await page.waitForTimeout(600);
  const battleState = await page.evaluate(() => ({
    biome: window.__cw.G.B.bio.key,
    towers: window.__cw.G.towers.length,
    mons: window.__cw.G.mons.length,
  }));
  assert.equal(battleState.biome, 'ashen', 'Active battle screenshot should be in ashen biome');
  assert.ok(battleState.towers >= 2, 'Active battle screenshot should show built towers');
  await page.screenshot({ path: outPath });

  // 10. Click native hub return link and verify return to #flagship-showcase
  const backLink = page.getByRole('link', { name: '返回總覽' });
  await backLink.click();
  await page.locator('#flagship-showcase').waitFor({ state: 'visible', timeout: 15_000 });

  assert.deepEqual(errors, [], `Desktop browser errors: ${errors.join('; ')}`);
  await context.close();
}

async function checkExpedition(page) {
  const button = id => page.locator('#ck-' + id);
  await button('journey').tap();
  await button('map').waitFor();
  const pins = page.locator('#ck-regions button');
  assert.equal(await pins.count(), 5);
  assert.equal(await button('map').evaluate(d => d.scrollWidth <= d.clientWidth + 1), true);
  await pins.last().tap();
  assert.equal(await button('region').textContent(), '暮色台地');
  await button('reserve').check();
  const best = await page.evaluate(() => window.__cw.G.best);
  await button('deploy').tap();
  await page.waitForFunction(() => window.__cw.G.B.bio.key === 'dunes' && window.__cw.UI.manual);
  const start = await page.evaluate(() => {
    const { G, step } = window.__cw;
    for (let i = 0; i < 90; i++) step(1 / 30);
    // Project the new board after advancing the camera, not through the previous frame.
    window.__cw.tick(1 / 30, true);
    return [G.gold, G.towers.length, G.mons.length, G.k, G.B.seed];
  });
  assert.deepEqual(start.slice(0, 4), [340, 0, 0, 0]);
  assert.ok(await button('launch').isDisabled());
  const site = await findEmptyPadCssCoords(page);
  assert.ok(site);
  await page.touchscreen.tap(site.x, site.y);
  await page.waitForFunction(() => window.__cw.UI.btns.length >= 4);
  const target = await page.evaluate(() => {
    const { UI, R } = window.__cw;
    const b = UI.btns[0];
    return [(b.x + b.w / 2) / R.dpr, (b.y + b.h / 2) / R.dpr];
  });
  await page.touchscreen.tap(...target);
  await page.touchscreen.tap(...target);
  await page.waitForFunction(() => window.__cw.G.towers.length === 1);
  await button('launch').tap();
  await page.waitForFunction(() => window.__cw.G.spawning);
  await button('journey').tap();
  const now = await page.evaluate(() => window.__cw.G.t);
  await page.waitForTimeout(160);
  assert.equal(await page.evaluate(() => window.__cw.G.t), now);
  await button('map-close').tap();
  // Isolate the result boundary; wave scheduling and star criteria have separate tests.
  await page.evaluate(() => {
    const { G, step } = window.__cw;
    G.lives = 0;
    for (let i = 0; i < 60; i++) step(1 / 30);
  });
  await button('report').waitFor();
  assert.equal(await button('stars').textContent(), '☆☆☆');
  await button('again').tap();
  assert.deepEqual(await page.evaluate(() => {
    const { G } = window.__cw;
    return [G.gold, G.k, G.B.seed, G.best, G.expedition.peak, G.expedition.sold];
  }), [340, 0, start[4], best, 0, false]);
  await button('journey').tap();
  await button('leave').tap();
  await page.waitForFunction(() => !window.__cw.G.expedition && !window.__cw.UI.manual);
  await button('biome-btn').waitFor();
}

async function runMobileCheck(browser, baseUrl, outPath) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const errors = attachErrorCollector(page, baseUrl);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
    route.fulfill({ body: '', contentType: 'text/css' }),
  );

  await page.goto(`${baseUrl}/Games/Cinder-Keep/#seed=4&ff=25`, { waitUntil: 'domcontentloaded' });
  await waitGameReady(page);
  await page.waitForTimeout(500);

  // Verify HUD non-overlap on 390x844 portrait
  const geom = await collectHudGeometry(page);
  assert.ok(geom.back && geom.back.height >= 44, 'Mobile #hub-back must have >= 44px height');
  assert.ok(geom.stats, 'Mobile statsRect must exist');
  assert.equal(
    rectsOverlap(geom.back, geom.stats),
    false,
    `Mobile #hub-back (${JSON.stringify(geom.back)}) must not overlap resource plate (${JSON.stringify(geom.stats)})`,
  );
  assert.ok(
    geom.stats.right <= 390,
    `Mobile resource plate must fit within 390px viewport (right=${geom.stats.right})`,
  );
  if (geom.cmd) {
    assert.equal(rectsOverlap(geom.back, geom.cmd), false, 'Mobile #hub-back must not overlap cmdRect');
    assert.equal(rectsOverlap(geom.stats, geom.cmd), false, 'Mobile statsRect must not overlap cmdRect');
  }

  // Capture mobile screenshot in active battle
  await page.screenshot({ path: outPath });

  // Tap an empty pad on touch & verify menu opens cleanly
  const padPos = await findEmptyPadCssCoords(page);
  assert.ok(padPos, 'Should find a tappable empty pad on mobile');
  await page.evaluate(() => {
    window.__cw.G.gold = Math.max(window.__cw.G.gold, 250);
  });
  await page.touchscreen.tap(padPos.x, padPos.y);
  await page.waitForTimeout(160);
  const mobileMenuOpen = await page.evaluate(() => Boolean(window.__cw.UI.menu && window.__cw.UI.manual));
  assert.equal(mobileMenuOpen, true, 'Tapping an empty pad on mobile should open build menu');

  // Tap biome switcher and switch to dunes (暮色台地)
  await page.locator('#ck-biome-btn').tap();
  await page.locator('#ck-biome-menu [data-biome="dunes"]').tap();
  await page.waitForTimeout(200);
  const mobileBiome = await page.evaluate(() => window.__cw.G.B.bio.key);
  assert.equal(mobileBiome, 'dunes', 'Mobile biome switcher should switch to dunes');

  // Tap guide button, verify modal, close via close button
  await page.locator('#ck-guide-btn').tap();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible' });
  await page.locator('#ck-modal-close').tap();
  await dialog.waitFor({ state: 'hidden' });

  // Tap hub return link on touch mobile and verify navigation to #flagship-showcase
  await checkExpedition(page);
  await page.getByRole('link', { name: '返回總覽' }).tap();
  await page.locator('#flagship-showcase').waitFor({ state: 'visible', timeout: 15_000 });

  assert.deepEqual(errors, [], `Mobile browser errors: ${errors.join('; ')}`);
  await context.close();
}

const port = await findFreePort();
const baseUrl = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: REPO_ROOT,
  env: { ...process.env, PORT: String(port) },
  stdio: 'ignore',
});

const desktopShot = path.join(os.tmpdir(), 'cinder-keep-desktop.png');
const mobileShot = path.join(os.tmpdir(), 'cinder-keep-mobile.png');

let browser;
try {
  await waitForServer(baseUrl);
  browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  await runDesktopCheck(browser, baseUrl, desktopShot);
  await runMobileCheck(browser, baseUrl, mobileShot);
  console.log('check-browser: ok');
  console.log('DESKTOP_SCREENSHOT:', desktopShot);
  console.log('MOBILE_SCREENSHOT:', mobileShot);
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
