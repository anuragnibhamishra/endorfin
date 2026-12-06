import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return /\.(?:ts|tsx|js|jsx|mjs)$/.test(entry.name) ? [path] : [];
    }),
  );
  return nested.flat();
}

const files = (
  await Promise.all(
    ['client/src', 'client/e2e', 'server/src', 'shared/src'].map((directory) => sourceFiles(resolve(root, directory))),
  )
).flat();
const tests = files.filter((path) => /\.(?:test|spec)\.(?:ts|tsx|js|jsx|mjs)$/.test(path));
const testCasePattern = /\b(?:it|test)(?:\.(?:each|skip|only|todo))?\s*\(/g;
let testCaseCount = 0;
for (const path of tests) {
  testCaseCount += (await readFile(path, 'utf8')).match(testCasePattern)?.length ?? 0;
}

const apiFiles = files.filter(
  (path) => path.startsWith(resolve(root, 'server', 'src')) && !/\.(?:test|spec)\./.test(path),
);
const endpointPattern = /\bapi\.(?:get|post|put|patch|delete)\s*\(/g;
let endpointCount = 0;
for (const path of apiFiles) {
  endpointCount += (await readFile(path, 'utf8')).match(endpointPattern)?.length ?? 0;
}

const domainFiles = files.filter(
  (path) => path.startsWith(resolve(root, 'client', 'src', 'domain')) && !/\.(?:test|spec)\./.test(path),
);
let domainLines = 0;
for (const path of domainFiles) {
  const lines = (await readFile(path, 'utf8')).split(/\r?\n/);
  domainLines += lines.filter((line) => {
    const trimmed = line.trim();
    return trimmed.length > 0 && !trimmed.startsWith('//') && !trimmed.startsWith('/*') && !trimmed.startsWith('*');
  }).length;
}

console.log(`Test cases: ${testCaseCount} declared in ${tests.length} test files`);
console.log(`API endpoints: ${endpointCount} route registrations (excluding health probes)`);
console.log(`Domain code: ${domainLines} nonblank, non-comment TypeScript lines in client/src/domain`);
