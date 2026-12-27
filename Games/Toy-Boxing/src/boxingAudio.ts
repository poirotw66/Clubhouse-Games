import { gameOutput } from '@clubhouse/shared/mix';
// Boxing-specific synth tones — same Web Audio approach as @clubhouse/shared/synthAudio.

type ToneType = OscillatorType;

const AudioContextCtor =
  typeof window !== 'undefined'
    ? window.AudioContext
      || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    : undefined;

let audioContext: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (!AudioContextCtor) return null;
  if (!audioContext) audioContext = new AudioContextCtor();
  if (audioContext.state === 'suspended') void audioContext.resume();
  return audioContext;
}

function playTone(
  frequency: number,
  type: ToneType,
  duration: number,
  delay = 0,
  volume = 0.08,
): void {
  const context = getContext();
  if (!context) return;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  oscillator.connect(gain);
  gain.connect(gameOutput(context));
  const start = context.currentTime + delay;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

let noiseBuffer: AudioBuffer | null = null;

function getNoiseBuffer(context: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === context.sampleRate) return noiseBuffer;
  const length = Math.floor(context.sampleRate * 0.25);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function playNoiseBurst(
  duration: number,
  filterFreq: number,
  filterType: BiquadFilterType = 'bandpass',
  volume = 0.06,
  delay = 0,
): void {
  const context = getContext();
  if (!context) return;
  const source = context.createBufferSource();
  source.buffer = getNoiseBuffer(context);
  const filter = context.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  filter.Q.value = 1.4;
  const gain = context.createGain();
  source.connect(filter);
  filter.connect(gain);
  gain.connect(gameOutput(context));
  const start = context.currentTime + delay;
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  source.start(start);
  source.stop(start + duration + 0.03);
}

/** Glove whoosh during wind-up. */
export function playWhoosh(): void {
  playNoiseBurst(0.085, 950, 'bandpass', 0.045);
  playTone(190, 'triangle', 0.09, 0, 0.035);
  playTone(280, 'sine', 0.07, 0.025, 0.025);
}

/** Impact — strength 0–1 scales punch weight, leather slap noise, and low thump. */
export function playImpact(strength = 0.5): void {
  const s = Math.max(0, Math.min(1, strength));
  const base = 130 + s * 110;
  // Tactile leather glove slap transient
  playNoiseBurst(0.065 + s * 0.045, 700 + s * 900, 'lowpass', 0.055 + s * 0.06);
  // Punch body thump
  playTone(base, 'square', 0.07 + s * 0.05, 0, 0.05 + s * 0.055);
  playTone(base * 1.55, 'triangle', 0.08 + s * 0.04, 0.015, 0.04 + s * 0.04);
  if (s > 0.6) playTone(82, 'sawtooth', 0.13, 0.008, 0.055);
}

export function playBlock(): void {
  playNoiseBurst(0.05, 1400, 'bandpass', 0.045);
  playTone(320, 'triangle', 0.05, 0, 0.05);
  playTone(220, 'square', 0.04, 0.018, 0.03);
}

export function playWrongBlock(): void {
  playNoiseBurst(0.07, 450, 'lowpass', 0.055);
  playTone(160, 'sawtooth', 0.08, 0, 0.05);
  playTone(115, 'square', 0.1, 0.04, 0.045);
}

export function playDodge(): void {
  playNoiseBurst(0.07, 2200, 'highpass', 0.035);
  playTone(540, 'sine', 0.05, 0, 0.04);
  playTone(740, 'triangle', 0.06, 0.025, 0.03);
}

/** Crisp metallic deflection chime for successful parry. */
export function playParry(): void {
  playNoiseBurst(0.045, 2800, 'highpass', 0.05);
  playTone(880, 'triangle', 0.14, 0, 0.07);
  playTone(1320, 'sine', 0.18, 0.015, 0.06);
  playTone(1760, 'sine', 0.16, 0.03, 0.04);
}

/** Championship boxing ring bell (1 ring for fight start, 2-3 rings for round end / KO). */
export function playRingBell(strikes = 1): void {
  for (let i = 0; i < strikes; i++) {
    const d = i * 0.18;
    playTone(1180, 'sine', 0.42, d, 0.08);
    playTone(1785, 'triangle', 0.34, d, 0.045);
    playTone(2370, 'sine', 0.26, d, 0.03);
  }
}

export function playStunWarn(): void {
  playTone(440, 'square', 0.06, 0, 0.05);
  playTone(330, 'square', 0.08, 0.06, 0.04);
}

/** High-impact counter punch crunch (Sakurai gameplay-core-001). */
export function playCounterCrunch(): void {
  // Explosive punch snap noise
  playNoiseBurst(0.11, 1600, 'bandpass', 0.11);
  // Deep bass transient punch
  playTone(95, 'sawtooth', 0.18, 0, 0.12);
  playTone(65, 'square', 0.22, 0.01, 0.10);
  // Mid crunch body bite
  playTone(280, 'square', 0.14, 0.02, 0.09);
  playTone(420, 'triangle', 0.10, 0.03, 0.07);
  // Sharp high crack transient
  playTone(680, 'sawtooth', 0.08, 0.01, 0.06);
}

export const playCounterHit = playCounterCrunch;


