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
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    await wait(ms);
    await page.keyboard.up(key);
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
    case 'Baseball-Life':
      await click('開始新的棒球人生');
      await page.locator('#name-input').fill('阿翔');
      await click('建立球員並開始遊戲');
      await button('放棄目前進度並回到標題').waitFor();
      begin();
      await keys(['1', '2', '1', '1'], 980);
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
    case 'Danmaku-Abyss':
      await click(/開啟模式關卡包/);
      await click('繼續模式關卡包');
      await wait(2400);
      begin();
      await hold('ArrowLeft', 680);
      await hold('ArrowRight', 1190);
      await hold('ArrowLeft', 1130);
      await hold('ArrowRight', 860);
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
    case 'Dynasty':
      await click('接下總管職務並開始遊戲');
      await page.locator('.dy-choice:enabled').first().waitFor();
      begin();
      await keys(['1', '2', '1', '1'], 960);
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
    case 'Puyo-Puyo':
      await center(page.getByRole('img', { name: '1P 場地' }));
      await keys(['x', 'Space', 'ArrowLeft', 'Space', 'ArrowRight', 'Space'], 250);
      begin();
      await keys(['x', 'ArrowRight', 'Space', 'ArrowLeft', 'Space', 'x', 'Space', 'ArrowLeft', 'Space', 'ArrowRight', 'Space'], 335);
      break;
    case 'Switchpoint-Run':
      await page.getByText('進入調度指揮中心').click();
      await page.getByPlaceholder(/自訂種子/).fill('SPEED0');
      await click(/扳道出發/);
      begin();
      await keys(['ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowLeft'], 470);
      await wait(1150);
      await page.keyboard.press('ArrowUp');
      break;
    case 'Toy-Boxing':
      await click('自由對戰');
      await page.locator('.boxing-start').click();
      await page.locator('.boxing-hud').waitFor();
      await wait(3400);
      begin();
      await keys(['j', 'j', 'k', 'j', 'l', 'k', 'j', 'k'], 490);
      break;
    default:
      throw new Error('Unknown title: ' + game);
  }
  if (!start) throw new Error('Missing capture start: ' + game);
  await wait(Math.max(100, start + 4950 - performance.now()));
  return (await still) || page.screenshot();
}

const games = [
  'Baseball-Life', 'Checkers', 'Danmaku-Abyss', 'Dialed-Color', 'Dominoes',
  'Dynasty', 'Fifteen-Puzzle', 'FreeCell', 'Instant-Flash', 'Klondike', 'Memory-Match',
  'Mystery-Liquid-Sort', 'Pick-Red', 'Puyo-Puyo', 'Switchpoint-Run', 'Toy-Boxing',
];
await record(games, play, (game) => 'Games/' + game + '/');
