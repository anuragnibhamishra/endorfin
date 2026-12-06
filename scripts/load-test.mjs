import autocannon from 'autocannon';
import { platform, arch, availableParallelism } from 'node:os';

const baseUrl = new URL(process.env.LOAD_BASE_URL ?? 'http://127.0.0.1:3000');
const allowedHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
if (!allowedHosts.has(baseUrl.hostname)) {
  throw new Error('The load test only targets a local API; LOAD_BASE_URL must use localhost or a loopback address.');
}

function boundedInteger(name, fallback, maximum) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > maximum) {
    throw new Error(`${name} must be an integer between 1 and ${maximum}.`);
  }
  return value;
}

const duration = boundedInteger('LOAD_DURATION_SECONDS', 10, 60);
const connections = boundedInteger('LOAD_CONNECTIONS', 5, 50);
const demoResponse = await fetch(new URL('/api/v1/auth/demo', baseUrl), { method: 'POST' });
if (!demoResponse.ok) {
  throw new Error(`Could not create a temporary demo session (${demoResponse.status}).`);
}

const setCookies =
  typeof demoResponse.headers.getSetCookie === 'function'
    ? demoResponse.headers.getSetCookie()
    : [demoResponse.headers.get('set-cookie') ?? ''];
const cookie = setCookies
  .map((value) => value.split(';', 1)[0])
  .filter(Boolean)
  .join('; ');
if (!cookie) throw new Error('The demo session response did not include authentication cookies.');

const endpoints = ['/api/v1/expenses', '/api/v1/transactions?limit=50', '/api/v1/app-data'];
const results = [];
for (const path of endpoints) {
  const result = await autocannon({
    url: new URL(path, baseUrl).toString(),
    title: `GET ${path}`,
    method: 'GET',
    headers: { cookie },
    duration,
    connections,
    pipelining: 1,
  });
  if (result.errors || result.timeouts || result.non2xx) {
    throw new Error(`${path} had errors=${result.errors}, timeouts=${result.timeouts}, and non-2xx=${result.non2xx}.`);
  }
  results.push({ path, ...result });
}

console.log(`Node ${process.version}; ${platform()} ${arch()}; ${availableParallelism()} logical CPUs`);
console.log(`Local API ${baseUrl.origin}; ${connections} connections; ${duration}s per endpoint`);
console.log('| Read endpoint | Requests/s | Avg latency (ms) | p99 latency (ms) | Avg response (bytes) |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for (const { path, requests, latency, throughput } of results) {
  console.log(
    `| GET ${path} | ${requests.average.toFixed(2)} | ${latency.average.toFixed(2)} | ${latency.p99.toFixed(2)} | ${Math.round(throughput.total / requests.total)} |`,
  );
}
