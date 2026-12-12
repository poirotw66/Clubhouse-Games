// One final stage per context. Keep game-specific envelopes and mute switches upstream.
export const volumeKey = 'clubhouse:game-volume';
const outputs = new WeakMap<BaseAudioContext, AudioNode>();

export function volumeFrom(value: string | null): number {
  if (!value?.trim()) return 1;
  const level = Number(value);
  return Number.isFinite(level) ? Math.max(0, Math.min(100, level)) / 100 : 1;
}

export function currentVolume(): number {
  try { return volumeFrom(localStorage.getItem(volumeKey)); } catch { return 1; }
}

export function gameOutput(context: BaseAudioContext, alreadyLimited = false): AudioNode {
  if (typeof document === 'undefined' || !document.documentElement.dataset.collection) {
    return context.destination;
  }
  const existing = outputs.get(context);
  if (existing) return existing;
  const master = context.createGain();
  master.gain.value = currentVolume();
  master.connect(context.destination);
  window.addEventListener('storage', (event) => {
    if (event.key === volumeKey || event.key === null) {
      master.gain.setTargetAtTime(volumeFrom(event.newValue), context.currentTime, .015);
    }
  });
  let input: AudioNode = master;
  if (!alreadyLimited && typeof context.createDynamicsCompressor === 'function') {
    // A soft knee keeps overlapping impacts and fanfares out of hard clipping.
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 5;
    compressor.attack.value = .003;
    compressor.release.value = .14;
    compressor.connect(master);
    input = compressor;
  }
  outputs.set(context, input);
  return input;
}
