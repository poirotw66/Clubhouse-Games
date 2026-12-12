import { test, expect } from '@playwright/test';
import { includesAstra } from './astra-filter.mjs';

async function undoScramble(page, notation, isMobile) {
  for (const token of notation.trim().split(/\s+/).reverse()) {
    const move = token.endsWith('2') ? token : token.endsWith("'") ? token[0] : token + "'";
    if (isMobile) {
      await page.getByRole('button', { name: '轉面 ' + move, exact: true }).tap();
    } else {
      const key = 'Key' + move[0];
      await page.keyboard.press(move.endsWith("'") ? 'Shift+' + key : key);
      if (move.endsWith('2')) await page.keyboard.press(key);
    }
  }
}

test.describe('Astra Rubik\'s Cube Academy', () => {
  test.skip(!includesAstra('webmcp-rubiks-cube'), 'selective CI');
  test('lesson path + practice smoke', async ({ page }) => {
    await page.goto('gpt6-astra/webmcp-rubiks-cube/');
    await expect(page.getByRole('heading', { name: '魔術方塊學院' })).toBeVisible();
    await expect(page.locator('#lesson-list .lesson-item').first()).toBeVisible();

    // Concept lesson: mark complete
    await page.getByRole('button', { name: /認識三類方塊/ }).click();
    await expect(page.locator('#lesson-title')).toHaveText('認識三類方塊');
    await page.getByRole('button', { name: '我懂了，標記完成' }).click();
    await expect(page.locator('#progress-summary')).toContainText('1/');

    // Notation lesson: playback controls visible
    await page.getByRole('button', { name: /轉面記號/ }).click();
    await expect(page.locator('#practice-controls')).toBeVisible();
    await expect(page.locator('#lesson-alg')).toContainText("R U R' U'");
    await page.getByRole('button', { name: '下一步' }).click();
    await expect(page.locator('#move-count')).not.toHaveText('0');

    // Cheat sheet mode
    await page.getByRole('tab', { name: '公式表' }).click();
    await expect(page.locator('#sheet-list .sheet-card').first()).toBeVisible();
    await expect(page.locator('#sheet-list')).toContainText('Sune');

    // Random drill mode — loading a case must not auto-celebrate
    await page.getByRole('tab', { name: '隨機練習' }).click();
    await expect(page.locator('#drill-stage-chips .stage-chip').first()).toBeVisible();
    await page.getByRole('button', { name: '下一題' }).click();
    await expect(page.locator('#drill-case-label')).not.toHaveText('—');
    await expect(page.locator('#move-grid-drill button').first()).toBeVisible();
    // Loading a case must not open the solve celebration overlay.
    await expect(page.locator('#celebrate.visible')).toHaveCount(0);
    await expect(page.locator('#drill-goal.ok')).toHaveCount(0);

    // Timer mode + daily scramble + mute
    await page.getByRole('tab', { name: '計時' }).click();
    await page.getByRole('button', { name: '新打亂' }).click();
    await expect(page.locator('#timer-scramble')).not.toHaveText('—');
    await expect(page.getByRole('button', { name: '開始觀察' })).toBeVisible();
    await expect(page.getByRole('button', { name: '停表' })).toBeVisible();
    await page.getByRole('button', { name: '今日打亂' }).click();
    await expect(page.locator('#timer-scramble')).not.toHaveText(/按「新打亂」|—/);
    await expect(page.locator('#share-text')).not.toHaveValue('');
    await expect(page.getByRole('button', { name: /音效|靜音/ })).toBeVisible();
    await page.getByRole('button', { name: /音效|靜音/ }).click();
    await expect(page.locator('#btn-mute')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '產生逐步還原計畫' }).click();
    await expect(page.locator('#solve-steps li').first()).toBeVisible({ timeout: 15_000 });

    // 2-look drill chips
    await page.getByRole('tab', { name: '隨機練習' }).click();
    await expect(page.getByRole('button', { name: '2-look OLL' })).toBeVisible();
    await expect(page.getByRole('button', { name: '2-look PLL' })).toBeVisible();
    await page.getByRole('button', { name: '2-look OLL' }).click();
    await page.getByRole('button', { name: '下一題' }).click();
    await expect(page.locator('#drill-case-label')).toContainText(/Sune|魚|Niklas|雙魚/);

    // Free-play mode still present
    await page.getByRole('tab', { name: '自由練習' }).click();
    await expect(page.getByRole('heading', { name: /自由練習/ })).toBeVisible();
    await expect(page.locator('#move-grid-free button').first()).toBeVisible();
  });

  test('timer does not record when cube is unsolved', async ({ page }) => {
    await page.goto('gpt6-astra/webmcp-rubiks-cube/');
    await page.getByRole('tab', { name: '計時' }).click();
    await page.getByRole('button', { name: '新打亂' }).click();
    await expect(page.locator('#timer-scramble')).not.toHaveText(/按「新打亂」|—/);

    await page.getByRole('button', { name: '開始觀察' }).click();
    await page.getByRole('button', { name: '開表' }).click();
    await expect(page.locator('#timer-phase')).toContainText('計時中');

    // Stop without solving — must not append a time
    await page.getByRole('button', { name: '停表' }).click();
    await expect(page.locator('#timer-phase')).toContainText('尚未還原');
    await expect(page.locator('#time-history li')).toHaveCount(0);
  });

  test('daily timer requires a fresh solve and cannot bank a free-play reset', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('gpt6-astra/webmcp-rubiks-cube/');
    const tab = name => page.getByRole('tab', { name }).click();
    const start = page.locator('#btn-timer-start');
    const stop = page.locator('#btn-timer-stop');
    const retry = page.locator('#btn-timer-retry');
    const history = page.locator('#time-history li');
    await tab('計時');
    await expect(start).toBeDisabled();
    await page.locator('#btn-daily-scramble').click();
    const scramble = await page.locator('#timer-scramble').innerText();
    await page.locator('#btn-timer-inspect').click();
    await start.click();
    await expect(start).toBeDisabled();
    await expect(page.locator('#btn-timer-inspect')).toBeDisabled();
    await expect(page.locator('#btn-auto-step')).toBeDisabled();
    await page.locator('#move-grid-timer button').first().click();
    await tab('自由練習');
    await page.locator('#reset').click();
    await tab('計時');
    await expect(page.locator('#move-count')).toHaveText('1');
    await expect(start).toBeDisabled();
    await expect(stop).toBeDisabled();
    await expect(history).toHaveCount(0);
    await retry.click();
    await expect(page.locator('#move-count')).toHaveText('0');
    await expect(page.locator('#timer-scramble')).toHaveText(scramble);
    await start.click();
    if (isMobile) {
      await expect(page.locator('#scene')).toBeInViewport({ ratio: 0.95 });
      await expect(page.locator('#move-grid-timer')).toBeInViewport({ ratio: 0.95 });
    }
    await undoScramble(page, scramble, isMobile);
    await expect(page.locator('#solved-status')).toHaveText('已還原');
    await expect(history).toHaveCount(1);
    await expect(start).toBeDisabled();
    await expect(stop).toBeDisabled();
    await expect(page.locator('#daily-best')).not.toHaveText('—');
    const best = await page.locator('#daily-best').innerText();
    await page.reload();
    await tab('計時');
    await expect(history).toHaveCount(1);
    await expect(page.locator('#daily-best')).toHaveText(best);
    await expect(page.locator('#pb')).toHaveText(best);
  });

  test('drill keeps its own cube and counts each replay once', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('gpt6-astra/webmcp-rubiks-cube/');
    const tab = name => page.getByRole('tab', { name }).click();
    const stats = page.locator('#drill-stats');
    await tab('隨機練習');
    await expect(stats).toContainText('嘗試 1 · 完成 0');
    const scramble = await page.locator('#scramble-text').innerText();
    await tab('自由練習');
    await page.locator('#reset').click();
    await tab('隨機練習');
    await page.locator('#btn-drill-check').click();
    await expect(stats).toContainText('嘗試 1 · 完成 0');
    await expect(page.locator('#scramble-text')).toHaveText(scramble);
    for (const attempt of [1, 2]) {
      if (attempt === 2) await page.locator('#btn-drill-reset').click();
      await expect(stats).toContainText('嘗試 ' + attempt + ' · 完成 ' + (attempt - 1));
      await undoScramble(page, scramble.split('｜')[1], isMobile);
      await expect(stats).toContainText('嘗試 ' + attempt + ' · 完成 ' + attempt);
      await page.locator('#celebrate-dismiss').click();
      await page.locator('#btn-drill-check').click();
      await expect(stats).toContainText('嘗試 ' + attempt + ' · 完成 ' + attempt);
    }
    await page.reload();
    await tab('隨機練習');
    await expect(stats).toContainText('嘗試 3 · 完成 2');
  });

  test('freeplay page still boots', async ({ page }) => {
    await page.goto('gpt6-astra/webmcp-rubiks-cube/freeplay.html');
    await expect(page.locator('#pieces .cubie')).toHaveCount(26, { timeout: 10_000 });
    await expect(page.locator('#move-grid button').first()).toBeVisible();
  });
});
