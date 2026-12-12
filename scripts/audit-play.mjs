// Touch actual controls after leaving the menus. Measure the playing frame (including inside the drill iframe).
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = new URL('Games/', process.env.PREVIEW_BASE || 'http://127.0.0.1:3000/Clubhouse-Games/');
const output = process.env.AUDIT_OUTPUT;
const width = Number(process.env.AUDIT_WIDTH || 375);
const games = [
  ['Clip-Clop', '#cupStart', '#controlDock button, #controlDock .key', '#key-KeyQ'],
  ['Sailing', '#btn-start', '.touch-pad button', '[data-hold="rudderRight"]'],
  ['Block-the-smash', '.smash-lesson', '#mobile-touch-bar button', '#touch-angle-up'],
];
const results = [];
if (output) await mkdir(output, {recursive:true});
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});
try {
  for (const [id, start, controls, action] of games) {
    const page = await browser.newPage({isMobile:true, hasTouch:true, deviceScaleFactor:2, locale:'zh-TW',
      viewport:{width,height:812}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', request => {
      if (!['font', 'stylesheet'].includes(request.resourceType())) return;
      const url = new URL(request.url());
      if (url.protocol.startsWith('http') && url.origin !== base.origin) {
        errors.push('External styling request: ' + url.origin);
      }
    });
    try {
      await page.goto(new URL(id+'/',base).href);
      await page.locator(start).tap({timeout:35000});
      if (id === 'Sailing') {
        await page.locator('#btn-tutorial-ok').tap();
        await page.locator('#countdown').waitFor({state:'hidden'});
      }
      let frame = page;
      if (id === 'Block-the-smash') {
        const iframe = await page.waitForSelector('iframe[src*="game.html"]');
        frame = await iframe.contentFrame();
        await frame.locator('#tell-banner').waitFor();
      }
      if (id === 'Clip-Clop') await page.waitForFunction(() => window.__game.state === 'run');
      const hit = frame.locator(action);
      await hit.waitFor({timeout:8000});
      const rect = await hit.boundingBox();
      const touch = await page.context().newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', {type:'touchStart',
        touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1}]});
      const sample = await frame.evaluate(async selector => {
        const gaps = [];
        const t0 = performance.now();
        let prev = t0;
        await new Promise(done => {
          function step(now) {
            if (now > prev) gaps.push(now-prev);
            prev = now;
            if (now-t0 >= 1800) done();
            else requestAnimationFrame(step);
          }
          requestAnimationFrame(step);
        });
        gaps.sort((a,b) => a-b);
        const buttons = [...new Set(document.querySelectorAll(selector))].map(button => {
          const {x,y,width,height} = button.getBoundingClientRect();
          if (!width || !height) return null;
          const center = document.elementFromPoint(x+width/2,y+height/2);
          return {id:button.id || button.dataset.hold, width:Math.round(width), height:Math.round(height),
            visible:x >= -1 && y >= -1 && x+width <= innerWidth+1 && y+height <= innerHeight+1 && button.contains(center)};
        }).filter(Boolean);
        return { p95Ms:Math.round(gaps[Math.floor(.95*gaps.length)]), samples:gaps.length, buttons };
      }, controls);
      await touch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
      if (id === 'Sailing') {
        const coach = await page.locator('#coach').boundingBox();
        const pad = await page.locator('.touch-pad').boundingBox();
        if (coach) assert.ok(coach.y + coach.height <= pad.y, 'Coach obscures sailing controls');
      }
      if (output) await page.screenshot({path:join(output,id+'.png')});
      results.push({id,width,...sample});
      console.log(JSON.stringify(results.at(-1)));
      assert.deepEqual(errors, []);
      assert.ok(sample.buttons.length > 0 && sample.buttons.every(b => b.visible && b.width>=44 && b.height>=44));
    } catch (error) {
      console.error(id, error.message, errors);
      process.exitCode = 1;
    } finally { await page.close(); }
  }
} finally {
  if (output) await writeFile(join(output,'play.json'), JSON.stringify(results,null,2)+'\n');
  await browser.close();
}
