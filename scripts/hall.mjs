// Shared chrome for the static exhibition pages.
export function navigation(page) {
  const pages = [
    ['home', './', '首頁'], ['lab', 'lab.html', '經典實驗室'],
    ['library', 'library.html', '我的收藏'], ['about', 'about.html', '製作幕後'],
  ];
  const links = pages.map(([id, href, label]) =>
    `<a href="${href}"${id === page ? ' aria-current="page"' : ''}>${label}</a>`).join('\n          ');
  const lucky = page === 'home' || page === 'lab';
  const label = page === 'lab' ? '好手氣開局' : '隨機開局';
  return `  <header class="hall-header">
    <nav class="hall-width" aria-label="主要導覽">
      <a href="./" class="brand${page === 'lab' ? ' btn-back-gallery' : ''}"><img src="assets/clubhouse.svg" width="36" height="38" alt="" />Clubhouse Games</a>
      <div class="hall-links">
        <button type="button" class="nav-toggle" aria-expanded="false" aria-controls="hall-pages" aria-label="導覽選單">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18"/></svg>
        </button>
        <div class="hall-pages" id="hall-pages">
          ${links}
        </div>
      </div>
      <div class="hall-tools">
        <button type="button" class="sound-toggle" aria-label="介面音效" aria-pressed="false" title="介面音效">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-5v16l-5-5H3z"/><path class="sound-off" d="m16 10 5 5m-5 0 5-5"/><path class="sound-on" d="M16 8q4 4 0 8m3-11q7 7 0 14"/></svg>
        </button>${lucky ? `
        <button type="button" id="hero-lucky-btn" class="hall-lucky" aria-keyshortcuts="R">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3"/></svg>
          <span data-lucky-label>${label}</span>
        </button>` : ''}
      </div>
    </nav>
  </header>
  <div class="launch-screen" role="status" hidden>
    <img src="assets/clubhouse.svg" width="60" height="63" alt="" />
    <strong>Clubhouse Games</strong><span></span>
  </div>
  <div class="hall-notice" role="status"></div>`;
}

export function favoriteButton(folder, name) {
  return `<button class="favorite" type="button" data-favorite="${folder}" aria-label="收藏${name}" aria-pressed="false">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3.4 12.1C-2 5.9 6.5-.4 12 6.1c5.5-6.5 14-.2 8.6 6z"/></svg>
            </button>`;
}
