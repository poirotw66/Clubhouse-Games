// Only one silent preview may be active, and leaving the card releases its decoder.
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let active;
let timer;
const visible = new IntersectionObserver(([entry]) => {
  if (entry.target === active?.card && !entry.isIntersecting) stopPreview();
});

function stopPreview() {
  clearTimeout(timer);
  if (!active) return;
  visible.disconnect();
  const { video } = active;
  active = null;
  video.pause();
  video.removeAttribute('src');
  video.load();
  video.remove();
}

export function connectPreviews(container) {
  for (const card of container.querySelectorAll('[data-preview]')) {
    const media = card.querySelector('.flagship-media, .tile-cover, .library-art');
    card.addEventListener('pointerenter', () => {
      stopPreview();
      if (!finePointer.matches || reduced.matches || navigator.connection?.saveData ||
          document.documentElement.dataset.juiceFx !== 'full') return;
      timer = setTimeout(() => {
        if (!card.matches(':hover') || document.hidden || document.querySelector('dialog[open]')) return;
        const video = document.createElement('video');
        video.className = 'preview-loop';
        video.setAttribute('aria-hidden', 'true');
        video.muted = video.loop = video.playsInline = true;
        video.src = 'assets/previews/' + card.dataset.preview + '.webm';
        media.append(video);
        active = { card, video };
        visible.observe(card);
        video.play().then(() => video.classList.add('playing')).catch(() => {
          if (active?.video === video) stopPreview();
        });
      }, 340);
    });
    card.addEventListener('pointerleave', stopPreview);
  }
}

document.addEventListener('click', stopPreview, true);
document.addEventListener('visibilitychange', stopPreview);
window.addEventListener('pagehide', stopPreview);
window.addEventListener('clubhouse:juice-change', stopPreview);
reduced.addEventListener('change', stopPreview);

// A quiet two-note chime, enabled only by a user gesture.
const sound = document.querySelector('.sound-toggle');
const soundKey = 'clubhouse:hall-sound';
let audio;
let enabled = false;
try { enabled = localStorage.getItem(soundKey) === 'on'; } catch { /* Private storage. */ }
sound.setAttribute('aria-pressed', String(enabled));
sound.addEventListener('click', () => {
  enabled = !enabled;
  sound.setAttribute('aria-pressed', String(enabled));
  try { localStorage.setItem(soundKey, enabled ? 'on' : 'off'); } catch { /* Session only. */ }
});

function chime() {
  if (!enabled || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
  for (const [pitch, delay] of [[523.25, 0], [783.99, .055]]) {
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    const time = audio.currentTime + delay;
    tone.frequency.value = pitch;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(.038, time + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, time + .23);
    tone.connect(gain).connect(audio.destination);
    tone.start(time);
    tone.stop(time + .25);
  }
}

const screen = document.querySelector('.launch-screen');
let timeout;
function hideLaunch() {
  clearTimeout(timeout);
  screen.hidden = true;
}

window.addEventListener('pageshow', hideLaunch);
document.addEventListener('click', (event) => {
  const control = event.target.closest('a,button');
  if (!control || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  chime();
  if (!control.matches('a[data-game], #roulette-launch-btn[href]')) return;
  showLaunch(control.dataset.game || '遊戲');
});

window.addEventListener('clubhouse:launch', (event) => showLaunch(event.detail));
function showLaunch(name) {
  document.querySelector('dialog[open]')?.close();
  clearTimeout(timeout);
  screen.querySelector('span').textContent = '正在開啟 ' + name;
  screen.hidden = false;
  // Browsers can cancel a pending navigation. Never leave the page blocked.
  timeout = setTimeout(hideLaunch, 4500);
}
