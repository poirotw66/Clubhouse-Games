import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RenderBudget, pixelRatio } from './renderBudget.ts';

test('slow frames lower detail in stages and stable headroom restores it', () => {
  const budget = new RenderBudget();
  const run = (frames: number, dt: number) => {
    for (let i = 0; i < frames; i++) budget.sample(dt);
    return budget.level;
  };
  assert.equal(run(8, .05), 0);
  budget.sample(2);
  assert.equal(run(22, .05), 1);
  assert.equal(run(23, .05), 2);
  assert.equal(run(500, .016), 2);
  assert.equal(run(800, .016), 1);
  assert.equal(run(420, .016), 0);
  assert.equal(run(250, .024), 0);
  assert.equal(pixelRatio(0, true, 3), 1.5);
  assert.equal(pixelRatio(1, false, 2), 1);
  assert.equal(pixelRatio(2, false, 1), .8);
});
