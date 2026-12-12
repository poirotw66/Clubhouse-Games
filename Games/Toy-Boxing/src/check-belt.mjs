import assert from 'node:assert/strict';
import { beginExchange, bout, command, step, record, stars } from './belt.ts';
for (const stage of [0, 1, 2]) {
  const b = bout(stage);
  beginExchange(b);
  for (let i = 0; b.phase !== 'won' && i < 8; i++) {
    if (b.phase === 'fake') {
      command(b, 'counter');
      assert.equal(b.phase, 'fake');
      step(b, .57);
    }
    b.paused = true;
    step(b, 2);
    assert.equal(b.elapsed, 0);
    b.paused = false;
    command(b, b.guard);
    assert.equal(b.phase, 'counter');
    step(b, b.gold * b.duration * 4);
    command(b, 'counter');
    assert.equal(b.damage, 3);
    step(b, .85);
  }
  assert.equal(stars(b), 3);
  const failure = bout(stage);
  beginExchange(failure);
  for (let i = 0; i < 12; i++) step(failure, 2);
  assert.equal(failure.phase, 'lost');
  assert.equal(stars(failure), 0);
}
const assisted = bout(0, true);
beginExchange(assisted);
step(assisted, 1.8);
assert.equal(assisted.phase, 'read');
command(assisted, 'high');
command(assisted, 'counter');
assert.equal(assisted.hp, 5);
assert.deepEqual(record('[2,1,0]'), [2,1,0]);
assert.deepEqual(record('["x"]'), [0,0,0]);
const power = bout(2, false, true);
beginExchange(power);
command(power, 'high');
assert.equal(power.health, 2);
step(power, 1);
step(power, .6);
command(power, power.guard);
step(power, power.duration * 4 * power.gold);
command(power, 'counter');
assert.equal(power.damage, 4);
assert.equal(bout(0, false, true).power, false);
console.log('Belt checks passed.');
