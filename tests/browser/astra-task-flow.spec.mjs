import { test, expect } from '@playwright/test';
import { includesAstra } from './astra-filter.mjs';

const activate = (item, mobile) => mobile ? item.tap() : item.click();
test.beforeEach(async ({page, isMobile}) => {
  if (isMobile) await page.setViewportSize({width:360,height:780});
});

test('tactical dungeon: inspect, move, recover crystal, escape and replay', async ({page,isMobile}) => {
  test.skip(!includesAstra('webmcp-mini-tactical-dungeon'), 'selective CI');
  await page.goto('./gpt6-astra/webmcp-mini-tactical-dungeon/');
  const tile = (x,y) => page.locator(`#board [data-x="${x}"][data-y="${y}"]`);
  const ready = () => expect(page.locator('#start-run')).toBeEnabled();
  const tap = async item => {
    await activate(item,isMobile);
    await ready();
  };
  if (isMobile) {
    await expect(page.locator('#board')).toBeInViewport({ratio:1});
    await expect(page.locator('.quick-actions')).toBeInViewport({ratio:1});
    await expect(page.locator('#abilities')).toBeInViewport({ratio:1});
  }
  await tap(tile(4,1));
  await expect(page.locator('#instruction')).toContainText('HP 35');
  await expect(page.locator('#statusbar .ap')).toHaveText('●●');
  await tap(page.locator('[data-ability="dash"]'));
  await tap(page.locator('.quick-actions [data-mode="move"]'));
  await expect(page.locator('#statusbar .ap')).toHaveText('●●');
  for (const [x,y] of [[3,2],[3,4],[5,5],[6,6]]) {
    await tap(tile(x,y));
    await expect(tile(x,y).locator('.hero')).toBeVisible();
  }
  await tap(page.locator('#nearby [data-tool="player_pickup"]'));
  await expect(page.locator('.objective-top')).toContainText('已取得水晶');
  await tap(page.locator('#nearby [data-tool="exit_try_leave"]'));
  await expect(page.locator('#result-title')).toHaveText('DUNGEON CLEARED');
  await tap(page.locator('#result-overlay [data-tool="game_reset"]'));
  await expect(tile(1,1).locator('.hero')).toBeVisible();
  await page.reload();
  await expect(page.locator('#records')).toContainText('教學通關 1 次');
  await tap(page.locator('[data-start-mode="campaign"]'));
  await page.locator('#seed-input').fill('trip-7');
  await tap(tile(4,1));
  await expect(page.locator('[data-start-mode="campaign"]')).toHaveAttribute('aria-pressed','true');
  await tap(page.locator('#start-run'));
  await expect(page.locator('#floor-sub')).toContainText('trip-7');
});

test('escape room: cancel pack change, recover from bad code, clear three rooms, replay', async ({page,isMobile}) => {
  test.skip(!includesAstra('webmcp-escape-room'), 'selective CI');
  test.setTimeout(50000);
  await page.goto('./gpt6-astra/webmcp-escape-room/');
  const tap = selector => activate(page.locator(selector),isMobile);
  const inspect = id => tap('[data-select="'+id+'"]');
  const action = name => tap('#interaction [data-tool="'+name+'"]');
  const take = id => tap('#interaction [data-item="'+id+'"][data-tool="item_pickup"]');
  const code = async value => {
    await page.locator('#code-input').fill(value);
    await tap('#code-form button');
  };
  await tap('#obj-clock');
  await expect(page.locator('#interaction')).toContainText('03:17');
  await inspect('safe');
  await code('1111');
  await expect(page.locator('#code-input')).toBeVisible();
  await code('0317');
  await take('brass_key');
  await take('safe_note');
  await tap('#menu-button');
  await tap('#pack-greenhouse');
  await tap('#start-dismiss');
  await tap('#menu-button');
  await expect(page.locator('#pack-facility')).toHaveClass(/active/);
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(page.locator('#inventory [data-inspect-item="brass_key"]')).toBeVisible();
  await inspect('desk_drawer');
  await action('item_use');
  for (const item of ['folded_note','battery','copper_wire']) await take(item);
  await inspect('keypad_box');
  await action('item_use');
  await inspect('exit_door');
  await code('8426');
  await action('object_open');
  await action('room_enter');
  await inspect('chalkboard');
  await inspect('filing_cabinet');
  await code('1957');
  await take('cipher_card');
  await inspect('spare_bin');
  await action('object_open');
  await take('fuse');
  await tap('#inventory [data-combine-a]');
  await inspect('fuse_panel');
  await action('item_use');
  await inspect('server_console');
  await take('override_token');
  await tap('#inventory [data-combine-a]');
  await tap('#inventory [data-inspect-item="vault_slip"]');
  await inspect('archive_gate');
  await code('7391');
  await action('object_open');
  await action('room_enter');
  await inspect('vault_exit');
  await code('7391');
  await action('object_open');
  await action('exit_try_escape');
  await expect(page.locator('#clear-count')).toHaveText('1');
  await tap('[data-part="primary"]');
  await expect(page.locator('#inventory-count')).toHaveText('/ 0');
  await expect(page.locator('#room-headline')).toHaveText('A matter of time.');
});

test('escape room: no-hint greenhouse, both wings and rooftop escape', async ({page,isMobile}) => {
  test.skip(!includesAstra('webmcp-escape-room'), 'selective CI');
  test.setTimeout(60000);
  await page.goto('./gpt6-astra/webmcp-escape-room/');
  const tap = selector => activate(page.locator(selector),isMobile);
  const inspect = id => tap('[data-select="'+id+'"]');
  const action = name => tap('#interaction [data-tool="'+name+'"]');
  const take = id => tap('#interaction [data-item="'+id+'"][data-tool="item_pickup"]');
  const unlock = async (id,value) => {
    await inspect(id);
    await page.locator('#code-input').fill(value);
    await tap('#code-form button');
  };
  await tap('#menu-button');
  await tap('#pack-greenhouse');
  await tap('#start-nohints');
  page.once('dialog', d => d.accept());
  await tap('#start-confirm');
  await expect(page.locator('#hint-button')).toBeDisabled();
  await expect(page.locator('#pack-label')).toHaveText('Midnight Greenhouse');
  await expect(page.locator('.hotspot:not(:has(.prop))')).toHaveCount(0);
  await inspect('hygrometer');
  await unlock('specimen_case','6200');
  for (const item of ['access_badge','nutrient_vial','pruning_shears']) await take(item);
  for (const room of ['lab','nursery']) {
    await inspect(room+'_door');
    await action('item_use');
    await action('object_open');
    await action('room_enter');
    if (room === 'lab') {
      await inspect('reagent_fridge');
      await action('object_open');
      await take('catalyst_crystal');
      await tap('#inventory [data-combine-a]');
      await inspect('spectrometer');
      await action('item_use');
      await take('spectral_chip');
    } else {
      await inspect('trellis');
      await inspect('potting_bench');
      await unlock('irrigation_panel','3719');
      await take('moisture_token');
    }
    await inspect(room+'_return');
    await action('room_enter');
  }
  await tap('#inventory [data-combine-a]');
  await tap('#inventory [data-inspect-item="rooftop_pass"]');
  await unlock('rooftop_hatch','5842');
  await action('object_open');
  await action('room_enter');
  await unlock('glass_elevator','5842');
  await action('object_open');
  await action('exit_try_escape');
  await expect(page.locator('#clear-count')).toHaveText('1');
  await expect(page.locator('[data-part="primary"]')).toBeVisible();
});

test('task board keeps save accessible and supports undo after reload', async ({page,isMobile}) => {
  test.skip(!includesAstra('webmcp-agent-trello'), 'selective CI');
  await page.goto('./gpt6-astra/webmcp-agent-trello/');
  const tap = selector => activate(page.locator(selector).first(),isMobile);
  await tap('#new-task');
  await page.fill('#task-title','Test a new level');
  await page.selectOption('#task-status','doing');
  await expect(page.locator('#save-task')).toBeInViewport({ratio:1});
  await tap('#save-task');
  const card = page.getByText('Test a new level',{exact:true}).first();
  await expect(card).toBeVisible();
  await page.reload();
  await activate(card,isMobile);
  await tap('#delete-task');
  await tap('#confirm-delete');
  await expect(card).toBeHidden();
  await tap('#undo');
  await expect(card).toBeVisible();
});

test('exhibition preserves separate ticket drafts and blocks closures', async ({page,isMobile}) => {
  test.skip(!includesAstra('exhibition-web'), 'selective CI');
  await page.goto('./gpt6-astra/exhibition-web/');
  const tap = selector => activate(page.locator(selector).first(),isMobile);
  await tap('[data-ticket]');
  await page.fill('#visitDate','2026-12-17');
  await page.selectOption('#visitTime','19:00');
  await tap('[data-kind="concession"][data-change="1"]');
  await expect(page.locator('#ticket-total')).toContainText('£30');
  await page.selectOption('#experience','talk');
  await expect(page.locator('#ticket-total')).toContainText('£8');
  await page.selectOption('#experience','exhibition');
  await expect(page.locator('#visitDate')).toHaveValue('2026-12-17');
  await expect(page.locator('#visitTime')).toHaveValue('19:00');
  await tap('#ticketForm button[type=submit]');
  await expect(page.locator('#confirmation-detail')).toContainText('£30');
  await tap('#edit-reservation');
  await page.fill('#visitDate','2026-12-25');
  await tap('#ticketForm button[type=submit]');
  await expect(page.locator('#form-message')).toContainText(/closed/i);
});

test('pizza keeps independent drafts and can undo quantity changes', async ({page,isMobile}) => {
  test.skip(!includesAstra('webmcp-pizza'), 'selective CI');
  await page.goto('./gpt6-astra/webmcp-pizza/');
  const tap = selector => activate(page.locator(selector).first(),isMobile);
  const topping = page.locator('#ingredient-pepperoni');
  const previous = await topping.getAttribute('aria-pressed');
  await tap('#ingredient-pepperoni');
  await tap('#product-burger');
  await tap('#product-pizza');
  await expect(topping).toHaveAttribute('aria-pressed',String(previous==='false'));
  await page.fill('#quantity','3');
  await page.locator('#quantity').blur();
  await expect(page.locator('#stageTag')).toContainText('3 items');
  await tap('#undo');
  await expect(page.locator('#quantity')).toHaveValue('1');
});

test('shop cart survives reload and reflects changes in checkout preview', async ({page,isMobile}) => {
  test.skip(!includesAstra('webmcp-mini-amazon'), 'selective CI');
  await page.goto('./gpt6-astra/webmcp-mini-amazon/');
  const tap = selector => activate(page.locator(selector).first(),isMobile);
  await tap('[data-action="add"][data-id="P-101"]');
  await expect(page.locator('#cart-count')).toHaveText('1');
  await page.reload();
  await tap('[data-action="open-cart"]');
  await tap('#modal-body [data-quantity="2"]');
  await expect(page.locator('#cart-count')).toHaveText('2');
  await tap('#modal-body [data-action="checkout"]');
  await expect(page.locator('#modal-title')).toHaveText('Checkout preview');
  await expect(page.locator('#main-dialog')).toBeInViewport();
});

test('smart home room actions synchronize switches', async ({page,isMobile}) => {
  test.skip(!includesAstra('webmcp-ai-smart-home'), 'selective CI');
  await page.goto('./gpt6-astra/webmcp-ai-smart-home/');
  const tap = selector => activate(page.locator(selector).first(),isMobile);
  const light = page.locator('.device-card').filter({has:page.locator('[data-field="brightness"]')}).first().getByRole('switch');
  await tap('#room-lights-on');
  await expect(light).toHaveAttribute('aria-checked','true');
  await tap('#room-lights-off');
  await expect(light).toHaveAttribute('aria-checked','false');
  await activate(light,isMobile);
  await expect(light).toHaveAttribute('aria-checked','true');
});

test('archer focus loss pauses and a new run starts after retirement', async ({page,isMobile}) => {
  test.skip(!includesAstra('archer'), 'selective CI');
  await page.goto('./gpt6-astra/archer/');
  const tap = selector => activate(page.locator(selector).first(),isMobile);
  await activate(page.getByText('五房突襲',{exact:true}).first(),isMobile);
  await tap('#start');
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#resume')).toBeFocused();
  await tap('#resume');
  await page.keyboard.press('Escape');
  await tap('#leave');
  await tap('#again');
  await page.keyboard.press('Escape');
  await expect(page.locator('#resume')).toBeVisible();
});
