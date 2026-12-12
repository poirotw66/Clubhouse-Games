// Run against a local build. Frame intervals measure main-thread scheduling, not GPU throughput.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = new URL('Games/', process.env.PREVIEW_BASE || 'http://127.0.0.1:3000/Clubhouse-Games/');
const output = process.env.AUDIT_OUTPUT;
const cases = [
  ['Cinder-Keep', '#ck-journey', '#ck-map[open]'],
  ['Clip-Clop', '#cupStart', '.prog-hurdle'],
  ['Wall-Flip', '#launchStart', 'body[data-screen="play"]'],
  ['Blackjack-main', '.bj-table-mark button', 'dialog.bj-practice'],
  ['Reversi', 'button:has-text("殘局謎題")', 'button:has-text("角地到手")'],
  ['Tetris', '.orbit-start:visible', '.orbit-dialog[open]'],
  ['Brick-Kart-Racing', '.storm-feature > button', 'button:has-text("挑戰風暴")'],
  ['Roguelike-Snake', '.lunar-gate', '.lunar-path'],
  ['Big-Two', '#bt-goldfinch', '.finch-hand'],
  ['Sailing', '[data-play-mode="voyage"]', '.journey-option'],
  ['Block-the-smash', '.smash-lesson', 'iframe[src*="game.html"]'],
  ['Clockwork-Keep', '.midnight-entry', '.midnight-chart'],
  ['Cyber-Neon-Rush', '.pursuit-entry', '.chase-brief'],
  ['Toy-Baseball', '.cup-entry', '.cup-board'],
  ['Koi-Koi', '.kk-travel-ticket', '.kk-atlas'],
  ['Coin-Cascade', '.festival-gate', '.reef-table canvas'],
  ['Connect-Four', '.aurora-link', '.au-board'],
  ['Every-Corner', '.orbit-gate', '.orbit-relay'],
  ['Toy-Boxing', '.belt-gate', 'dialog.belt-ring[open]'],
  ['Baseball-Life', '.ninth-ticket', '.ninth-stage'],
  ['Dynasty', '.winter-ticket', '.winter-desk'],
  ['Danmaku-Abyss', '.eclipse-entry', '.eclipse-dock'],
  ['Switchpoint-Run', '.rift-entry', '.rift-dock'],
  ['Puyo-Puyo', '#spirit-gate', '#spirit-court[open]'],
];

const requested = process.argv.slice(2);
const selected = cases.filter(([id]) => !requested.length || requested.includes(id));
assert.equal(selected.length, requested.length || cases.length, 'Expected unique, exact game folders');
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const rows = [];
try {
  for (const [id, selector, outcome] of selected) {
    const page = await browser.newPage({ locale: 'zh-TW', viewport: { width: 375, height: 812 },
      deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(20000);
    try {
      await page.addInitScript(() => {
        for (const key of ['clubhouse-koi-koi-howto-seen', 'clubhouse-toy-baseball-howto-seen',
          'brick-kart-racing:howto-seen', 'clockwork-keep:howto-seen', 'clubhouse-big-two-howto-seen',
          'clubhouse-toy-boxing-howto-seen', 'clubhouse:baseball-life:howto-seen', 'clubhouse:dynasty:howto-seen',
          'danmaku-abyss:howto-seen', 'clubhouse:switchpoint-run:first-run-guide']) {
          localStorage.setItem(key, '1');
        }
        localStorage.setItem('wallflip.viewMode', '2d');
      });
      await page.goto(new URL(id + '/', base).href, { timeout: 60000 });
      const entry = page.locator(selector).first();
      await entry.waitFor({ timeout: 45000 });
      if (id === 'Clip-Clop') await page.waitForFunction(() => window.__ready, null, { timeout: 45000 });
      await entry.scrollIntoViewIfNeeded();
      const box = await entry.boundingBox();
      const height = Math.round(box.height);
      const width = Math.round(box.width);
      const before = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const start = Date.now();
      await entry.tap();
      await page.locator(outcome).first().waitFor();
      if (id === 'Block-the-smash') await page.frameLocator('iframe').locator('#tell-banner').waitFor();
      const tapMs = Date.now() - start;
      const measures = await page.evaluate(async () => {
        const times = [];
        let last = performance.now();
        const begin = last;
        await new Promise(done => {
          const sample = () => {
            const now = performance.now();
            times.push(now - last);
            last = now;
            if (now - begin >= 1400) done();
            else requestAnimationFrame(sample);
          };
          requestAnimationFrame(sample);
        });
        times.sort((a,b) => a - b);
        const [navigation] = performance.getEntriesByType('navigation');
        const entries = [navigation, ...performance.getEntriesByType('resource')];
        return { edition: document.documentElement.dataset.collection,
          loadMs: Math.round(navigation.loadEventEnd),
          bodyKiB: Math.round(entries.reduce((n,e) => n + e.encodedBodySize, 0) / 1024),
          overflow: document.documentElement.scrollWidth - innerWidth,
          samples: times.length, p95Ms: Math.round(times[Math.floor(times.length * .95)]) };
      });
      if (output) await page.screenshot({ path: join(output, id + '.png') });
      const row = { id, width, height, tapMs, before, ...measures };
      console.log(JSON.stringify(row));
      assert.ok(measures.edition, 'Collection marker missing');
      assert.ok(width >= 44 && height >= 44, 'Entry smaller than 44 px');
      assert.ok(before <= 1 && measures.overflow <= 1, 'Horizontal overflow');
      assert.deepEqual(errors, []);
      rows.push(row);
    } catch (error) {
      console.error(id, error.message, errors);
      if (output) await page.screenshot({ path: join(output, id + '-failure.png') }).catch(() => {});
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  if (output) await writeFile(join(output, 'metrics.json'), JSON.stringify(rows, null, 2) + '\n');
}
