import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { config as loadDotEnv } from 'dotenv';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
loadDotEnv({ path: resolve(root, '.env') });
const children = [];
let stopping = false;

function stopChildren() {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
}

function start(args, extraEnv = {}) {
  const child = spawn(process.execPath, args, {
    cwd: root,
    env: { ...process.env, ...extraEnv },
    stdio: 'inherit',
  });
  children.push(child);
  child.on('exit', (code) => {
    if (!stopping) {
      console.error(`Test stack process exited unexpectedly with code ${code ?? 'unknown'}.`);
      process.exitCode = code || 1;
      stopChildren();
    }
  });
  return child;
}

async function waitFor(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (children.some((child) => child.exitCode !== null)) {
      throw new Error('A test stack process exited before its endpoint became ready.');
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The service may still be starting.
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 300));
  }
  throw new Error(`Timed out waiting for ${url}.`);
}

process.on('SIGINT', stopChildren);
process.on('SIGTERM', stopChildren);

try {
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  if (!testDatabaseUrl) throw new Error('Set TEST_DATABASE_URL before starting the E2E stack.');
  const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:4174';
  const webURL = new URL(baseURL);
  const apiPort = process.env.E2E_API_PORT ?? '3001';
  const apiTarget = `http://127.0.0.1:${apiPort}`;
  const webOrigin = webURL.origin;
  start(['node_modules/tsx/dist/cli.mjs', 'server/src/server.ts'], {
    NODE_ENV: 'test',
    DATABASE_URL: testDatabaseUrl,
    PORT: apiPort,
    WEB_ORIGIN: webOrigin,
  });
  await waitFor(`${apiTarget}/health`);
  start(
    [
      'node_modules/vite/bin/vite.js',
      'preview',
      '--config',
      'client/vite.config.ts',
      '--host',
      '127.0.0.1',
      '--port',
      webURL.port || '4174',
      '--strictPort',
    ],
    { VITE_API_PROXY_TARGET: apiTarget },
  );
  await waitFor(new URL('/login', baseURL).toString());
  const serviceWorkerResponse = await fetch(new URL('/sw.js', baseURL));
  const serviceWorkerContentType = serviceWorkerResponse.headers.get('content-type') ?? '';
  if (!serviceWorkerResponse.ok || !serviceWorkerContentType.includes('javascript')) {
    throw new Error(
      `The production preview did not serve sw.js as JavaScript (status ${serviceWorkerResponse.status}, content-type ${serviceWorkerContentType || 'missing'}).`,
    );
  }
  await serviceWorkerResponse.body?.cancel();
  console.log('E2E stack ready');
} catch (error) {
  stopChildren();
  throw error;
}
