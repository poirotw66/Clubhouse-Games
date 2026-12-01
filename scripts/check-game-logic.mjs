import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const [compiler, ...args] = process.argv.slice(2);
if (compiler !== 'tsc' && compiler !== 'esbuild') {
  console.error('Usage: node check-game-logic.mjs <tsc|esbuild> [self-check args...]');
  process.exit(1);
}

const gameDir = fs.realpathSync(process.cwd());
const require = createRequire(path.join(gameDir, 'package.json'));
// Keep the compiled scripts at their original depth so their relative asset paths work.
const outDir = fs.mkdtempSync(path.join(gameDir, '.self-check-'));
const entry = 'scripts/self-check.ts';

function runNode(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

try {
  if (compiler === 'esbuild') {
    const output = path.join(outDir, 'self-check.cjs');
    const esbuild = require('esbuild');
    await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      outfile: output,
    });
    process.exitCode = runNode(output, args);
  } else {
    const sourceDir = path.join('src', 'game');
    const sourceFiles = fs.readdirSync(sourceDir)
      .filter((name) => name.endsWith('.ts'))
      .map((name) => path.join(sourceDir, name));
    fs.writeFileSync(path.join(outDir, 'package.json'), JSON.stringify({ type: 'commonjs' }));
    process.exitCode = runNode(require.resolve('typescript/bin/tsc'), [
      '--module', 'CommonJS', '--moduleResolution', 'Node', '--target', 'ES2022',
      '--outDir', outDir, entry, ...sourceFiles,
    ]);
    if (process.exitCode === 0) {
      process.exitCode = runNode(path.join(outDir, 'scripts', 'self-check.js'), args);
    }
  }
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
