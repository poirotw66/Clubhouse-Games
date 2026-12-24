import { test, expect } from '@playwright/test';

const filter = (process.env.CI_GAME_FILTER || '').trim();
const included = !filter
  || filter === '*'
  || filter.toLowerCase() === 'full'
  || filter.split(/[\s,]+/).includes('Kuang-Zhan');

function attachErrorTracker(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  return errors;
}

async function bootKuangZhan(page) {
  await page.addInitScript(() => {
    localStorage.removeItem('kuang_zhan_save_v1');
  });
  await page.goto('./Games/Kuang-Zhan/');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 45_000 });
}

if (included) {
  test.describe('Kuang-Zhan 3D Wuxia tactical RPG', () => {
    test(
      'campaign flow: formations, stratagems, promotion, victory recruit and MVP breakdown',
      async ({ page }) => {
      test.setTimeout(90_000);
      const errors = attachErrorTracker(page);
      await bootKuangZhan(page);

      // All 4 primary mode buttons and hub back-link are visible above the fold
      await expect(page.getByRole('link', { name: /返回總覽/ })).toBeVisible();
      await expect(page.locator('#startBtn')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#towerBtn')).toBeVisible();
      await expect(page.locator('#puzzleBtn')).toBeVisible();
      await expect(page.locator('#sandboxBtn')).toBeVisible();

      // Enter Campaign Stage 1
      await page.locator('#startBtn').click();
      await expect(page.locator('#prepDock')).toBeVisible();
      await expect(page.locator('#previewCard')).toBeVisible();

      // Verify Vanillaware hero portraits loaded cleanly in Roster cards & HD-2D standee mode is active
      await page.waitForFunction(() => {
        const imgs = Array.from(document.querySelectorAll('#rosterStrip .hc-art img'));
        return imgs.length >= 3 && imgs.slice(0, 3).every((img) => img.complete && img.naturalWidth > 0);
      });
      expect(await page.evaluate(() => window.__game.visualStyle)).toBe('standee');

      // Test 4.0 Loadout Save & Tactician Auto-Recommend
      await page.locator('#saveLoadoutBtn').click();
      await expect(page.locator('#loadoutBar .loadout-slot[data-slot="0"]')).toHaveClass(/has-data/);
      await page.locator('#autoSquadBtn').click();

      // Select Formation & Stratagem
      await page.locator('#formationSelect').selectOption('dipper');
      await page.locator('#stratagemSelect').selectOption('armor_shatter');

      // Open Guo Jing Gambits, verify portrait, promote Tier 1 -> Tier 2 (120g -> 20g)
      await page.locator('.hero-card[data-hero-id="guojing"]').click();
      await page.locator('#gambitBtn').click();
      await expect(page.locator('#gambitModal')).toBeVisible();
      await expect(page.locator('#gambitHeroPortrait')).toBeVisible();
      await expect(page.locator('.gambit-rule-row')).toHaveCount(4);
      await page.locator('#promoteBtn').click();
      await page.locator('#doneGambitBtn').click();

      const campState = await page.evaluate(() => ({
        formation: window.__game.campaign.formationId,
        stratagem: window.__game.campaign.stratagemId,
        tier: window.__game.campaign.heroConfigs.guojing.tier,
        gold: window.__game.campaign.gold,
      }));
      expect(campState).toEqual({
        formation: 'dipper',
        stratagem: 'armor_shatter',
        tier: 2,
        gold: 20,
      });

      // Launch Stage 1 battle, skip to finish, verify recruit & MVP chart
      await page.locator('#battleBtn').click();
      await expect(page.locator('#battleControls')).toBeVisible();
      await page.locator('#skipBtn').click();
      await expect(page.locator('#resultOverlay')).toBeVisible();

      await expect(page.locator('#resultMvpBox')).toBeVisible();
      await expect(page.locator('#resultMvpBox .mvp-name.is-mvp')).toHaveCount(1);

      const postWin = await page.evaluate(() => ({
        phase: window.__game.phase,
        winner: window.__game.battleResult?.winner,
        unlocked: window.__game.campaign.unlockedHeroes,
        completed: window.__game.campaign.completedStages,
      }));
      expect(postWin.phase).toBe('result');
      expect(postWin.winner).toBe('player');
      expect(postWin.unlocked).toContain('huangrong');
      expect(postWin.completed).toContain('stage_1');
      expect(errors).toEqual([]);
    },
  );

  test('tactical puzzle mode flips from projected defeat to win via 3x2 repositioning and Gambit preset', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = attachErrorTracker(page);
    await bootKuangZhan(page);

    await page.locator('#puzzleBtn').click();
    await expect(page.locator('#puzzleNav')).toBeVisible();

    // Initial puzzle state must predict defeat and lock tactics selects
    await expect(page.locator('#formationSelect')).toBeDisabled();
    await expect(page.locator('#stratagemSelect')).toBeDisabled();
    expect(await page.evaluate(() => window.__game.preview?.winner)).toBe('enemy');

    // Reposition Guo Jing to Front Center, Huang Rong & Cheng Lingsu to Back Row
    await page.locator('.hero-card[data-hero-id="guojing"]').click();
    await page.locator('.mini-slot[data-row="0"][data-col="1"]').click();
    await page.locator('.hero-card[data-hero-id="huangrong"]').click();
    await page.locator('.mini-slot[data-row="1"][data-col="0"]').click();
    await page.locator('.hero-card[data-hero-id="chenglingsu"]').click();
    await page.locator('.mini-slot[data-row="1"][data-col="2"]').click();

    // Verify relic selector is locked in Puzzle mode and apply Master Preset on Guo Jing
    await page.locator('.hero-card[data-hero-id="guojing"]').click();
    await page.locator('#gambitBtn').click();
    await expect(page.locator('#relicSelect')).toBeDisabled();
    await page.locator('#resetGambitBtn').click();
    await page.locator('#doneGambitBtn').click();

    // Live Battle Preview flips to player victory
    expect(await page.evaluate(() => window.__game.preview?.winner)).toBe('player');

    // Complete puzzle and verify solved persistence
    await page.locator('#battleBtn').click();
    await page.locator('#skipBtn').click();
    await expect(page.locator('#resultOverlay')).toBeVisible();
    await expect(page.locator('#resultNextBtn')).toBeVisible();
    expect(await page.evaluate(() => window.__game.campaign.completedPuzzles)).toContain('puzzle_cover');
    expect(errors).toEqual([]);
  });

  test('endless tower clears floor 1, opens 3-choice boon modal and advances to floor 2', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = attachErrorTracker(page);
    await bootKuangZhan(page);

    await page.locator('#towerBtn').click();
    await expect(page.locator('#towerNav')).toBeVisible();
    await page.evaluate(() => window.__game.openTower(true, 1001));

    await page.locator('#formationSelect').selectOption('spearhead');
    await page.locator('#stratagemSelect').selectOption('first_strike');
    await page.locator('#battleBtn').click();
    await page.locator('#skipBtn').click();
    await expect(page.locator('#resultOverlay')).toBeVisible();

    // Open 3-choice roguelike reward modal and pick the first reward
    await page.locator('#resultNextBtn').click();
    await expect(page.locator('#towerChoiceModal')).toBeVisible();
    await expect(page.locator('#towerChoicesGrid .tower-choice-card')).toHaveCount(3);
    await page.locator('#towerChoicesGrid .tower-choice-card').first().click();

    await expect(page.locator('#towerChoiceModal')).toBeHidden();
    const towerState = await page.evaluate(() => ({
      floor: window.__game.towerRun?.floor,
      best: window.__game.campaign?.bestTowerFloor,
      mutator: window.__game.towerRun?.currentFloor?.mutatorId,
      unlockedCount: window.__game.towerRun?.unlockedHeroes?.length,
    }));
    expect(towerState.floor).toBe(2);
    expect(towerState.best).toBeGreaterThanOrEqual(1);
    expect(towerState.unlockedCount).toBeGreaterThanOrEqual(4);
    expect(towerState.mutator).toBeTruthy();
    expect(errors).toEqual([]);
  });

  test('sandbox Tianlong-Wudang triggers live 3D Bond Ultimate cut-in and bilingual toggle', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = attachErrorTracker(page);
    await bootKuangZhan(page);
    await expect(page.locator('#titleBgmBtn')).toBeVisible();
    expect(await page.evaluate(() => window.__game.bgmMood)).toBe('title');

    await page.locator('#sandboxBtn').click();
    await expect(page.locator('#sandboxPresets')).toBeVisible();
    const prepInfo = await page.evaluate(() => ({
      mood: window.__game.bgmMood,
      arcCount: window.__game.matchups?.arcs?.length || 0,
      hasBondArc: (window.__game.matchups?.arcs || []).some((a) => a.kind === 'bond'),
    }));
    expect(prepInfo.mood).toBe('prep');
    expect(prepInfo.arcCount).toBeGreaterThan(0);
    expect(prepInfo.hasBondArc).toBe(true);

    // Toggle 3D Matchup Arcs & Adaptive BGM buttons cleanly
    const arcsBtn = page.locator('#arcsToggleBtn');
    await expect(arcsBtn).toHaveAttribute('aria-pressed', 'true');
    await arcsBtn.click();
    await expect(arcsBtn).toHaveAttribute('aria-pressed', 'false');
    await arcsBtn.click();
    await expect(arcsBtn).toHaveAttribute('aria-pressed', 'true');

    const bgmBtn = page.locator('#bgmBtn');
    await expect(bgmBtn).toHaveAttribute('aria-pressed', 'true');
    await bgmBtn.click();
    await expect(bgmBtn).toHaveAttribute('aria-pressed', 'false');
    await bgmBtn.click();
    await expect(bgmBtn).toHaveAttribute('aria-pressed', 'true');

    // Toggle HD-2D Standee <-> 3D Model mode cleanly
    const visBtn = page.locator('#visualModeBtn');
    await expect(visBtn).toHaveAttribute('aria-pressed', 'true');
    await visBtn.click();
    expect(await page.evaluate(() => window.__game.visualStyle)).toBe('model');
    await visBtn.click();
    expect(await page.evaluate(() => window.__game.visualStyle)).toBe('standee');

    // Toggle EN and back to ZH cleanly
    await page.locator('#langBtn').click();
    await expect(page.locator('#battleBtn')).toContainText('START BATTLE');
    await expect(arcsBtn).toContainText('Arcs');
    await page.locator('#langBtn').click();
    await expect(page.locator('#battleBtn')).toContainText('開戰');
    await expect(arcsBtn).toContainText('相剋線');

    // Start battle at 3x speed and verify live dual-portrait Bond Ultimate cut-in & battle BGM mood
    await page.locator('#battleBtn').click();
    expect(await page.evaluate(() => window.__game.bgmMood)).toBe('battle');
    await page.locator('.speed-btn[data-speed="3"]').click();
    await page.waitForFunction(
      () => !document.getElementById('ultimateCutin')?.classList.contains('hidden'),
      null,
      { timeout: 30_000 },
    );
    const cutinInfo = await page.evaluate(() => ({
      title: document.getElementById('cutinTitle')?.textContent?.trim() || '',
      srcA: document.getElementById('cutinPortraitA')?.getAttribute('src') || '',
      srcB: document.getElementById('cutinPortraitB')?.getAttribute('src') || '',
    }));
    expect(cutinInfo.title.length).toBeGreaterThan(0);
    expect(cutinInfo.srcA).toContain('/portraits/');
    expect(cutinInfo.srcB).toContain('/portraits/');

    await page.locator('#skipBtn').click();
    await expect(page.locator('#resultOverlay')).toBeVisible();
    expect(await page.evaluate(() => window.__game.bgmMood)).toBe('result');
    expect(errors).toEqual([]);
  });
  });
}
