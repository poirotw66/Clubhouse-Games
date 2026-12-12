import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { __resetJuiceForTests, saveJuiceSettings } from './juice.ts';
import {
  countUpStat,
  formatCountedValue,
  parseStatValue,
  resolveEmphasis,
  starCountFor,
  variantParticlePreset,
} from './resultOverlayFx.ts';

afterEach(() => {
  __resetJuiceForTests();
});

describe('parseStatValue', () => {
  it('parses plain numbers and prefixed scores', () => {
    assert.equal(parseStatValue(42).kind, 'number');
    assert.equal(parseStatValue(42).value, 42);
    assert.deepEqual(parseStatValue('128'), {
      kind: 'number',
      text: '128',
      value: 128,
      prefix: '',
      suffix: '',
      decimals: 0,
    });
    const money = parseStatValue('$12');
    assert.equal(money.kind, 'number');
    assert.equal(money.value, 12);
    assert.equal(money.prefix, '$');
  });

  it('keeps non-numeric labels as text', () => {
    assert.equal(parseStatValue('經典').kind, 'text');
    assert.equal(parseStatValue('3 / 10').kind, 'text');
  });
});

describe('formatCountedValue', () => {
  it('reassembles prefix and suffix', () => {
    const parsed = parseStatValue('$12');
    assert.equal(formatCountedValue(parsed, 7), '$7');
  });
});

describe('countUpStat', () => {
  it('never crosses zero when a frame predates the animation, and restores the supplied precision', t => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame');
    t.after(() => {
      if (original) Object.defineProperty(globalThis, 'requestAnimationFrame', original);
      else Reflect.deleteProperty(globalThis, 'requestAnimationFrame');
    });
    t.mock.method(performance, 'now', () => 100);
    let frame: FrameRequestCallback;
    globalThis.requestAnimationFrame = callback => {
      frame = callback;
      return 1;
    };
    for (const [raw, initial, middle] of [[50, '0', '44'], [-40, '0', '-35'],
      ['$937.5', '$0.0', '$820.3'], ['0.125 秒', '0.00 秒', '0.11 秒']] as const) {
      const el = { textContent: String(raw), classList: { add() {}, remove() {} } } as unknown as HTMLElement;
      countUpStat(el, raw, { durationMs: 1000 });
      assert.equal(el.textContent, initial);
      frame!(84);
      assert.equal(el.textContent, initial);
      frame!(600);
      assert.equal(el.textContent, middle);
      frame!(1100);
      assert.equal(el.textContent, String(raw));
    }
  });
});

describe('variantParticlePreset', () => {
  it('maps win/lose/neutral to juice presets', () => {
    assert.equal(variantParticlePreset('win'), 'confetti');
    assert.equal(variantParticlePreset('lose'), 'dust');
    assert.equal(variantParticlePreset('neutral'), 'sparkle');
  });

  it('juice settings stay independent of parsing helpers', () => {
    saveJuiceSettings({ fx: 'off' });
    assert.equal(variantParticlePreset('win'), 'confetti');
  });
});

describe('resolveEmphasis / starCountFor', () => {
  it('detects record emphasis from badge or title', () => {
    assert.equal(resolveEmphasis({ badge: '破紀錄' }), 'record');
    assert.equal(resolveEmphasis({ title: '新高分！' }), 'record');
    assert.equal(resolveEmphasis({ title: '你贏了！' }), 'standard');
  });

  it('maps stars by variant and emphasis', () => {
    assert.equal(starCountFor('win', 'standard'), 5);
    assert.equal(starCountFor('lose', 'standard'), 1);
    assert.equal(starCountFor('neutral', 'standard'), 3);
    assert.equal(starCountFor('lose', 'record'), 5);
  });
});
