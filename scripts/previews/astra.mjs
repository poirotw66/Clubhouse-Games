// Record the local Astra demos through their public controls.
import { readFile } from 'node:fs/promises';
import { record } from './record.mjs';

async function play(page, game) {
  const wait = (ms) => page.waitForTimeout(ms);
  const click = async (selector, pause = 700) => {
    await page.locator(selector).first().click();
    await wait(pause);
  };
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await wait(ms);
    await page.keyboard.up(key);
  };
  const start = performance.now();
  switch (game) {
    case 'Astra-webmcp-ai-smart-home':
      for (const scene of ['Movie', 'Sleep', 'Focus', 'Home']) await click('.scene-button:has-text("' + scene + '")', 1000);
      break;
    case 'Astra-webmcp-mini-amazon':
      await click('button:text("Add to cart")');
      await click('button:text("Details")', 1300);
      await page.keyboard.press('Escape');
      await click('button:has-text("Cart ")');
      break;
    case 'Astra-webmcp-mini-tactical-dungeon':
      await click('[data-ability="dash"]');
      await click('.quick-actions [data-mode="move"]');
      for (const [x, y] of [[3,2], [3,4], [5,5], [6,6]]) await click(`#board [data-x="${x}"][data-y="${y}"]`);
      break;
    case 'Astra-webmcp-mini-factory':
      await click('.speed:text("4")');
      await click('.cell.node', 1800);
      await click('.speed:text("2")');
      break;
    case 'Astra-webmcp-escape-room':
      for (const object of ['clock','painting','bookshelf','plant','safe']) await click('#obj-' + object, 830);
      break;
    case 'Astra-webmcp-agent-trello':
      await click('.card', 1500);
      await page.keyboard.press('Escape');
      await wait(500);
      await click('.card >> nth=2');
      break;
    case 'Astra-webmcp-pizza':
      for (const ingredient of ['pepperoni','mushroom','olive','bell_pepper','tomato','corn']) await click('#ingredient-' + ingredient, 680);
      break;
    case 'Astra-webmcp-rubiks-cube':
      await click('.lesson-item:has-text("轉面記號")');
      for (let i=0; i<4; i++) await click('button:text("下一步")', 820);
      break;
    case 'Astra-loop-hero':
      if (await page.locator('#howtoClose').isVisible()) await click('#howtoClose', 150);
      await click('#startBtn');
      await click('.speed:text("4")');
      break;
    case 'Astra-archer':
      await click('#start');
      await hold('a', 600);
      await hold('d', 1200);
      break;
    case 'Astra-exhibition-web':
      await page.locator('.motion-tab').first().scrollIntoViewIfNeeded();
      await wait(1200);
      await click('.motion-tab >> nth=1', 1200);
      await click('.motion-tab >> nth=2');
      break;
    case 'Astra-3d-sailing':
      await click('#start');
      await hold('ArrowRight', 1250);
      await hold('ArrowLeft', 950);
      break;
    case 'Astra-train':
      await click('#solo');
      await hold('d', 900);
      await hold('s', 600);
      break;
    case 'Astra-3d-fill-the-void':
      await click('#close-hub');
      await click('#pieces .piece');
      await click('#rotate');
      await page.evaluate(() => window.__fillVoid.placePiece(0, 0));
      await wait(900);
      await click('#pieces .piece >> nth=1');
      break;
    case 'Astra-borderland':
      await click('#start');
      await hold('d', 1300);
      await hold('a', 800);
      break;
    default: throw new Error('Missing actions for ' + game);
  }
  await wait(Math.max(380, start + 5100 - performance.now()));
}

const data = JSON.parse(await readFile(new URL('../../data/games.json', import.meta.url)));
const demos = data.categories.find((item) => item.id === 'astra').games;
await record(demos.map(({ gameFolder }) => gameFolder), play, (game) =>
  demos.find((demo) => demo.gameFolder === game).playPath + (game === 'Astra-3d-fill-the-void' ? '?debug=1' : ''));
