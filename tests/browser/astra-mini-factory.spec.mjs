import { test, expect } from '@playwright/test';
import { includesAstra } from './astra-filter.mjs';

test.describe('Astra WebMCP Mini Factory', () => {
  test.skip(!includesAstra('webmcp-mini-factory'), 'selective CI');
  test('daily reload isolates research and the active layout survives Taipei midnight', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-06-15T15:59:00Z') });
    await page.goto('gpt6-astra/webmcp-mini-factory/');
    const daily = page.locator('#dailyButton');
    await daily.click();
    await expect(page.locator('#dailyDate')).toHaveText('2026-06-15');
    await page.reload();
    await expect(daily).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#researchList .done').first()).toBeVisible();
    await page.clock.fastForward(90000);
    await expect(page.locator('#dailyDate')).toHaveText('2026-06-15');
    expect(await page.evaluate(() => window.factoryTools.factory_get_progress().daily.dateKey)).toBe('2026-06-15');
    await daily.click();
    await expect(page.locator('#researchList .done')).toHaveCount(0);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('astra-webmcp-mini-factory:v1')));
    expect(saved.daily.layoutDate).toBe('2026-06-15');
    expect(saved.research).toEqual([]);
    await daily.click();
    await expect(page.locator('#dailyDate')).toHaveText('2026-06-16');
    expect(await page.evaluate(() => window.factoryEngine.level().product)).toBe('robot');
  });

  test('a real L01 clear excludes warm-up, unlocks L02 and persists once', async ({ page }) => {
    await page.goto('gpt6-astra/webmcp-mini-factory/');
    const run = await page.evaluate(() => {
      const engine = window.factoryEngine;
      const tools = window.factoryTools;
      tools.simulation_set_speed({ speed: 0 });
      tools.factory_reset();
      const start = engine.s.time;
      for (let i = 0; i < 2; i++) {
        tools.machine_upgrade({ machineId: 'smelter-1' });
        tools.conveyor_upgrade({ conveyorId: 'conveyor-2' });
      }
      for (let i = 0; i < 960 && !engine.s.mission.complete; i++) engine.simulation.step();
      return { elapsed: engine.s.time - start, clear: engine.progress.clears.L01 };
    });
    expect(run.clear.bestTime).toBe(run.elapsed);
    expect(run.clear.clears).toBe(1);
    await page.getByRole('button', { name: 'Next level' }).click();
    await expect(page.locator('#levelSelect')).toHaveValue('L02');
    await page.reload();
    await expect(page.locator('#levelSelect')).toHaveValue('L02');
    await expect(page.locator('#researchList .done')).toHaveCount(1);
    expect(await page.evaluate(() => window.factoryEngine.progress.clears.L01)).toEqual(run.clear);
  });
  test('campaign boots with levels, research, and daily controls', async ({ page }) => {
    await page.goto('gpt6-astra/webmcp-mini-factory/');
    await expect(page.getByRole('heading', { name: 'WebMCP Mini Factory' })).toBeVisible();
    await expect(page.locator('#board')).toBeVisible();
    await expect(page.locator('#levelSelect')).toBeVisible();
    await expect(page.locator('#levelSelect option')).toHaveCount(10);
    await expect(page.locator('#researchList li')).toHaveCount(8);
    await expect(page.getByRole('button', { name: /Daily Blueprint|Leave Daily/ })).toBeVisible();
    await expect(page.locator('#shareText')).toBeVisible();
    await expect(page.locator('#toolbar .tool-button').first()).toBeVisible();
    await expect(page.locator('#machines .machine').first()).toBeVisible();
  });

  test('daily blueprint mode toggles kit, share text, and exit', async ({ page }) => {
    await page.goto('gpt6-astra/webmcp-mini-factory/');
    await expect(page.locator('#dailyButton')).toBeVisible();

    await page.locator('#dailyButton').click();
    await expect(page.locator('#dailyButton')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#floorLabel')).toContainText(/Daily/i);
    await expect(page.locator('#levelSelect')).toBeDisabled();
    await expect(page.locator('#dailyDate')).toHaveText(/\d{4}-\d{2}-\d{2}/);
    await expect(page.locator('#shareText')).not.toHaveValue('');
    await expect(page.locator('#shareText')).toHaveValue(/每日藍圖/);
    await expect(page.locator('#missionTitle')).toContainText(/DAILY|BLUEPRINT|CLEARED/i);

    await page.locator('#shareCopy').click();
    await expect(page.locator('#toast')).toBeVisible();

    await page.locator('#dailyButton').click();
    await expect(page.locator('#dailyButton')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#levelSelect')).toBeEnabled();
    await expect(page.locator('#floorLabel')).toContainText('/ L');
  });

  test('touch toolbar can select inspect and open a machine inspector', async ({ page }) => {
    await page.goto('gpt6-astra/webmcp-mini-factory/');
    await expect(page.locator('#board')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => innerWidth),
    );
    const inspect = page.locator('.tool-button[data-tool="inspect"]');
    await expect(inspect).toBeVisible();
    await inspect.tap().catch(async () => {
      await inspect.click();
    });
    await expect(inspect).toHaveAttribute('aria-pressed', 'true');

    const machine = page.locator('#machines .machine').first();
    await expect(machine).toBeVisible();
    await machine.tap().catch(async () => {
      await machine.click();
    });
    await expect(page.locator('#inspector')).toContainText(/Position|level|Recipe|Delete/i);
  });
});
