
const UI = (() => {
  const U = {
    ctx: null, s: 3, insetTop: 0, goldShown: 0, hurt: 0, coins: [], msg: null, hover: null, menu: null, armed: null, idle: 99, mx: -1, my: -1, inside: false,
    btns: [], hotBtn: null, press: null, gp: { sel: -1, t: 0, prev: [] , active: false }, goldBump: 0, deny: 0, hintT: 0, titleT: 0, rangeMesh: null, padMesh: null, soundRect: null, cmdRect: null, manual: false, moved: 99, focus: 0, slainBump: 0, lastSlain: 0,
    touch: false, ptrs: new Map(), gest: null, lastTap: { t: -9, x: 0, y: 0 }, waveRect: null, followRect: null, menuRect: null, statsRect: null, wake: null, panning: false,
    hud: [], tips: [], tip: null, keys: new Set(), sndArmed: false, vvT: 0, vvN: 0, dom: null,
  };
  const COLR = {
    bg: 'rgba(13,11,18,0.90)', bgTop: 'rgba(26,21,29,0.92)', bgBot: 'rgba(10,9,15,0.95)',
    bg2: 'rgba(34,25,29,0.96)', bg2Top: 'rgba(46,32,33,0.96)', bg2Bot: 'rgba(18,14,22,0.97)',
    bd: '#9b7543', bdHi: '#f4c062', bdDim: '#473c32',
    tx: '#f5ead6', dim: '#afa391', amber: '#f4c266', ember: '#ff782c', crimson: '#ff4824',
    cold: '#8fc7ff', red: '#eb563c', dark: '#09080e', ok: '#a6dc8d', brass: '#d99e46',
  };
  const _pv = new THREE.Vector3(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
  function proj(x, y, z) { _pv.set(x, y, z).project(R.cam); return { x: (_pv.x * .5 + .5) * R.dw, y: (1 - (_pv.y * .5 + .5)) * R.dh }; }
  U.proj = proj;
  U.playerActive = () => U.manual;
  U.setManual = on => { U.manual = !!on; if (!on) { U.menu = null; U.armed = null; } };
  U.banner = (text, dur, big) => { U.msg = { text, t: 0, dur, big }; };
  U.ping = (x, y, z, byPlayer) => {
    fxTimed(4, x, y + .12, z, 5.4, 5.4, byPlayer ? 1.1 : 1.7, byPlayer ? 1.55 : 1.15, byPlayer ? 2.0 : .48, .82, .58, { ground: true });
    fxTimed(4, x, y + .14, z, 3.0, 3.0, byPlayer ? 1.6 : 2.2, byPlayer ? 2.0 : 1.5, byPlayer ? 2.4 : .7, .7, .32, { ground: true });
    fxEmbers(x, y + .25, z, byPlayer ? 8 : 5, .75, byPlayer ? .7 : 1.1, byPlayer ? .85 : .55, byPlayer ? 1.2 : .16);
  };
  U.closeMenu = () => { U.menu = null; U.armed = null; };
  U.coinFrom = (x, y, z, value) => {
    if (U.coins.length > 70) { U.goldShown += value; return; }
    const p = proj(x, y, z); U.coins.push({ sx: p.x, sy: p.y, t: 0, T: rr(.55, .8), value, cx: p.x + rr(-60, 60) * U.s, cy: p.y - rr(30, 70) * U.s });
  };

  function glowDot(cx, cy, r, col0, col1) {
    const c = U.ctx, g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, col0);
    g.addColorStop(1, col1 || 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  function plate(x, y, w, h, o = {}) {
    const c = U.ctx, s = U.s; x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    // Soft grounded drop shadow
    c.fillStyle = 'rgba(2,2,6,0.52)';
    c.fillRect(x + s, y + 2 * s, w - s, h - s);
    if (o.glow) {
      c.save();
      c.shadowColor = o.glow;
      c.shadowBlur = Math.max(8, 5 * s);
      c.fillStyle = o.bd || COLR.bd;
      c.fillRect(x + s, y, w - 2 * s, h);
      c.fillRect(x, y + s, w, h - 2 * s);
      c.restore();
    }
    // Outer chamfered gilded brass border
    c.fillStyle = o.bd || COLR.bd;
    c.fillRect(x + s, y, w - 2 * s, h);
    c.fillRect(x, y + s, w, h - 2 * s);
    // Frosted volcanic obsidian vertical gradient body
    if (o.bg) {
      c.fillStyle = o.bg;
    } else {
      const grd = c.createLinearGradient(0, y + s, 0, y + h - s);
      grd.addColorStop(0, o.hot ? COLR.bg2Top : COLR.bgTop);
      grd.addColorStop(1, o.hot ? COLR.bg2Bot : COLR.bgBot);
      c.fillStyle = grd;
    }
    c.fillRect(x + 2 * s, y + s, w - 4 * s, h - 2 * s);
    c.fillRect(x + s, y + 2 * s, w - 2 * s, h - 4 * s);
    // Top specular brass sheen & warm molten bottom rim
    c.fillStyle = o.hi || (o.hot ? 'rgba(255,232,174,0.28)' : 'rgba(255,224,158,0.16)');
    c.fillRect(x + 2 * s, y + s, w - 4 * s, s);
    c.fillStyle = o.under || 'rgba(255,104,34,0.15)';
    c.fillRect(x + 2 * s, y + h - 2 * s, w - 4 * s, s);
    // Subtle forged brass corner rivets on medium+ plates
    if (w >= 14 * s && h >= 10 * s && o.rivets !== false) {
      c.fillStyle = o.bd === COLR.bdHi || o.hot ? 'rgba(255,234,178,0.72)' : 'rgba(232,176,74,0.45)';
      c.fillRect(x + 2 * s, y + 2 * s, s, s);
      c.fillRect(x + w - 3 * s, y + 2 * s, s, s);
      c.fillRect(x + 2 * s, y + h - 3 * s, s, s);
      c.fillRect(x + w - 3 * s, y + h - 3 * s, s, s);
    }
  }
  function text(str, x, y, col, o) { return PX.text(U.ctx, str, x, y, U.s, col || COLR.tx, o); }
  const tw = str => PX.measure(str) * U.s;

  function isDomUi(target) {
    return !!(target && target.closest && target.closest('[data-ck-ui="1"]'));
  }
  function domRect(id) {
    const el = document.getElementById(id);
    if (!el || el.hidden) return null;
    const r = el.getBoundingClientRect();
    if (!r || (r.width <= 0 && r.height <= 0)) return null;
    const dpr = R.dpr || 1;
    return { left: r.left * dpr, top: r.top * dpr, right: r.right * dpr, bottom: r.bottom * dpr, width: r.width * dpr, height: r.height * dpr };
  }
  function setBiomeMenuOpen(open) {
    if (!U.dom || !U.dom.biomeBtn || !U.dom.biomeMenu) return;
    U.dom.biomeMenu.hidden = !open;
    U.dom.biomeBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function setGuideOpen(open) {
    if (!U.dom || !U.dom.modalBackdrop) return;
    if (open) { setBiomeMenuOpen(false); U.closeMenu(); U.keys.clear(); U.dropTouches(); }
    U.dom.modalBackdrop.hidden = !open;
    if (open && U.dom.modalClose) U.dom.modalClose.focus({ preventScroll: true });
    else if (!open && U.dom.guideBtn) U.dom.guideBtn.focus({ preventScroll: true });
  }
  function isGuideOpen() {
    return !!(U.dom && U.dom.modalBackdrop && !U.dom.modalBackdrop.hidden);
  }
  U.isGuideOpen = isGuideOpen;
  function isBiomeMenuOpen() {
    return !!(U.dom && U.dom.biomeMenu && !U.dom.biomeMenu.hidden);
  }
  U.closeOverlay = () => {
    if (isGuideOpen()) { setGuideOpen(false); return true; }
    if (isBiomeMenuOpen()) { setBiomeMenuOpen(false); return true; }
    return false;
  };
  U.syncBiome = () => {
    if (!U.dom || !G.B || !G.B.bio) return;
    const key = G.B.bio.key;
    const info = I18N.biomes[key];
    if (U.dom.biomeLabel) U.dom.biomeLabel.textContent = info ? info.name : G.B.bio.name;
    if (U.dom.biomeDot && info) {
      U.dom.biomeDot.style.background = info.swatch;
      U.dom.biomeDot.style.color = info.swatch;
    }
    for (const item of U.dom.biomeItems) {
      item.setAttribute('aria-selected', item.dataset.biome === key ? 'true' : 'false');
    }
  };

  function initDomControls() {
    const biomeBtn = document.getElementById('ck-biome-btn');
    const biomeMenu = document.getElementById('ck-biome-menu');
    const biomeLabel = document.getElementById('ck-biome-label');
    const biomeDot = document.getElementById('ck-biome-dot');
    const guideBtn = document.getElementById('ck-guide-btn');
    const modalBackdrop = document.getElementById('ck-modal-backdrop');
    const modalClose = document.getElementById('ck-modal-close');
    const biomeItems = biomeMenu ? [...biomeMenu.querySelectorAll('.ck-biome-item')] : [];
    U.dom = { biomeBtn, biomeMenu, biomeLabel, biomeDot, guideBtn, modalBackdrop, modalClose, biomeItems };

    if (biomeBtn && biomeMenu) {
      biomeBtn.addEventListener('click', () => {
        audioGesture();
        setBiomeMenuOpen(biomeMenu.hidden);
      });
      for (const item of biomeItems) {
        item.addEventListener('click', () => {
          const key = item.dataset.biome;
          setBiomeMenuOpen(false);
          if (key) switchBiome(key);
        });
      }
    }
    if (guideBtn && modalBackdrop) {
      guideBtn.addEventListener('click', () => {
        audioGesture();
        setGuideOpen(modalBackdrop.hidden);
      });
    }
    if (modalClose) {
      modalClose.addEventListener('click', () => setGuideOpen(false));
    }
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', e => {
        if (e.target === modalBackdrop) setGuideOpen(false);
      });
    }
  }

  const result = document.getElementById('ck-result');
  U.resultOpen = () => result.open || Expedition.isOpen();
  U.showDefeat = () => {
    if (result.open) return;
    U.keys.clear(); U.dropTouches(); setBiomeMenuOpen(false);
    const most = Object.entries(G.leakTypes).sort((a, b) => b[1] - a[1])[0];
    document.getElementById('ck-score').textContent =
      G.B.bio.name + ' · 第 ' + waveNumber() + ' 波 · 最佳第 ' + G.best + ' 波';
    const [name, tip] = most && I18N.monsters[most[0]] || [];
    document.getElementById('ck-loss').textContent =
      '本圖共有 ' + G.leaks + ' 名敵人突破防線。' +
      (name ? name + '造成最多損失，扣除 ' + most[1] + ' 點生命。' + (tip || '') : '');
    result.showModal();
  };
  function initUI() {
    Expedition.init(() => {
      audioGesture();
      setBiomeMenuOpen(false);
      U.closeMenu();
      U.keys.clear();
      U.dropTouches();
    });
    result.addEventListener('cancel', e => e.preventDefault());
    document.getElementById('ck-retry').onclick = () => {
      result.close();
      switchBiome(G.B.bio.key, true);
    };
    document.getElementById('ck-watch').onclick = () => {
      result.close();
      U.setManual(false);
      advanceAfterDefeat();
    };
    const cv = document.getElementById('hud'); U.ctx = cv.getContext('2d'); U.ctx.imageSmoothingEnabled = false;
    initDomControls();
    const mk = (seg, col) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((seg + 1) * 6), 3)); const idx = [];
      for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 6; m.seg = seg; R.scene.add(m); return m;
    };
    U.rangeMesh = mk(96, new THREE.Color(1.5, 1.15, .6)); U.padMesh = mk(40, new THREE.Color(2.2, 1.7, .9));
    U.touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    const D = () => R.dpr || 1, pos = e => [e.clientX * D(), e.clientY * D()];
    window.addEventListener('pointerdown', e => {
      if (isDomUi(e.target)) { U.dropTouches(); return; }
      if (isBiomeMenuOpen()) setBiomeMenuOpen(false);
      const [x, y] = pos(e); U.touch = e.pointerType !== 'mouse'; U.mx = x; U.my = y; U.inside = true; U.gp.active = false; U.moved = 0;
      U.ptrs.set(e.pointerId, { x, y, x0: x, y0: y });
      audioGesture();
      CAM.za = null;
      if (U.ptrs.size === 1) { const b = btnAt(x, y); U.gest = { mode: 'tap', hud: !!b || hudAt(x, y), btn: b }; U.press = b ? b.id : null; }
      else if (U.ptrs.size === 2) { const [a, b] = [...U.ptrs.values()]; U.gest = { mode: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; U.press = null; }
      e.preventDefault();
    }, { passive: false });
    window.addEventListener('pointermove', e => {
      if (isDomUi(e.target) && !U.ptrs.size) { U.inside = false; return; }
      const [x, y] = pos(e), p = U.ptrs.get(e.pointerId);
      if (e.pointerType === 'mouse' || p) { U.mx = x; U.my = y; U.inside = true; U.moved = 0; U.gp.active = false; }
      if (!p) return;
      const g = U.gest;
      if (g && g.mode === 'pinch' && U.ptrs.size >= 2) {
        p.x = x; p.y = y; const [a, b] = [...U.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        camPan(cx - g.cx, cy - g.cy); camZoomAt(d / g.d, cx, cy); g.d = d; g.cx = cx; g.cy = cy; return;
      }
      if (g && g.mode === 'tap' && !g.hud && Math.hypot(x - p.x0, y - p.y0) > (U.touch ? 10 : 6) * D()) { g.mode = 'pan'; U.press = null; }
      if (g && g.mode === 'pan') camPan(x - p.x, y - p.y);
      p.x = x; p.y = y;
    });
    const up = e => {
      if (isDomUi(e.target) && !U.ptrs.size) return;
      const p = U.ptrs.get(e.pointerId); if (!p) return; U.ptrs.delete(e.pointerId); audioGesture(); U.keepAwake();
      const g = U.gest;
      if (U.ptrs.size === 0) { if (g && g.mode === 'tap' && e.type === 'pointerup') onTap(p.x, p.y, g.btn); U.gest = null; U.press = null; if (U.touch) U.inside = false; }
      else if (g && g.mode === 'pinch') U.gest = { mode: 'pan' };
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    window.addEventListener('pointerleave', () => { if (!U.ptrs.size) U.inside = false; });
    document.addEventListener('mouseleave', () => { if (!U.ptrs.size) U.inside = false; });
    window.addEventListener('wheel', e => {
      if (isDomUi(e.target) || isGuideOpen()) return;
      const [x, y] = pos(e), d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; camZoomTo(camZoomNow() * Math.exp(-clamp(d, -160, 160) * (e.ctrlKey ? .012 : .0024)), x, y, 16); e.preventDefault();
    }, { passive: false });
    const stop = e => { if (isDomUi(e.target)) return; if (e.cancelable) e.preventDefault(); };
    for (const ev of ['touchmove', 'touchcancel', 'dblclick', 'gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, stop, { passive: false });
    document.addEventListener('touchstart', e => {
      if (isDomUi(e.target)) return;
      stop(e); const n = e.touches.length;
      if (n < U.ptrs.size) { const keys = [...U.ptrs.keys()]; for (let i = 0; i < keys.length - n; i++) U.ptrs.delete(keys[i]); if (U.ptrs.size <= 1) { const p = [...U.ptrs.values()][0]; U.gest = p ? { mode: 'tap', hud: !!btnAt(p.x, p.y) || hudAt(p.x, p.y) } : null; } }
    }, { passive: false });
    document.addEventListener('touchend', e => { if (isDomUi(e.target)) return; audioGesture(); stop(e); if (!e.touches.length && U.ptrs.size) setTimeout(() => { if (U.ptrs.size) U.dropTouches(); }, 80); }, { passive: false });
    if (window.visualViewport) for (const ev of ['resize', 'scroll']) window.visualViewport.addEventListener(ev, fixPageZoom);
    try { if (localStorage.getItem('cinderwatch.muted') === '1') AU.muted = true; G.best = +localStorage.getItem('cinderwatch.best') || 0; } catch (e) {}
    window.addEventListener('keyup', e => { U.keys.delete(e.code); });
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
      if (U.resultOpen()) return;
      const k = e.key;
      if (k === 'Escape') {
        if (U.closeOverlay()) { e.preventDefault(); return; }
        U.closeMenu();
        return;
      }
      if (isGuideOpen()) return;
      if (PAN[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) { U.keys.add(e.code); e.preventDefault(); }
      if (e.repeat) return; audioGesture(); U.keepAwake(); U.touch = false;
      if (k >= '1' && k <= '4') { pickKind(TOWER_KINDS[+k - 1]); e.preventDefault(); }
      else if (k === ' ' || k === 'Enter') { if (isDomUi(document.activeElement)) return; callWave(); e.preventDefault(); }
      else if (k === 'u' || k === 'U') { const t = (U.menu && U.menu.tower) || (U.hover && U.hover.tower); if (t) { touchInput(); doUpgrade(t); } }
      else if (k === 'x' || k === 'X' || k === 'Delete' || k === 'Backspace') { const t = U.menu && U.menu.tower; if (t) { touchInput(); if (U.menu.sellArm) doSell(t); else { U.menu.sellArm = true; sfx('uiHover', t.x, t.z, .8); } } }
      else if (k === 'p' || k === 'P') { togglePause(); }
      else if (k === 'Tab' && !isDomUi(document.activeElement)) { cycleSpeed(); e.preventDefault(); }
      else if (k === '0') { camReset(); }
      else if (k === 'm' || k === 'M') { setMute(!AU.muted); }
      else if (k === '+' || k === '=') { camZoomBy(1.4); }
      else if (k === '-' || k === '_') { camZoomBy(1 / 1.4); }
      else if (k === 'c' || k === 'C') { toggleCommand(); }
      else if (k === 'f' || k === 'F' || k === 'Home') { camReset(); }
    });
  }
  const PAN = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], KeyA: [1, 0], KeyD: [-1, 0], KeyW: [0, 1], KeyS: [0, -1] };
  function togglePause() { G.paused = !G.paused; sfx('uiClick', CAM.x, CAM.z, .6); }
  function cycleSpeed() { G.speed = G.speed % 3 + 1; sfx('uiClick', CAM.x, CAM.z, .6); }
  function soundTap() { if (AU.ready && U.sndArmed) setMute(!AU.muted); }
  U.sawMonster = type => { if (G.seen[type]) return; G.seen[type] = 1; if (MON[type].tip && U.tips.length < 4) U.tips.push(type); };
  U.keepAwake = () => { try { if (navigator.wakeLock && !document.hidden && (!U.wake || U.wake.released)) navigator.wakeLock.request('screen').then(w => { U.wake = w; }, () => {}); } catch (e) {} };
  U.dropTouches = () => { U.ptrs.clear(); U.gest = null; U.press = null; if (U.touch) U.inside = false; };
  function fixPageZoom() {
    const vv = window.visualViewport, m = document.getElementById('vp'); if (!vv || !m || Math.abs(vv.scale - 1) < .02) { U.vvN = 0; return; }
    const now = performance.now(); if (now - U.vvT < 250 || U.vvN > 12) return; U.vvT = now; U.vvN++;
    const c = 'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';
    m.setAttribute('content', c + ',shrink-to-fit=no'); setTimeout(() => { m.setAttribute('content', c); try { window.scrollTo(0, 0); } catch (e) {} resizeRenderer(); }, 40);
  }
  function setMute(b) { AU.setMuted(b); try { localStorage.setItem('cinderwatch.muted', b ? '1' : '0'); } catch (e) {} }
  function fullscreenOK() { const d = document; return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled) && !(window.navigator.standalone); }
  function isFull() { const d = document; return !!(d.fullscreenElement || d.webkitFullscreenElement); }
  function toggleFull() {
    const d = document, el = d.documentElement;
    try { if (isFull()) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else { const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); } } catch (e) {}
  }
  function buzz(p) { if (U.touch && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }
  function inRect(r, x, y, min = 0) {
    if (!r) return false; const m = min * (R.dpr || 1), mw = Math.max(0, m - r.w) / 2, mh = Math.max(0, m - r.h) / 2;
    return x >= r.x - mw && x <= r.x + r.w + mw && y >= r.y - mh && y <= r.y + r.h + mh;
  }
  function btnAt(x, y) { const m = U.touch ? 44 : 0; for (const b of U.btns) if (inRect(b, x, y, m)) return b; for (const b of U.hud) if (inRect(b, x, y, m)) return b; return null; }
  function hudAt(x, y) { return inRect(U.menuRect, x, y, 0); }
  function callWave() { if (G.expedition) { Expedition.launch(); return; } touchInput(); if (callWaveEarly()) { sfx('uiClick', CAM.x, CAM.z, .8); buzz(10); } else sfx('uiDeny', CAM.x, CAM.z, .5); }
  function audioGesture() { if (!AU.ready) AU.unlock(); }
  function touchInput() { U.idle = 0; U.manual = true; }
  function toggleCommand() { if (G.expedition) { Expedition.openMap(); return; } U.setManual(!U.manual); U.idle = 0; sfx('uiClick', CAM.x, CAM.z, .8); }
  function deny() { U.deny = 1; sfx('uiDeny', CAM.x, CAM.z, .6); buzz([18, 40, 18]); }
  function doBuild(pad, kind) { touchInput(); if (buildTower(pad, kind, true)) { sfx('uiClick', pad.x, pad.z, .8); buzz(12); U.menu = null; U.armed = null; return true; } deny(); return false; }
  function doUpgrade(t) { if (upgradeTower(t, true)) { sfx('uiClick', t.x, t.z, .8); buzz(12); U.menu = null; return true; } deny(); return false; }
  function doSell(t) { if (sellTower(t)) { U.menu = null; return true; } return false; }
  function pickKind(kind) {
    touchInput();
    if (U.menu && U.menu.pad && !U.menu.pad.tower) { doBuild(U.menu.pad, kind); return; }
    if (U.hover && !U.hover.tower) { doBuild(U.hover.pad, kind); return; }
    if (U.gp.active && U.gp.sel >= 0 && !G.B.pads[U.gp.sel].tower) { doBuild(G.B.pads[U.gp.sel], kind); return; }
    U.armed = U.armed === kind ? null : kind; U.menu = null; sfx('uiHover', CAM.x, CAM.z, .7);
  }
  function pickPad(mx, my) {
    if (!G.B || G.phase !== 'play') return null;
    const cam = R.cam; _o.set(mx / R.dw * 2 - 1, 1 - my / R.dh * 2, -1).unproject(cam); cam.getWorldDirection(_d);
    let best = null, bd = 1e9; const slop = U.touch ? clamp(24 * (R.viewW || 40) / (R.cssW || 800), 1.55, 2.3) : 1.55;
    for (const pad of G.B.pads) {
      const top = pad.tower ? Math.min(3.4, pad.tower.mounts ? pad.tower.mounts.top : 2) : .1;
      for (let h = 0; h <= top; h += .6) {
        const t = (pad.y + h - _o.y) / _d.y, x = _o.x + _d.x * t, z = _o.z + _d.z * t, d = Math.hypot(x - pad.x, z - pad.z), r = h === 0 ? slop : slop - .55;
        if (d < r && d + h * .01 < bd) { bd = d; best = pad; }
      }
    }
    return best ? { pad: best, tower: best.tower } : null;
  }
  function onTap(x, y, held) {
    const now = performance.now();
    const b = held && inRect(held, x, y, U.touch ? 44 : 8) ? held : btnAt(x, y); if (b) { if (!b.hud) touchInput(); b.fn(); return; }
    if (inRect(U.menuRect, x, y, 0)) return;
    const h = pickPad(x, y);
    if (h) {
      touchInput(); U.lastTap.t = -9;
      if (!h.tower && U.armed) { doBuild(h.pad, U.armed); return; }
      if (U.menu && U.menu.pad === h.pad) { U.menu = null; return; }
      U.menu = { pad: h.pad, tower: h.tower, t: 0, focus: 0, sel: null, sellArm: false }; U.armed = null; sfx('uiHover', h.pad.x, h.pad.z, .9); buzz(6); return;
    }
    if (U.menu || U.armed) { U.menu = null; U.armed = null; U.lastTap.t = -9; return; }
    if (now - U.lastTap.t < 330 && Math.hypot(x - U.lastTap.x, y - U.lastTap.y) < 40 * (R.dpr || 1)) { U.lastTap.t = -9; if (CAM.man && CAM.mzoom > 1.3) camReset(); else camZoomTo(Math.max(1.9, (CAM.man ? CAM.mzoom : CAM.zoom) * 1.6), x, y); }
    else { U.lastTap.t = now; U.lastTap.x = x; U.lastTap.y = y; }
  }
  function setRing(mesh, cx, cz, radius, width) {
    const P = mesh.geometry.attributes.position, a = P.array, H = G.B.heightAt, n = mesh.seg;
    for (let i = 0; i <= n; i++) { const t = i / n * TAU, c = Math.cos(t), s = Math.sin(t); for (let k = 0; k < 2; k++) { const r = radius + (k ? width : 0), x = cx + c * r, z = cz + s * r, o = (i * 2 + k) * 3; a[o] = x; a[o + 1] = H(x, z) + .1; a[o + 2] = z; } }
    P.needsUpdate = true; mesh.visible = true;
  }
  function pollGamepad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; let gp = null; for (const p of pads) if (p && p.connected) { gp = p; break; }
    if (!gp || !G.B || G.phase !== 'play') return;
    const st = U.gp, b = i => !!(gp.buttons[i] && gp.buttons[i].pressed), was = i => !!st.prev[i], hit = i => b(i) && !was(i);
    let ax = (Math.abs(gp.axes[0]) > .5 ? Math.sign(gp.axes[0]) : 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), ay = (Math.abs(gp.axes[1]) > .5 ? Math.sign(gp.axes[1]) : 0) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    st.t -= dt;
    if ((ax || ay) && st.t <= 0) {
      st.t = .22; st.active = true; touchInput(); audioGesture();
      if (U.menu) { const n = U.btns.length || 1; U.menu.focus = ((U.menu.focus + (ax || ay)) % n + n) % n; sfx('uiHover', CAM.x, CAM.z, .6); }
      else {
        const P = G.B.pads; if (st.sel < 0) st.sel = 0; const cur = proj(P[st.sel].x, P[st.sel].y, P[st.sel].z); let best = -1, bs = 1e9;
        P.forEach((p, i) => { if (i === st.sel) return; const q = proj(p.x, p.y, p.z), dx = q.x - cur.x, dy = q.y - cur.y, along = dx * ax + dy * ay; if (along <= 4) return; const off = Math.abs(-dx * ay + dy * ax), sc = along + off * 2.2; if (sc < bs) { bs = sc; best = i; } });
        if (best >= 0) { st.sel = best; sfx('uiHover', CAM.x, CAM.z, .6); }
      }
    }
    if (!ax && !ay) st.t = 0;
    if (hit(0)) { touchInput(); audioGesture(); st.active = true; if (st.sel < 0) st.sel = 0; if (U.menu) { const bt = U.btns[U.menu.focus]; if (bt) bt.fn(); } else { const pad = G.B.pads[st.sel]; U.menu = { pad, tower: pad.tower, t: 0, focus: 0, sel: null, sellArm: false }; sfx('uiHover', pad.x, pad.z, .9); } }
    if (hit(1)) { U.closeMenu(); touchInput(); }
    if (hit(2)) { const pad = st.sel >= 0 ? G.B.pads[st.sel] : null; if (pad && pad.tower) { touchInput(); doUpgrade(pad.tower); } }
    if (hit(3) || hit(9)) callWave();
    for (let i = 0; i < 16; i++) st.prev[i] = b(i);
  }

  function update(dt) {
    U.idle += dt; U.moved += dt; U.hurt = Math.max(0, U.hurt - dt * 1.6); U.goldBump = Math.max(0, U.goldBump - dt * 5); U.deny = Math.max(0, U.deny - dt * 3); U.titleT += dt; U.slainBump = Math.max(0, U.slainBump - dt * 4);
    if (G.slain !== U.lastSlain) { U.lastSlain = G.slain; U.slainBump = 1; }
    { const dpr = R.dpr || 1, iw = n => PX.iconSize(n)[0], m3 = PX.measure('000'); let sc = Math.max(2, Math.round(clamp(Math.min(R.cssH / 430, R.cssW / 225), 1.6, 4) * dpr));
      const back = domRect('hub-back'), backRight = back ? back.right + 8 * dpr : R.safe[0];
      let st = 4; for (const [ic, v] of [['flame', G.lives], ['coin', Math.floor(U.goldShown)], ['skull', G.slain]]) st += iw(ic) + 8 + Math.max(PX.measure('' + v), m3);
      const cm = Math.max(iw('helm') + 3 + PX.measure('AI commander'), PX.measure(U.touch ? 'Tap a pad to play' : 'Click a pad to take over')) + 12, minS = Math.max(2, Math.ceil(1.3 * dpr));
      while (sc > minS && (backRight + (st + 10) * sc + R.safe[2] > R.dw || (st + cm + 13) * sc + backRight + R.safe[2] > R.dw)) sc--;
      U.s = sc; }
    U.panning = !!(U.gest && U.gest.mode === 'pan');
    if (AU.ready && !U.ptrs.size) U.sndArmed = true;
    if (U.keys.size) { let kx = 0, ky = 0; for (const k of U.keys) { kx += PAN[k][0]; ky += PAN[k][1]; } if (kx || ky) { CAM.za = null; camPan(kx * R.dh * .9 * dt, ky * R.dh * .9 * dt); } }
    if (U.tip) { U.tip.t += dt; if (U.tip.t > 5.2) U.tip = null; } else if (U.tips.length && U.titleT > 7.5) U.tip = { type: U.tips.shift(), t: 0 };
    if (window.visualViewport && Math.abs(window.visualViewport.scale - 1) > .02) fixPageZoom();
    pollGamepad(dt);
    if (U.menu) { U.menu.t += dt; if ((U.menu.tower && !U.menu.tower.alive) || G.phase !== 'play') U.menu = null; else if (U.menu.pad.tower !== U.menu.tower) U.menu.tower = U.menu.pad.tower; }
    if (G.phase !== 'play') { U.armed = null; U.hover = null; }
    else U.hover = (U.inside && !U.touch && !U.hotBtn && !U.panning) ? pickPad(U.mx, U.my) : null;
    if (U.goldShown > G.gold) U.goldShown = G.gold;
    if (!U.coins.length && U.goldShown < G.gold) U.goldShown = Math.min(G.gold, U.goldShown + Math.max(1, (G.gold - U.goldShown) * 6 * dt));
    const tgt = U.menu ? U.menu : (U.gp.active && U.gp.sel >= 0 && G.phase === 'play' ? { pad: G.B.pads[U.gp.sel], tower: G.B.pads[U.gp.sel].tower } : U.hover);
    if (tgt && G.B && G.phase === 'play') {
      const pad = tgt.pad, pulse = .5 + .5 * Math.sin(G.t * 5);
      setRing(U.padMesh, pad.x, pad.z, 1.5, .1); U.padMesh.material.opacity = .45 + .25 * pulse;
      let range = 0; if (tgt.tower) range = tgt.tower.range; else { const kind = (U.menu && (U.menu.sel || (U.hotBtn && U.hotBtn.kind))) || U.armed || (U.menu && U.btns[U.menu.focus] && U.gp.active && U.btns[U.menu.focus].kind) || 'archer'; range = TOWER[kind].range[0]; }
      setRing(U.rangeMesh, pad.x, pad.z, range, .07); U.rangeMesh.material.opacity = .34;
    } else { U.padMesh.visible = false; U.rangeMesh.visible = false; }
    R.canvas.style.cursor = U.panning ? 'grabbing' : (U.hotBtn || U.hover || U.hudHot) ? 'pointer' : 'default';
  }

  function draw() {
    const c = U.ctx, s = U.s, W = R.dw, H = R.dh, pad = 5 * s, LH = PX.LINE * s;
    c.clearRect(0, 0, W, H); U.btns.length = 0; let hot = null;
    const pix = Math.max(1, Math.round(R.dh / R.ih));
    const pulseT = .5 + .5 * Math.sin(G.t * 4.2);
    for (const b of G.hbars) {
      const p = proj(b.x, b.y, b.z), w = (b.boss ? 36 : b.man ? 8 : 9) * pix, h = (b.boss ? 2.5 : 1) * pix, x = Math.round(p.x - w / 2), y = Math.round(p.y);
      if (x < -w || x > W || y < 0 || y > H) continue;
      c.globalAlpha = b.f >= .999 ? (b.boss ? .85 : .4) : .96;
      if (b.boss) {
        c.fillStyle = COLR.bdHi; c.fillRect(x - 2 * pix, y - 2 * pix, w + 4 * pix, h + 4 * pix);
        c.fillStyle = COLR.dark; c.fillRect(x - pix, y - pix, w + 2 * pix, h + 2 * pix);
        const fw = Math.max(pix, Math.round(w * b.f));
        const bg = c.createLinearGradient(x, y, x + w, y);
        bg.addColorStop(0, '#c42b1c'); bg.addColorStop(.55, '#ef6a24'); bg.addColorStop(1, '#f7c152');
        c.fillStyle = bg; c.fillRect(x, y, fw, h);
        c.fillStyle = 'rgba(255,240,196,0.45)'; c.fillRect(x, y, fw, Math.max(1, Math.round(pix * .6)));
      } else {
        c.fillStyle = COLR.dark; c.fillRect(x - pix, y - pix, w + 2 * pix, h + 2 * pix);
        c.fillStyle = b.man ? '#7fb6ea' : (b.f > .5 ? '#e4ab44' : b.f > .25 ? '#ec772c' : '#eb4732'); c.fillRect(x, y, Math.max(pix, Math.round(w * b.f)), h);
      }
      c.globalAlpha = 1;
      if (b.boss) text(b.name, p.x, y - LH - 3 * pix, '#ffe6ac', { align: 'c', outline: COLR.dark });
    }
    // Make buildable sites obvious at phone scale before the first placement.
    if (G.expedition && !G.k && !G.towers.length && !U.menu) {
      c.save();
      c.lineWidth = Math.max(1, R.dpr * 1.6);
      const rad = (9 + 1.4 * pulseT) * R.dpr;
      for (const site of G.B.pads) {
        const point = proj(site.x, site.y, site.z);
        glowDot(point.x, point.y, rad * 1.8, 'rgba(255,152,52,0.30)');
        c.beginPath();
        c.arc(point.x, point.y, rad, 0, TAU);
        c.fillStyle = 'rgba(255,196,74,0.22)';
        c.strokeStyle = '#ffe59c';
        c.fill();
        c.stroke();
        c.fillStyle = '#fff0c4';
        c.fillRect(point.x - 4 * R.dpr, point.y - R.dpr, 8 * R.dpr, 2 * R.dpr);
        c.fillRect(point.x - R.dpr, point.y - 4 * R.dpr, 2 * R.dpr, 8 * R.dpr);
      }
      c.restore();
    }
    const [iL, iT, iR, iB] = R.safe, Wr = W - iR, Hb = H - iB, tch = U.touch, mouse = U.inside && !tch && !U.panning;
    const over = (x, y, w, h) => mouse && U.mx >= x && U.mx <= x + w && U.my >= y && U.my <= y + h;
    const dpr = R.dpr || 1;
    const back = domRect('hub-back');
    if (G.expedition) Expedition.syncControls();
    const controls = domRect('ck-controls');
    const stats = [['flame', '' + G.lives, U.hurt > 0 ? COLR.red : '#ffe5ae'], ['coin', '' + Math.floor(U.goldShown), U.deny > 0 ? COLR.red : (U.goldBump > 0 ? '#fff2bc' : '#f7d58b')], ['skull', '' + G.slain, U.slainBump > .5 ? '#ffffff' : COLR.tx]];
    let wS = pad; for (const st of stats) wS += PX.iconSize(st[0])[0] * s + 2 * s + Math.max(tw(st[1]), tw('000')) + 6 * s; wS += pad - 6 * s;
    const hS = 10 * s + pad * 2 - 2 * s, x0 = Math.max(5 * s + iL, back ? Math.ceil(back.right + 8 * dpr) : 0), y0 = Math.max(5 * s + iT + U.insetTop, back ? Math.round(back.top + Math.max(0, (back.height - hS) / 2)) : 0);
    U.statsRect = { x: x0, y: y0, w: wS, h: hS };
    plate(x0, y0, wS, hS, U.hurt > 0 ? { bd: COLR.red, glow: 'rgba(235,72,48,0.45)' } : U.goldBump > .25 ? { bd: COLR.bdHi } : {});
    let x = x0 + pad; const goldPos = { x: 0, y: 0 };
    stats.forEach((st, idx) => {
      const [iw, ih] = PX.iconSize(st[0]); const iy = y0 + Math.round((hS - ih * s) / 2);
      const icx = x + iw * s / 2, icy = iy + ih * s / 2;
      if (st[0] === 'flame') {
        const lifeFrac = sat(G.lives / Math.max(1, G.maxLives));
        glowDot(icx, icy, 8.5 * s, U.hurt > 0 ? 'rgba(255,66,34,0.52)' : `rgba(255,126,38,${(.22 + .18 * lifeFrac + .08 * pulseT).toFixed(2)})`);
      } else if (st[0] === 'coin') {
        goldPos.x = icx; goldPos.y = icy;
        glowDot(icx, icy, (7.5 + 2.5 * U.goldBump) * s, `rgba(255,198,74,${(.18 + .32 * U.goldBump).toFixed(2)})`);
      } else if (U.slainBump > .05) {
        glowDot(icx, icy, 7.5 * s, `rgba(244,218,170,${(.28 * U.slainBump).toFixed(2)})`);
      }
      PX.icon(c, st[0], x, iy, s, st[0] === 'flame' ? .55 + .45 * (G.lives / G.maxLives) : 1);
      x += iw * s + 2 * s; text(st[1], x, y0 + Math.round((hS - LH) / 2) + s, st[2]);
      const colW = Math.max(tw(st[1]), tw('000'));
      if (idx < stats.length - 1) {
        const sx = Math.round(x + colW + 3 * s);
        c.fillStyle = 'rgba(186,136,68,0.34)';
        c.fillRect(sx, y0 + 4 * s, Math.max(1, Math.round(s * .6)), hS - 8 * s);
      }
      x += colW + 6 * s;
    });
    const run = G.expedition;
    const wn = run ? '遠征 ' + Math.min(3, G.k + (G.spawning ? 0 : 1)) + ' / 3' : 'Wave ' + Math.max(1, waveNumber()), callable = G.phase === 'play' && !G.spawning && !G.bossWave && G.nextIn > .4;
    let sub, frac = -1;
    if (G.phase === 'play') { if (!G.spawning && !G.bossWave && G.nextIn > 0) { sub = callable && (tch || over(U.waveRect ? U.waveRect.x : -1, U.waveRect ? U.waveRect.y : -1, U.waveRect ? U.waveRect.w : 0, U.waveRect ? U.waveRect.h : 0)) ? (tch ? 'Tap to call · +' : 'Call now · +') + Math.round(G.nextIn * 3) : 'Next wave in ' + Math.ceil(G.nextIn); frac = 1 - G.nextIn / 6.5; } else { const n = G.mons.length + G.queue.length; sub = n + ' on the road'; } }
    else sub = G.phase === 'defeat' ? 'The fire has died' : G.phase === 'clear' ? 'Boss defeated' : 'A new pass awaits';
    if (run && G.phase === 'play' && !G.spawning) sub = G.towers.length ? '準備迎戰' : '點金旗建塔';
    const bw = PX.iconSize('banner')[0] * s, wW = Math.max(bw + 3 * s + tw(wn), tw(sub), tw('Next wave in 0'), tw('Tap to call · +00')) + pad * 2 + 4 * s, hW = LH * 2 + pad * 2 + s;
    const you = U.playerActive(), ct = run ? G.B.bio.name : you ? 'You command' : 'AI commander', cs = run ? '查看遠征目標' : tch ? (you ? 'Tap for the AI' : 'Tap a pad to play') : (you ? 'Click here for the AI' : 'Click a pad to take over');
    const ic = you ? 'hand' : 'helm', icw = PX.iconSize(ic)[0] * s, cW = Math.max(icw + 3 * s + tw(ct), tw(cs)) + pad * 2 + 2 * s, xc = Wr - cW - 5 * s, g3 = 3 * s;
    const xw = Math.round(W / 2 - wW / 2);
    const row1Bottom = Math.max(y0 + hS, back ? Math.ceil(back.bottom) : 0);
    let yc = y0, yw = y0;
    if (xc < x0 + wS + g3) yc = row1Bottom + g3;
    if (xw < x0 + wS + g3 || (yc === y0 && xw + wW > xc - g3) || yc !== y0) yw = Math.max(row1Bottom, yc + (yc === y0 || xw + wW > xc - g3 ? hW : 0)) + g3;
    const topH = Math.max(row1Bottom, yc + hW, yw + hW) - y0; R.hudTop = y0 + topH;
    U.hud.length = 0; U.hudHot = false;
    const hotW = callable && over(xw, yw, wW, hW), bossActive = G.bossWave && G.phase === 'play';
    U.waveRect = callable ? { id: 'wave', x: xw, y: yw, w: wW, h: hW, hot: hotW, fn: callWave, hud: true } : null; if (callable) U.hud.push(U.waveRect); if (hotW) U.hudHot = true;
    plate(xw, yw, wW, hW, hotW ? { bd: COLR.bdHi, hot: true, glow: 'rgba(255,168,62,0.34)' } : bossActive ? { bd: COLR.ember, glow: `rgba(255,82,28,${(.22 + .2 * pulseT).toFixed(2)})`, under: 'rgba(255,72,24,0.34)' } : callable ? { bd: '#c6944b' } : {});
    const tx0 = Math.round(W / 2 - (bw + 3 * s + tw(wn)) / 2);
    if (bossActive) glowDot(tx0 + bw / 2, yw + pad + 3 * s, 7 * s, 'rgba(255,92,30,0.36)');
    PX.icon(c, 'banner', tx0, yw + pad - s, s); text(wn, tx0 + bw + 3 * s, yw + pad, bossActive ? '#ffbe78' : COLR.amber);
    text(sub, W / 2, yw + pad + LH + s, callable && (tch || hotW) ? '#fff0c8' : COLR.dim, { align: 'c' });
    if (frac >= 0) {
      const bx = xw + 3 * s, by = yw + hW - 3 * s, barW = wW - 6 * s, fillW = Math.round(barW * sat(frac));
      c.fillStyle = '#1d171c'; c.fillRect(bx, by, barW, s);
      if (fillW > 0) {
        const bg = c.createLinearGradient(bx, by, bx + barW, by);
        bg.addColorStop(0, '#d96920'); bg.addColorStop(.65, '#f2ad42'); bg.addColorStop(1, '#fff0b0');
        c.fillStyle = bg; c.fillRect(bx, by, fillW, s);
        c.fillStyle = '#fff8d8'; c.fillRect(bx + Math.max(0, fillW - s), by, s, s);
      }
    }
    const hotC = over(xc, yc, cW, hW); U.cmdRect = { id: 'cmd', x: xc, y: yc, w: cW, h: hW, hot: hotC, fn: toggleCommand, hud: true }; U.hud.push(U.cmdRect); if (hotC) U.hudHot = true;
    plate(xc, yc, cW, hW, hotC ? { bd: COLR.bdHi, hot: true, glow: 'rgba(255,160,60,0.30)' } : you ? { bd: COLR.bdHi } : {});
    if (you) glowDot(xc + pad + icw / 2, yc + pad + 3 * s, 6.5 * s, 'rgba(255,180,68,0.22)');
    PX.icon(c, ic, xc + pad, yc + pad - s, s); text(ct, xc + pad + icw + 3 * s, yc + pad, you ? COLR.amber : COLR.tx); text(cs, xc + pad, yc + pad + LH + s, COLR.dim);
    const hB = LH + pad * 2 - s, zb = tch ? Math.max(22 * s, Math.round(40 * dpr)) : hB, yB = Hb - zb - 5 * s; let tipB = null;
    const sq = (id, x, w, fn, tip, icon, on) => {
      const r = { id, x, y: yB, w, h: zb, fn, hud: true }, hot = over(x, yB, w, zb), down = U.press === id, dy = down ? s : 0; U.hud.push(r); if (hot) { U.hudHot = true; tipB = { x: x + w / 2, tip }; }
      plate(x, yB + dy, w, zb, hot || down ? { bd: COLR.bdHi, hot: true, glow: 'rgba(255,152,56,0.28)' } : on ? { bd: '#c6944b' } : {}); icon(x, yB + dy, hot || down); return r;
    };
    const glyph = (g, col) => (x, y) => { const k = Math.max(s, Math.floor(zb / 10)); PX.text(c, g, x + zb / 2, y + Math.round(zb / 2 - 3.5 * k), k, col, { align: 'c' }); };
    const label = (t, col) => (x, y) => { const k = Math.max(s, Math.floor(zb / 15)); PX.text(c, t, x + zb / 2, y + Math.round((zb - PX.LINE * k) / 2) + k, k, col, { align: 'c' }); };
    const bars = (x, y) => { const u = zb / 18; c.fillStyle = G.paused ? COLR.amber : COLR.tx; if (G.paused) { for (let i = 0; i < 4; i++) c.fillRect(Math.round(x + (6.5 + i * 1.5) * u), Math.round(y + (5 + i) * u), Math.ceil(1.5 * u), Math.round((8 - 2 * i) * u)); } else { c.fillRect(Math.round(x + 6 * u), Math.round(y + 5 * u), Math.round(2.2 * u), Math.round(8 * u)); c.fillRect(Math.round(x + 9.8 * u), Math.round(y + 5 * u), Math.round(2.2 * u), Math.round(8 * u)); } };
    const corners = (x, y) => { const u = Math.round(zb / 9), q = Math.round(zb / 5), f = isFull(); c.fillStyle = COLR.tx; for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const cx = x + (ax ? zb - q - u : q), cy = y + (ay ? zb - q - u : q), ix = f ? (ax ? -1 : 1) : (ax ? 1 : -1), iy = f ? (ay ? -1 : 1) : (ay ? 1 : -1); c.fillRect(cx, cy, u, u); c.fillRect(cx - ix * u, cy, u, u); c.fillRect(cx, cy - iy * u, u, u); } };
    const play = G.phase === 'play' || G.phase === 'defeat', nR = (fullscreenOK() && tch ? 3 : 2), rightW = nR * zb + (nR - 1) * g3;
    const controlsOnBottomRow = controls && controls.bottom > yB;
    let xl = 5 * s + iL;
    sq('pause', xl, zb, togglePause, G.paused ? 'Resume (P)' : 'Pause (P)', bars, G.paused); xl += zb + g3;
    sq('speed', xl, zb, cycleSpeed, 'Speed (Tab)', label(G.speed + 'x', G.speed > 1 ? COLR.amber : COLR.tx), G.speed > 1); xl += zb + g3;
    { const on = AU.ready && !AU.muted, icn = on ? 'sound' : 'mute', k = Math.max(s, Math.floor(zb / 14)), [iw2, ih2] = PX.iconSize(icn), lbl = tch ? 'Tap for sound' : 'Click for sound', wl = iw2 * s + 3 * s + tw(lbl) + pad * 2;
      const rightLimit = controlsOnBottomRow ? controls.left - g3 : W - rightW - 5 * s - iR;
      const wide = !AU.ready && xl + wl + g3 <= rightLimit;
      U.soundRect = sq('sound', xl, wide ? wl : zb, soundTap, AU.ready ? (AU.muted ? 'Sound is off (M)' : 'Sound is on (M)') : 'Sound', (x, y) => { if (wide) { PX.icon(c, icn, x + pad, y + Math.round((zb - ih2 * s) / 2), s, .85); text(lbl, x + pad + iw2 * s + 3 * s, y + Math.round((zb - LH) / 2) + s, COLR.tx); } else PX.icon(c, icn, x + Math.round((zb - iw2 * k) / 2), y + Math.round((zb - ih2 * k) / 2), k, AU.ready ? 1 : .8); }, !AU.ready);
      xl += (wide ? wl : zb) + g3; }
    let xr = Wr - 5 * s - zb; const cur = camZoomNow();
    if (nR === 3) { sq('full', xr, zb, toggleFull, 'Full screen', corners, false); xr -= zb + g3; }
    sq('zin', xr, zb, () => camZoomBy(1.5), 'Zoom in (+)', glyph('+', cur < 2.99 ? COLR.tx : '#5a5448'), false); xr -= zb + g3;
    sq('zout', xr, zb, () => camZoomBy(1 / 1.5), 'Zoom out (-)', glyph('-', cur > camZoomMin() + .01 ? COLR.tx : '#5a5448'), false);
    let yUp = Math.min(yB - g3, controls ? Math.floor(controls.top) - g3 : yB - g3);
    if (CAM.man && play) {
      const lbl = 'Follow the fight', w = tw(lbl) + pad * 2, minX = controlsOnBottomRow ? Math.max(xl, controls.right + g3) : xl, fits = xr - g3 - w >= minX, xf2 = fits ? xr - g3 - w : Wr - w - 5 * s, yf = fits ? yB + Math.round((zb - hB) / 2) : yUp - hB, hotF = over(xf2, yf, w, hB);
      plate(xf2, yf, w, hB, hotF ? { bd: COLR.bdHi, hot: true } : { bd: '#c6944b' }); text(lbl, xf2 + pad, yf + pad - s, COLR.tx);
      U.followRect = { id: 'follow', x: xf2, y: yf, w, h: hB, hot: hotF, fn: () => { camReset(); sfx('uiClick', CAM.x, CAM.z, .6); }, hud: true }; U.hud.push(U.followRect); if (hotF) U.hudHot = true; if (!fits) yUp = yf - g3;
    } else U.followRect = null;
    if (tipB && !tch) { const w = tw(tipB.tip) + pad * 2, x = clamp(Math.round(tipB.x - w / 2), 4 * s + iL, Wr - w - 4 * s); plate(x, yB - g3 - hB, w, hB, { bd: COLR.bdHi }); text(tipB.tip, x + pad, yB - g3 - hB + pad - s, COLR.tx); yUp = Math.min(yUp, yB - g3 - hB - g3); }
    const wrap = (str, maxW) => {
      const sVal = I18N.translate(str);
      if (!I18N.isCjk(sVal)) {
        const out = []; let cur2 = '';
        for (const wd of sVal.split(' ')) { const t = cur2 ? cur2 + ' ' + wd : wd; if (cur2 && tw(t) > maxW) { out.push(cur2); cur2 = wd; } else cur2 = t; }
        if (cur2) out.push(cur2); return out;
      }
      const out = []; let cur2 = '';
      for (const ch of sVal) {
        const t = cur2 + ch;
        if (cur2 && tw(t) > maxW) { out.push(cur2); cur2 = ch; } else cur2 = t;
      }
      if (cur2) out.push(cur2);
      return out;
    };
    const boxW = Wr - iL - 10 * s;
    if (G.paused) { const k = s + 1, t1 = 'Paused', w = PX.measure(t1) * k + pad * 4, h = PX.LINE * k + pad * 2; plate(Math.round(W / 2 - w / 2), yUp - h, w, h, { bd: COLR.bdHi, glow: 'rgba(244,192,98,0.28)' }); PX.text(c, t1, W / 2, yUp - h + pad, k, COLR.amber, { align: 'c' }); yUp -= h + g3; }
    if (U.tip && !U.menu) {
      const d = MON[U.tip.type], a = sat(Math.min(U.tip.t * 4, (5.2 - U.tip.t) * 2)), head = (d.boss ? 'Boss: ' : 'New: ') + d.name, lines = wrap(d.tip, Math.min(boxW - pad * 2, 46 * 6 * s));
      let w = tw(head); for (const l of lines) w = Math.max(w, tw(l)); w += pad * 2; const h = LH * (lines.length + 1) + pad * 2 - s, x = Math.round((iL + Wr - w) / 2), y = yUp - h;
      c.globalAlpha = a; plate(x, y, w, h, { bd: d.boss ? COLR.ember : '#c6944b', glow: d.boss ? 'rgba(255,96,30,0.34)' : null }); text(head, x + w / 2, y + pad - s, d.boss ? '#ffba6b' : COLR.amber, { align: 'c' }); lines.forEach((l, k) => text(l, x + w / 2, y + pad - s + (k + 1) * LH, COLR.tx, { align: 'c' })); c.globalAlpha = 1; yUp = y - g3;
    } else {
      const first = U.titleT < 16, a = tch ? sat(Math.min(U.titleT - 7.2, first ? 1 : 3 - U.moved, U.manual && !first ? 0 : 1, 62 - U.titleT)) : sat(Math.min(U.titleT - 7.2, 3 - Math.min(U.moved, U.idle > 20 ? U.moved : 0) + (U.titleT < 18 ? 8 : 0)));
      if (!run && a > .02 && !U.menu && !G.paused) {
        const parts = tch ? ['Tap a pad to build', 'Drag to look around', 'Pinch or double-tap to zoom'] : ['Click a pad to build', '1-4 pick a tower', 'Space calls the next wave', 'Wheel zooms, drag moves the view'];
        let lines = [parts.join(' · ')]; if (tw(lines[0]) + pad * 2 > boxW) { lines = parts.length > 3 ? [parts.slice(0, 2).join(' · '), parts.slice(2).join(' · ')] : parts; if (lines.some(l => tw(l) + pad * 2 > boxW)) lines = parts; }
        let w = 0; for (const l of lines) w = Math.max(w, tw(l)); w += pad * 2; const h = LH * lines.length + pad * 2 - s, hx = Math.round((iL + Wr - w) / 2), hy = yUp - h;
        if (w <= boxW) { c.globalAlpha = a; plate(hx, hy, w, h); lines.forEach((l, k) => text(l, hx + w / 2, hy + pad - s + k * LH, COLR.dim, { align: 'c' })); c.globalAlpha = 1; }
      }
    }
    for (let i = U.coins.length - 1; i >= 0; i--) {
      const q = U.coins[i]; q.t += R.frameDt; const u = sat(q.t / q.T), e = u * u * (3 - 2 * u), a = 1 - e;
      const px = a * a * q.sx + 2 * a * e * q.cx + e * e * goldPos.x, py = a * a * q.sy + 2 * a * e * q.cy + e * e * goldPos.y;
      glowDot(px, py, 5 * s, 'rgba(255,204,76,0.34)');
      PX.icon(c, 'coin', Math.round(px - 4 * s * .75), Math.round(py - 4 * s * .75), Math.max(2, s - 1), 1);
      if (u >= 1) { U.goldShown = Math.min(G.gold, U.goldShown + q.value); U.goldBump = 1; sfx('coin', CAM.x, CAM.z, .35, rnd()); U.coins.splice(i, 1); }
    }
    if (U.msg) {
      const m = U.msg; m.t += R.frameDt; const a = sat(Math.min(m.t * 3.5, (m.dur - m.t) * 2.2));
      if (m.t >= m.dur) U.msg = null; else {
        let sc = s + (m.big ? 2 : 1);
        const crestPad = m.big ? pad * 6 : pad * 5;
        while (sc > 2 && PX.measure(m.text) * sc + crestPad > Wr - iL - 8 * s) sc--;
        const w = PX.measure(m.text) * sc + crestPad, h = PX.LINE * sc + pad * 2 + (m.big ? 2 * s : 0);
        const slide = Math.round((1 - easeOut(sat(m.t * 4.2))) * 8 * s);
        const bx = Math.round(W / 2 - w / 2), yb = Math.max(Math.round(H * .19), y0 + topH + 5 * s) - slide;
        c.globalAlpha = a;
        // Dramatic volcanic ember aura + tapering gilded heraldic wings
        const wingW = Math.min(Math.round(w * .36), Math.max(0, bx - iL - 6 * s));
        if (m.big) glowDot(W / 2, yb + h / 2, Math.max(w * .45, 42 * s), 'rgba(255,78,24,0.34)');
        else glowDot(W / 2, yb + h / 2, Math.max(w * .35, 32 * s), 'rgba(244,180,68,0.20)');
        if (wingW > 4 * s) {
          const wy = Math.round(yb + h / 2), lg = c.createLinearGradient(bx - wingW, wy, bx, wy), rg = c.createLinearGradient(bx + w, wy, bx + w + wingW, wy);
          const wingCol = m.big ? 'rgba(255,122,42,0.88)' : 'rgba(242,190,98,0.78)';
          lg.addColorStop(0, 'rgba(242,190,98,0)'); lg.addColorStop(1, wingCol);
          rg.addColorStop(0, wingCol); rg.addColorStop(1, 'rgba(242,190,98,0)');
          c.fillStyle = lg; c.fillRect(bx - wingW, wy - Math.max(1, Math.round(s * .5)), wingW, Math.max(2, s));
          c.fillStyle = rg; c.fillRect(bx + w, wy - Math.max(1, Math.round(s * .5)), wingW, Math.max(2, s));
        }
        plate(bx, yb, w, h, {
          bd: m.big ? COLR.ember : COLR.bdHi,
          hot: !!m.big,
          glow: m.big ? 'rgba(255,88,28,0.58)' : 'rgba(244,192,98,0.32)',
          hi: m.big ? 'rgba(255,210,126,0.45)' : 'rgba(255,234,178,0.32)',
          under: m.big ? 'rgba(255,72,22,0.42)' : 'rgba(255,134,42,0.24)',
        });
        // Flanking heraldic ember diamonds on boss / dramatic announcements
        if (m.big) {
          const dm = Math.max(3, 2 * s), my = Math.round(yb + h / 2);
          c.fillStyle = '#ffd582';
          for (const dx of [bx + Math.round(pad * 1.4), bx + w - Math.round(pad * 1.4)]) {
            c.beginPath(); c.moveTo(dx, my - dm); c.lineTo(dx + dm, my); c.lineTo(dx, my + dm); c.lineTo(dx - dm, my); c.closePath(); c.fill();
          }
        }
        PX.text(c, m.text, W / 2, yb + pad + (m.big ? s : 0), sc, m.big ? '#ffe7b3' : '#fff0cf', { align: 'c', outline: COLR.dark });
        c.globalAlpha = 1;
      }
    }
    U.menuRect = null;
    if (U.menu && G.phase === 'play') {
      const m = U.menu, p = proj(m.pad.x, m.pad.y + (m.tower ? Math.min(3.6, m.tower.mounts.top) : 1.2), m.pad.z), a = sat(m.t * 8), mp = 6 * s;
      const button = (bx, by, bw2, bh2, id, enabled, fn, kind, on) => {
        const ov = over(bx, by, bw2, bh2) && !U.gp.active, focused = U.gp.active && U.btns.length === m.focus;
        const b = { id, fn, kind, x: bx, y: by, w: bw2, h: bh2 }; U.btns.push(b); if (ov) hot = b; const down = U.press === id, lit = ov || focused || on || down;
        plate(bx, by + (down ? s : 0), bw2, bh2, {
          hot: lit,
          bg: lit ? null : 'rgba(15,13,21,0.95)',
          bd: lit ? COLR.bdHi : (enabled ? '#8f6c3e' : '#3d342d'),
          hi: lit ? 'rgba(255,224,148,0.34)' : 'rgba(255,220,156,0.10)',
          under: lit ? 'rgba(255,112,34,0.32)' : 'rgba(255,98,32,0.08)',
          glow: lit ? 'rgba(255,146,48,0.32)' : null,
          rivets: false,
        });
        return { lit, dy: down ? s : 0 };
      };
      const place = (wP, hP) => { const below = p.y - hP - 7 * s < y0 + topH + 2 * s && p.y + 26 * s + hP < Hb - 4 * s; return [clamp(Math.round(p.x - wP / 2), 4 * s + iL, Wr - wP - 4 * s), below ? Math.round(p.y + 26 * s) : clamp(Math.round(p.y - hP - 7 * s), Math.min(y0 + topH + 4 * s, Hb - hP - 4 * s), Hb - hP - 4 * s)]; };
      c.globalAlpha = a;
      if (!m.tower) {
        const bwid = 31 * s, bh = 35 * s, gapb = 3 * s, rowW = 4 * bwid + 3 * gapb;
        let lit = null; const fk = U.gp.active ? TOWER_KINDS[m.focus % 4] : null;
        const lines = k => k ? [TOWER[k].name].concat(TOWER[k].desc) : tch ? ['Choose a tower', 'Tap one to see what it does,', 'then tap it again to build.'] : ['Choose a tower', 'Hover or press 1 to 4', 'to see what each does.'];
        let textW = tw('Tap again to build'); for (const k of [null].concat(TOWER_KINDS)) for (const l of lines(k)) textW = Math.max(textW, tw(l));
        const wP = Math.max(rowW, textW) + mp * 2, hP = mp * 2 + LH + 3 * s + bh + 4 * s + LH * 3 + 2 * s + (tch ? LH + s : 0), [px, py] = place(wP, hP);
        U.menuRect = { x: px, y: py, w: wP, h: hP };
        plate(px, py, wP, hP, { bd: COLR.bdHi, glow: 'rgba(255,134,42,0.18)' });
        c.fillStyle = 'rgba(242,190,98,0.22)'; c.fillRect(px + mp, py + mp + LH + s, wP - mp * 2, Math.max(1, Math.round(s * .6)));
        text('Build here', px + mp, py + mp - s, COLR.amber);
        const bx0 = px + Math.round((wP - rowW) / 2), by = py + mp + LH + 3 * s;
        TOWER_KINDS.forEach((kind, i) => {
          const d = TOWER[kind], can = G.gold >= d.cost[0], bx = bx0 + i * (bwid + gapb);
          const r = button(bx, by, bwid, bh, 'b' + kind, can, () => { if (U.touch && m.sel !== kind) { m.sel = kind; sfx('uiHover', m.pad.x, m.pad.z, .8); } else doBuild(m.pad, kind); }, kind, m.sel === kind);
          const [iw, ih] = PX.iconSize(d.icon);
          if (r.lit && can) glowDot(bx + bwid / 2, by + 6 * s + ih * s / 2 + r.dy, 11 * s, 'rgba(255,168,62,0.24)');
          PX.icon(c, d.icon, bx + Math.round((bwid - iw * s) / 2), by + 6 * s + r.dy, s, can ? 1 : .45);
          if (!tch) {
            c.fillStyle = r.lit ? 'rgba(244,192,98,0.24)' : 'rgba(9,8,14,0.72)';
            c.fillRect(bx + 2 * s, by + 2 * s + r.dy, 7 * s, 9 * s);
            text('' + (i + 1), bx + 3 * s, by + 2 * s + r.dy, r.lit ? '#ffe6ac' : COLR.dim);
          }
          const cw2 = 8 * s + 2 * s + tw('' + d.cost[0]), cx0 = bx + Math.round((bwid - cw2) / 2);
          PX.icon(c, 'coin', cx0, by + bh - LH - 3 * s + r.dy, s, can ? 1 : .5); text('' + d.cost[0], cx0 + 10 * s, by + bh - LH - 3 * s + r.dy, can ? COLR.amber : COLR.red);
          if (r.lit) lit = kind;
        });
        const ls = lines(lit || fk), ty = by + bh + 4 * s;
        text(ls[0], px + mp, ty, lit || fk ? '#ffebc2' : COLR.dim); text(ls[1], px + mp, ty + LH + s, COLR.dim); if (ls[2]) text(ls[2], px + mp, ty + LH * 2 + s, COLR.dim);
        if (tch && m.sel) { const can = G.gold >= TOWER[m.sel].cost[0]; text(can ? 'Tap again to build' : 'Not enough gold yet', px + mp, ty + LH * 3 + 2 * s, can ? COLR.amber : COLR.red); }
      } else {
        const t = m.tower, d = t.def, maxed = t.lvl >= 2, upc = maxed ? 0 : d.cost[t.lvl + 1], can = !maxed && G.gold >= upc && t.state === 'active', refund = Math.round(t.spent * .6), L1 = t.lvl + 1;
        const ul = maxed ? 'Max level' : 'Upgrade ' + upc, sl = m.sellArm ? 'Confirm +' + refund : 'Sell +' + refund, iw9 = 9 * s, bw3 = Math.max(tw(ul), tw(sl), tw('Confirm +' + refund)) + iw9 + 11 * s, bh = (tch ? 24 : 15) * s, by0 = Math.round((bh - LH) / 2);
        const st = t.kind === 'guard' ? d.n[t.lvl] + ' footmen · ' + d.hp[t.lvl] + ' health' : 'Range ' + d.range[t.lvl].toFixed(1) + ' · Damage ' + d.dmg[t.lvl];
        const nx = maxed ? t.kills + ' kills' : (t.kind === 'guard' ? 'Next: ' + d.n[L1] + ' footmen · ' + d.hp[L1] + ' health' : 'Next: range ' + d.range[L1].toFixed(1) + ' · damage ' + d.dmg[L1]);
        const wP = Math.max(bw3 * 2 + 3 * s, tw(d.name) + 26 * s, tw(st), tw(nx)) + mp * 2, hP = mp * 2 + LH * 3 + 6 * s + bh, [px, py] = place(wP, hP);
        U.menuRect = { x: px, y: py, w: wP, h: hP };
        plate(px, py, wP, hP, { bd: COLR.bdHi, glow: 'rgba(255,134,42,0.18)' });
        c.fillStyle = 'rgba(242,190,98,0.22)'; c.fillRect(px + mp, py + mp + LH, wP - mp * 2, Math.max(1, Math.round(s * .6)));
        text(d.name, px + mp, py + mp - s, COLR.amber);
        for (let i = 0; i < 3; i++) {
          const sx = px + wP - mp - (3 - i) * 6 * s, sy = py + mp;
          if (i <= t.lvl) glowDot(sx + 2.5 * s, sy + 2.5 * s, 4.5 * s, 'rgba(255,196,72,0.32)');
          PX.icon(c, i <= t.lvl ? 'star' : 'starEmpty', sx, sy, s);
        }
        text(st, px + mp, py + mp + LH + s, COLR.tx); text(nx, px + mp, py + mp + LH * 2 + 2 * s, maxed ? COLR.dim : COLR.ok);
        const by = py + mp + LH * 3 + 6 * s, bwf = Math.floor((wP - mp * 2 - 3 * s) / 2);
        let r = button(px + mp, by, bwf, bh, 'up', can, () => doUpgrade(t), null, false);
        PX.icon(c, 'upgrade', px + mp + 4 * s, by + by0 + r.dy, s, can ? 1 : .4); text(ul, px + mp + 4 * s + iw9 + 3 * s, by + by0 + r.dy, can ? '#fff0c8' : (maxed ? COLR.dim : COLR.red));
        r = button(px + mp + bwf + 3 * s, by, bwf, bh, 'sell', true, () => { if (!m.sellArm) { m.sellArm = true; sfx('uiHover', t.x, t.z, .8); } else { buzz(16); doSell(t); } }, null, m.sellArm);
        PX.icon(c, 'sell', px + mp + bwf + 7 * s, by + by0 + r.dy, s); text(sl, px + mp + bwf + 7 * s + iw9 + 3 * s, by + by0 + r.dy, m.sellArm ? COLR.ember : COLR.tx);
      }
      c.globalAlpha = 1;
    }
    if (hot !== U.hotBtn && hot) sfx('uiHover', CAM.x, CAM.z, .5);
    U.hotBtn = hot;
    if (U.armed && mouse && G.phase === 'play') { const l = TOWER[U.armed].name + ': click a pad', w = tw(l) + pad * 2; const xx = clamp(U.mx + 10 * s, 2 * s, W - w - 2 * s), yy = clamp(U.my + 10 * s, 2 * s, H - LH - pad * 2); plate(xx, yy, w, LH + pad * 2 - s, { bd: COLR.bdHi, glow: 'rgba(255,152,54,0.28)' }); text(l, xx + pad, yy + pad - s, '#fff0c8'); }
    if (!run && U.titleT < 7 && !U.menu) {
      const a = sat(Math.min((U.titleT - .4) * 1.5, (6.6 - U.titleT) * 1.2));
      if (a > 0) {
        const sc = s * 2, t1 = 'Cinderwatch', full = G.B.bio.name + ' · The commander plays until you take over.', t2 = tw(full) + pad * 4 > Wr - iL - 6 * s ? [G.B.bio.name, 'The commander plays', 'until you take over.'] : [full]; if (G.best > 5) t2.push('Best run: wave ' + G.best);
        let w = PX.measure(t1) * sc; for (const l of t2) w = Math.max(w, tw(l)); w += pad * 4; const h = PX.LINE * sc + LH * t2.length + pad * 2 + 2 * s, yy = Math.min(Hb - h - 12 * s - zb, yUp - h - 4 * s);
        const tx = Math.round(W / 2 - w / 2);
        c.globalAlpha = a;
        plate(tx, yy, w, h, { bd: COLR.bdHi, glow: 'rgba(255,114,34,0.28)' });
        c.fillStyle = 'rgba(244,192,98,0.28)'; c.fillRect(tx + pad * 2, yy + pad + PX.LINE * sc, w - pad * 4, Math.max(1, Math.round(s * .6)));
        PX.text(c, t1, W / 2, yy + pad, sc, '#ffe5a8', { align: 'c', outline: COLR.dark });
        t2.forEach((l, k) => text(l, W / 2, yy + pad + PX.LINE * sc + s + k * LH, k === 0 && t2.length > 1 ? COLR.tx : COLR.dim, { align: 'c' }));
        c.globalAlpha = 1;
      }
    }
    if (HASH.fps) { text(R.fpsText || '', 6 * s + iL, Hb - 30 * s, COLR.ok, { outline: COLR.dark }); }
  }
  U.init = initUI; U.update = update; U.draw = draw;
  return U;
})();
