import { test, expect } from '@playwright/test';

test('Dynasty finishes ten seasons, resumes the final report and records the challenge once', async ({ page, isMobile }) => {
  const filter = (process.env.CI_GAME_FILTER || '').trim();
  test.skip(!!filter && !/^(full|\*)$/i.test(filter) && !filter.split(/[\s,]+/).includes('Dynasty'), 'selective CI');
  test.setTimeout(90_000);
  const button = name => page.getByRole('button', { name });
  const press = name => isMobile ? button(name).tap() : button(name).click();
  const stored = () => page.evaluate(() => {
    const read = key => JSON.parse(localStorage.getItem('clubhouse:dynasty:' + key));
    return { save: read('save'), archive: read('archive'), records: read('records'), challenges: read('challenges') };
  });
  if (isMobile) await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('./Games/Dynasty/?seed=dyn2026a');
  await press(/知道了/);
  await press(/開啟生涯挑戰/);
  await press(/繼續生涯挑戰/);
  const choice = page.locator('.dy-choice:enabled').first();
  await expect(choice).toBeVisible();
  // Exercise real taps in the opening and closing seasons, with number shortcuts in between.
  const edgeSeason = page.locator('header').filter({ hasText: /第 (1|10)\/10 年/ });
  for (let step = 0; step < 160 && await choice.count(); step++) {
    if (isMobile && await edgeSeason.count()) await choice.tap();
    else await page.keyboard.press('1');
    if (step === 3 && isMobile) {
      const visible = await page.locator('main section[aria-live]').evaluate(report =>
        report.getBoundingClientRect().top >= document.querySelector('header.sticky').getBoundingClientRect().bottom);
      expect(visible).toBe(true);
    }
  }
  await expect(button(/看任期總結/)).toBeVisible();
  const { save, archive } = await stored();
  expect(archive).toBeNull();
  expect(save.over).toBe(true);
  expect(save.history).toHaveLength(10);
  for (const year of save.history) expect(year.wins + year.losses).toBe(120);
  expect(save.ledgers.some(l => l.boardBonus > 0)).toBe(true);
  for (const l of save.ledgers) {
    expect(l.net).toBe(l.tickets + l.merch + l.broadcast + l.sponsor + l.boardBonus
      - l.salaries - l.luxuryTax - l.spending - l.upkeep);
  }
  await page.reload();
  await press(/繼續上次的任期/);
  await expect(choice).toHaveCount(0);
  await press(/看任期總結/);
  await expect(page.getByRole('heading', { name: /挑戰成功/ })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(10);
  const result = await stored();
  const { score, titles } = save.summary;
  expect(result.save).toBeNull();
  expect(result.archive).toHaveLength(1);
  expect(result.records.milestoneCounts).toMatchObject({ tenures: 1, survived: 1, titles });
  expect(result.records.bestByClub.dolphins.score).toBe(score);
  expect(result.challenges.clearedCount).toBe(1);
  expect(result.challenges.bestScore['full-tenure']).toBe(score);
  if (isMobile) {
    await press(/用同一組挑戰設定重新開始/);
    await expect(choice).toBeVisible();
    expect((await stored()).save).toMatchObject({
      year: 2026, seedCode: save.seedCode, challengeId: 'full-tenure', history: [], decisions: [],
    });
  } else {
    await button(/回到標題畫面重新開始/).focus();
    await page.keyboard.press('Enter');
    await expect(button(/開啟紀錄牆/)).toBeVisible();
  }
  await page.reload();
  expect((await stored()).records).toEqual(result.records);
  expect((await stored()).archive).toHaveLength(1);
});
