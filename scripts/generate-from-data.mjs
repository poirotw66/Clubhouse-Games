#!/usr/bin/env node
/**
 * Generate index.html games menu and README.md checklist from data/games.json.
 * Run after editing data/games.json so menu and README stay in sync.
 * Usage: node scripts/generate-from-data.mjs
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const DATA_PATH = path.join(root, 'data', 'games.json');
const INDEX_PATH = path.join(root, 'index.html');
// Both READMEs carry the same generated blocks; only the prose around them
// differs. README_tw.md was left out here once and silently drifted a game
// behind, so keep them in one list.
const README_PATHS = [path.join(root, 'README.md'), path.join(root, 'README_tw.md')];

const CATEGORY_SVG = {
  cards: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10',
  board: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z',
  tiles: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z',
  sports: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />',
  puzzle: 'M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z',
  minigames: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 010-4V7a2 2 0 00-2-2H5z',
  astra: 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z',
};

const DEFAULT_ACCENT = '#2dd4bf';
const LOCAL_PLAY_TERMS = {
  versus: '本機對戰 本机对战 同機對戰 同机对战 雙人對戰 双人对战 local versus',
  coop: '雙人合作 双人合作 同機合作 同机合作 local co-op',
};

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function categoryIconSvg(categoryId) {
  const svgContent = CATEGORY_SVG[categoryId] ?? '';
  return svgContent.startsWith('<path')
    ? svgContent
    : `<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${svgContent}" />`;
}

/** Hub headings omit catalogue index numbers (01 / 02 …) — order is shown by position. */
function categoryDisplayTitle(title) {
  return String(title).replace(/^\d+\s+/, '');
}

function categoryShortLabel(title) {
  const short = categoryDisplayTitle(title).replace(/類型$/, '');
  const aliases = {
    運動機檯: '運動',
    串聯拼砌: '益智',
    迷你遊戲: '迷你',
    'Astra 實驗': 'Astra',
  };
  return aliases[short] ?? short;
}

/** Menu / README play href: optional playPath for static trees outside Games/. */
function playHref(game) {
  if (game.playPath) return game.playPath.replace(/^\//, '').replace(/\/?$/, '/');
  if (game.gameFolder) return `Games/${game.gameFolder}/`;
  return '';
}

/** Filter buttons: an "all" pill, a "cockpit" highlight pill, plus one per category. */
function generateCategoryNavHtml(categories) {
  const total = categories.reduce((sum, cat) => sum + cat.games.length, 0);
  let cockpitTotal = 0;
  for (const cat of categories) {
    for (const game of cat.games) {
      if (!game.playPath && game.gameFolder) cockpitTotal++;
    }
  }
  const all = `        <button type="button" class="filter-pill is-active" data-filter="all" aria-pressed="true">
          全部<span class="filter-pill-count">${total}</span>
        </button>`;
  const cockpit = `        <button type="button" class="filter-pill filter-pill--cockpit" data-filter="cockpit" aria-pressed="false" style="--accent: #2dd4bf">
          🔥 雙翼座艙<span class="filter-pill-count">${cockpitTotal}</span>
        </button>`;
  const rest = categories.map(
    (cat) =>
      `        <button type="button" class="filter-pill" data-filter="${escapeHtml(cat.id)}" aria-pressed="false" style="--accent: ${escapeHtml(cat.accent ?? DEFAULT_ACCENT)}">
          ${escapeHtml(categoryShortLabel(cat.title))}<span class="filter-pill-count">${cat.games.length}</span>
        </button>`
  );
  return [all, cockpit, ...rest].join('\n');
}

/** Quiet Astra hub row (below toolbar): gallery + in-page jump. Empty when no astra category. */
function generateAstraZoneHtml(categories) {
  const astra = categories.find((cat) => cat.id === 'astra');
  if (!astra) return '';
  const accent = astra.accent ?? '#64748b';
  const count = astra.games.length;
  return `    <section class="astra-zone" id="astra-zone" aria-labelledby="astra-zone-title" style="--accent: ${escapeHtml(accent)}">
      <div class="astra-zone-copy">
        <h2 id="astra-zone-title" class="astra-zone-title font-tc">Astra</h2>
        <p class="astra-zone-sub font-tc">GPT-6 實驗畫廊 · ${count} 款</p>
      </div>
      <div class="astra-zone-actions">
        <a href="gpt6-astra/" class="astra-zone-cta focus-ring font-tc">進入畫廊</a>
        <a href="#category-astra" class="astra-zone-list focus-ring font-tc">本頁清單</a>
      </div>
    </section>`;
}

function generateMenuHtml(categories) {
  const out = [];
  for (const cat of categories) {
    const accent = cat.accent ?? DEFAULT_ACCENT;
    const shortLabel = categoryShortLabel(cat.title);
    const hubLink =
      cat.id === 'astra'
        ? `
          <a href="gpt6-astra/" class="group-hub focus-ring font-tc">畫廊</a>`
        : '';
    out.push(`      <section class="game-group" id="${escapeHtml(cat.htmlId)}" data-category="${escapeHtml(cat.id)}" style="--accent: ${escapeHtml(accent)}" aria-labelledby="${escapeHtml(cat.htmlId)}-title">
        <div class="group-head">
          <span class="group-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">${categoryIconSvg(cat.id)}</svg>
          </span>
          <h2 class="group-title font-tc" id="${escapeHtml(cat.htmlId)}-title">${escapeHtml(categoryDisplayTitle(cat.title))}</h2>${hubLink}
          <span class="group-count" aria-label="共 ${cat.games.length} 款遊戲">${cat.games.length}</span>
        </div>
        <ul class="game-grid" role="list">`);

    for (const game of cat.games) {
      const href = playHref(game);
      const hasPlay = !!href;
      const isCockpit = Boolean(!game.playPath && game.gameFolder);
      const folderKey = game.gameFolder || href.replace(/\/$/, '').split('/').pop();
      const localPlay = hasPlay && LOCAL_PLAY_TERMS[game.localPlay];
      const searchTerms = [
        game.name,
        game.en,
        game.desc,
        game.players,
        game.players?.startsWith('1') && '單人 单人 一人 1 人 1人 solo',
        localPlay && `雙人 双人 兩人 两人 2 人 2人 同機雙人 同机双人 local multiplayer 2 players ${localPlay}`,
        shortLabel,
        isCockpit ? '雙翼座艙 cockpit pro 戰術雷達 遙測' : '',
        game.gameFolder,
        game.playPath,
        game.specPath.split('/').pop()?.replace('.md', ''),
      ]
        .filter(Boolean)
        .join(' ');

      const action = hasPlay
        ? `<a href="${escapeHtml(href)}" class="tile-play" data-game="${escapeHtml(game.name)}">
                進入遊戲
                <svg class="tile-play-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7l5 5-5 5M6 12h12" /></svg>
                <span class="sr-only">：${escapeHtml(game.name)}</span>
              </a>`
        : '<span class="tile-play is-disabled">尚未實作</span>';

      const cockpitBadge = isCockpit
        ? `<span class="tile-badge-cockpit font-tc" title="已搭載雙翼電競座艙與即時戰況遙測"><span class="badge-dot" aria-hidden="true"></span>雙翼座艙</span>`
        : '';

      const players = game.players
        ? `<span class="tile-players font-tc" aria-label="遊玩人數 ${escapeHtml(game.players)}">${escapeHtml(game.players)}</span>`
        : '';

      const coverPath = game.gameFolder
        ? path.join(root, 'assets', 'covers', `${game.gameFolder}.jpg`)
        : '';
      const hasCover = coverPath && fs.existsSync(coverPath);
      const optimized = `assets/covers/optimized/${escapeHtml(game.gameFolder)}`;
      const cover = hasCover
        ? `<div class="tile-cover" aria-hidden="true">
              <picture class="block h-full">
                <source type="image/webp" srcset="${optimized}-320.webp 320w, ${optimized}-640.webp 640w" sizes="(min-width: 1280px) 300px, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw" />
                <img src="${optimized}-640.jpg" alt="" width="640" height="480" loading="lazy" decoding="async" />
              </picture>
            </div>`
        : '';

      out.push(`          <li class="game-tile${hasPlay ? '' : ' is-todo'}${hasCover ? ' has-cover' : ''}${isCockpit ? ' is-cockpit' : ''}" data-search="${escapeHtml(searchTerms)}" data-name="${escapeHtml(game.name)}"${folderKey ? ` data-folder="${escapeHtml(folderKey)}"` : ''}${isCockpit ? ' data-cockpit="true"' : ''}>
            ${cover}
            <div class="tile-head">
              <span class="tile-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">${categoryIconSvg(cat.id)}</svg>
              </span>
              <div class="tile-titles">
                <h3 class="tile-name font-tc">${escapeHtml(game.name)}</h3>
                ${game.en ? `<p class="tile-en">${escapeHtml(game.en)}</p>` : ''}
              </div>
              <div class="tile-meta-badges">
                ${cockpitBadge}
                ${players}
              </div>
            </div>
            ${game.desc ? `<p class="tile-desc font-tc">${escapeHtml(game.desc)}</p>` : ''}
            <div class="tile-foot">
              ${action}
              <a href="${escapeHtml(game.specPath)}" class="tile-spec">規格<span class="sr-only">：${escapeHtml(game.name)}</span></a>
            </div>
          </li>`);
    }
    out.push('        </ul>\n      </section>');
  }
  return out.join('\n\n');
}

const CATEGORY_FOLDERS = {
  cards: '01-cards',
  board: '02-board',
  tiles: '03-tiles-dice',
  sports: '04-sports-arcade',
  puzzle: '05-puzzle',
  minigames: '06-minigames',
  astra: '07-astra',
};

function generateReadmeTable(categories) {
  const rows = categories.map((c) => {
    const folder = c.folder || CATEGORY_FOLDERS[c.id] || '06-minigames';
    const label = c.title.replace(/^\d+\s+/, '');
    return `| ${label} | [${folder}/](${folder}/) | ${c.games.length} |`;
  });
  return [
    '| 類別 | 資料夾 | 遊戲數 |',
    '|------|--------|--------|',
    ...rows,
    '',
  ].join('\n');
}

function generateReadmeChecklist(categories) {
  const out = [];
  for (const cat of categories) {
    out.push(`## ${cat.readmeTitle}`);
    for (const game of cat.games) {
      const href = playHref(game);
      const done = href ? 'x' : ' ';
      const playPart = href ? ` → [${href}](${href})` : '';
      out.push(`- [${done}] [${game.name}](${game.specPath})${playPart}`);
    }
    out.push('');
  }
  return out.join('\n');
}

function replaceBetween(content, startMark, endMark, replacement) {
  const start = content.indexOf(startMark);
  const end = content.indexOf(endMark);
  if (start === -1 || end === -1 || end <= start) {
    throw new Error(`Markers not found or invalid: ${startMark} / ${endMark}`);
  }
  return content.slice(0, start + startMark.length) + '\n' + replacement + '\n' + content.slice(end);
}

const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
const categories = data.categories;

const menuHtml = generateMenuHtml(categories);
const categoryNavHtml = generateCategoryNavHtml(categories);
const astraZoneHtml = generateAstraZoneHtml(categories);
const totalGames = categories.reduce((sum, cat) => sum + cat.games.length, 0);

let indexContent = fs.readFileSync(INDEX_PATH, 'utf8');
indexContent = replaceBetween(indexContent, '    <!-- GENERATED_GAMES_MENU -->', '    <!-- /GENERATED_GAMES_MENU -->', menuHtml);
indexContent = replaceBetween(indexContent, '        <!-- GENERATED_CATEGORY_NAV -->', '        <!-- /GENERATED_CATEGORY_NAV -->', categoryNavHtml);
indexContent = replaceBetween(indexContent, '    <!-- GENERATED_ASTRA_ZONE -->', '    <!-- /GENERATED_ASTRA_ZONE -->', astraZoneHtml);
// Keep the no-JS stat counts truthful even before menu.js runs.
indexContent = indexContent
  .replace(/(id="game-count-stat"[^>]*>)[^<]*/, `$1${totalGames}`)
  .replace(/(id="flagship-total-stat"[^>]*>)[^<]*/, `$1${totalGames}`)
  .replace(/(id="category-count-stat"[^>]*>)[^<]*/, `$1${categories.length}`);
fs.writeFileSync(INDEX_PATH, indexContent);
console.log('Updated index.html');

const tableMd = generateReadmeTable(categories);
const checklistMd = generateReadmeChecklist(categories);
for (const readmePath of README_PATHS) {
  let readmeContent = fs.readFileSync(readmePath, 'utf8');
  readmeContent = replaceBetween(readmeContent, '<!-- GENERATED_TABLE -->', '<!-- /GENERATED_TABLE -->', tableMd.trim());
  readmeContent = replaceBetween(readmeContent, '<!-- GENERATED_GAMES_CHECKLIST -->', '<!-- /GENERATED_GAMES_CHECKLIST -->', checklistMd.trim());
  fs.writeFileSync(readmePath, readmeContent);
  console.log(`Updated ${path.basename(readmePath)}`);
}
