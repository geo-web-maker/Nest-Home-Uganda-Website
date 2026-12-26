import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

test('both apps enter through the guarded entry module', () => {
  for (const app of ['admin', 'nurse']) {
    assert.match(read(`${app}/index.html`), /src="\/src\/entry\.ts"/);
    assert.match(read(`${app}/src/entry.ts`), /isDemo\(\)/);
    assert.match(read(`${app}/src/entry.ts`), /installGuards/);
  }
});

test('the host seals a named frame: scripts only, never same-origin', () => {
  const host = read('shared/guide/DemoHost.tsx');
  assert.match(host, /name="nest-demo"/);
  assert.match(host, /src="\/practice\.html"/);
  assert.match(host, /sandbox="allow-scripts"/);
  assert.doesNotMatch(host, /sandbox="[^"]*allow-same-origin/);
  assert.match(host, /READY_TIMEOUT_MS/);
  assert.match(read('shared/guide/isDemo.ts'), /window\.parent !== window && window\.name === 'nest-demo'/);
});

test('the app CSP retains same-origin frame ancestry without a special demo document', () => {
  for (const file of ['admin/vite.config.ts', 'admin/public/_headers', 'nurse/vite.config.ts', 'nurse/public/_headers', 'nurse/vercel.json']) {
    assert.match(read(file), /frame-ancestors 'self'/, `${file} must retain same-origin frame ancestry`);
    assert.doesNotMatch(read(file), /\/demo\.html/, `${file} must not carry the deleted demo document policy`);
  }
});

test('the old service-worker demo deny entry is removed', () => {
  assert.doesNotMatch(read('admin/src/sw.ts'), /demo\.html/);
  assert.doesNotMatch(read('nurse/vite.config.ts'), /demo\.html/);
});

test('the public website remains non-frameable', () => {
  assert.match(read('frontend/public/_headers'), /frame-ancestors 'none'/);
});
