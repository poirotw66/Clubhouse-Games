#!/usr/bin/env node
/**
 * Build Games/Cinder-Keep/dist/index.html from modular src/*.js, src/shell.html,
 * and vendored three.module.min.js (Node ESM equivalent of upstream tools/build.py).
 */
import fs from 'node:fs';
import { collectionScript } from '../../shared/flagship-static.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GAME_ROOT = path.dirname(fileURLToPath(import.meta.url));

/**
 * Convert vendored Three.js ES module bundle into a classic inline IIFE defining global `THREE`.
 */
export function buildThreeClassic(root = GAME_ROOT) {
  const src = fs.readFileSync(path.join(root, 'vendor', 'three.module.min.js'), 'utf8');
  const exportStart = src.lastIndexOf('export{');
  const exportEnd = src.lastIndexOf('}');
  if (exportStart === -1 || exportEnd === -1 || exportEnd <= exportStart) {
    throw new Error('Could not locate trailing export{...} block in vendor/three.module.min.js');
  }

  const body = src.slice(0, exportStart);
  const names = src.slice(exportStart + 7, exportEnd);
  const pairs = [];

  for (const rawItem of names.split(',')) {
    const item = rawItem.trim();
    if (!item) continue;
    const asIndex = item.indexOf(' as ');
    if (asIndex !== -1) {
      const local = item.slice(0, asIndex).trim();
      const exported = item.slice(asIndex + 4).trim();
      pairs.push(`${exported}:${local}`);
    } else {
      pairs.push(`${item}:${item}`);
    }
  }

  const out = `var THREE=(function(){${body}\nreturn {${pairs.join(',')}};})();`;
  if (out.includes('</script')) {
    throw new Error('Built Three.js bundle unexpectedly contains </script');
  }
  return out;
}

/**
 * Assemble sorted src/*.js files into the strict-mode game IIFE.
 */
export function assembleGameSource(root = GAME_ROOT) {
  const srcDir = path.join(root, 'src');
  const files = fs
    .readdirSync(srcDir)
    .filter((name) => name.endsWith('.js'))
    .sort();
  if (files.length === 0) {
    throw new Error('No src/*.js source files found');
  }

  const parts = files.map((name) => fs.readFileSync(path.join(srcDir, name), 'utf8'));
  const code = `(function(){\n'use strict';\n${parts.join('\n')}\n})();`;
  if (code.includes('</script')) {
    throw new Error('Assembled game bundle unexpectedly contains </script');
  }
  return { code, files };
}

/**
 * Build dist/index.html and stage license/notice files.
 */
export function build(root = GAME_ROOT) {
  const shell = fs.readFileSync(path.join(root, 'src', 'shell.html'), 'utf8');
  const threeCode = buildThreeClassic(root);
  const { code: gameCode, files } = assembleGameSource(root);

  // Use replacer callbacks so '$' sequences inside minified code are never interpreted.
  const html = shell
    .replace('/*__COLLECTION__*/', collectionScript)
    .replace('/*__EXPEDITION_CSS__*/', () => fs.readFileSync(path.join(root, 'src', 'expedition.css'), 'utf8'))
    .replace('/*__THREE__*/', () => threeCode)
    .replace('/*__GAME__*/', () => gameCode);

  const distDir = path.join(root, 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const outHtml = path.join(distDir, 'index.html');
  fs.writeFileSync(outHtml, html, 'utf8');
  fs.copyFileSync(path.join(root, 'src', 'expedition.webp'), path.join(distDir, 'expedition.webp'));

  fs.copyFileSync(path.join(root, 'LICENSE'), path.join(distDir, 'LICENSE'));
  fs.copyFileSync(
    path.join(root, 'vendor', 'LICENSE-three.txt'),
    path.join(distDir, 'LICENSE-three.txt'),
  );
  fs.copyFileSync(path.join(root, 'NOTICE.txt'), path.join(distDir, 'NOTICE.txt'));

  return { outHtml, bytes: Buffer.byteLength(html, 'utf8'), files };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { outHtml, bytes, files } = build();
  console.log(`Built ${bytes} bytes from ${files.length} modules -> ${outHtml}`);
}
