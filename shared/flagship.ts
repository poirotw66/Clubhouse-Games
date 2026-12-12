export { RenderBudget } from './renderBudget.ts';
export { gameOutput } from './mix.ts';

const style = `
.club-arrival {
  position: fixed; pointer-events: none; user-select: none; z-index: 100000;
  inset: auto auto max(20px,env(safe-area-inset-bottom)) 50%; transform: translateX(-50%);
  box-sizing: border-box; width: max-content; max-width: calc(100vw - 24px);
  padding: 12px 23px 13px 18px; display: flex; align-items: center; gap: 14px;
  border: 1px solid #ffdf9c80; border-radius: 16px;
  background: linear-gradient(116deg,#392e22 0,#151b26 32%,#0c1019 88%);
  box-shadow: 0 10px 36px #02091580, inset 0 1px #ffe2bc24;
  font: 600 15px/1.4 system-ui,sans-serif; text-align: left; color: #fff6e0;
  animation: club-enter 1850ms ease-out both;
}
.club-arrival svg { width: 34px; height: 34px; flex: none; color: #f3c376 }
.club-arrival small {
  display:block; font: 700 10px/1.5 system-ui,sans-serif; letter-spacing:.18em;
  color:#f6ca85; margin-bottom:2px
}
@keyframes club-enter {
  0% { opacity:0; translate:0 10px }
  13%,80% { opacity:1; translate:0 0 }
  100% { opacity:0; translate:0 -6px }
}
html[data-collection] .club-report {
  position:relative; z-index:1; pointer-events:none;
  display:flex; gap:10px; align-items:center; justify-content:center;
  width:100%; box-sizing:border-box; margin:0 auto 8px; min-height:16px;
  font:700 11px/16px system-ui,sans-serif; letter-spacing:.13em; text-align:center;
  color:#ffdb98; text-shadow:0 1px 3px #000; white-space:nowrap;
  background:linear-gradient(to right,transparent,#ecc17c88) left center / calc(50% - 7.6em) 1px no-repeat,
    linear-gradient(to left,transparent,#ecc17c88) right center / calc(50% - 7.6em) 1px no-repeat;
}
html[data-collection] .club-report::before { content:var(--club-report) }
html[data-collection] #resultScreen .club-report { color:#784111; text-shadow:none }
html[data-collection] :is(.result-overlay__card,.clubhouse-result-overlay__card,#game-over,#ck-result,#ck-report,
  #resultScreen .card,#resultWrap #result,.bt-review-panel,.finch-final,#practice-result,.kart-report) {
  outline:1px solid #f8c67980; outline-offset:-1px;
  box-shadow:inset 0 1px 0 #ffedc357,0 12px 42px #02050eb0;
}
html[data-collection] :is(.result-overlay__primary,.clubhouse-result-overlay__primary,
  #ck-retry,#ck-next,#retryBtn,#restart-btn,.club-primary,.finch-final .finch-gold) {
  background:linear-gradient(135deg,#ffe6ad,#efb964); color:#19150f; text-shadow:none;
}
html[data-collection] :is(.result-overlay__primary,.clubhouse-result-overlay__primary,
  #ck-retry,#ck-next,#retryBtn,#restart-btn,.club-primary,.finch-final .finch-gold):focus-visible {
  outline:3px solid white; outline-offset:3px;
}
@media (pointer:coarse), (max-width:700px) {
  html[data-collection] .clubhouse-back-to-menu__btn,
  html[data-collection] :is(#backlink, .back-to-menu, .mode-chip, .orbit-start, .bj-table-mark button, #practiceBtn, #titleGuideToggle) {
    min-height:44px; touch-action:manipulation;
  }
  html[data-collection="02"] button.chip { min-height:44px }
  html[data-collection="03"] nav.back-to-menu-nav a { min-height:44px }
  html[data-collection="10"] .back-to-menu { min-width:44px }
  html[data-collection] :is(.result-overlay,.clubhouse-result-overlay) {
    backdrop-filter:none; -webkit-backdrop-filter:none; background:#040911e8;
  }
  html[data-collection] :is(.result-overlay__rays,.clubhouse-result-overlay__rays,
    .result-overlay__aurora,.clubhouse-result-overlay__aurora) { display:none }
  html[data-collection] :is(.result-overlay__stage,.clubhouse-result-overlay__stage) {
    max-height:calc(100dvh - 24px); overflow-y:auto; overscroll-behavior:contain; touch-action:pan-y;
  }
  html[data-collection] :is(.result-overlay__btn,.clubhouse-result-overlay__btn,#ck-result button,
    #resultScreen button,#resultWrap button,#game-over button,.finch-final button,.kart-report button) {
    min-height:44px; touch-action:manipulation;
  }
}
@media (max-height: 440px) {
  html[data-collection] .club-report { margin-bottom:3px }
  .club-arrival { padding:6px 14px; bottom:8px }
}`;

export function presentGame(edition: string, name: string, feature: string, embedded = false): void {
  const root = document.documentElement;
  root.dataset.collection = edition;
  root.style.setProperty('--club-report', JSON.stringify('◆　' + edition + '　／　賽後戰報　◆'));
  const sheet = document.createElement('style');
  sheet.textContent = style;
  document.head.append(sheet);
  if (embedded || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    if (JSON.parse(localStorage.getItem('clubhouse:juice') || '{}')?.fx === 'off') return;
  } catch { /* Ignore malformed settings. */ }

  // Never gate gameplay or steal focus. The first action passes straight through.
  const badge = document.createElement('aside');
  badge.className = 'club-arrival';
  badge.setAttribute('aria-hidden', 'true');
  badge.innerHTML = '<svg aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 10l6 14h16l6-14-8 5-6-9-6 9zM10 28h16"/><path d="M18 14l2 3-2 3-2-3z" fill="currentColor"/></svg><div><small></small><span></span></div>';
  badge.querySelector('small')!.textContent = 'CLUBHOUSE  /  ' + edition;
  badge.querySelector('span')!.textContent = name + '　·　' + feature;
  document.body.append(badge);
  const controller = new AbortController();
  function dismiss() {
    badge.remove();
    controller.abort();
    clearTimeout(timeout);
  }
  const timeout = window.setTimeout(dismiss, 2200);
  for (const event of ['pointerdown', 'keydown', 'wheel', 'pagehide']) {
    window.addEventListener(event, dismiss, { capture: true, passive: true, signal: controller.signal });
  }
  badge.addEventListener('animationend', dismiss, { signal: controller.signal });
}
