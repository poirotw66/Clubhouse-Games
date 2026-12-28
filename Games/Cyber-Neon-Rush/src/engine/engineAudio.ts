import { gameOutput } from '@clubhouse/shared/mix';

export interface EngineAudioState {
  speed: number;
  maxSpeed: number;
  boosting: boolean;
  dashing: boolean;
  overdrive: boolean;
  slipstreaming: boolean;
  slowmo: boolean;
  paused: boolean;
}

export interface EngineAudioController {
  start(): void;
  update(state: EngineAudioState): void;
  stop(): void;
  dispose(): void;
}

type AudioContextConstructor = typeof AudioContext;
type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: AudioContextConstructor;
};

const GEAR_COUNT = 5;
const GEAR_SPAN = 1 / GEAR_COUNT;
const GEAR_HYSTERESIS = 0.03;

let sharedContext: AudioContext | null = null;
const whiteNoiseCache = new WeakMap<AudioContext, AudioBuffer>();
const pinkNoiseCache = new WeakMap<AudioContext, AudioBuffer>();

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedContext || sharedContext.state === 'closed') {
      const win = window as WindowWithWebkitAudio;
      const Ctor = window.AudioContext ?? win.webkitAudioContext;
      if (!Ctor) return null;
      sharedContext = new Ctor();
    }
    if (sharedContext.state === 'suspended') {
      void sharedContext.resume().catch(() => {
        /* Browser autoplay policy may hold resume until user gesture. */
      });
    }
    return sharedContext;
  } catch {
    return null;
  }
}

function getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = whiteNoiseCache.get(ctx);
  if (cached) return cached;

  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * 1.0));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  whiteNoiseCache.set(ctx, buffer);
  return buffer;
}

function getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = pinkNoiseCache.get(ctx);
  if (cached) return cached;

  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(512, Math.floor(sampleRate * 1.5));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    data[i] = pink * 0.055;
  }

  // Crossfade loop seam so continuous slipstream wind never clicks.
  const fadeSamples = Math.min(256, Math.floor(length / 8));
  for (let i = 0; i < fadeSamples; i++) {
    const t = i / fadeSamples;
    const tailIdx = length - fadeSamples + i;
    data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
  }

  pinkNoiseCache.set(ctx, buffer);
  return buffer;
}

function disconnectNodes(nodes: readonly (AudioNode | null | undefined)[]): void {
  for (const node of nodes) {
    if (!node) continue;
    try {
      node.disconnect();
    } catch {
      /* Already disconnected. */
    }
  }
}

function cleanupOnEnded(
  source: AudioScheduledSourceNode,
  nodes: readonly AudioNode[],
): void {
  source.onended = () => {
    disconnectNodes(nodes);
  };
}

function safeStop(source: AudioScheduledSourceNode | null): void {
  if (!source) return;
  try {
    source.stop();
  } catch {
    /* Already stopped or never started. */
  }
}

interface EngineGraph {
  ctx: AudioContext;
  oscPrimary: OscillatorNode;
  oscSecondary: OscillatorNode;
  primaryMix: GainNode;
  secondaryMix: GainNode;
  engineFilter: BiquadFilterNode;
  engineGain: GainNode;
  oscShimmer: OscillatorNode;
  shimmerFilter: BiquadFilterNode;
  shimmerGain: GainNode;
  slipNoise: AudioBufferSourceNode;
  slipFilter: BiquadFilterNode;
  slipGain: GainNode;
  masterGain: GainNode;
}

/**
 * Creates a continuous procedural cyberpunk turbine & synth-bass engine controller.
 * Lazily initializes Web Audio nodes on `start()`, smoothly tracks speed/gear/ability
 * state on `update()`, silences immediately on `paused` or `stop()`, and frees all
 * nodes on `dispose()`. Safe no-op in Node/SSR or when AudioContext is unavailable.
 */
export function createEngineAudio(): EngineAudioController {
  let graph: EngineGraph | null = null;
  let running = false;
  let disposed = false;
  let currentGear = 0;
  let lastShiftTime = -10;

  function teardownGraph(): void {
    if (!graph) return;
    const g = graph;
    graph = null;

    try {
      const now = g.ctx.currentTime;
      g.masterGain.gain.setTargetAtTime(0, now, 0.01);
    } catch {
      /* Context may already be closed. */
    }

    safeStop(g.oscPrimary);
    safeStop(g.oscSecondary);
    safeStop(g.oscShimmer);
    safeStop(g.slipNoise);

    disconnectNodes([
      g.oscPrimary,
      g.oscSecondary,
      g.primaryMix,
      g.secondaryMix,
      g.engineFilter,
      g.engineGain,
      g.oscShimmer,
      g.shimmerFilter,
      g.shimmerGain,
      g.slipNoise,
      g.slipFilter,
      g.slipGain,
      g.masterGain,
    ]);
  }

  function ensureGraph(ctx: AudioContext): EngineGraph | null {
    if (graph && graph.ctx === ctx && ctx.state !== 'closed') {
      return graph;
    }
    if (graph) {
      teardownGraph();
    }

    try {
      const now = ctx.currentTime;
      const out = gameOutput(ctx);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0, now);
      masterGain.connect(out);

      // Core dual detuned sawtooth/triangle synth-bass turbine through dynamic lowpass.
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.setValueAtTime(240, now);
      engineFilter.Q.setValueAtTime(1.8, now);

      const engineGain = ctx.createGain();
      engineGain.gain.setValueAtTime(0.03, now);
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);

      const oscPrimary = ctx.createOscillator();
      oscPrimary.type = 'sawtooth';
      oscPrimary.frequency.setValueAtTime(54, now);
      oscPrimary.detune.setValueAtTime(7, now);
      const primaryMix = ctx.createGain();
      primaryMix.gain.setValueAtTime(0.46, now);
      oscPrimary.connect(primaryMix);
      primaryMix.connect(engineFilter);

      const oscSecondary = ctx.createOscillator();
      oscSecondary.type = 'triangle';
      oscSecondary.frequency.setValueAtTime(27, now);
      oscSecondary.detune.setValueAtTime(-7, now);
      const secondaryMix = ctx.createGain();
      secondaryMix.gain.setValueAtTime(0.8, now);
      oscSecondary.connect(secondaryMix);
      secondaryMix.connect(engineFilter);

      // Overdrive harmonic shimmer voice (luminous fifth + octave above fundamental).
      const oscShimmer = ctx.createOscillator();
      oscShimmer.type = 'sine';
      oscShimmer.frequency.setValueAtTime(162, now);
      const shimmerFilter = ctx.createBiquadFilter();
      shimmerFilter.type = 'highpass';
      shimmerFilter.frequency.setValueAtTime(220, now);
      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0, now);
      oscShimmer.connect(shimmerFilter);
      shimmerFilter.connect(shimmerGain);
      shimmerGain.connect(masterGain);

      // Slipstream airy draft whoosh layer.
      const slipNoise = ctx.createBufferSource();
      slipNoise.buffer = getPinkNoiseBuffer(ctx);
      slipNoise.loop = true;
      const slipFilter = ctx.createBiquadFilter();
      slipFilter.type = 'bandpass';
      slipFilter.frequency.setValueAtTime(1000, now);
      slipFilter.Q.setValueAtTime(2.3, now);
      const slipGain = ctx.createGain();
      slipGain.gain.setValueAtTime(0, now);
      slipNoise.connect(slipFilter);
      slipFilter.connect(slipGain);
      slipGain.connect(masterGain);

      oscPrimary.start(now);
      oscSecondary.start(now);
      oscShimmer.start(now);
      slipNoise.start(now);

      graph = {
        ctx,
        oscPrimary,
        oscSecondary,
        primaryMix,
        secondaryMix,
        engineFilter,
        engineGain,
        oscShimmer,
        shimmerFilter,
        shimmerGain,
        slipNoise,
        slipFilter,
        slipGain,
        masterGain,
      };
      return graph;
    } catch {
      return null;
    }
  }

  return {
    start(): void {
      if (disposed || typeof window === 'undefined') return;
      const ctx = getAudioContext();
      if (!ctx) return;
      const g = ensureGraph(ctx);
      if (!g) return;

      running = true;
      try {
        g.masterGain.gain.setTargetAtTime(1, ctx.currentTime, 0.06);
      } catch {
        /* Ignore scheduling error if context closed unexpectedly. */
      }
    },

    update(state: EngineAudioState): void {
      if (disposed || !running || !graph) return;
      const g = graph;
      const ctx = g.ctx;
      if (ctx.state === 'closed') return;

      try {
        const now = ctx.currentTime;

        if (state.paused) {
          g.masterGain.gain.setTargetAtTime(0, now, 0.022);
          g.shimmerGain.gain.setTargetAtTime(0, now, 0.022);
          g.slipGain.gain.setTargetAtTime(0, now, 0.022);
          return;
        }

        const safeMax = Number.isFinite(state.maxSpeed) && state.maxSpeed > 0 ? state.maxSpeed : 1;
        const safeSpeed = Number.isFinite(state.speed) && state.speed > 0 ? state.speed : 0;
        const rawRatio = safeSpeed / safeMax;
        const speedNorm = clamp(rawRatio, 0, 1.45);
        const baseNorm = clamp(rawRatio, 0, 1);

        // Virtual 5-speed cyber-turbine gear shift tracking with hysteresis.
        let nextGear = currentGear;
        while (nextGear < GEAR_COUNT - 1 && baseNorm >= (nextGear + 1) * GEAR_SPAN) {
          nextGear++;
        }
        while (nextGear > 0 && baseNorm < nextGear * GEAR_SPAN - GEAR_HYSTERESIS) {
          nextGear--;
        }
        if (nextGear > currentGear && !state.slowmo) {
          lastShiftTime = now;
        }
        currentGear = nextGear;

        const gearProgress = clamp((baseNorm - currentGear * GEAR_SPAN) / GEAR_SPAN, 0, 1);
        const shiftAge = now - lastShiftTime;
        const inShift = shiftAge >= 0 && shiftAge < 0.14 && !state.slowmo;
        const shiftPitchDip = inShift ? 1 - 0.055 * (1 - shiftAge / 0.14) : 1;
        const shiftFilterBump = inShift ? 170 * Math.sin((shiftAge / 0.14) * Math.PI) : 0;

        // Smooth pitch mapping across speed, virtual gear cadence, and active states.
        const overspeedBonus = Math.max(0, speedNorm - 1) * 28;
        const basePitch = 50 + baseNorm * 66 + gearProgress * 15 + overspeedBonus;
        const boostMul = (state.boosting ? 1.15 : 1) * (state.dashing ? 1.22 : 1);
        const overdriveMul = state.overdrive ? 1.07 : 1;
        const slipMul = state.slipstreaming ? 1.04 : 1;
        const slowmoMul = state.slowmo ? 0.62 : 1;

        const primaryFreq = clamp(
          basePitch * shiftPitchDip * boostMul * overdriveMul * slipMul * slowmoMul,
          28,
          320,
        );
        const secondaryFreq = clamp(primaryFreq * 0.5, 20, 180);
        const shimmerFreq = clamp(primaryFreq * 3.0, 90, 1400);

        // Dynamic lowpass cutoff responds to speed, boost/dash surge, overdrive, and slowmo.
        const rawCutoff =
          210 +
          baseNorm * 540 +
          gearProgress * 110 +
          shiftFilterBump +
          (state.boosting ? 380 : 0) +
          (state.dashing ? 560 : 0) +
          (state.overdrive ? 320 : 0);
        const cutoff = clamp(rawCutoff * (state.slowmo ? 0.48 : 1), 120, 2400);
        const resonance = clamp(
          1.6 +
            baseNorm * 0.8 +
            (state.boosting ? 0.7 : 0) +
            (state.dashing ? 1.0 : 0) +
            (state.overdrive ? 0.6 : 0),
          1.0,
          4.8,
        );

        // Tasteful atmospheric bed (0.028 - 0.058 gain), never harsh or fatiguing.
        const engineLevel = clamp(
          0.028 +
            clamp(speedNorm, 0, 1.3) * 0.017 +
            (state.boosting ? 0.006 : 0) +
            (state.dashing ? 0.007 : 0) +
            (state.overdrive ? 0.004 : 0),
          0.028,
          0.058,
        );

        const shimmerLevel = state.overdrive ? (state.slowmo ? 0.009 : 0.014) : 0;
        const shimmerDetune = state.overdrive ? Math.sin(now * 8.5) * 14 : 0;

        const slipLevel = state.slipstreaming
          ? clamp(0.018 + baseNorm * 0.01, 0.016, 0.03)
          : state.dashing
            ? 0.01
            : state.boosting
              ? 0.006
              : 0;
        const slipCutoff = clamp(
          (780 + baseNorm * 1100 + (state.dashing ? 400 : 0)) * (state.slowmo ? 0.55 : 1),
          240,
          2600,
        );

        const freqTau = state.slowmo ? 0.09 : 0.055;
        g.masterGain.gain.setTargetAtTime(1, now, 0.045);
        g.oscPrimary.frequency.setTargetAtTime(primaryFreq, now, freqTau);
        g.oscSecondary.frequency.setTargetAtTime(secondaryFreq, now, freqTau);
        g.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
        g.engineFilter.Q.setTargetAtTime(resonance, now, 0.07);
        g.engineGain.gain.setTargetAtTime(engineLevel, now, 0.065);

        g.oscShimmer.frequency.setTargetAtTime(shimmerFreq, now, freqTau);
        g.oscShimmer.detune.setTargetAtTime(shimmerDetune, now, 0.05);
        g.shimmerGain.gain.setTargetAtTime(shimmerLevel, now, 0.08);

        g.slipFilter.frequency.setTargetAtTime(slipCutoff, now, 0.07);
        g.slipGain.gain.setTargetAtTime(slipLevel, now, 0.07);
      } catch {
        /* Ignore transient Web Audio scheduling errors. */
      }
    },

    stop(): void {
      running = false;
      if (!graph) return;
      try {
        const now = graph.ctx.currentTime;
        graph.masterGain.gain.setTargetAtTime(0, now, 0.022);
        graph.shimmerGain.gain.setTargetAtTime(0, now, 0.022);
        graph.slipGain.gain.setTargetAtTime(0, now, 0.022);
      } catch {
        /* Ignore if context is already closed. */
      }
    },

    dispose(): void {
      disposed = true;
      running = false;
      teardownGraph();
    },
  };
}

/** EMP Blast — punchy sub-bass drop + electric high-frequency sweep crackle. */
export function playEmpBlast(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const out = gameOutput(ctx);

    // Sub-bass pressure drop.
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(150, now);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.21, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.46);
    subOsc.connect(subGain);
    subGain.connect(out);
    cleanupOnEnded(subOsc, [subOsc, subGain]);
    subOsc.start(now);
    subOsc.stop(now + 0.48);

    // Mid-low electromagnetic thump.
    const bodyOsc = ctx.createOscillator();
    const bodyFilter = ctx.createBiquadFilter();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(280, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(52, now + 0.24);
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(950, now);
    bodyFilter.frequency.exponentialRampToValueAtTime(140, now + 0.25);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.11, now + 0.006);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.27);
    bodyOsc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(out);
    cleanupOnEnded(bodyOsc, [bodyOsc, bodyFilter, bodyGain]);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.29);

    // Electric high-frequency sweep crackle.
    const noise = ctx.createBufferSource();
    noise.buffer = getWhiteNoiseBuffer(ctx);
    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.Q.setValueAtTime(5.2, now);
    crackleFilter.frequency.setValueAtTime(4800, now);
    crackleFilter.frequency.exponentialRampToValueAtTime(620, now + 0.34);
    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.0001, now);
    crackleGain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    crackleGain.gain.setValueAtTime(0.035, now + 0.07);
    crackleGain.gain.linearRampToValueAtTime(0.09, now + 0.1);
    crackleGain.gain.setValueAtTime(0.025, now + 0.16);
    crackleGain.gain.linearRampToValueAtTime(0.065, now + 0.19);
    crackleGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);
    noise.connect(crackleFilter);
    crackleFilter.connect(crackleGain);
    crackleGain.connect(out);
    cleanupOnEnded(noise, [noise, crackleFilter, crackleGain]);
    noise.start(now);
    noise.stop(now + 0.38);

    // Crisp electric arc zap.
    const zapOsc = ctx.createOscillator();
    const zapGain = ctx.createGain();
    zapOsc.type = 'sawtooth';
    zapOsc.frequency.setValueAtTime(2400, now);
    zapOsc.frequency.exponentialRampToValueAtTime(420, now + 0.18);
    zapGain.gain.setValueAtTime(0.0001, now);
    zapGain.gain.linearRampToValueAtTime(0.042, now + 0.005);
    zapGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.19);
    zapOsc.connect(zapGain);
    zapGain.connect(out);
    cleanupOnEnded(zapOsc, [zapOsc, zapGain]);
    zapOsc.start(now);
    zapOsc.stop(now + 0.21);
  } catch {
    /* Ignore Web Audio errors in restricted environments. */
  }
}

/** Overdrive Start — dramatic synthwave power-up chord surge. */
export function playOverdriveStart(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const out = gameOutput(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.6, now);
    filter.frequency.setValueAtTime(260, now);
    filter.frequency.exponentialRampToValueAtTime(3600, now + 0.28);
    filter.frequency.exponentialRampToValueAtTime(1350, now + 0.78);
    filter.connect(out);

    // Synthwave D power-9th surge (D3, A3, D4, E4, A4).
    const voices: ReadonlyArray<{ freq: number; delay: number; detune: number; type: OscillatorType; peak: number }> = [
      { freq: 146.83, delay: 0.0, detune: -5, type: 'sawtooth', peak: 0.055 },
      { freq: 220.0, delay: 0.03, detune: 6, type: 'sawtooth', peak: 0.05 },
      { freq: 293.66, delay: 0.06, detune: -4, type: 'triangle', peak: 0.055 },
      { freq: 329.63, delay: 0.09, detune: 5, type: 'sawtooth', peak: 0.042 },
      { freq: 440.0, delay: 0.12, detune: -6, type: 'triangle', peak: 0.048 },
    ];

    voices.forEach((v, idx) => {
      const start = now + v.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.freq * 0.96, start);
      osc.frequency.exponentialRampToValueAtTime(v.freq, start + 0.12);
      osc.detune.setValueAtTime(v.detune, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(v.peak, start + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.78);

      osc.connect(gain);
      gain.connect(filter);
      const cleanupList: AudioNode[] = idx === voices.length - 1 ? [osc, gain, filter] : [osc, gain];
      cleanupOnEnded(osc, cleanupList);
      osc.start(start);
      osc.stop(now + 0.82);
    });

    // Ignition turbine riser.
    const riser = ctx.createOscillator();
    const riserGain = ctx.createGain();
    riser.type = 'sine';
    riser.frequency.setValueAtTime(220, now);
    riser.frequency.exponentialRampToValueAtTime(880, now + 0.28);
    riserGain.gain.setValueAtTime(0.0001, now);
    riserGain.gain.linearRampToValueAtTime(0.055, now + 0.14);
    riserGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);
    riser.connect(riserGain);
    riserGain.connect(out);
    cleanupOnEnded(riser, [riser, riserGain]);
    riser.start(now);
    riser.stop(now + 0.36);
  } catch {
    /* Ignore Web Audio errors in restricted environments. */
  }
}

/** Smash — crisp crystalline shatter + impact punch rising slightly with combo. */
export function playSmash(combo = 1): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const out = gameOutput(ctx);
    const safeCombo = Number.isFinite(combo) ? combo : 1;
    const step = clamp(Math.floor(safeCombo) - 1, 0, 12);
    const pitchMul = Math.pow(2, (step * 0.75) / 12);

    // Impact punch.
    const punchOsc = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime(175 * (1 + step * 0.025), now);
    punchOsc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    punchGain.gain.setValueAtTime(0.0001, now);
    punchGain.gain.linearRampToValueAtTime(0.16, now + 0.005);
    punchGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
    punchOsc.connect(punchGain);
    punchGain.connect(out);
    cleanupOnEnded(punchOsc, [punchOsc, punchGain]);
    punchOsc.start(now);
    punchOsc.stop(now + 0.15);

    // Crystalline shatter shards.
    const shards: ReadonlyArray<{ freq: number; delay: number; dur: number; peak: number }> = [
      { freq: 980 * pitchMul, delay: 0.0, dur: 0.13, peak: 0.065 },
      { freq: 1480 * pitchMul, delay: 0.018, dur: 0.15, peak: 0.055 },
      { freq: 2160 * pitchMul, delay: 0.036, dur: 0.17, peak: 0.048 },
    ];
    for (const shard of shards) {
      const start = now + shard.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(clamp(shard.freq, 200, 6200), start);
      osc.frequency.exponentialRampToValueAtTime(clamp(shard.freq * 1.04, 200, 6600), start + shard.dur);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(shard.peak, start + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + shard.dur);
      osc.connect(gain);
      gain.connect(out);
      cleanupOnEnded(osc, [osc, gain]);
      osc.start(start);
      osc.stop(start + shard.dur + 0.02);
    }

    // High-frequency glass transient sparkle.
    const noise = ctx.createBufferSource();
    noise.buffer = getWhiteNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(clamp(2600 * Math.sqrt(pitchMul), 2200, 5200), now);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.07, now + 0.004);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
    noise.connect(hp);
    hp.connect(noiseGain);
    noiseGain.connect(out);
    cleanupOnEnded(noise, [noise, hp, noiseGain]);
    noise.start(now);
    noise.stop(now + 0.1);
  } catch {
    /* Ignore Web Audio errors in restricted environments. */
  }
}

/** Slam — heavy kinetic thump + shockwave whoosh. */
export function playSlam(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const out = gameOutput(ctx);

    // Heavy kinetic sub-thump.
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(125, now);
    subOsc.frequency.exponentialRampToValueAtTime(30, now + 0.28);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.23, now + 0.005);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);
    subOsc.connect(subGain);
    subGain.connect(out);
    cleanupOnEnded(subOsc, [subOsc, subGain]);
    subOsc.start(now);
    subOsc.stop(now + 0.36);

    // Low mechanical impact crunch.
    const crunchOsc = ctx.createOscillator();
    const crunchFilter = ctx.createBiquadFilter();
    const crunchGain = ctx.createGain();
    crunchOsc.type = 'sawtooth';
    crunchOsc.frequency.setValueAtTime(112, now);
    crunchOsc.frequency.exponentialRampToValueAtTime(42, now + 0.15);
    crunchFilter.type = 'lowpass';
    crunchFilter.frequency.setValueAtTime(500, now);
    crunchFilter.frequency.exponentialRampToValueAtTime(95, now + 0.16);
    crunchGain.gain.setValueAtTime(0.0001, now);
    crunchGain.gain.linearRampToValueAtTime(0.095, now + 0.004);
    crunchGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);
    crunchOsc.connect(crunchFilter);
    crunchFilter.connect(crunchGain);
    crunchGain.connect(out);
    cleanupOnEnded(crunchOsc, [crunchOsc, crunchFilter, crunchGain]);
    crunchOsc.start(now);
    crunchOsc.stop(now + 0.19);

    // Outward shockwave whoosh.
    const noise = ctx.createBufferSource();
    noise.buffer = getPinkNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.6, now);
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.exponentialRampToValueAtTime(160, now + 0.36);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.14, now + 0.016);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(out);
    cleanupOnEnded(noise, [noise, bp, noiseGain]);
    noise.start(now);
    noise.stop(now + 0.4);
  } catch {
    /* Ignore Web Audio errors in restricted environments. */
  }
}

/** Ramp Launch — ascending holographic synth sweep. */
export function playRampLaunch(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const out = gameOutput(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.4, now);
    filter.frequency.setValueAtTime(580, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.3);
    filter.connect(out);

    // Primary ascending lead.
    const lead = ctx.createOscillator();
    const leadGain = ctx.createGain();
    lead.type = 'sawtooth';
    lead.frequency.setValueAtTime(240, now);
    lead.frequency.exponentialRampToValueAtTime(960, now + 0.3);
    leadGain.gain.setValueAtTime(0.0001, now);
    leadGain.gain.linearRampToValueAtTime(0.068, now + 0.03);
    leadGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);
    lead.connect(leadGain);
    leadGain.connect(filter);
    cleanupOnEnded(lead, [lead, leadGain]);
    lead.start(now);
    lead.stop(now + 0.36);

    // Fifth harmonic holographic layer.
    const fifth = ctx.createOscillator();
    const fifthGain = ctx.createGain();
    fifth.type = 'triangle';
    fifth.frequency.setValueAtTime(360, now);
    fifth.frequency.exponentialRampToValueAtTime(1440, now + 0.32);
    fifthGain.gain.setValueAtTime(0.0001, now);
    fifthGain.gain.linearRampToValueAtTime(0.05, now + 0.04);
    fifthGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);
    fifth.connect(fifthGain);
    fifthGain.connect(filter);
    cleanupOnEnded(fifth, [fifth, fifthGain, filter]);
    fifth.start(now);
    fifth.stop(now + 0.38);

    // Airy top shimmer.
    const shimmer = ctx.createOscillator();
    const shimmerGain = ctx.createGain();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(720, now + 0.04);
    shimmer.frequency.exponentialRampToValueAtTime(1920, now + 0.36);
    shimmerGain.gain.setValueAtTime(0.0001, now + 0.04);
    shimmerGain.gain.linearRampToValueAtTime(0.042, now + 0.1);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(out);
    cleanupOnEnded(shimmer, [shimmer, shimmerGain]);
    shimmer.start(now + 0.04);
    shimmer.stop(now + 0.4);
  } catch {
    /* Ignore Web Audio errors in restricted environments. */
  }
}

/** Zone Shift — sweeping portal resonance chime. */
export function playZoneShift(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const out = gameOutput(ctx);

    // Portal resonance sweep.
    const noise = ctx.createBufferSource();
    noise.buffer = getPinkNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(4.5, now);
    bp.frequency.setValueAtTime(280, now);
    bp.frequency.exponentialRampToValueAtTime(1850, now + 0.28);
    bp.frequency.exponentialRampToValueAtTime(520, now + 0.56);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.095, now + 0.12);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.58);
    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(out);
    cleanupOnEnded(noise, [noise, bp, noiseGain]);
    noise.start(now);
    noise.stop(now + 0.6);

    // Ethereal open fifth + ninth portal chimes (C5, G5, D6).
    const notes: ReadonlyArray<{ freq: number; delay: number; type: OscillatorType; peak: number }> = [
      { freq: 523.25, delay: 0.03, type: 'sine', peak: 0.055 },
      { freq: 783.99, delay: 0.09, type: 'triangle', peak: 0.048 },
      { freq: 1174.66, delay: 0.15, type: 'sine', peak: 0.042 },
    ];
    for (const note of notes) {
      const start = now + note.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(note.peak, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.44);
      osc.connect(gain);
      gain.connect(out);
      cleanupOnEnded(osc, [osc, gain]);
      osc.start(start);
      osc.stop(start + 0.46);
    }
  } catch {
    /* Ignore Web Audio errors in restricted environments. */
  }
}

/** Airstrike Warn — urgent double radar lock beep. */
export function playAirstrikeWarn(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const out = gameOutput(ctx);

    const pulses: ReadonlyArray<{ delay: number; startFreq: number; endFreq: number; dur: number; peak: number }> = [
      { delay: 0.0, startFreq: 1320, endFreq: 1320, dur: 0.075, peak: 0.085 },
      { delay: 0.13, startFreq: 1580, endFreq: 1720, dur: 0.095, peak: 0.095 },
    ];

    for (const pulse of pulses) {
      const start = now + pulse.delay;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(pulse.startFreq, start);
      if (pulse.endFreq !== pulse.startFreq) {
        osc.frequency.exponentialRampToValueAtTime(pulse.endFreq, start + pulse.dur);
      }

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(pulse.endFreq, start);
      filter.Q.setValueAtTime(2.2, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(pulse.peak, start + 0.006);
      gain.gain.setValueAtTime(pulse.peak * 0.85, start + pulse.dur - 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + pulse.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      cleanupOnEnded(osc, [osc, filter, gain]);
      osc.start(start);
      osc.stop(start + pulse.dur + 0.015);
    }
  } catch {
    /* Ignore Web Audio errors in restricted environments. */
  }
}

/** Airstrike Boom — deep plasma blast. */
export function playAirstrikeBoom(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const out = gameOutput(ctx);

    // Deep sub detonation.
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.52);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.24, now + 0.007);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.6);
    sub.connect(subGain);
    subGain.connect(out);
    cleanupOnEnded(sub, [sub, subGain]);
    sub.start(now);
    sub.stop(now + 0.62);

    // Plasma core roar.
    const roar = ctx.createOscillator();
    const roarFilter = ctx.createBiquadFilter();
    const roarGain = ctx.createGain();
    roar.type = 'sawtooth';
    roar.frequency.setValueAtTime(165, now);
    roar.frequency.exponentialRampToValueAtTime(38, now + 0.44);
    roarFilter.type = 'lowpass';
    roarFilter.Q.setValueAtTime(2.8, now);
    roarFilter.frequency.setValueAtTime(1250, now);
    roarFilter.frequency.exponentialRampToValueAtTime(110, now + 0.46);
    roarGain.gain.setValueAtTime(0.0001, now);
    roarGain.gain.linearRampToValueAtTime(0.1, now + 0.01);
    roarGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.48);
    roar.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(out);
    cleanupOnEnded(roar, [roar, roarFilter, roarGain]);
    roar.start(now);
    roar.stop(now + 0.5);

    // Plasma blast shock tail.
    const noise = ctx.createBufferSource();
    noise.buffer = getWhiteNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, now);
    lp.frequency.exponentialRampToValueAtTime(175, now + 0.56);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.58);
    noise.connect(lp);
    lp.connect(noiseGain);
    noiseGain.connect(out);
    cleanupOnEnded(noise, [noise, lp, noiseGain]);
    noise.start(now);
    noise.stop(now + 0.6);
  } catch {
    /* Ignore Web Audio errors in restricted environments. */
  }
}

/** Slipstream Ping — airy cyber-draft harmonic pulse. */
export function playSlipstreamPing(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const out = gameOutput(ctx);

    // Harmonic cyber pulse gliding E5 -> B5.
    const pulse = ctx.createOscillator();
    const pulseGain = ctx.createGain();
    pulse.type = 'sine';
    pulse.frequency.setValueAtTime(659.25, now);
    pulse.frequency.exponentialRampToValueAtTime(987.77, now + 0.14);
    pulseGain.gain.setValueAtTime(0.0001, now);
    pulseGain.gain.linearRampToValueAtTime(0.06, now + 0.014);
    pulseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
    pulse.connect(pulseGain);
    pulseGain.connect(out);
    cleanupOnEnded(pulse, [pulse, pulseGain]);
    pulse.start(now);
    pulse.stop(now + 0.24);

    // Subtle upper harmonic shimmer.
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(1318.5, now + 0.02);
    overtone.frequency.exponentialRampToValueAtTime(1975.5, now + 0.16);
    overtoneGain.gain.setValueAtTime(0.0001, now + 0.02);
    overtoneGain.gain.linearRampToValueAtTime(0.028, now + 0.04);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);
    overtone.connect(overtoneGain);
    overtoneGain.connect(out);
    cleanupOnEnded(overtone, [overtone, overtoneGain]);
    overtone.start(now + 0.02);
    overtone.stop(now + 0.22);

    // Airy draft puff.
    const noise = ctx.createBufferSource();
    noise.buffer = getPinkNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(2.8, now);
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.16);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.linearRampToValueAtTime(0.055, now + 0.02);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(out);
    cleanupOnEnded(noise, [noise, bp, noiseGain]);
    noise.start(now);
    noise.stop(now + 0.2);
  } catch {
    /* Ignore Web Audio errors in restricted environments. */
  }
}
