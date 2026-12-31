#!/usr/bin/env node
/**
 * Generate index.html (curated titles) and lab.html (classic & Astra titles)
 * plus README checklists from data/games.json.
 *
 * Usage: node scripts/generate-from-data.mjs
 */

import fs from 'fs';
import { lineup, secondsPerCut } from './previews/lineup.mjs';
import { navigation, favoriteButton } from './hall.mjs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const DATA_PATH = path.join(root, 'data', 'games.json');
const INDEX_PATH = path.join(root, 'index.html');
const LAB_PATH = path.join(root, 'lab.html');
const README_PATHS = [path.join(root, 'README.md'), path.join(root, 'README_tw.md')];

const data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
const details = JSON.parse(fs.readFileSync(path.join(root, 'data/showcase.json'), 'utf8'));
const byFolder = new Map(data.categories.flatMap(cat => cat.games.map(game => [game.gameFolder, game])));

function seasonalTitle(folder) {
  const { name, en, specPath } = byFolder.get(folder);
  const { highlights, pitch } = details[folder];
  return { folder, name, en, specPath, pitch, genre: highlights[0],
    href: './Games/' + folder + '/', image: 'assets/previews/' + folder };
}
export const BOUTIQUE_TITLES = [
  seasonalTitle('Kuang-Zhan'),
  seasonalTitle('Toy-Boxing'),
  seasonalTitle('Baseball-Life'),
  seasonalTitle('Dynasty'),
  seasonalTitle('Danmaku-Abyss'),
  seasonalTitle('Switchpoint-Run'),
  seasonalTitle('Puyo-Puyo'),
  seasonalTitle('Cyber-Neon-Rush'),
  seasonalTitle('Toy-Baseball'),
  seasonalTitle('Koi-Koi'),
  seasonalTitle('Coin-Cascade'),
  seasonalTitle('Connect-Four'),
  seasonalTitle('Every-Corner'),
  seasonalTitle('Brick-Kart-Racing'),
  seasonalTitle('Roguelike-Snake'),
  seasonalTitle('Big-Two'),
  seasonalTitle('Sailing'),
  seasonalTitle('Block-the-smash'),
  seasonalTitle('Clockwork-Keep'),
  {
    folder: 'Cinder-Keep',
    name: '燼火要塞',
    en: 'Cinder Keep',
    genre: '3D 微縮塔防',
    pitch: '選一座山城，守住三波來敵，摘下每一境的三顆星。',
    spotlight: { art: 'cinder-keep', lines: ['烽火燃起，守住灰燼山口。', '在五座微縮戰場間佈防，迎擊一波波來襲的敵軍。'] },
    href: './Games/Cinder-Keep/',
    specPath: '05-puzzle/cinder-keep.md',
    image: 'assets/flagship/cinder-keep',
  },
  {
    folder: 'Clip-Clop',
    name: '達達馬蹄',
    en: 'Clip Clop',
    genre: '節奏競速',
    pitch: '跟著四蹄節奏躍過五道欄架，挑戰金翼騎師服。',
    spotlight: { art: 'clip-clop', lines: ['聽見蹄聲了嗎？下一道欄架就在眼前。', '用四個按鍵控制馬蹄，抓準節奏，搶先衝線。'] },
    href: './Games/Clip-Clop/',
    specPath: '04-sports-arcade/clip-clop.md',
    image: 'assets/flagship/clip-clop',
  },
  {
    folder: 'Wall-Flip',
    name: '牆上翻滾',
    en: 'Wall Flip',
    genre: '翻轉特技',
    pitch: '飛離弧牆，完成倒掛、回正、著陸三連技。',
    spotlight: { art: 'wall-flip', lines: ['踩下油門，沿著霓虹弧牆一路衝上天際。', '在半空完成翻轉，抓準落地角度，接上下一段加速。'] },
    href: './Games/Wall-Flip/',
    alternate: './Games/Wall-Flip/index-3d.html',
    specPath: '04-sports-arcade/wall-flip.md',
    image: 'assets/flagship/wall-flip',
  },
  {
    folder: 'Blackjack-main',
    name: '二十一點',
    en: 'Blackjack',
    genre: '經典紙牌',
    pitch: '再要一張，還是停牌？回到關鍵一手，試試另一個決定。',
    href: './Games/Blackjack-main/',
    specPath: '01-cards/blackjack.md',
    image: 'assets/flagship/blackjack',
  },
  {
    folder: 'Reversi',
    name: '黑白棋',
    en: 'Reversi',
    genre: '策略棋盤',
    pitch: '夾住對手、搶下四角。賽後重走關鍵一步，看局勢如何改變。',
    href: './Games/Reversi/',
    specPath: '02-board/reversi.md',
    image: 'assets/flagship/reversi',
  },
  {
    folder: 'Tetris',
    name: '俄羅斯方塊',
    en: 'Tetris',
    genre: '益智消除',
    pitch: '旋轉、平移、落下。挑戰用有限的方塊清空整個盤面。',
    href: './Games/Tetris/',
    specPath: '05-puzzle/tetris.md',
    image: 'assets/flagship/tetris',
  },
];

export const BOUTIQUE_SET = new Set(BOUTIQUE_TITLES.map((item) => item.folder));

const CATEGORY_SVG = {
  cards: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10',
  board: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z',
  tiles: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z',
  sports: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />',
  puzzle: 'M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z',
  minigames: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 010-4V7a2 2 0 00-2-2H5z',
  astra: 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z',
};

const DEFAULT_ACCENT = '#1e4d38';
const LOCAL_PLAY_TERMS = {
  versus: '本機對戰 同機對戰 雙人對戰 local versus',
  coop: '雙人合作 同機合作 local co-op',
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

function playHref(game) {
  if (game.playPath) return game.playPath.replace(/^\//, '').replace(/\/?$/, '/');
  if (game.gameFolder) return `Games/${game.gameFolder}/`;
  return '';
}

const S_TIER_FOLDERS = new Set([
  'Kuang-Zhan', 'Toy-Boxing', 'Baseball-Life', 'Danmaku-Abyss', 'Switchpoint-Run',
  'Puyo-Puyo', 'Cyber-Neon-Rush', 'Toy-Baseball', 'Coin-Cascade', 'Brick-Kart-Racing',
  'Roguelike-Snake', 'Block-the-smash', 'Clockwork-Keep', 'Cinder-Keep', 'Clip-Clop',
  'Wall-Flip', 'Tetris', 'Instant-Flash',
  'Koi-Koi', 'Big-Two', 'Pick-Red', 'Mystery-Liquid-Sort', 'Blackjack-main', 'Dynasty', 'Sailing',
]);

function generateSpotlightHtml() {
  const features = BOUTIQUE_TITLES.filter((item) => item.spotlight);
  const slides = features.map(({ name, en, href, alternate, folder, spotlight }, index) => {
    const art = `assets/spotlight/${spotlight.art}`;
    const tierBadge = S_TIER_FOLDERS.has(folder) ? '<span class="spotlight-tier">S-TIER</span>' : '';
    return `        <div class="spotlight-slide" data-folder="${folder}"${index ? ' hidden' : ''}>
          <picture class="spotlight-art">
            <source media="(max-width: 700px)" srcset="${art}-mobile.webp" />
            <img src="${art}.webp" width="1983" height="793" alt="" ${index ? 'loading="lazy"' : 'fetchpriority="high"'} />
          </picture>
          <div class="spotlight-copy hall-width">
            <p class="spotlight-label"><svg aria-hidden="true"><use href="#laurel" /></svg>本期精選${tierBadge}</p>
            <h1>${escapeHtml(name)}</h1>
            <p class="spotlight-en" lang="en">${escapeHtml(en)}</p>
            <p class="spotlight-description">${spotlight.lines.map(escapeHtml).join('<br />')}</p>
            <div class="spotlight-actions">
              <a class="hall-play" href="${alternate || href}" data-game="${escapeHtml(name)}${alternate ? ' 3D' : ''}">
                <svg aria-hidden="true"><use href="#play" /></svg>${alternate ? '開玩 3D' : '立即開玩'}<span class="sr-only">${escapeHtml(name)}</span>
              </a>
              <button type="button" class="preview-trigger" aria-haspopup="dialog">
                <svg aria-hidden="true"><use href="#photo" /></svg>實機預覽
              </button>
            </div>
          </div>
        </div>`;
  });
  const thumbs = features.map(({ name, spotlight }, index) =>
    `            <button type="button" class="spotlight-thumb" aria-label="展示${escapeHtml(name)}" aria-pressed="${index === 0}">
              <img src="assets/spotlight/${spotlight.art}-thumb.webp" width="240" height="147" alt="" />
            </button>`);
  return `      <div aria-live="polite" aria-atomic="true">
${slides.join('\n')}
      </div>
      <button type="button" class="trailer-open" aria-haspopup="dialog" data-lineup="${lineup.join(' ')}" data-cut="${secondsPerCut}">
        <span><svg aria-hidden="true"><use href="#play" /></svg></span>旗艦預告<small>0:30</small>
      </button>
      <div class="spotlight-controls hall-width">
        <div class="spotlight-pager">
          <button type="button" aria-label="上一款"><svg aria-hidden="true"><use href="#chevron" /></svg></button>
          <button type="button" aria-label="下一款"><svg aria-hidden="true"><use href="#chevron" /></svg></button>
          <button type="button" class="cycle-toggle" aria-label="暫停輪播" hidden>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>
            <svg aria-hidden="true"><use href="#play" /></svg>
          </button>
          <span class="spotlight-count" aria-hidden="true"><b>01</b><span></span>${String(features.length).padStart(2, '0')}</span>
        </div>
        <div class="spotlight-thumbs">
${thumbs.join('\n')}
        </div>
      </div>`;
}

function generateReel() {
  return BOUTIQUE_TITLES.filter(item => details[item.folder].clip).map(({ folder, name, genre }) => {
    const { title, tip } = details[folder].clip;
    return `        <button class="reel-shot" type="button" data-reel="${folder}" data-tip="${escapeHtml(tip)}"
          aria-label="播放${escapeHtml(name)} · ${escapeHtml(title)}" aria-haspopup="dialog">
          <span class="reel-frame">
            <img src="assets/covers/optimized/${folder}-reel.webp" alt="" width="384" height="216" loading="lazy" decoding="async" />
            <svg aria-hidden="true"><use href="#play" /></svg>
          </span>
          <strong>${escapeHtml(title)}</strong><small>${escapeHtml(genre)}</small>
        </button>`;
  }).join('\n');
}

function generateBoutiqueShowcaseHtml() {
  return BOUTIQUE_TITLES.map((item, index) => {
    const name = escapeHtml(item.name);
    const isSTier = S_TIER_FOLDERS.has(item.folder);
    const tierAttr = isSTier ? ' data-tier="S"' : '';
    const tierPill = isSTier ? '\n            <span class="flagship-tier">S-TIER</span>' : '';
    return `        <article class="flagship-card" data-edition="${Math.ceil((BOUTIQUE_TITLES.length - index) / 6)}"${tierAttr} data-flagship="${item.folder}" data-preview="${item.folder}" data-still="${item.image}.webp" role="listitem">
          <button type="button" class="flagship-media" aria-label="預覽${name}實機畫面" aria-haspopup="dialog">
            <picture>
              <source type="image/webp" srcset="assets/covers/optimized/${item.folder}-640.webp" />
              <img src="assets/covers/optimized/${item.folder}-640.jpg" alt="${name}封面" width="640" height="360" loading="lazy" decoding="async" />
            </picture>
            <span class="flagship-genre">${escapeHtml(item.genre)}</span>${tierPill}
            <svg aria-hidden="true"><use href="#expand" /></svg>
          </button>
          ${favoriteButton(item.folder, name)}
          <div class="flagship-body">
            <h3 class="flagship-name"><a href="game.html?id=${item.folder}">${name}</a></h3>${item.name.endsWith(' ' + item.en) ? '' : `
            <p class="flagship-en" lang="en">${escapeHtml(item.en)}</p>`}
            <p class="flagship-pitch">${escapeHtml(item.pitch)}</p>
            <div class="flagship-foot">
              <a href="${escapeHtml(item.href)}" class="flagship-play" data-game="${name}">
                <svg aria-hidden="true"><use href="#play" /></svg>${item.alternate ? '輕量 2D' : '立即開玩'}<span class="sr-only">${name}</span>
              </a>
              ${item.alternate ? `<a class="flagship-alternate" href="${item.alternate}" data-game="${name} 3D" aria-label="${name} 3D">立體 3D ↗</a>\n              ` : ''}<a href="game.html?id=${item.folder}" class="flagship-spec">遊戲詳情<span class="sr-only">${name}</span></a>
            </div>
          </div>
        </article>`;
  }).join('\n\n');
}

/** Filter pills for lab.html: All pill plus one per category. */
function generateLabCategoryNavHtml(categories) {
  const total = categories.reduce((sum, cat) => sum + cat.games.length, 0);
  const all = `        <button type="button" class="filter-pill is-active" data-filter="all" aria-pressed="true">
          全部<span class="filter-pill-count">${total}</span>
        </button>`;
  const rest = categories.map(
    (cat) =>
      `        <button type="button" class="filter-pill" data-filter="${escapeHtml(cat.id)}" aria-pressed="false" style="--accent: ${escapeHtml(cat.accent ?? DEFAULT_ACCENT)}">
          ${escapeHtml(categoryShortLabel(cat.title))}<span class="filter-pill-count">${cat.games.length}</span>
        </button>`
  );
  return [all, ...rest].join('\n');
}

/** Astra hub row for lab.html */
function generateAstraZoneHtml(categories) {
  const astra = categories.find((cat) => cat.id === 'astra');
  if (!astra) return '';
  const accent = astra.accent ?? '#1e4d38';
  const count = astra.games.length;
  return `    <section class="astra-zone" id="astra-zone" aria-labelledby="astra-zone-title" style="--accent: ${escapeHtml(accent)}">
      <div class="astra-zone-copy">
        <h2 id="astra-zone-title" class="astra-zone-title font-tc">Astra</h2>
        <p class="astra-zone-sub font-tc">GPT-6 實驗畫廊 · ${count} 款</p>
      </div>
      <div class="astra-zone-actions site-nav">
        <a href="gpt6-astra/" class="astra-zone-cta focus-ring font-tc">進入畫廊</a>
        <a href="#category-astra" class="astra-zone-list focus-ring font-tc">本頁清單</a>
      </div>
    </section>`;
}

/** Game tiles for lab.html */
function generateLabMenuHtml(categories) {
  const out = [];
  for (const cat of categories) {
    const accent = cat.accent ?? DEFAULT_ACCENT;
    const shortLabel = categoryShortLabel(cat.title);
    const hubLink =
      cat.id === 'astra'
        ? `\n          <a href="gpt6-astra/" class="group-hub focus-ring font-tc">畫廊</a>`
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
      const folderKey = game.gameFolder || href.replace(/\/$/, '').split('/').pop();
      const localPlay = hasPlay && LOCAL_PLAY_TERMS[game.localPlay];
      const searchTerms = [
        game.name,
        game.en,
        game.desc,
        game.players,
        game.players?.startsWith('1') && '單人 一人 1 人 1人 solo',
        localPlay && `雙人 兩人 2 人 2人 同機雙人 local multiplayer 2 players ${localPlay}`,
        shortLabel,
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

      const players = game.players
        ? `<span class="tile-players font-tc" aria-label="遊玩人數 ${escapeHtml(game.players)}">${escapeHtml(game.players)}</span>`
        : '';

      const coverPath = game.gameFolder
        ? path.join(root, 'assets', 'covers', `${game.gameFolder}.jpg`)
        : '';
      const hasCover = coverPath && fs.existsSync(coverPath);
      const optimized = `assets/covers/optimized/${escapeHtml(game.gameFolder)}`;
      const cover = hasCover
        ? `<div class="tile-cover">
              <picture class="block h-full">
                <source type="image/webp" srcset="${optimized}-320.webp 320w, ${optimized}-640.webp 640w" sizes="(min-width: 1280px) 300px, (min-width: 768px) 33vw, (min-width: 640px) 50vw, 100vw" />
                <img src="${optimized}-640.jpg" alt="" width="640" height="360" loading="lazy" decoding="async" />
              </picture>
            </div>`
        : '';

      out.push(`          <li class="game-tile${hasPlay ? '' : ' is-todo'}${hasCover ? ' has-cover' : ''}" data-preview="${folderKey}" data-search="${escapeHtml(searchTerms)}" data-name="${escapeHtml(game.name)}"${folderKey ? ` data-folder="${escapeHtml(folderKey)}"` : ''}>
            <a href="game.html?id=${folderKey}" class="cover-link" aria-label="查看${escapeHtml(game.name)}詳情">${cover}</a>
            ${favoriteButton(folderKey, escapeHtml(game.name))}
            <div class="tile-head">
              <div class="tile-titles">
                <h3 class="tile-name font-tc">${escapeHtml(game.name)}</h3>${game.en && !game.name.includes(game.en) ? `
                <p class="tile-en">${escapeHtml(game.en)}</p>` : ''}
              </div>
              <div class="tile-meta-badges">
                ${players}
              </div>
            </div>
            ${game.desc ? `<p class="tile-desc font-tc">${escapeHtml(game.desc)}</p>` : ''}
            <div class="tile-foot">
              ${action}
              <a href="game.html?id=${folderKey}" class="tile-spec">遊戲詳情<span class="sr-only">：${escapeHtml(game.name)}</span></a>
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

// 1. Read catalog data
const allCategories = data.categories;
const catalogue = allCategories.flatMap((category) => category.games.map((game) => {
  const { gameFolder: id, specPath, players } = game;
  const featured = BOUTIQUE_TITLES.find((title) => title.folder === id);
  if (!details[id]) throw new Error('Missing showcase content for ' + id);
  return {
    id, name: featured?.name || game.name, en: featured?.en || game.en,
    category: categoryShortLabel(category.title), players, specPath, href: playHref(game),
    alternate: featured?.alternate?.replace(/^\.\//, ''), featured: Boolean(featured),
    ...details[id],
  };
}));
fs.writeFileSync(path.join(root, 'assets/catalogue.json'), JSON.stringify(catalogue));


for (const page of ['index', 'lab', 'library', 'game', 'about']) {
  const file = path.join(root, page + '.html');
  fs.writeFileSync(file, replaceBetween(
    fs.readFileSync(file, 'utf8'), '<!-- GENERATED_HEADER -->', '<!-- /GENERATED_HEADER -->',
    navigation(page === 'index' ? 'home' : page)
  ));
}

const totalGames = allCategories.reduce((sum, cat) => sum + cat.games.length, 0);

// Filter categories for lab.html
const labCategories = allCategories
  .map((cat) => ({
    ...cat,
    games: cat.games.filter((g) => !BOUTIQUE_SET.has(g.gameFolder)),
  }))
  .filter((cat) => cat.games.length > 0);

const labTotalGames = labCategories.reduce((sum, cat) => sum + cat.games.length, 0);

// 2. Update index.html (boutique titles)
const boutiqueShowcaseHtml = generateBoutiqueShowcaseHtml();
let indexContent = fs.readFileSync(INDEX_PATH, 'utf8');
indexContent = replaceBetween(indexContent, '<!-- GENERATED_REEL -->', '<!-- /GENERATED_REEL -->', generateReel());

indexContent = replaceBetween(
  indexContent,
  '<!-- GENERATED_SPOTLIGHT -->',
  '<!-- /GENERATED_SPOTLIGHT -->',
  generateSpotlightHtml()
);

if (indexContent.includes('<!-- GENERATED_BOUTIQUE_GALLERY -->')) {
  indexContent = replaceBetween(
    indexContent,
    '<!-- GENERATED_BOUTIQUE_GALLERY -->',
    '<!-- /GENERATED_BOUTIQUE_GALLERY -->',
    boutiqueShowcaseHtml
  );
}

// Update truthful stat counts
indexContent = indexContent
  .replace(/(id="lab-total-stat"[^>]*>)[^<]*/g, `$1${labTotalGames}`);

fs.writeFileSync(INDEX_PATH, indexContent);
console.log('Updated index.html (boutique titles)');

// 3. Update lab.html if exists
if (fs.existsSync(LAB_PATH)) {
  const labCategoryNavHtml = generateLabCategoryNavHtml(labCategories);
  const labMenuHtml = generateLabMenuHtml(labCategories);
  const astraZoneHtml = generateAstraZoneHtml(labCategories);

  let labContent = fs.readFileSync(LAB_PATH, 'utf8');
  labContent = replaceBetween(
    labContent,
    '<!-- GENERATED_CATEGORY_NAV -->',
    '<!-- /GENERATED_CATEGORY_NAV -->',
    labCategoryNavHtml
  );
  labContent = replaceBetween(
    labContent,
    '<!-- GENERATED_GAMES_MENU -->',
    '<!-- /GENERATED_GAMES_MENU -->',
    labMenuHtml
  );
  labContent = replaceBetween(
    labContent,
    '<!-- GENERATED_ASTRA_ZONE -->',
    '<!-- /GENERATED_ASTRA_ZONE -->',
    astraZoneHtml
  );

  labContent = labContent
    .replace(/玩法探索 \d+ 款遊戲/g, `玩法探索 ${labTotalGames} 款遊戲`)
    .replace(/(id="game-count-stat"[^>]*>)[^<]*/g, `$1${labTotalGames}`)
    .replace(/(id="category-count-stat"[^>]*>)[^<]*/g, `$1${labCategories.length}`)
    .replace(/(id="empty-total"[^>]*>)[^<]*/g, `$1${labTotalGames}`);

  fs.writeFileSync(LAB_PATH, labContent);
  console.log('Updated lab.html (classic & Astra titles)');
}

const aboutPath = path.join(root, 'about.html');
fs.writeFileSync(aboutPath, fs.readFileSync(aboutPath, 'utf8')
  .replace(/現在主館展出.+?款精選遊戲，經典實驗室收錄另外 \d+ 款作品。/,
    `現在主館展出 ${BOUTIQUE_TITLES.length} 款精選遊戲，經典實驗室收錄另外 ${labTotalGames} 款作品。`));

// 4. Update README files
const tableMd = generateReadmeTable(allCategories);
const checklistMd = generateReadmeChecklist(allCategories);
for (const readmePath of README_PATHS) {
  let readmeContent = fs.readFileSync(readmePath, 'utf8');
  readmeContent = replaceBetween(readmeContent, '<!-- GENERATED_TABLE -->', '<!-- /GENERATED_TABLE -->', tableMd.trim());
  readmeContent = replaceBetween(readmeContent, '<!-- GENERATED_GAMES_CHECKLIST -->', '<!-- /GENERATED_GAMES_CHECKLIST -->', checklistMd.trim());
  fs.writeFileSync(readmePath, readmeContent);
  console.log(`Updated ${path.basename(readmePath)}`);
}
