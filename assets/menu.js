(() => {
  const searchInput = document.getElementById('game-search');
  const searchField = searchInput?.closest('.search-field');
  const searchClear = document.getElementById('search-clear');
  const searchStatus = document.getElementById('search-status');
  const gameCountStat = document.getElementById('game-count-stat');
  const categoryCountStat = document.getElementById('category-count-stat');
  const emptyTotal = document.getElementById('empty-total');
  const categoryNav = document.getElementById('category-nav');
  const emptyState = document.getElementById('empty-state');
  const resetButton = document.getElementById('reset-filters');
  const backToTop = document.getElementById('back-to-top');
  const recentSection = document.getElementById('recent-section');
  const recentList = document.getElementById('recent-list');
  const recentClear = document.getElementById('recent-clear');

  const tiles = [...document.querySelectorAll('.game-tile')];
  const groups = [...document.querySelectorAll('.game-group')];
  const pills = categoryNav ? [...categoryNav.querySelectorAll('.filter-pill')] : [];

  const RECENT_KEY = 'clubhouse:recent-games';
  const RECENT_LIMIT = 8;
  /** Same key as shared/juice.ts — lobby FX must respect clubhouse juice settings. */
  const JUICE_STORAGE_KEY = 'clubhouse:juice';
  const JUICE_CHANGE_EVENT = 'clubhouse:juice-change';

  let currentQuery = '';
  let currentCategory = 'all';

  if (gameCountStat && tiles.length > 0) gameCountStat.textContent = String(tiles.length);
  if (categoryCountStat && groups.length > 0) categoryCountStat.textContent = String(groups.length);
  if (emptyTotal && tiles.length > 0) emptyTotal.textContent = String(tiles.length);

  /* ---------- juice / reduced-motion gate for lobby FX ---------- */

  function mediaQuery(query) {
    try {
      return window.matchMedia(query);
    } catch {
      return null;
    }
  }

  const reducedMotion = mediaQuery('(prefers-reduced-motion: reduce)');
  const coarsePointer = mediaQuery('(pointer: coarse)');
  let juiceFx = readJuiceFx();
  let lobbyFxMultiplier = 0;

  function prefersReducedMotion() {
    return reducedMotion?.matches ?? false;
  }

  function readJuiceFx() {
    try {
      const raw = localStorage.getItem(JUICE_STORAGE_KEY);
      if (!raw) return 'full';
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.fx === 'off' || parsed.fx === 'low' || parsed.fx === 'full')) {
        return parsed.fx;
      }
    } catch {
      /* ignore */
    }
    return 'full';
  }

  function syncJuiceAttr() {
    const fx = prefersReducedMotion() ? 'off' : juiceFx;
    lobbyFxMultiplier = { off: 0, low: 0.35, full: 1 }[fx];
    document.documentElement.setAttribute('data-juice-fx', fx);
  }

  /* ---------- filtering (lab.html) ---------- */

  function apply() {
    if (groups.length === 0 && tiles.length === 0) return;
    // Normalize variant spellings of player counts and local play modes.
    const needle = currentQuery.trim().toLowerCase()
      .replaceAll('\u5355', '單').replaceAll('\u53cc', '雙').replaceAll('\u4e24', '兩')
      .replaceAll('\u673a', '機').replaceAll('\u5bf9', '對').replaceAll('\u6218', '戰');
    let visible = 0;

    groups.forEach((group) => {
      const inCategory = currentCategory === 'all' || group.dataset.category === currentCategory;
      let groupHasMatch = false;

      group.querySelectorAll('.game-tile').forEach((tile) => {
        const matchesCategory = inCategory;
        const haystack = (tile.dataset.search || '').toLowerCase();
        const show = matchesCategory && (!needle || haystack.includes(needle));
        tile.hidden = !show;
        if (show) {
          groupHasMatch = true;
          visible += 1;
        }
      });

      group.hidden = !groupHasMatch;
    });

    if (emptyState) emptyState.hidden = visible > 0;
    updateLuckyButtons();

    if (searchStatus) {
      if (!needle && currentCategory === 'all') {
        searchStatus.textContent = '';
      } else if (visible === 0) {
        searchStatus.textContent = '找不到符合的遊戲。';
      } else {
        searchStatus.textContent = `顯示 ${visible} / ${tiles.length} 款遊戲`;
      }
    }

    if (searchClear) searchClear.hidden = !needle;
    searchField?.classList.toggle('has-value', !!needle);

    pills.forEach((pill) => {
      const active = pill.dataset.filter === currentCategory;
      pill.classList.toggle('is-active', active);
      pill.setAttribute('aria-pressed', String(active));
    });
  }

  /** Keep search/category in the URL so a filtered view can be shared and restored. */
  function syncUrl() {
    if (!categoryNav && !searchInput) return;
    const params = new URLSearchParams();
    if (currentQuery.trim()) params.set('q', currentQuery.trim());
    if (currentCategory !== 'all') params.set('cat', currentCategory);
    const query = params.toString();
    history.replaceState(null, '', query ? `?${query}` : location.pathname);
  }

  function setQuery(value, { sync = true } = {}) {
    currentQuery = value;
    apply();
    if (sync) syncUrl();
  }

  function setCategory(value, { sync = true } = {}) {
    currentCategory = pills.some((pill) => pill.dataset.filter === value) ? value : 'all';
    apply();
    if (sync) syncUrl();
  }

  /* ---------- search box ---------- */

  searchInput?.addEventListener('input', (event) => {
    setQuery(event.target.value);
  });

  searchInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && searchInput.value) {
      event.preventDefault();
      searchInput.value = '';
      setQuery('');
    }
  });

  searchClear?.addEventListener('click', () => {
    if (!searchInput) return;
    searchInput.value = '';
    searchInput.focus();
    setQuery('');
  });

  categoryNav?.addEventListener('click', (event) => {
    const pill = event.target.closest('.filter-pill');
    if (!pill) return;
    // Tapping the active category again clears it.
    setCategory(pill.dataset.filter === currentCategory ? 'all' : pill.dataset.filter);
  });

  function resetFilters() {
    if (searchInput) searchInput.value = '';
    currentQuery = '';
    currentCategory = 'all';
    apply();
    syncUrl();
  }

  let lastResetAt = 0;
  function requestResetFilters() {
    const now = Date.now();
    if (now - lastResetAt < 400) return;
    lastResetAt = now;
    resetFilters();
    searchInput?.focus({ preventScroll: true });
  }

  resetButton?.addEventListener('click', (event) => {
    event.preventDefault();
    requestResetFilters();
  });

  resetButton?.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    if (!currentQuery && currentCategory === 'all') return;
    requestResetFilters();
  });

  /* ---------- feeling lucky roulette & random pick ---------- */

  const rouletteDialog = document.getElementById('roulette-dialog');
  const rouletteClose = document.getElementById('roulette-close');
  const rouletteReel = document.getElementById('roulette-reel');
  const rouletteResult = document.getElementById('roulette-result');
  const rouletteResultBadge = document.getElementById('roulette-result-badge');
  const rouletteResultHint = document.getElementById('roulette-result-hint');
  const rouletteRerollBtn = document.getElementById('roulette-reroll-btn');
  const rouletteLaunchBtn = document.getElementById('roulette-launch-btn');
  const rouletteCountdownNum = document.getElementById('roulette-countdown-num');
  const luckyButtons = [...document.querySelectorAll('[data-lucky-label]')].map((label) => ({
    label,
    button: label.closest('button'),
    defaultLabel: label.textContent,
  }));

  let rouletteTimer = null;
  let rouletteCountdownTimer = null;
  let isRouletteSpinning = false;
  let chosenRouletteGame = null;

  function isRouletteOpen() {
    return rouletteDialog && (rouletteDialog.open || rouletteDialog.hasAttribute('open'));
  }

  function getPlayableCandidates() {
    const tileCandidates = getVisibleTiles().filter((tile) => tile.querySelector('a.tile-play[href]'));
    if (tileCandidates.length > 0) return tileCandidates;
    const flagshipCards = [...document.querySelectorAll('.flagship-card')].filter((card) =>
      !card.hidden && card.querySelector('a.flagship-play[href]')
    );
    return flagshipCards;
  }

  function updateLuckyButtons() {
    const candidates = getPlayableCandidates();
    const action =
      candidates.length === 0
        ? '重設篩選'
        : candidates.length === 1
        ? `玩《${candidates[0].dataset.name || candidates[0].querySelector('.flagship-name')?.textContent?.trim()}》`
        : null;
    for (const { button, label, defaultLabel } of luckyButtons) {
      label.textContent = action ?? defaultLabel;
      button.title = `${action ?? '隨機挑選遊戲開玩'} (R)`;
    }
  }

  function pickLuckyGame() {
    const candidates = getPlayableCandidates();
    if (candidates.length === 0) {
      if (isRouletteOpen()) closeRoulette();
      requestResetFilters();
      return;
    }
    if (candidates.length === 1) {
      if (isRouletteOpen()) closeRoulette();
      const play = candidates[0].querySelector('a.tile-play[href], a.flagship-play[href]');
      play?.click();
      return;
    }
    if (!rouletteDialog) return;
    if (!isRouletteOpen() && typeof rouletteDialog.showModal === 'function') {
      try {
        rouletteDialog.showModal();
      } catch {
        rouletteDialog.setAttribute('open', '');
      }
    } else if (!isRouletteOpen()) {
      rouletteDialog.setAttribute('open', '');
    }
    spinRoulette(candidates);
  }

  function closeRoulette() {
    if (!rouletteDialog) return;
    if (rouletteTimer) clearTimeout(rouletteTimer);
    if (rouletteCountdownTimer) clearInterval(rouletteCountdownTimer);
    isRouletteSpinning = false;
    if (typeof rouletteDialog.close === 'function') {
      rouletteDialog.close();
    } else {
      rouletteDialog.removeAttribute('open');
    }
  }

  function renderRouletteCard(tile) {
    if (!rouletteReel || !tile) return;
    const name = tile.dataset.name || tile.querySelector('.flagship-name')?.textContent?.trim() || '精選遊戲';
    const folder = tile.dataset.folder || tile.dataset.flagship || '';
    const en = tile.querySelector('.tile-en, .flagship-en')?.textContent || '';
    const desc = tile.querySelector('.tile-desc, .flagship-pitch')?.textContent || '';
    const group = tile.closest('.game-group');
    const catTitle = group?.querySelector('.group-title')?.textContent?.trim() || '館藏推薦';

    rouletteReel.innerHTML = `
      <div class="roulette-card-active font-tc">
        <div class="roulette-card-thumb">
          <img src="assets/covers/optimized/${folder ? `${folder}-320.webp` : 'Blackjack-main-320.webp'}" alt="${name}" onerror="this.src='assets/covers/optimized/Blackjack-main-640.jpg'" />
        </div>
        <div class="roulette-card-info">
          <span class="roulette-card-category">${catTitle}</span>
          <div class="roulette-card-name font-serif">${name}</div>
          <div class="roulette-card-en">${en}</div>
          <p class="roulette-card-desc">${desc}</p>
        </div>
      </div>
    `;
  }

  function spinRoulette(candidates) {
    if (isRouletteSpinning) return;
    if (rouletteCountdownTimer) clearInterval(rouletteCountdownTimer);

    isRouletteSpinning = true;
    chosenRouletteGame = null;
    if (rouletteResult) rouletteResult.hidden = true;
    if (rouletteLaunchBtn) {
      rouletteLaunchBtn.classList.add('is-disabled');
      rouletteLaunchBtn.removeAttribute('href');
    }

    const totalSteps = lobbyFxMultiplier ? 16 : 1;
    let step = 0;
    let delay = 45;

    const winnerIndex = Math.floor(Math.random() * candidates.length);
    const winnerTile = candidates[winnerIndex];

    function stepSpin() {
      step++;
      const currentCandidate = candidates[Math.floor(Math.random() * candidates.length)];
      renderRouletteCard(currentCandidate);

      if (step < totalSteps) {
        if (step > 8) delay += 15;
        if (step > 12) delay += 35;
        rouletteTimer = setTimeout(stepSpin, delay);
      } else {
        renderRouletteCard(winnerTile);
        finishSpin(winnerTile);
      }
    }

    stepSpin();
  }

  function finishSpin(winnerTile) {
    isRouletteSpinning = false;
    chosenRouletteGame = winnerTile;
    const name = winnerTile.dataset.name || winnerTile.querySelector('.flagship-name')?.textContent?.trim() || '';
    const playLink = winnerTile.querySelector('a.tile-play, a.flagship-play');
    const href = playLink?.getAttribute('href') || '#';

    if (rouletteResult) {
      rouletteResult.hidden = false;
      if (rouletteResultBadge) {
        rouletteResultBadge.textContent = '🎲 幸運命中';
      }
      if (rouletteResultHint) {
        rouletteResultHint.textContent = `命中《${name}》，準備進入！`;
      }
    }

    if (rouletteLaunchBtn) {
      rouletteLaunchBtn.classList.remove('is-disabled');
      rouletteLaunchBtn.href = href;
    }

    let secondsLeft = 3;
    if (rouletteCountdownNum) rouletteCountdownNum.textContent = String(secondsLeft);

    rouletteCountdownTimer = setInterval(() => {
      secondsLeft--;
      if (rouletteCountdownNum) rouletteCountdownNum.textContent = String(secondsLeft);
      if (secondsLeft <= 0) {
        clearInterval(rouletteCountdownTimer);
        rememberGame(name, href);
        rouletteDialog.close();
        window.dispatchEvent(new CustomEvent('clubhouse:launch', { detail: name }));
        window.location.href = href;
      }
    }, 1000);
  }

  for (const { button } of luckyButtons) button.addEventListener('click', pickLuckyGame);
  rouletteClose?.addEventListener('click', closeRoulette);
  rouletteRerollBtn?.addEventListener('click', pickLuckyGame);

  rouletteLaunchBtn?.addEventListener('click', () => {
    if (rouletteCountdownTimer) clearInterval(rouletteCountdownTimer);
    if (chosenRouletteGame) {
      const name =
        chosenRouletteGame.dataset.name ||
        chosenRouletteGame.querySelector('.flagship-name')?.textContent?.trim() ||
        '';
      const playLink = chosenRouletteGame.querySelector('a.tile-play, a.flagship-play');
      const href = playLink?.getAttribute('href') || '#';
      rememberGame(name, href);
    }
  });

  rouletteDialog?.addEventListener('click', (event) => {
    if (event.target === rouletteDialog) {
      closeRoulette();
    }
  });

  /* ---------- homepage spotlight and gameplay previews ---------- */

  const spotlight = document.querySelector('.spotlight');
  const preview = document.getElementById('game-preview');

  const trailer = document.getElementById('trailer');
  if (spotlight && preview) {
    const slides = [...spotlight.querySelectorAll('.spotlight-slide')];
    const thumbs = [...spotlight.querySelectorAll('.spotlight-thumb')];
    const [previous, next] = spotlight.querySelectorAll('.spotlight-pager button');
    const counter = spotlight.querySelector('.spotlight-count');
    let current = 0;
    const toggle = spotlight.querySelector('.cycle-toggle');
    const stage = slides[0].parentElement;
    let stopped = false;
    let onScreen = true;
    function syncCycle() {
      const available = lobbyFxMultiplier === 1 && !navigator.connection?.saveData;
      const moving = available && !stopped && onScreen && !document.hidden &&
        !document.querySelector('dialog[open]') && !stage.contains(document.activeElement);
      toggle.hidden = !available;
      toggle.setAttribute('aria-label', stopped ? '開始輪播' : '暫停輪播');
      toggle.classList.toggle('stopped', stopped);
      spotlight.classList.toggle('cycling', moving);
      stage.setAttribute('aria-live', moving ? 'off' : 'polite');
    }

    toggle.addEventListener('click', () => { stopped = !stopped; syncCycle(); });
    stage.addEventListener('focusin', syncCycle);
    stage.addEventListener('focusout', () => queueMicrotask(syncCycle));
    document.addEventListener('visibilitychange', syncCycle);
    new MutationObserver(syncCycle).observe(document.documentElement, {
      subtree: true, attributes: true, attributeFilter: ['data-juice-fx', 'open'],
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        onScreen = entry.intersectionRatio >= .25;
        syncCycle();
      }, { threshold: [.25] }).observe(spotlight);
    }
    syncCycle();
    spotlight.addEventListener('animationend', event => {
      if (event.animationName === 'slide-time' && spotlight.classList.contains('cycling')) {
        showSlide(current + 1, true);
      }
    });

    function showSlide(index, automatic = false) {
      if (!automatic) {
        stopped = true;
        syncCycle();
      }
      current = (index + slides.length) % slides.length;
      spotlight.dataset.scene = slides[current].dataset.folder;
      slides.forEach((slide, i) => {
        slide.hidden = i !== current;
        thumbs[i].setAttribute('aria-pressed', String(i === current));
      });
      counter.querySelector('b').textContent = String(current + 1).padStart(2, '0');
      counter.style.setProperty('--progress', (current + 1) / slides.length);
    }

    previous.addEventListener('click', () => showSlide(current - 1));
    next.addEventListener('click', () => showSlide(current + 1));
    thumbs.forEach((thumb, i) => thumb.addEventListener('click', () => showSlide(i)));
    spotlight.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      event.stopPropagation();
      showSlide(current + (event.key === 'ArrowRight' ? 1 : -1));
      thumbs[current].focus({ preventScroll: true });
    });

    const cards = [...document.querySelectorAll('.flagship-card')];
    const premiere = spotlight.querySelector('.trailer-open');
    const film = trailer.querySelector('video');
    const music = trailer.querySelector('.trailer-music');
    const order = premiere.dataset.lineup.split(' ').map(id => cards.find(card => card.dataset.flagship === id));
    const filmLink = trailer.querySelector('a');
    let scene = -1;
    function syncScene() {
      const nextScene = Math.min(order.length - 1, Math.floor(film.currentTime / Number(premiere.dataset.cut)));
      if (nextScene === scene) return;
      scene = nextScene;
      const card = order[scene];
      const play = card.querySelector('.flagship-play');
      filmLink.href = play.getAttribute('href');
      filmLink.dataset.game = play.dataset.game;
      trailer.querySelector('small').textContent = String(scene + 1).padStart(2, '0') + ' / ' + order.length + '　' +
        card.querySelector('.flagship-genre').textContent;
      trailer.querySelector('h3').textContent = play.dataset.game;
    }
    premiere.addEventListener('click', () => {
      film.hidden = false;
      trailer.querySelector('p').hidden = true;
      film.src = 'assets/flagship/trailer.webm';
      film.volume = 1;
      film.muted = document.querySelector('.sound-toggle').getAttribute('aria-pressed') !== 'true';
      music.setAttribute('aria-pressed', String(!film.muted));
      music.disabled = false;
      scene = -1;
      syncScene();
      trailer.showModal();
      stopFxLoop();
      film.play().catch(() => { /* Native controls are available. */ });
    });
    music.addEventListener('click', () => {
      if (film.volume === 0) {
        film.volume = 1;
        film.muted = false;
      } else film.muted = !film.muted;
    });
    // Keep a player's choice stable as they reach for the launch link.
    function holdScene() {
      film.pause();
      syncScene();
    }
    filmLink.addEventListener('focus', holdScene);
    filmLink.addEventListener('pointerdown', holdScene);
    film.addEventListener('volumechange', () => music.setAttribute('aria-pressed', String(!film.muted && film.volume > 0)));
    film.addEventListener('timeupdate', syncScene);
    film.addEventListener('seeking', syncScene);
    film.addEventListener('error', () => {
      if (!film.error || !trailer.open) return;
      film.hidden = true;
      music.disabled = true;
      trailer.querySelector('p').hidden = false;
    });
    trailer.querySelector('.trailer-close').addEventListener('click', () => trailer.close());
    trailer.addEventListener('click', event => { if (event.target === trailer) trailer.close(); });
    trailer.addEventListener('close', () => {
      if (trailer.open) return;
      film.pause();
      if (pageVisible) startFxLoop();
      film.removeAttribute('src');
      film.load();
    });

    const shelves = [...document.querySelectorAll('[data-shelf]')];
    function selectShelf(shelf) {
      if (!shelf) return;
      clearMatrixFocus();
      const target = shelf.dataset.shelf;
      for (const tab of shelves) tab.setAttribute('aria-pressed', String(tab === shelf));
      for (const card of cards) {
        card.hidden = target === 's-tier'
          ? card.dataset.tier !== 'S'
          : target !== 'all' && card.dataset.edition !== target;
      }
      updateLuckyButtons();
    }
    for (const shelf of shelves) {
      shelf.addEventListener('click', () => selectShelf(shelf));
    }
    const jumpStier = document.querySelector('[data-jump-stier]');
    if (jumpStier) {
      jumpStier.addEventListener('click', () => {
        const stierTab = shelves.find((tab) => tab.dataset.shelf === 's-tier');
        if (stierTab) selectShelf(stierTab);
        document.getElementById('flagship-showcase')?.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
      });
    }

    const shots = [...document.querySelectorAll('[data-reel]')];
    const controls = preview.querySelector('.reel-controls');
    let index = -1;
    let continuous = false;
    const clip = preview.querySelector('video');
    const fallback = preview.querySelector('img');
    clip.addEventListener('error', () => {
      if (!preview.open || !clip.error) return;
      if (continuous && index < shots.length - 1 && !document.hidden) {
        playShot(index + 1, true);
        return;
      }
      continuous = false;
      clip.hidden = true;
      fallback.hidden = false;
    });
    preview.addEventListener('close', () => {
      if (preview.open) return;
      clip.pause();
      clip.removeAttribute('src');
      clip.load();
    });

    function showPreview(card, shot = null) {
      controls.hidden = !shot;
      if (!shot) continuous = false;
      clip.loop = !continuous;
      if (shot) {
        controls.querySelector('span').textContent = (index + 1) + ' / ' + shots.length + '　' +
          shot.querySelector('strong').textContent + ' · ' + shot.querySelector('small').textContent;
      }
      const play = card.querySelector('.flagship-alternate') || card.querySelector('.flagship-play');
      preview.querySelector('.preview-details').href = card.querySelector('.flagship-spec').href;
      const name = play.dataset.game;
      preview.querySelector('h2').textContent = name + ' · 實機預覽';
      fallback.hidden = true;
      fallback.src = card.dataset.still;
      fallback.alt = name + '實機畫面';
      clip.hidden = false;
      clip.poster = card.dataset.still;
      clip.setAttribute('aria-label', name + '實機短片');
      clip.src = 'assets/previews/' + card.dataset.flagship + '.webm';
      preview.querySelector('p').textContent = shot?.dataset.tip || card.querySelector('.flagship-pitch').textContent;
      const launch = preview.querySelector('.hall-play');
      launch.href = play.getAttribute('href');
      launch.dataset.game = name;
      if (!preview.open) preview.showModal();
      if (shot || (lobbyFxMultiplier === 1 && !navigator.connection?.saveData)) {
        clip.play().catch(() => { /* Native controls remain available if autoplay is blocked. */ });
      }
    }

    function playShot(position, autoplay) {
      index = (position + shots.length) % shots.length;
      continuous = autoplay;
      const shot = shots[index];
      showPreview(cards.find(card => card.dataset.flagship === shot.dataset.reel), shot);
    }
    shots.forEach((shot, i) => shot.addEventListener('click', () => playShot(i, false)));
    document.querySelector('.reel-all').addEventListener('click', () => playShot(0, true));
    controls.querySelector('[data-prev]').addEventListener('click', () => playShot(index - 1, continuous));
    controls.querySelector('[data-next]').addEventListener('click', () => playShot(index + 1, continuous));
    clip.addEventListener('ended', () => {
      if (!preview.open || !continuous || document.hidden) return;
      if (index < shots.length - 1) playShot(index + 1, true);
      else continuous = false;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && preview.open) clip.pause();
      if (document.hidden && trailer.open) film.pause();
    });

    document.querySelectorAll('.flagship-card').forEach((card) => {
      card.querySelector('.flagship-media').addEventListener('click', () => showPreview(card));
      const slide = slides.find((item) => item.dataset.folder === card.dataset.flagship);
      slide?.querySelector('.preview-trigger').addEventListener('click', () => showPreview(card));
    });
    preview.querySelector('button').addEventListener('click', () => preview.close());
    preview.addEventListener('click', (event) => {
      if (event.target === preview) preview.close();
    });
    document.addEventListener('focusin', (event) => {
      if (focusedTileIndex >= 0 && !event.target.closest('.is-matrix-focused')) clearMatrixFocus();
    });
  }

  /* ---------- keyboard shortcuts & matrix navigation ---------- */

  let focusedTileIndex = -1;

  function getVisibleTiles() {
    const visible = tiles.filter((tile) => !tile.hidden);
    if (visible.length > 0) return visible;
    return [...document.querySelectorAll('.flagship-card:not([hidden])')];
  }

  function setMatrixFocus(index) {
    const visibleTiles = getVisibleTiles();
    if (visibleTiles.length === 0) return;
    if (index < 0) index = 0;
    if (index >= visibleTiles.length) index = visibleTiles.length - 1;
    focusedTileIndex = index;

    [...tiles, ...document.querySelectorAll('.flagship-card')].forEach((t) => t.classList.remove('is-matrix-focused'));
    const targetTile = visibleTiles[focusedTileIndex];
    if (targetTile) {
      targetTile.classList.add('is-matrix-focused');
      targetTile.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
    }
  }

  function clearMatrixFocus() {
    focusedTileIndex = -1;
    [...tiles, ...document.querySelectorAll('.flagship-card')].forEach((t) => t.classList.remove('is-matrix-focused'));
  }

  document.addEventListener('keydown', (event) => {
    if (preview?.open || trailer?.open || document.querySelector('.nav-toggle[aria-expanded=true]')) return;
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

    if (isRouletteOpen()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRoulette();
      } else if ((event.key === 'r' || event.key === 'R' || event.key === ' ') && !typing) {
        event.preventDefault();
        pickLuckyGame();
      }
      return;
    }

    const isFindShortcut = (event.key === 'k' || event.key === 'K') && (event.metaKey || event.ctrlKey);
    if (isFindShortcut || (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey)) {
      if (searchInput) {
        event.preventDefault();
        searchInput.focus();
        searchInput.select();
        return;
      }
    }

    if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (luckyButtons.length && (event.key === 'r' || event.key === 'R')) {
        event.preventDefault();
        pickLuckyGame();
        return;
      }

      const visibleTiles = getVisibleTiles();
      if (visibleTiles.length === 0) return;

      if (event.key === 'ArrowDown' || event.key === 'j' || event.key === 'J') {
        event.preventDefault();
        setMatrixFocus(focusedTileIndex === -1 ? 0 : focusedTileIndex + 1);
      } else if (event.key === 'ArrowUp' || event.key === 'k' || event.key === 'K') {
        event.preventDefault();
        setMatrixFocus(focusedTileIndex === -1 ? 0 : focusedTileIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setMatrixFocus(focusedTileIndex === -1 ? 0 : focusedTileIndex + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setMatrixFocus(focusedTileIndex === -1 ? 0 : focusedTileIndex - 1);
      } else if (event.key === 'Enter' && focusedTileIndex >= 0 && focusedTileIndex < visibleTiles.length) {
        const activeTile = visibleTiles[focusedTileIndex];
        const playLink = activeTile?.querySelector('a.tile-play, a.flagship-play');
        if (playLink && playLink.getAttribute('href')) {
          event.preventDefault();
          playLink.click();
        }
      } else if (event.key === 'Escape') {
        if (focusedTileIndex !== -1) {
          event.preventDefault();
          clearMatrixFocus();
        }
      }
    }
  });

  /* ---------- recently played ---------- */

  function isGameHref(href) {
    return typeof href === 'string' && (/^(Games|gpt6-astra)\/[\w.-]+\/$/.test(href) || href === 'Games/Wall-Flip/index-3d.html');
  }

  function readRecent() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => item && typeof item.name === 'string' && isGameHref(item.href));
    } catch {
      return [];
    }
  }

  function writeRecent(entries) {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(entries));
    } catch {
      /* storage unavailable */
    }
  }

  function renderRecent() {
    if (!recentSection || !recentList) return;
    const entries = readRecent();
    recentList.textContent = '';

    entries.slice(0, RECENT_LIMIT).forEach((entry) => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'recent-chip font-tc';
      link.href = entry.href;
      link.dataset.game = entry.name;
      link.textContent = entry.name;
      li.append(link);
      recentList.append(li);
    });

    recentSection.hidden = entries.length === 0;
  }

  function normalizeGameHref(href) {
    return typeof href === 'string' ? href.replace(/^\.\//, '') : '';
  }

  function rememberGame(name, href) {
    const normalized = normalizeGameHref(href);
    if (!name || !isGameHref(normalized)) return;
    const entries = readRecent().filter((entry) => entry.href !== normalized);
    entries.unshift({ name, href: normalized });
    writeRecent(entries.slice(0, RECENT_LIMIT));
  }

  document.addEventListener('click', (event) => {
    const play = event.target.closest('a.tile-play, a[data-game]');
    if (!play) return;
    const tile = play.closest('.game-tile, .flagship-card');
    const name =
      tile?.dataset.name ||
      play.dataset.game ||
      tile?.querySelector('.flagship-name')?.textContent?.trim() ||
      '';
    rememberGame(name, play.getAttribute('href'));
  });

  recentClear?.addEventListener('click', () => {
    writeRecent([]);
    renderRecent();
  });

  renderRecent();

  /* ---------- back to top ---------- */

  if (backToTop) {
    const toggleBackToTop = () => {
      backToTop.hidden = window.scrollY < 600;
    };
    window.addEventListener('scroll', toggleBackToTop, { passive: true });
    toggleBackToTop();
    backToTop.addEventListener('click', () => {
      const reduceMotion = prefersReducedMotion();
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      document.querySelector('.brand')?.focus();
    });
  }

  /* ---------- warm tactile ambient dust motes ---------- */

  const dreamBg = document.getElementById('dream-bg');
  const lobbyCanvas = document.getElementById('lobby-fx');
  const parallaxOrbs = dreamBg ? [...dreamBg.querySelectorAll('[data-parallax]')] : [];

  let pageVisible = document.visibilityState !== 'hidden';
  let rafId = 0;
  let pointerX = 0.5;
  let pointerY = 0.35;
  let dust = [];
  let lastDustAt = 0;

  function dustBudget() {
    if (lobbyFxMultiplier <= 0) return 0;
    const narrow = window.innerWidth < 768;
    const base = coarsePointer?.matches || narrow ? 32 : 76;
    return Math.round(base * lobbyFxMultiplier);
  }

  function resizeLobbyCanvas() {
    if (!lobbyCanvas) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    lobbyCanvas.width = Math.max(1, Math.floor(w * dpr));
    lobbyCanvas.height = Math.max(1, Math.floor(h * dpr));
    lobbyCanvas.style.width = `${w}px`;
    lobbyCanvas.style.height = `${h}px`;
    const ctx = lobbyCanvas.getContext('2d');
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedDust() {
    const budget = dustBudget();
    dust = [];
    if (budget <= 0 || !lobbyCanvas) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const colors = ['#ff8d45', '#f4c684', '#ffe2a0', '#ffa765'];
    for (let i = 0; i < budget; i += 1) {
      dust.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.6 + Math.random() * 1.8,
        vx: (Math.random() - 0.5) * 0.16,
        vy: -0.06 - Math.random() * 0.18,
        a: 0.12 + Math.random() * 0.32,
        color: colors[i % colors.length],
      });
    }
  }

  function paintDust(now) {
    if (!lobbyCanvas || lobbyFxMultiplier <= 0) return;
    const ctx = lobbyCanvas.getContext('2d');
    if (!ctx) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    const scene = spotlight?.dataset.scene;
    for (const p of dust) {
      p.x += (scene === 'Wall-Flip' ? -4 * p.r : p.vx) + (pointerX - 0.5) * 0.12;
      p.y += p.vy + (pointerY - 0.5) * 0.04;
      if (p.y < -8) {
        p.y = h + 4;
        p.x = Math.random() * w;
      }
      if (p.x < -8) p.x = w + 4;
      if (p.x > w + 8) p.x = -4;
      const pulse = 0.7 + 0.3 * Math.sin((now + p.x * 10) * 0.0012);
      ctx.globalAlpha = p.a * pulse;
      ctx.fillStyle = scene === 'Wall-Flip' ? (p.r > 1.5 ? '#fc589d' : '#65eaff') : p.color;
      ctx.beginPath();
      if (scene === 'Wall-Flip') ctx.rect(p.x, p.y, 12 * p.r, 1);
      else ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function applyParallax() {
    const mult = lobbyFxMultiplier;
    if (mult <= 0) {
      parallaxOrbs.forEach((orb) => {
        orb.style.transform = '';
      });
      return;
    }
    const dx = (pointerX - 0.5) * 2;
    const dy = (pointerY - 0.5) * 2;
    parallaxOrbs.forEach((orb) => {
      const depth = Number(orb.dataset.parallax) || 0.04;
      const x = dx * depth * 40 * mult;
      const y = dy * depth * 30 * mult;
      orb.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    });
  }

  function tick(now) {
    rafId = 0;
    if (!pageVisible || lobbyFxMultiplier <= 0) {
      if (lobbyCanvas) {
        const ctx = lobbyCanvas.getContext('2d');
        ctx?.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
      return;
    }
    if (now - lastDustAt > 32) {
      paintDust(now);
      lastDustAt = now;
    }
    applyParallax();
    rafId = requestAnimationFrame(tick);
  }

  function startFxLoop() {
    if (!lobbyCanvas || rafId || lobbyFxMultiplier <= 0 || !pageVisible || trailer?.open) return;
    rafId = requestAnimationFrame(tick);
  }

  function stopFxLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function bootLobbyFx() {
    syncJuiceAttr();
    resizeLobbyCanvas();
    seedDust();
    stopFxLoop();
    if (lobbyFxMultiplier > 0) {
      startFxLoop();
    } else {
      applyParallax();
    }
  }

  window.addEventListener(
    'pointermove',
    (event) => {
      if (lobbyFxMultiplier <= 0) return;
      pointerX = event.clientX / Math.max(1, window.innerWidth);
      pointerY = event.clientY / Math.max(1, window.innerHeight);
      if (!coarsePointer?.matches && lobbyFxMultiplier === 1) {
        const stage = dreamBg?.parentElement;
        stage?.style.setProperty('--shift-x', (0.5 - pointerX) * 12 + 'px');
        stage?.style.setProperty('--shift-y', (0.5 - pointerY) * 6 + 'px');
      }
    },
    { passive: true },
  );

  window.addEventListener(
    'resize',
    () => {
      resizeLobbyCanvas();
      seedDust();
    },
    { passive: true },
  );

  document.addEventListener('visibilitychange', () => {
    pageVisible = document.visibilityState !== 'hidden';
    if (pageVisible) startFxLoop();
    else stopFxLoop();
  });

  const onMotionChange = () => {
    bootLobbyFx();
  };
  if (typeof reducedMotion?.addEventListener === 'function') {
    reducedMotion.addEventListener('change', onMotionChange);
  } else if (typeof reducedMotion?.addListener === 'function') {
    reducedMotion.addListener(onMotionChange);
  }

  function setJuiceFx(fx) {
    if (fx === juiceFx) return;
    juiceFx = fx;
    bootLobbyFx();
  }

  window.addEventListener(JUICE_CHANGE_EVENT, (event) => {
    const fx = event.detail?.fx;
    if (fx === 'off' || fx === 'low' || fx === 'full') setJuiceFx(fx);
  });

  window.addEventListener('storage', (event) => {
    if (event.key === RECENT_KEY || event.key === null) renderRecent();
    if (event.key === JUICE_STORAGE_KEY || event.key === null) setJuiceFx(readJuiceFx());
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      setJuiceFx(readJuiceFx());
      renderRecent();
    }
  });

  if (dreamBg && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      pageVisible = entry.isIntersecting && !document.hidden;
      if (pageVisible) startFxLoop();
      else stopFxLoop();
    }).observe(dreamBg);
  }
  bootLobbyFx();

  /* ---------- restore state from the URL ---------- */

  const params = new URLSearchParams(location.search);
  const initialQuery = params.get('q') || '';
  const initialCategory = params.get('cat') || 'all';
  if (searchInput) searchInput.value = initialQuery;
  currentQuery = initialQuery;
  setCategory(initialCategory, { sync: false });
  updateLuckyButtons();
})();
