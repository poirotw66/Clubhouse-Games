import {test,expect} from '@playwright/test';

const filter=(process.env.CI_GAME_FILTER||'').trim();
const included=!filter||filter==='*'||filter.toLowerCase()==='full'||filter.split(/[\s,]+/).includes('Wall-Flip');
test.beforeEach(()=>test.skip(!included,'selective CI'));

for (const mode of ['2d', '3d']) test(`wall-flip Mars rover: ${mode} selects, burns 45% air, and lands with manual controls`, async ({ page, isMobile }, testInfo) => {
  test.setTimeout(45000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.url().includes('/assets/mars-royale-surface') && response.status() >= 400) {
      errors.push('Rover surface asset failed: ' + response.status());
    }
  });
  await page.addInitScript(viewMode => localStorage.setItem('wallflip.viewMode', viewMode), mode);
  await page.goto('./Games/Wall-Flip/' + (mode === '3d' ? 'index-3d.html' : ''));
  const garage = page.getByTestId('vehicle-garage');
  await garage.locator('summary').click();
  await garage.locator('[data-vehicle="mars"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-vehicle', 'mars');
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType('resource').some(entry => entry.name.includes('/assets/mars-royale-surface') && entry.decodedBodySize > 0))).toBe(true);
  await expect(garage).toContainText('尊榮火星車');
  await expect(garage).toContainText('長程續航・阻尼輔助');
  await expect(garage).toContainText('222%');
  await expect(garage).not.toContainText('833%');
  const endurance = garage.locator('meter[aria-label="空氣續航"]');
  expect(await endurance.evaluate(meter => meter.value)).toBeCloseTo(1 / 0.45, 8);
  await garage.locator('summary').click();
  await page.screenshot({ path: testInfo.outputPath('mars-rover-garage-' + mode + '.png') });
  await page.locator(mode === '3d' ? '#startBtn' : '#launchStart').click();
  if (mode === '3d') {
    // Launch, execute a 1.2s single-jet stunt (verifying exact 45% jet burn), then level and climb
    // in one task so live animation cannot drop the car into the ground during async UI checks.
    const stunt = await page.evaluate(() => {
      const sim = window.__sim;
      const step = 1 / 240;
      for (let i = 0; i < 2400; i++) {
        const s = sim.state;
        if ((s.mode === 'air' && s.clear) || s.mode === 'landed' || s.mode === 'crash') break;
        sim.step(step, { drive: s.mode === 'road', suck: s.mode === 'road' && s.u > 0, left: false, right: false });
      }
      const airBeforeStunt = sim.state.air;
      let actualSteps = 0;
      for (let i = 0; i < 288; i++) {
        if (sim.state.mode !== 'air') break;
        sim.step(step, { drive: false, suck: false, left: true, right: false });
        actualSteps++;
      }
      const metrics = {
        mode: sim.state.mode,
        duration: actualSteps * step,
        airUsed: airBeforeStunt - sim.state.air,
        spinTotal: sim.state.spinTotal,
      };
      const rollDamp = 7 * 1.45;
      const target = Math.ceil((sim.state.roll + sim.state.rw / rollDamp - 1e-6) / (2 * Math.PI)) * 2 * Math.PI;
      for (let i = 0; i < 2400; i++) {
        const s = sim.state;
        if (s.mode !== 'air') break;
        const error = s.roll + s.rw / rollDamp - target;
        if (Math.abs(error) > 0.04) {
          sim.step(step, { drive: false, suck: false, left: error < 0 && s.air > 2, right: error > 0 && s.air > 2 });
        } else if (Math.abs(s.rw) > 0.5 || s.vy < 10) {
          sim.step(step, { drive: false, suck: false, left: true, right: true });
        } else {
          break;
        }
      }
      return { ...metrics, postClimbMode: sim.state.mode, vy: sim.state.vy };
    });
    expect(stunt.mode).toBe('air');
    expect(stunt.postClimbMode).toBe('air');
    expect(stunt.vy).toBeGreaterThan(0);
    expect(stunt.duration).toBeCloseTo(1.2, 6);
    expect(stunt.airUsed).toBeCloseTo(5 * 0.45 * 1.2, 5);
    expect(stunt.spinTotal).toBeGreaterThan(Math.PI * 2);
    await expect(page.locator('[data-flight-keys]')).not.toContainText('快降');
    await expect(page.locator('[data-flight-keys]')).toHaveText(/←|→|B|保持姿態/);
    if (isMobile) await expect(page.locator('#pad [data-act="suck"] span')).toHaveText('吸附');
    // Manually maintain roll alignment and apply twin-jet braking to a clean touchdown.
    const result = await page.evaluate(() => {
      const sim = window.__sim;
      const step = 1 / 240;
      const rollDamp = 7 * 1.45;
      const target = Math.round((sim.state.roll + sim.state.rw / rollDamp) / (2 * Math.PI)) * 2 * Math.PI;
      for (let i = 0; i < 10000; i++) {
        const s = sim.state;
        if (s.mode === 'landed' || s.mode === 'crash') break;
        const input = { drive: false, suck: false, left: false, right: false };
        const error = s.roll + s.rw / rollDamp - target;
        if (Math.abs(error) > 0.05) {
          input.left = error < 0 && s.air > 2;
          input.right = error > 0 && s.air > 2;
        } else if (Math.abs(s.rw) > 1.8) {
          input.left = input.right = s.vy < -2 && s.air > 1;
        } else if (s.vy < -Math.max(0.3, Math.min(8, (s.y - 0.7) * 1.1)) && s.air > 1) {
          input.left = input.right = true;
        }
        sim.step(step, input);
      }
      return { mode: sim.state.mode, air: sim.state.air, land: sim.state.land };
    });
    expect(result.mode).toBe('landed');
    expect(result.land.rolls).toBeGreaterThanOrEqual(2);
    expect(result.land.fall).toBeLessThanOrEqual(5);
    expect(result.land.tilt).toBeLessThanOrEqual(25 * Math.PI / 180);
    expect(result.air).toBeGreaterThan(75);
    expect(result.air).toBeLessThan(95);
  } else {
    // Launch up the wall in 2D using real keyboard controls until the flight coach enters climb stage.
    const launchStage = await page.evaluate(() => {
      const coach = document.querySelector('[data-testid="flight-coach"]');
      const press = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
      press('Space', true);
      press('KeyX', true);
      for (let i = 0; i < 60 && coach.dataset.flightStage !== 'climb'; i++) {
        window.__wfStep(0.1);
      }
      press('Space', false);
      press('KeyX', false);
      return coach.dataset.flightStage;
    });
    expect(launchStage).toBe('climb');
    await expect(page.locator('[data-flight-keys]')).not.toContainText('快降');
    await expect(page.locator('[data-flight-keys]')).toHaveText(/←|→|B|保持姿態/);
    if (isMobile) await expect(page.locator('#pad [data-act="stick"] span')).toHaveText('吸附');
    // Manually complete the airborne roll, let damping settle spin, and brake descent using only keyboard input and live coach metrics.
    const stats = await page.evaluate(() => {
      const coach = document.querySelector('[data-testid="flight-coach"]');
      const metric = name => Number.parseFloat(coach.querySelector('[data-coach-metric="' + name + '"]').textContent.match(/-?\d+(?:\.\d+)?/)[0]);
      const press = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
      let leftHeld = false;
      let brakeHeld = false;
      const setKeys = (left, brake) => {
        if (left !== leftHeld) { press('ArrowLeft', left); leftHeld = left; }
        if (brake !== brakeHeld) { press('KeyB', brake); brakeHeld = brake; }
      };
      for (let i = 0; i < 400; i++) {
        const stage = coach.dataset.flightStage;
        if (stage === 'landed' || stage === 'crash') break;
        const tiltDeg = metric('tilt');
        const descentKmh = metric('descent');
        const spin = metric('spin');
        if (tiltDeg > 18) {
          setKeys(spin < 5.5 || tiltDeg > 45, false);
        } else if (spin > 1.8) {
          setKeys(false, false);
        } else {
          setKeys(false, descentKmh > 9);
        }
        window.__wfStep(0.05);
      }
      setKeys(false, false);
      window.__wfStep(2.0);
      return { ...window.__stats };
    });
    expect(stats.win).toBe(true);
    expect(stats.rolls).toBeGreaterThanOrEqual(1);
    expect(stats.fall).toBeLessThanOrEqual(18);
    expect(stats.tilt).toBeLessThanOrEqual(25);
  }
  await expect(page.getByTestId('flight-review')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.wf-vehicle-live')).toHaveAttribute('data-active-vehicle', 'mars');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  expect(errors).toEqual([]);
});
