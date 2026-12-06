import { config } from 'dotenv';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
config({ path: resolve(root, '.env') });

if (!process.env.TEST_DATABASE_URL) {
  throw new Error('Set TEST_DATABASE_URL in .env before running server integration tests.');
}

const childEnv = {
  ...process.env,
  DATABASE_URL: process.env.TEST_DATABASE_URL,
  NODE_ENV: 'test',
};
const commands = [
  ['run', 'db:deploy', '--workspace', '@endorfin/server'],
  ['run', 'test:integration', '--workspace', '@endorfin/server'],
];

for (const args of commands) {
  const result = spawnSync('npm', args, {
    cwd: root,
    env: childEnv,
    shell: process.platform === 'win32',
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
