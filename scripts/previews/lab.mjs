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
    case 'Big-Two':
      await page.getByText('更多賽制', { exact: true }).click();
      await click(/打固定局數/);
      await page.getByPlaceholder(/例如/).fill('abc');
      await click('開始系列賽');
      await center(button('♣3'));
      begin();
      await wait(320);
      await click('♣3');
      await wait(620);
      await click('出牌');
      break;
    case 'Block-the-smash': {
      await click(/10 球/);
      const court = page.locator('iframe[src*="game.html"]');
      await court.contentFrame().locator('#tell-banner').filter({ hasText: /.+/ }).waitFor({ state: 'attached', timeout: 15000 });
      const { x, y, width, height } = await court.boundingBox();
      begin();
      for (let i = 0; i < 19; i++) {
        await page.mouse.click(x + width / 2, y + height / 2);
        await wait(205);
      }
      break;
    }
    case 'Brick-Kart-Racing':
      await click('開始比賽');
      await page.locator('.kart-speed strong').waitFor({ timeout: 15000 });
      await page.keyboard.down('ArrowUp');
      await wait(2750);
      begin(1450);
      await wait(760);
      for (let i = 0; i < 10; i++) {
        await hold('ArrowLeft', 89);
        await wait(280);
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
    case 'Clockwork-Keep': {
      await click('窄廊');
      await click('開始遊戲');
      await click(/發條弩台/);
      const canvas = page.locator('canvas').first();
      await center(canvas);
      const box = await canvas.boundingBox();
      for (const [x, y] of [[4, 6], [5, 6], [7, 6], [8, 6], [9, 6]]) {
        await page.mouse.click(box.x + box.width * (x + 0.5) / 12, box.y + box.height * (y + 0.5) / 8);
      }
      await click('開始下一波');
      await center(canvas);
      await wait(2100);
      begin(1870);
      break;
    }
    case 'Coin-Cascade': {
      await click('投幣開始');
      const table = page.locator('canvas[aria-label="幣潮台面"]');
      await center(table);
      const box = await table.boundingBox();
      begin();
      for (const pos of [0.3, 0.4, 0.5, 0.6, 0.7, 0.55, 0.35]) {
        await page.mouse.click(box.x + box.width * pos, box.y + box.height / 2);
        await wait(515);
      }
      break;
    }
    case 'Connect-Four':
      await click('雙人對戰');
      await center(page.locator('[data-c4-board]'));
      for (const col of [3, 5, 5, 4, 3, 4, 2, 6, 4, 6, 3]) {
        if (col === 4 && !start) begin();
        await click('投入第 ' + col + ' 欄');
        await wait(360);
      }
      break;
    case 'Cyber-Neon-Rush':
      await click('悠閒');
      await click('開始疾馳');
      await click('知道了');
      begin(2850);
      await wait(1350);
      await keys(['ArrowUp', 'ArrowDown', 'ArrowUp'], 1170);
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
    case 'Every-Corner':
      await click(/輕鬆/);
      await page.locator('#seed-input').fill('pw1');
      await click('用這組種子碼開始');
      await center(page.getByRole('img', { name: /的盤面/ }));
      begin();
      await keys([
        'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowUp', 'ArrowLeft',
        'ArrowUp', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowRight',
      ], 306);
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
    case 'Koi-Koi':
      await page.getByRole('dialog').getByRole('button', { name: '開始對局' }).click();
      await click('開始對局');
      await page.locator('.kk-hand-cards button').first().waitFor();
      begin();
      await page.locator('.kk-hand-cards button').first().click();
      await wait(350);
      const target = page.locator('.kk-field-cards button:enabled').first();
      if (await target.isVisible()) await target.click();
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
    case 'Roguelike-Snake':
      await click('開始探索');
      await center(page.locator('[data-seed]'));
      begin();
      await keys(['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'], 600);
      break;
    case 'Sailing':
      await page.locator('#btn-start').click();
      await page.locator('#btn-tutorial-ok').click();
      await page.locator('#countdown').waitFor({ state: 'hidden', timeout: 15000 });
      await page.keyboard.down('ArrowUp');
      await wait(2000);
      begin();
      await hold('ArrowLeft', 520);
      await wait(1200);
      await hold('ArrowRight', 810);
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
    case 'Toy-Baseball':
      await click('開始比賽');
      await button('揮棒').waitFor();
      begin();
      await wait(2350);
      await click('揮棒');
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
  'Baseball-Life', 'Big-Two', 'Block-the-smash', 'Brick-Kart-Racing', 'Checkers', 'Clockwork-Keep',
  'Coin-Cascade', 'Connect-Four', 'Cyber-Neon-Rush', 'Danmaku-Abyss', 'Dialed-Color', 'Dominoes',
  'Dynasty', 'Every-Corner', 'Fifteen-Puzzle', 'FreeCell', 'Instant-Flash', 'Klondike', 'Koi-Koi',
  'Memory-Match', 'Mystery-Liquid-Sort', 'Pick-Red', 'Puyo-Puyo', 'Roguelike-Snake', 'Sailing',
  'Switchpoint-Run', 'Toy-Baseball', 'Toy-Boxing',
];
await record(games, play, (game) => 'Games/' + game + '/');
