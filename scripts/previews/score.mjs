// Original 12-bar cue. Render the instruments offline so phones only decode one stream.
export function renderScore(barSeconds, duration) {
  const hz = 48000;
  const beat = barSeconds / 4;
  const channels = [new Float32Array(hz * duration), new Float32Array(hz * duration)];
  const tau = 2 * Math.PI;
  let seed = 5931;
  const noise = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2147483648 - 1;
  function note(at, length, gain, pan, voice) {
    const start = Math.round(at * hz), frames = Math.min(length * hz, channels[0].length - start);
    const left = gain * Math.sqrt((1 - pan) / 2), right = gain * Math.sqrt((1 + pan) / 2);
    for (let i = 0; i < frames; i++) {
      const sample = voice(i / hz) * Math.min(1, i / 150, (frames - i) / 1800);
      channels[0][start + i] += sample * left;
      channels[1][start + i] += sample * right;
    }
  }
  function bell(at, pitch, strength, pan) {
    const w = tau * 440 * 2 ** ((pitch - 69) / 12);
    note(at, 1.7, strength, pan, t => Math.exp(-3.6 * t) *
      (Math.sin(w*t) + .38 * Math.sin(w*2.001*t) + .26 * Math.sin(w*4.01*t) * Math.exp(-8*t)));
    note(at + beat * .75, 1.3, strength * .2, -pan, t => Math.sin(w*t) * Math.exp(-4*t));
  }
  const chords = [[38,57,62,65,69], [34,53,58,62,69], [29,53,57,60,67], [36,55,60,64,67],
    [31,55,58,62,69], [34,53,58,62,65], [38,57,62,65,69], [36,55,60,64,67],
    [34,53,58,62,69], [36,55,60,64,67], [33,57,60,64,67], [38,57,62,65,69]];
  for (const [bar, [bass, ...chord]] of chords.entries()) {
    const at = bar * barSeconds;
    const quiet = bar === 4 || bar === 6;
    const w = tau * 440 * 2 ** ((bass - 69) / 12);
    for (const [i, pitch] of chord.entries()) {
      const p = tau * 440 * 2 ** ((pitch - 69) / 12);
      note(at, 3, .073, i % 2 ? .57 : -.57, t => Math.min(1, t * 4, (3-t)*1.8) *
        (Math.sin(p*t) + .5 * Math.sin(p*1.003*t) + .25 * Math.sin(p*2*t)));
    }
    for (const n of quiet ? [0, 2] : [0, 1.5, 2, 3.5]) {
      note(at + n*beat, .5, .34, 0, t => Math.exp(-4*t) * (Math.sin(w*t) + .22*Math.sin(2*w*t)));
      if (n !== 3.5) note(at+n*beat, .43, .45, 0, t =>
        Math.sin(tau*(48*t + 2.9*(1-Math.exp(-37*t)))) * Math.exp(-9*t));
    }
    for (const [i, key] of [0, 2, 3, 1, 2, 0, 3, 2].entries()) {
      if (quiet && i % 2) continue;
      const time = at + beat * i/2;
      bell(time, chord[key] + (i === 4 || (bar >= 8 && i === 0) ? 12 : 0), i % 2 ? .095 : .17, i%2 ? -.25 : .25);
      let last = 0;
      if (!quiet) note(time, .09, .044, -.32, t => {
        const value = noise(), high = value-last;
        last = value;
        return high * Math.exp(-52*t);
      });
      if (!quiet && (i === 2 || i === 6)) note(time, .22, .21, .1,
        t => (noise() + .48*Math.sin(tau*178*t)) * Math.exp(-20*t));
    }
    if ([3,7,10].includes(bar)) {
      let low = 0;
      note(at + beat*3, beat, .25, -.18, t => (low += (noise()-low)*.12) * (t/beat)**2);
    }
  }
  [62,69,74,77].forEach((pitch,i) => bell(12*barSeconds + i*.045,pitch,.2,(i-1.5)*.36));
  const pcm = Buffer.alloc(channels[0].length * 4);
  for (let i = 0; i < channels[0].length; i++) {
    const tail = Math.min(1, (channels[0].length - i) / (hz * .5));
    for (let c=0;c<2;c++) pcm.writeInt16LE(Math.round(23500*tail*Math.tanh(channels[c][i])), i*4+c*2);
  }
  return pcm;
}
