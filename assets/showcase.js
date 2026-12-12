import { hasSavedGame, isGameSaveKey } from './resume.js';
import { connectPreviews } from './hall-media.js';

const toggle = document.querySelector('.nav-toggle');
const nav = document.querySelector('.hall-links');
toggle.addEventListener('click', () => {
  toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
});
function closeMenu(event) {
  if (!nav.contains(event.target)) toggle.setAttribute('aria-expanded', 'false');
}
document.addEventListener('click', closeMenu);
document.addEventListener('focusin', closeMenu);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }
});

const favoritesKey = 'clubhouse:favorites';
const library = document.querySelector('#library');
const detail = document.querySelector('#detail');
let catalogue;
let messageTimer;
function notify(message) {
  const notice = document.querySelector('.hall-notice');
  clearTimeout(messageTimer);
  notice.textContent = message;
  messageTimer = setTimeout(() => { notice.textContent = ''; }, 2000);
}

const volume = document.querySelector('.collection-volume input');
if (volume) {
  const displayVolume = () => {
    document.querySelector('.collection-volume output').textContent = volume.value + '%';
    volume.setAttribute('aria-valuetext', volume.value === '0' ? '靜音' : volume.value + '%');
  };
  function readVolume() {
    let stored;
    try { stored = localStorage.getItem('clubhouse:game-volume'); } catch { /* Private browsing. */ }
    volume.value = stored?.trim() && Number.isFinite(Number(stored)) ? stored : '100';
    displayVolume();
  }
  readVolume();
  window.addEventListener('pageshow', readVolume);
  window.addEventListener('storage', e => { if (!e.key || e.key === 'clubhouse:game-volume') readVolume(); });
  volume.addEventListener('input', () => {
    displayVolume();
    try { localStorage.setItem('clubhouse:game-volume', volume.value); }
    catch {
      readVolume();
      notify('瀏覽器無法儲存音量，已恢復原設定。');
    }
  });
}

function readFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(favoritesKey));
    if (Array.isArray(saved)) return new Set(saved.filter((id) => typeof id === 'string'));
  } catch { /* Treat invalid or inaccessible storage as an empty collection. */ }
  return new Set();
}

function syncFavorites() {
  const favorites = readFavorites();
  for (const button of document.querySelectorAll('[data-favorite]')) {
    const selected = favorites.has(button.dataset.favorite);
    button.setAttribute('aria-pressed', String(selected));
    button.title = selected ? '移除收藏' : '加入收藏';
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-favorite]');
  if (!button) return;
  const id = button.dataset.favorite;
  const favorites = readFavorites();
  const remove = favorites.delete(id);
  if (!remove) favorites.add(id);
  try {
    localStorage.setItem(favoritesKey, JSON.stringify([...favorites]));
  } catch {
    notify('無法儲存收藏，請檢查瀏覽器的儲存權限。');
    return;
  }
  notify(remove ? '已移除收藏' : '已加入我的收藏');
  refresh();
  if (library && !button.isConnected) {
    (library.querySelector('[data-favorite]') || library.querySelector('a')).focus({ preventScroll: true });
  }
});

function setPlay(link, game, use3D = false) {
  link.href = use3D ? game.alternate : game.href;
  link.dataset.game = game.name + (use3D ? ' 3D' : '');
}

function setFavorite(button, game) {
  button.dataset.favorite = game.id;
  button.setAttribute('aria-label', '收藏' + game.name);
}

function renderShelf(id, games) {
  const shelf = document.getElementById(id);
  const list = shelf.querySelector('ul');
  const continuing = id === 'continue';
  list.replaceChildren();
  if (continuing) shelf.hidden = !games.length;
  else shelf.querySelector('.library-empty').hidden = games.length > 0;
  for (const game of games) {
    const card = document.querySelector('#saved-card').content.firstElementChild.cloneNode(true);
    card.dataset.preview = game.id;
    card.querySelector('img').src = 'assets/covers/optimized/' + game.id + '-640.webp';
    card.querySelector('.saved-details').href = 'game.html?id=' + encodeURIComponent(game.id);
    card.querySelector('h3').textContent = game.name;
    card.querySelector('p').textContent = continuing ? game.resume : game.highlights.join(' · ');
    setFavorite(card.querySelector('.favorite'), game);
    const play = card.querySelector('.tile-play');
    play.textContent = continuing ? '繼續遊戲 →' : '立即開玩 →';
    setPlay(play, game);
    list.append(card);
  }
  connectPreviews(list);
}

function renderLibrary() {
  const saved = [...readFavorites()].reverse().map((id) => catalogue.find((game) => game.id === id));
  renderShelf('favorites', saved.filter(Boolean));
  renderShelf('continue', catalogue.filter((game) => game.resume && hasSavedGame(game.id)));
}

function renderDetail(game) {
  document.title = game.name + '｜Clubhouse Games';
  const select = (selector) => detail.querySelector(selector);
  select('h1').textContent = game.name;
  select('.detail-en').textContent = game.en;
  select('.detail-meta').textContent = [game.category, game.players].filter(Boolean).join(' · ');
  select('.overview').textContent = game.overview;
  select('.technology').textContent = game.technology;
  select('.spec-link').href = game.specPath;
  const back = select('.detail-back');
  back.href = game.featured ? './#flagship-showcase' : './lab.html';
  back.textContent = game.featured ? '← 鎮館推薦' : '← 經典實驗室';
  for (const text of game.controls) {
    const line = document.createElement('li');
    line.textContent = text;
    select('ol').append(line);
  }
  for (const text of game.highlights) {
    const label = document.createElement('span');
    label.textContent = text;
    select('.detail-tags').append(label);
  }
  setFavorite(select('.favorite'), game);
  setPlay(select('.hall-play'), game);
  if (game.alternate) {
    select('.alternate').hidden = false;
    select('.hall-play').textContent = '輕量 2D';
    setPlay(select('.alternate'), game, true);
  }
  const video = select('video');
  const still = select('.detail-still');
  const image = 'assets/previews/' + game.id + '.webp';
  const poster = 'assets/covers/optimized/' + game.id + '-640.webp';
  video.poster = image;
  video.src = 'assets/previews/' + game.id + '.webm';
  video.setAttribute('aria-label', game.name + '實機短片');
  function showMedia(mode) {
    video.pause();
    const movie = mode === 'video';
    video.hidden = !movie;
    still.hidden = movie;
    still.src = mode === 'cover' ? poster : image;
    still.alt = game.name + (mode === 'cover' ? '封面' : '實機截圖');
    for (const option of detail.querySelectorAll('[data-media]')) {
      option.setAttribute('aria-pressed', String(option.dataset.media === mode));
    }
  }
  video.addEventListener('error', () => {
    select('[data-media="video"]').disabled = true;
    showMedia('still');
    notify('短片暫時無法播放，已改用實機截圖。');
  });
  for (const option of detail.querySelectorAll('[data-media]')) {
    option.addEventListener('click', () => showMedia(option.dataset.media));
  }
  detail.hidden = false;
}

function refresh() {
  if (library && catalogue) renderLibrary();
  if (detail && !detail.hidden) {
    const game = catalogue.find((item) => item.id === detail.querySelector('.favorite').dataset.favorite);
    const resume = game.resume && hasSavedGame(game.id);
    detail.querySelector('.resume-note').textContent = resume ? game.resume : '';
    if (!game.alternate) detail.querySelector('.hall-play').textContent = resume ? '繼續遊戲' : '立即開玩';
  }
  syncFavorites();
}

window.addEventListener('storage', (event) => {
  if (event.key === favoritesKey || event.key === null || ((library || detail) && isGameSaveKey(event.key))) {
    refresh();
  }
});
window.addEventListener('pageshow', (event) => { if (event.persisted) refresh(); });
connectPreviews(document);
syncFavorites();

if (detail || library) {
  const status = document.querySelector('#catalogue-status');
  try {
    const response = await fetch('assets/catalogue.json');
    if (!response.ok) throw new Error('Catalogue unavailable');
    catalogue = await response.json();
    const id = new URLSearchParams(location.search).get('id');
    const game = detail && catalogue.find((item) => item.id === id);
    if (detail && !game) {
      status.textContent = '找不到這款作品。請回首頁或到經典實驗室選擇遊戲。';
    } else {
      if (detail) renderDetail(game);
      refresh();
      status.hidden = true;
    }
  } catch {
    status.textContent = '暫時無法載入作品，請重新整理頁面。';
  }
}
