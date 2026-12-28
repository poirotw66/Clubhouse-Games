/**
 * Pure WebAudio synthesis helpers for stadium ambience, string acoustics,
 * tactical fake-read chimes, and match-point tension cues.
 * Every helper safely no-ops if `ctx` or `output` is missing.
 */

/** @type {WeakMap<BaseAudioContext, AudioBuffer>} */
const shortNoiseCache = new WeakMap();
/** @type {WeakMap<BaseAudioContext, AudioBuffer>} */
const crowdNoiseCache = new WeakMap();

/**
 * Get or create a short white-noise buffer (~0.12s) for percussive snaps.
 * @param {BaseAudioContext} ctx
 * @returns {AudioBuffer}
 */
function getShortNoiseBuffer(ctx) {
  let buf = shortNoiseCache.get(ctx);
  if (buf) return buf;
  const length = Math.max(1, Math.ceil(ctx.sampleRate * 0.12));
  buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  shortNoiseCache.set(ctx, buf);
  return buf;
}

/**
 * Get or create a warm pink-leaning noise buffer (~1.5s) for stadium cheers.
 * @param {BaseAudioContext} ctx
 * @returns {AudioBuffer}
 */
function getCrowdNoiseBuffer(ctx) {
  let buf = crowdNoiseCache.get(ctx);
  if (buf) return buf;
  const length = Math.max(1, Math.ceil(ctx.sampleRate * 1.5));
  buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
  }
  crowdNoiseCache.set(ctx, buf);
  return buf;
}

/**
 * Crisp high-tension badminton string crack:
 * short bandpass noise burst + high resonant string ping + wooden cork knock.
 * @param {BaseAudioContext | null | undefined} ctx
 * @param {AudioNode | null | undefined} output
 * @param {number} [pitchMul=1]
 * @param {boolean} [isPerfect=false]
 * @returns {void}
 */
export function playStringSnap(ctx, output, pitchMul = 1, isPerfect = false) {
  if (!ctx || !output) return;
  const t = ctx.currentTime;
  const mul = Number.isFinite(pitchMul) ? Math.max(0.5, Math.min(3.0, pitchMul)) : 1;

  // 1. Short bandpass noise burst (string bed transient crack)
  const noise = ctx.createBufferSource();
  noise.buffer = getShortNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(Math.min(7200, (isPerfect ? 3400 : 2850) * Math.sqrt(mul)), t);
  bp.Q.value = isPerfect ? 2.6 : 2.1;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.001, t);
  noiseGain.gain.linearRampToValueAtTime(isPerfect ? 0.55 : 0.36, t + 0.003);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + (isPerfect ? 0.06 : 0.045));

  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(output);
  noise.start(t);
  noise.stop(t + 0.07);

  // 2. High resonant tension ping
  const ping = ctx.createOscillator();
  const pingGain = ctx.createGain();
  ping.type = 'triangle';
  ping.frequency.setValueAtTime(Math.min(5400, 1480 * mul), t);
  ping.frequency.exponentialRampToValueAtTime(Math.max(260, 860 * mul), t + 0.075);
  pingGain.gain.setValueAtTime(isPerfect ? 0.34 : 0.2, t);
  pingGain.gain.exponentialRampToValueAtTime(0.001, t + (isPerfect ? 0.11 : 0.075));
  ping.connect(pingGain);
  pingGain.connect(output);
  ping.start(t);
  ping.stop(t + 0.12);

  if (isPerfect) {
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(Math.min(7800, 2640 * mul), t);
    overtone.frequency.exponentialRampToValueAtTime(Math.min(6200, 1980 * mul), t + 0.09);
    overtoneGain.gain.setValueAtTime(0.18, t);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    overtone.connect(overtoneGain);
    overtoneGain.connect(output);
    overtone.start(t);
    overtone.stop(t + 0.11);
  }

  // 3. Wooden cork knock
  const cork = ctx.createOscillator();
  const corkGain = ctx.createGain();
  cork.type = 'sine';
  cork.frequency.setValueAtTime(440 * Math.min(1.5, Math.sqrt(mul)), t);
  cork.frequency.exponentialRampToValueAtTime(165, t + 0.032);
  corkGain.gain.setValueAtTime(isPerfect ? 0.42 : 0.28, t);
  corkGain.gain.exponentialRampToValueAtTime(0.001, t + 0.042);
  cork.connect(corkGain);
  corkGain.connect(output);
  cork.start(t);
  cork.stop(t + 0.05);
}

/**
 * Sharp distant overhead smash crack when the opponent strikes the shuttle.
 * @param {BaseAudioContext | null | undefined} ctx
 * @param {AudioNode | null | undefined} output
 * @param {boolean} [isHeavy=false]
 * @returns {void}
 */
export function playOpponentSmashCrack(ctx, output, isHeavy = false) {
  if (!ctx || !output) return;
  const t = ctx.currentTime;

  // Distant bandpass crack
  const noise = ctx.createBufferSource();
  noise.buffer = getShortNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(isHeavy ? 1750 : 2250, t);
  bp.Q.value = isHeavy ? 1.5 : 2.0;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.001, t);
  noiseGain.gain.linearRampToValueAtTime(isHeavy ? 0.38 : 0.24, t + 0.004);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + (isHeavy ? 0.075 : 0.05));

  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(output);
  noise.start(t);
  noise.stop(t + 0.085);

  // Overhead snap body
  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(isHeavy ? 540 : 660, t);
  body.frequency.exponentialRampToValueAtTime(isHeavy ? 130 : 210, t + 0.055);
  bodyGain.gain.setValueAtTime(isHeavy ? 0.3 : 0.18, t);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  body.connect(bodyGain);
  bodyGain.connect(output);
  body.start(t);
  body.stop(t + 0.08);

  if (isHeavy) {
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, t);
    sub.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    subGain.gain.setValueAtTime(0.28, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    sub.connect(subGain);
    subGain.connect(output);
    sub.start(t);
    sub.stop(t + 0.12);
  }
}

/**
 * Bright triumphant dual-harmonic chime when the player reads a fake shot.
 * @param {BaseAudioContext | null | undefined} ctx
 * @param {AudioNode | null | undefined} output
 * @returns {void}
 */
export function playFakeReadChime(ctx, output) {
  if (!ctx || !output) return;
  const t = ctx.currentTime;

  const notes = [
    { start: 0, base: 1046.5, harmonic: 1567.98, dur: 0.18 }, // C6 + G6
    { start: 0.058, base: 1318.51, harmonic: 2093.0, dur: 0.24 }, // E6 + C7
  ];

  for (const n of notes) {
    const t0 = t + n.start;

    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(n.base, t0);
    g1.gain.setValueAtTime(0.001, t0);
    g1.gain.linearRampToValueAtTime(0.26, t0 + 0.01);
    g1.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);
    osc1.connect(g1);
    g1.connect(output);
    osc1.start(t0);
    osc1.stop(t0 + n.dur + 0.02);

    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(n.harmonic, t0);
    g2.gain.setValueAtTime(0.001, t0);
    g2.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
    g2.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur * 0.9);
    osc2.connect(g2);
    g2.connect(output);
    osc2.start(t0);
    osc2.stop(t0 + n.dur + 0.02);
  }
}

/**
 * Warm stadium audience roar/cheer swell (bandpass-filtered noise envelope
 * with gentle modulation) for 5+ combo streaks and BO3 victories.
 * @param {BaseAudioContext | null | undefined} ctx
 * @param {AudioNode | null | undefined} output
 * @param {number} [intensity=0.6]
 * @returns {void}
 */
export function playCrowdCheer(ctx, output, intensity = 0.6) {
  if (!ctx || !output) return;
  const t = ctx.currentTime;
  const level = Number.isFinite(intensity) ? Math.max(0.1, Math.min(1.0, intensity)) : 0.6;
  const dur = 0.95 + level * 0.45;

  const src = ctx.createBufferSource();
  src.buffer = getCrowdNoiseBuffer(ctx);

  // Warm body formant + airy crowd presence
  const lowBand = ctx.createBiquadFilter();
  lowBand.type = 'bandpass';
  lowBand.frequency.setValueAtTime(680, t);
  lowBand.frequency.linearRampToValueAtTime(920, t + dur * 0.35);
  lowBand.frequency.linearRampToValueAtTime(620, t + dur);
  lowBand.Q.value = 1.1;

  const highBand = ctx.createBiquadFilter();
  highBand.type = 'bandpass';
  highBand.frequency.setValueAtTime(1750, t);
  highBand.frequency.linearRampToValueAtTime(2200, t + dur * 0.3);
  highBand.frequency.linearRampToValueAtTime(1500, t + dur);
  highBand.Q.value = 1.4;

  // Gentle modulation to evoke organic crowd roar
  const lfo = ctx.createOscillator();
  const lfoDepth = ctx.createGain();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(5.2, t);
  lfoDepth.gain.setValueAtTime(135, t);
  lfo.connect(lfoDepth);
  lfoDepth.connect(highBand.frequency);

  const lowGain = ctx.createGain();
  const highGain = ctx.createGain();
  lowGain.gain.value = 0.72;
  highGain.gain.value = 0.48;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.001, t);
  master.gain.linearRampToValueAtTime(0.24 * level, t + 0.16);
  master.gain.setValueAtTime(0.24 * level, t + 0.16 + dur * 0.22);
  master.gain.exponentialRampToValueAtTime(0.001, t + dur);

  src.connect(lowBand);
  src.connect(highBand);
  lowBand.connect(lowGain);
  highBand.connect(highGain);
  lowGain.connect(master);
  highGain.connect(master);
  master.connect(output);

  lfo.start(t);
  src.start(t);
  src.stop(t + dur + 0.03);
  lfo.stop(t + dur + 0.03);
}

/**
 * Tense deep sub-bass double-heartbeat pulse for BO3 Match Point.
 * @param {BaseAudioContext | null | undefined} ctx
 * @param {AudioNode | null | undefined} output
 * @returns {void}
 */
export function playMatchPointPulse(ctx, output) {
  if (!ctx || !output) return;
  const t = ctx.currentTime;

  const beats = [
    { offset: 0, fStart: 74, fEnd: 42, peak: 0.46, dur: 0.17 },
    { offset: 0.2, fStart: 86, fEnd: 38, peak: 0.56, dur: 0.24 },
  ];

  for (const b of beats) {
    const t0 = t + b.offset;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(b.fStart, t0);
    sub.frequency.exponentialRampToValueAtTime(b.fEnd, t0 + b.dur * 0.85);
    subGain.gain.setValueAtTime(0.001, t0);
    subGain.gain.linearRampToValueAtTime(b.peak, t0 + 0.018);
    subGain.gain.exponentialRampToValueAtTime(0.001, t0 + b.dur);
    sub.connect(subGain);
    subGain.connect(output);
    sub.start(t0);
    sub.stop(t0 + b.dur + 0.02);

    // Subtle muted harmonic so the heartbeat still reads on laptop/mobile speakers
    const warm = ctx.createOscillator();
    const warmGain = ctx.createGain();
    warm.type = 'triangle';
    warm.frequency.setValueAtTime(b.fStart * 2, t0);
    warm.frequency.exponentialRampToValueAtTime(b.fEnd * 1.8, t0 + b.dur * 0.7);
    warmGain.gain.setValueAtTime(0.001, t0);
    warmGain.gain.linearRampToValueAtTime(b.peak * 0.2, t0 + 0.015);
    warmGain.gain.exponentialRampToValueAtTime(0.001, t0 + b.dur * 0.75);
    warm.connect(warmGain);
    warmGain.connect(output);
    warm.start(t0);
    warm.stop(t0 + b.dur + 0.02);
  }
}
