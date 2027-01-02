// Record lab gameplay from locally built games. Requires Playwright Chromium and ffmpeg with libvpx-vp9.
// npm run dev, then node scripts/previews/lab.mjs [gameFolder ...]
import { record } from './record.mjs';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function play(page, game) {
  const button = (name) => page.getByRole('button', { name, exact: true }).first();
  const click = (name) => button(name).click();
  const center = (target) => target.first().evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const keys = async (sequence, delay = 460) => {
    for (const key of sequence) {
      await page.keyboard.press(key);
      await wait(delay);
    }
  };
  // Let each game render fully before starting the excerpt.
  let start;
  let still;
  const begin = (stillAt) => {
    start = performance.now();
    if (stillAt) still = wait(stillAt).then(() => page.screenshot()).catch(() => null);
  };
  const intro = button('知道了');
  if (await intro.isVisible()) await intro.click();
  switch (game) {
    case 'Vault-Slide':
      await click('第 1 關 黃金金庫');
      begin(1550);
      // Sprint straight into the foam so the clip includes the imprint.
      for (let i = 0; i < 22 && await page.locator('#hud').isVisible(); i++) {
        await page.keyboard.press('Space');
        await wait(140);
      }
      break;
    case 'Checkers':
      await click(/對戰・/);
      await click('雙人');
      await center(page.locator('.ck-board-stage'));
      begin();
      for (const name of ['black man at C3', 'Empty D4', 'white man at B6', 'Empty C5', 'black man at D4', 'Empty B6']) {
        await click(name);
        await wait(530);
      }
      break;
    case 'Dialed-Color':
      await click('1 秒');
      await click('單色挑戰');
      await button('提交').waitFor({ timeout: 10000 });
      begin();
      for (const slider of await page.getByRole('slider').all()) {
        await slider.press('PageUp');
        await wait(620);
      }
      await click('提交');
      break;
    case 'Dominoes':
      await button('提示').waitFor();
      await wait(1300);
      begin();
      for (let i = 0; i < 2; i++) {
        await click('提示');
        await wait(450);
        await page.getByRole('group', { name: '選擇出牌端點' }).locator('button:enabled').first().click();
        await wait(1160);
      }
      break;
    case 'Fifteen-Puzzle': {
      await click('經典模式');
      await center(page.getByRole('grid'));
      const tiles = page.getByRole('gridcell', { name: /第 \d+ 格/ }).and(page.locator(':enabled'));
      begin();
      let previous = '';
      for (let i = 0; i < 8; i++) {
        const labels = await tiles.evaluateAll((items) => items.map((el) => el.ariaLabel));
        const move = labels.find((label) => label !== previous);
        await page.getByRole('gridcell', { name: move, exact: true }).click();
        previous = move;
        await wait(425);
      }
      break;
    }
    case 'FreeCell':
    case 'Klondike':
      await click(game === 'FreeCell' ? '自動解答' : '自動玩');
      await center(page.locator('[data-tableau-col]'));
      await wait(850);
      begin();
      break;
    case 'Instant-Flash':
      await click('練習設定');
      await click(/飛刀特訓/);
      await click('開始練習');
      await wait(1550);
      begin(530);
      await keys(['ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight'], 1070);
      break;
    case 'Memory-Match': {
      const cards = page.locator('[data-mm-grid] .mm-card');
      await center(page.locator('[data-mm-grid]'));
      begin(850);
      for (const index of [2, 9, 8, 15, 16, 10]) {
        await cards.nth(index).click();
        await wait(index % 2 === 0 && index !== 10 ? 320 : 955);
      }
      break;
    }
    case 'Mystery-Liquid-Sort':
      await click('機制挑戰');
      await click('封鎖初見');
      await click('揭開');
      begin(880);
      for (const n of [1, 4, 2, 1, 2, 4, 1, 2]) {
        await click('試管 ' + n);
        await wait(442);
      }
      break;
    case 'Pick-Red':
      await click(/困難/);
      await page.getByText('更多賽制', { exact: true }).click();
      await click(/打四圈/);
      await page.getByPlaceholder(/例如/).fill('pw1');
      await click('開始系列賽');
      await button('紅♦Q，10 分').waitFor();
      begin();
      await click('紅♦Q，10 分');
      await wait(580);
      await click('紅♦Q，10 分');
      break;
    default:
      throw new Error('Unknown title: ' + game);
  }
  if (!start) throw new Error('Missing capture start: ' + game);
  await wait(Math.max(100, start + 4950 - performance.now()));
  return (await still) || page.screenshot();
}

const games = [
  'Checkers', 'Dialed-Color', 'Dominoes',
  'Fifteen-Puzzle', 'FreeCell', 'Instant-Flash', 'Klondike', 'Memory-Match',
  'Mystery-Liquid-Sort', 'Pick-Red', 'Vault-Slide',
];
await record(games, play, (game) => 'Games/' + game + '/');
