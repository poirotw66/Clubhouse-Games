import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameOutput, volumeFrom, volumeKey } from './mix.ts';

test('volume is clamped, preserves silence and recovers from damaged preferences', () => {
  assert.equal(volumeFrom('0'), 0);
  assert.equal(volumeFrom('25'), .25);
  assert.equal(volumeFrom('110'), 1);
  assert.equal(volumeFrom('-1'), 0);
  for (const invalid of [null, '', 'invalid', 'NaN']) assert.equal(volumeFrom(invalid), 1);
});

test('flagship voices share one output and respond to a cross-tab mute', () => {
  const target = new EventTarget();
  const scope = globalThis as unknown as Record<string, unknown>;
  const keys = ['document', 'window', 'localStorage'];
  const previous = keys.map(key => Object.getOwnPropertyDescriptor(scope, key));
  const gain = { value: 1, setTargetAtTime(value: number) { this.value = value; } };
  const graph: string[] = [];
  const ctx = {
    destination: {},
    createGain: () => ({ gain, connect() { graph.push('master'); } }),
    createDynamicsCompressor: () => ({
      threshold: {}, knee: {}, ratio: {}, attack: {}, release: {},
      connect() { graph.push('compressor'); },
    }),
  } as unknown as AudioContext;
  try {
    assert.equal(gameOutput(ctx), ctx.destination);
    const values = [{ documentElement: { dataset: { collection: '01' } } }, target, { getItem: () => '40' }];
    keys.forEach((key, index) => Object.defineProperty(scope, key, { configurable: true, value: values[index] }));
    const input = gameOutput(ctx);
    assert.equal(input, gameOutput(ctx));
    assert.deepEqual(graph, ['master', 'compressor']);
    assert.equal(gain.value, .4);
    target.dispatchEvent(Object.assign(new Event('storage'), { key: volumeKey, newValue: '0' }));
    assert.equal(gain.value, 0);
    target.dispatchEvent(Object.assign(new Event('storage'), { key: null, newValue: null }));
    assert.equal(gain.value, 1);
  } finally {
    keys.forEach((key, i) => {
      if (previous[i]) Object.defineProperty(scope, key, previous[i]);
      else delete scope[key];
    });
  }
});
