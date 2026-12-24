// Procedural Web Audio Wuxia sound effects & adaptive pentatonic BGM
// (guzheng plucks, bamboo flute phrases, war drums, blade clashes, dragon boom).
// Zero external audio files — 100% offline, instant playback, mute-safe.

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

// D-Major Pentatonic (serene Jianghu / Prep) & D-Minor Pentatonic (heroic Battle / Boss)
const PREP_NOTES = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99];
const BATTLE_NOTES = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99];
const PREP_PATTERN = [0, 3, 5, 3, 4, 5, 6, 3, 1, 3, 5, 6, 7, 5, 4, 3];
const BATTLE_PATTERN = [0, 0, 3, 5, 4, 3, 2, 1, 0, 3, 5, 7, 6, 5, 4, 3];
const BOSS_PATTERN = [0, 5, 3, 5, 7, 5, 4, 3, 0, 6, 5, 7, 6, 4, 3, 2];

export function createWuxiaSfx() {
  let ctx = null;
  let muted = false;
  let bgmEnabled = true;
  let bgmMood = 'title'; // 'title' | 'prep' | 'battle' | 'boss' | 'result'
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmGain = null;
  let peakBoost = 0;
  let unlocked = false;

  function ensureCtx() {
    if (muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.24;
      bgmGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, { type = 'triangle', dur = 0.16, gain = 0.12, endFreq = null, delay = 0, dest = null } = {}) {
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
    osc.connect(g).connect(dest || c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst({ dur = 0.12, gain = 0.12, highpass = 800, lowpass = 4500, delay = 0, dest = null } = {}) {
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

    src.connect(hp).connect(lp).connect(g).connect(dest || c.destination);
    src.start(t0);
  }

  // ── Adaptive Procedural Wuxia BGM ──
  function pluckGuzheng(freq, vol = 0.16, dur = 0.45) {
    const c = ensureCtx();
    if (!c || !bgmGain) return;
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const harmonic = c.createOscillator();
    const lp = c.createBiquadFilter();
    const g = c.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 2, t0);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(4200, freq * 5.2), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.4), t0 + dur);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(lp);
    harmonic.connect(lp);
    lp.connect(g).connect(bgmGain);
    osc.start(t0);
    harmonic.start(t0);
    osc.stop(t0 + dur + 0.03);
    harmonic.stop(t0 + dur + 0.03);
  }

  function playFluteNote(freq, vol = 0.09, dur = 0.72) {
    const c = ensureCtx();
    if (!c || !bgmGain) return;
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    const g = c.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    lfo.type = 'sine';
    lfo.frequency.value = 5.2;
    lfoGain.gain.value = freq * 0.008;
    lfo.connect(lfoGain).connect(osc.frequency);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.12);
    g.gain.setValueAtTime(vol * 0.85, t0 + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g).connect(bgmGain);
    osc.start(t0);
    lfo.start(t0);
    osc.stop(t0 + dur + 0.04);
    lfo.stop(t0 + dur + 0.04);
  }

  function playWarDrum(accent = false) {
    const c = ensureCtx();
    if (!c || !bgmGain) return;
    tone(accent ? 118 : 96, {
      type: 'sine',
      dur: accent ? 0.28 : 0.19,
      gain: accent ? 0.28 : 0.16,
      endFreq: 46,
      dest: bgmGain,
    });
    if (accent) {
      noiseBurst({ dur: 0.09, gain: 0.11, highpass: 120, lowpass: 850, dest: bgmGain });
    }
  }

  function stepBgm() {
    if (muted || !bgmEnabled || !unlocked) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!ctx || ctx.state !== 'running') return;

    const boost = peakBoost > 0 ? 1.25 : 1;
    if (peakBoost > 0) peakBoost -= 1;

    const i = bgmStep % 16;
    if (bgmMood === 'title' || bgmMood === 'prep' || bgmMood === 'result') {
      const note = PREP_NOTES[PREP_PATTERN[i]];
      pluckGuzheng(note, 0.14 * boost, 0.52);
      if (i % 4 === 0) {
        pluckGuzheng(PREP_NOTES[0] * 0.5, 0.11, 0.78);
      }
      if (i === 0 || i === 8) {
        const fluteNote = i === 0 ? PREP_NOTES[5] : PREP_NOTES[6];
        playFluteNote(fluteNote, 0.08 * boost, 0.88);
      }
    } else if (bgmMood === 'battle' || bgmMood === 'boss') {
      const isBoss = bgmMood === 'boss';
      const pat = isBoss ? BOSS_PATTERN : BATTLE_PATTERN;
      const note = BATTLE_NOTES[pat[i]];
      pluckGuzheng(note, (isBoss ? 0.17 : 0.15) * boost, 0.28);

      // Driving Wuxia war drum rhythm
      if (i % 4 === 0) {
        playWarDrum(true);
        tone(isBoss ? 146.83 * 0.5 : 146.83, {
          type: 'triangle',
          dur: 0.32,
          gain: 0.09 * boost,
          dest: bgmGain,
        });
      } else if (i % 4 === 2 || (isBoss && i % 2 === 1 && i >= 12)) {
        playWarDrum(false);
      }
      if (i === 0 || i === 8 || (isBoss && i === 12)) {
        playFluteNote(BATTLE_NOTES[isBoss ? 7 : 5], 0.085 * boost, 0.56);
      }
    }
    bgmStep += 1;
  }

  function restartBgmLoop() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    if (muted || !bgmEnabled || !unlocked) return;
    if (typeof window === 'undefined') return;
    const ms = bgmMood === 'boss' ? 215 : bgmMood === 'battle' ? 245 : 395;
    bgmTimer = window.setInterval(stepBgm, ms);
  }

  function unlockAudio() {
    unlocked = true;
    if (!muted && bgmEnabled) {
      ensureCtx();
      restartBgmLoop();
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) {
        ctx.suspend().catch(() => {});
      } else if (!muted) {
        ctx.resume().catch(() => {});
      }
    });
  }

  return {
    unlockAudio,
    setMuted(flag) {
      muted = Boolean(flag);
      if (muted && bgmTimer) {
        clearInterval(bgmTimer);
        bgmTimer = null;
      } else if (!muted && bgmEnabled && unlocked) {
        ensureCtx();
        restartBgmLoop();
      }
    },
    isMuted() {
      return muted;
    },
    setBgmEnabled(flag) {
      bgmEnabled = Boolean(flag);
      if (!bgmEnabled && bgmTimer) {
        clearInterval(bgmTimer);
        bgmTimer = null;
      } else if (bgmEnabled && !muted && unlocked) {
        ensureCtx();
        restartBgmLoop();
      }
    },
    isBgmEnabled() {
      return bgmEnabled;
    },
    setBgmMood(mood) {
      const next = mood || 'prep';
      if (next === bgmMood && bgmTimer) return;
      bgmMood = next;
      bgmStep = 0;
      if (unlocked && !muted && bgmEnabled) {
        restartBgmLoop();
      }
    },
    getBgmMood() {
      return bgmMood;
    },
    pulseBgmPeak() {
      peakBoost = 6;
    },
    click() {
      unlockAudio();
      tone(523.25, { type: 'triangle', dur: 0.07, gain: 0.07, endFreq: 659.25 });
    },
    place() {
      unlockAudio();
      tone(392.0, { type: 'triangle', dur: 0.1, gain: 0.09, endFreq: 523.25 });
      tone(587.33, { type: 'sine', dur: 0.12, gain: 0.05, delay: 0.03 });
    },
    battleStart() {
      unlockAudio();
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
      peakBoost = 6;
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
