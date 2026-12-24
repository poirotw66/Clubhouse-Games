// Procedural Web Audio Wuxia sound effects (guzheng plucks, blade clashes,
// dragon palm boom, crimson needle zips, Taiji chime, victory gong).
// Zero external audio files — 100% offline, instant playback, mute-safe.

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export function createWuxiaSfx() {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, { type = 'triangle', dur = 0.16, gain = 0.12, endFreq = null, delay = 0 } = {}) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst({ dur = 0.12, gain = 0.12, highpass = 800, lowpass = 4500, delay = 0 } = {}) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const frames = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, frames, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    }
    const src = c.createBufferSource();
    src.buffer = buf;

    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = highpass;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lowpass;

    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(hp).connect(lp).connect(g).connect(c.destination);
    src.start(t0);
  }

  return {
    setMuted(flag) {
      muted = Boolean(flag);
    },
    isMuted() {
      return muted;
    },
    click() {
      tone(523.25, { type: 'triangle', dur: 0.07, gain: 0.07, endFreq: 659.25 });
    },
    place() {
      tone(392.0, { type: 'triangle', dur: 0.1, gain: 0.09, endFreq: 523.25 });
      tone(587.33, { type: 'sine', dur: 0.12, gain: 0.05, delay: 0.03 });
    },
    battleStart() {
      // War drum + pentatonic guzheng sweep
      tone(110, { type: 'sine', dur: 0.42, gain: 0.22, endFreq: 55 });
      noiseBurst({ dur: 0.18, gain: 0.12, highpass: 90, lowpass: 600 });
      [0, 2, 3, 5, 7].forEach((idx, i) => {
        tone(PENTATONIC[idx], { type: 'triangle', dur: 0.24, gain: 0.07, delay: 0.06 + i * 0.055 });
      });
    },
    slash(crit = false) {
      noiseBurst({ dur: crit ? 0.16 : 0.1, gain: crit ? 0.18 : 0.11, highpass: 1400, lowpass: 7000 });
      tone(crit ? 920 : 680, { type: 'sawtooth', dur: 0.11, gain: crit ? 0.09 : 0.06, endFreq: 210 });
      if (crit) {
        tone(1280, { type: 'triangle', dur: 0.18, gain: 0.1, endFreq: 520, delay: 0.02 });
      }
    },
    dragonPalm() {
      tone(135, { type: 'sawtooth', dur: 0.34, gain: 0.18, endFreq: 48 });
      tone(260, { type: 'triangle', dur: 0.28, gain: 0.12, endFreq: 85, delay: 0.03 });
      noiseBurst({ dur: 0.26, gain: 0.16, highpass: 180, lowpass: 1800 });
    },
    needles() {
      for (let i = 0; i < 3; i++) {
        tone(1400 + i * 240, { type: 'sine', dur: 0.08, gain: 0.06, endFreq: 480, delay: i * 0.04 });
      }
      noiseBurst({ dur: 0.09, gain: 0.07, highpass: 3000, lowpass: 8500 });
    },
    guard() {
      tone(320, { type: 'square', dur: 0.16, gain: 0.08, endFreq: 190 });
      tone(640, { type: 'triangle', dur: 0.2, gain: 0.09, endFreq: 420 });
    },
    evade() {
      noiseBurst({ dur: 0.13, gain: 0.08, highpass: 1800, lowpass: 5500 });
      tone(520, { type: 'sine', dur: 0.12, gain: 0.06, endFreq: 980 });
    },
    heal() {
      [3, 5, 7].forEach((idx, i) => {
        tone(PENTATONIC[idx], { type: 'sine', dur: 0.24, gain: 0.07, delay: i * 0.05 });
      });
    },
    reflect() {
      tone(293.66, { type: 'triangle', dur: 0.22, gain: 0.11, endFreq: 587.33 });
      tone(440, { type: 'sine', dur: 0.26, gain: 0.08, endFreq: 880, delay: 0.04 });
    },
    defeatUnit() {
      tone(196, { type: 'sawtooth', dur: 0.32, gain: 0.12, endFreq: 68 });
      noiseBurst({ dur: 0.2, gain: 0.1, highpass: 220, lowpass: 1200 });
    },
    victory() {
      const notes = [392.0, 440.0, 523.25, 659.25, 783.99];
      notes.forEach((f, i) => {
        tone(f, { type: 'triangle', dur: 0.34, gain: 0.1, delay: i * 0.08 });
      });
      tone(196, { type: 'sine', dur: 0.6, gain: 0.14, delay: 0.32 });
    },
    defeat() {
      const notes = [392.0, 329.63, 293.66, 220.0];
      notes.forEach((f, i) => {
        tone(f, { type: 'triangle', dur: 0.34, gain: 0.09, delay: i * 0.11 });
      });
    },
    bondUltimate() {
      // Deep bronze gong + soaring pentatonic double-arpeggio
      tone(98, { type: 'sawtooth', dur: 0.65, gain: 0.22, endFreq: 62 });
      tone(196, { type: 'triangle', dur: 0.55, gain: 0.16, endFreq: 146.83, delay: 0.02 });
      noiseBurst({ dur: 0.32, gain: 0.18, highpass: 140, lowpass: 2400 });
      [0, 2, 4, 5, 7].forEach((idx, i) => {
        tone(PENTATONIC[idx] * 1.5, { type: 'triangle', dur: 0.28, gain: 0.09, delay: 0.06 + i * 0.045 });
      });
    },
    promote() {
      [0, 3, 5, 7].forEach((idx, i) => {
        tone(PENTATONIC[idx] * 1.25, { type: 'triangle', dur: 0.26, gain: 0.1, delay: i * 0.06 });
      });
      tone(783.99, { type: 'sine', dur: 0.42, gain: 0.11, delay: 0.24 });
    },
    stratagem() {
      tone(146.83, { type: 'sine', dur: 0.34, gain: 0.18, endFreq: 92 });
      tone(587.33, { type: 'triangle', dur: 0.24, gain: 0.09, delay: 0.05 });
      tone(880.0, { type: 'sine', dur: 0.26, gain: 0.08, delay: 0.12 });
    },
  };
}
