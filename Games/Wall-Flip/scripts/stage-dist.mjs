import { collectionScript } from '../../../shared/flagship-static.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = fileURLToPath(new URL('..', import.meta.url));
const outDir = path.join(gameDir, 'dist');
const excluded = new Set(['dist', 'node_modules']);
const shouldCopy = (source) => !excluded.has(path.basename(source));

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir);
// Copy each source separately because the output lives inside the game directory.
for (const entry of fs.readdirSync(gameDir).filter(shouldCopy)) {
  fs.cpSync(path.join(gameDir, entry), path.join(outDir, entry), {
    recursive: true,
    filter: shouldCopy,
  });
}

const edition = collectionScript();
for (const name of ['index.html', 'index-3d.html']) {
  const file = path.join(outDir, name);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('/*__COLLECTION__*/', () => edition));
}
for (const required of ['stunt-arena.js', 'vfx-3d.js', 'experience.css', 'launch-screen.js']) {
  if (!fs.existsSync(path.join(outDir, required))) {
    throw new Error(`Missing staged build asset in dist/: ${required}`);
  }
}
