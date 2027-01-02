#!/usr/bin/env node
/** Build offline CJK subsets after generating the hub menu. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const root = fileURLToPath(new URL('../', import.meta.url));
const fontsDir = path.join(root, 'assets/fonts');
// Generated pages already include the visible catalogue entries. Strip non-rendered
// HTML metadata/attributes and keep body-only prose glyphs in weight 400 so weights
// 500/600 only carry glyphs actually rendered in headings, controls, badges and scripts.
const htmlInputs = ['index.html', 'lab.html'];
const jsInputs = ['assets/menu.js', 'assets/showcase.js', 'assets/hall-media.js'];

function stripNonVisibleHtml(html) {
  return html
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
}

function extractTips(html) {
  return [...html.matchAll(/data-tip="([^"]*)"/g)].map((m) => m[1]).join(' ');
}

function stripBodyOnlyProse(html) {
  return html
    .replace(
      /<p\b[^>]*class="[^"]*\b(?:tile-desc|flagship-pitch|spotlight-description|hall-copy|footer-note|section-sub|group-desc|astra-zone-sub|empty-state-sub|collection-desc|library-empty)\b[^"]*"[^>]*>[\s\S]*?<\/p>/gi,
      ' ',
    )
    .replace(/<span\b[^>]*class="[^"]*\b(?:stier-desc|tile-players)\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' ')
    .replace(/<small\b[^>]*>[\s\S]*?<\/small>/gi, ' ');
}

function stripJsComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^\s*\/\/.*$/gm, ' ');
}

function collectNonLatin(chunks) {
  return [...new Set([...chunks.join('\n')].filter((char) => char.codePointAt(0) > 0xff))]
    .sort((a, b) => a.codePointAt(0) - b.codePointAt(0))
    .join('');
}

const htmlSources = await Promise.all(htmlInputs.map((file) => fs.readFile(path.join(root, file), 'utf8')));
const jsSources = await Promise.all(jsInputs.map((file) => fs.readFile(path.join(root, file), 'utf8')));
const cleanedJs = jsSources.map(stripJsComments);

const visibleHtml = htmlSources.map(stripNonVisibleHtml);
const regularText = collectNonLatin([
  ...visibleHtml.map((html) => html.replace(/<[^>]+>/g, ' ')),
  ...htmlSources.map(extractTips),
  ...cleanedJs,
  '遊戲總覽',
]);
const emphasisText = collectNonLatin([
  ...visibleHtml.map((html) => stripBodyOnlyProse(html).replace(/<[^>]+>/g, ' ')),
  ...cleanedJs,
  '遊戲總覽',
]);

if (!regularText || !emphasisText) {
  throw new Error('Hub font corpus contains no non-Latin characters.');
}

const corpusByWeight = {
  400: regularText,
  500: emphasisText,
  600: emphasisText,
};

const output = path.join(fontsDir, 'optimized');
await fs.mkdir(output, { recursive: true });
let originalBytes = 0;
let subsetBytes = 0;
for (const weight of [400, 500, 600]) {
  const source = await fs.readFile(path.join(fontsDir, 'files', `noto-sans-tc-chinese-traditional-${weight}-normal.woff2`));
  const subset = await subsetFont(source, corpusByWeight[weight], {
    targetFormat: 'woff2',
    // Preserve copyright, license, and license URL metadata in each derivative.
    preserveNameIds: [0, 13, 14],
  });
  if (subset.length > 128 * 1024) {
    throw new Error(`Hub CJK font ${weight} exceeds the 128 KiB subset budget.`);
  }
  await fs.writeFile(path.join(output, `noto-sans-tc-hub-${weight}.woff2`), subset);
  originalBytes += source.length;
  subsetBytes += subset.length;
}
console.log(
  `Hub CJK fonts: ${(originalBytes / 1024).toFixed(0)} KiB originals -> ` +
  `${(subsetBytes / 1024).toFixed(0)} KiB subsets (${[...regularText].length} regular / ${[...emphasisText].length} emphasis chars, weights 400/500/600).`,
);
