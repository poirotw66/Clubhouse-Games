// PREVIEW_BASE=http://127.0.0.1:3000/Clubhouse-Games/ node scripts/previews/wave3-sports.mjs [gameFolder]
import { recordSports } from './wave2-racing.mjs';

async function chase(page) {
  await page.getByRole('button',{name:/天際追逐/}).click();
  await page.getByRole('button',{name:'突圍出發'}).waitFor();
  await page.clock.pauseAt(new Date(Date.now()+10000));
  await page.getByRole('button',{name:'突圍出發'}).click();
  const cue = page.locator('.chase-hud strong');
  let last = '';
  async function step() {
    await page.clock.fastForward(50);
    const action = await cue.innerText();
    if (action === last || !action.includes('現在')) return;
    const key = action.includes('跳躍') ? 'ArrowUp' : action.includes('衝刺') ? 'ArrowDown'
      : action.includes('左車道') ? 'ArrowLeft' : 'ArrowRight';
    await page.keyboard.press(key);
    last = action;
  }
  for (let i=0; i<35; i++) await step();
  return {step, cover:16};
}

async function bat(page) {
  await page.getByRole('button',{name:/季後賽/}).click();
  await page.getByRole('button',{name:'挑戰首戰'}).click();
  await page.waitForTimeout(500);
  const box = await page.locator('.cup-score').boundingBox();
  const clip = {x:0,y:Math.round(box.y)-8,width:1440,height:810};
  await page.clock.pauseAt(new Date(Date.now()+10000));
  const speed = {'速球':520, '伸卡球':460, '滑球':420, '曲球':310, '變速球':280, '叉球':340};
  const text = page.locator('.cup-duel p');
  const calls = page.locator('.cup-duel button:enabled');
  let countdown = -1;
  let released = false;
  async function step() {
    if (await calls.count()) {
      await page.keyboard.press('1');
      released = false;
    }
    await page.clock.fastForward(50);
    if (!released) {
      const [pitch] = (await text.innerText()).split(' · ');
      if (speed[pitch]) {
        countdown = Math.round(300 / speed[pitch] * 20) - 1;
        released = true;
      }
    }
    if (--countdown === 0) await page.keyboard.press('Space');
  }
  for (let i=0; i<13; i++) await step();
  return {step, clip, cover:21};
}

await recordSports(new Map([
  ['Toy-Baseball', {setup:bat, viewport:{width:1440,height:1020}}],
  ['Cyber-Neon-Rush', {setup:chase}],
]));
