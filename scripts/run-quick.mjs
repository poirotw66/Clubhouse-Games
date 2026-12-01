import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [target, ...args] = process.argv.slice(2);
const env = { ...process.env, CLUBHOUSE_TEST_PROFILE: 'quick' };
let command;

switch (target) {
  case 'browser':
    command = [fileURLToPath(import.meta.resolve('@playwright/test/cli')), 'test'];
    break;
  case 'games':
    env.CHECK_JOBS ||= '2';
    command = [fileURLToPath(new URL('./run-in-games.mjs', import.meta.url)), 'check'];
    break;
  default:
    console.error('Usage: node scripts/run-quick.mjs <browser|games> [args...]');
    process.exit(1);
}

const result = spawnSync(process.execPath, [...command, ...args], { env, stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
