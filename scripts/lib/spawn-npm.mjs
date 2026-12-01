import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

function findNpmCli() {
  const npmExecPath = process.env.npm_execpath;
  if (npmExecPath && path.basename(npmExecPath) === 'npm-cli.js') return npmExecPath;

  const pathDirectories = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  return [path.dirname(process.execPath), ...pathDirectories]
    .map((directory) => path.join(directory, 'node_modules', 'npm', 'bin', 'npm-cli.js'))
    .find(existsSync);
}

export function spawnNpm(args, options) {
  // On Windows the standard npm launcher is a batch file. Use its JS entry
  // point so npm arguments can be passed directly without shell expansion.
  const npmCli = process.platform === 'win32' ? findNpmCli() : undefined;
  if (npmCli) return spawn(process.execPath, [npmCli, ...args], options);
  return spawn('npm', args, options);
}
