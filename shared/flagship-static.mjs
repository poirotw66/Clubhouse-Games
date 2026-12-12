// The two non-Vite games stage classic scripts so their local builds also work offline.
import { buildSync } from 'esbuild';
import { fileURLToPath } from 'node:url';

export function collectionScript() {
  return buildSync({
    entryPoints: [fileURLToPath(new URL('flagship.ts', import.meta.url))],
    bundle: true, format: 'iife', globalName: 'ClubEdition', target: 'es2020',
    write: false, minify: true,
  }).outputFiles[0].text;
}
