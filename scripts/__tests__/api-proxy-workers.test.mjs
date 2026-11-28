import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const APPS = ['frontend', 'frontend-thread', 'admin', 'nurse'];
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const code = (rel) => read(rel).split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
const wrangler = (app) => JSON.parse(read(`${app}/wrangler.jsonc`).split('\n').filter((line) => !line.trim().startsWith('//')).join('\n'));

test('every app that serves a website has the same API proxy Worker (comments aside)', () => {
  const reference = code('frontend/worker/index.js');
  for (const app of APPS) assert.equal(code(`${app}/worker/index.js`), reference, `${app}/worker/index.js differs from frontend/worker/index.js. Change the proxy in one place, then copy it to all four.`);
});

test('every wrangler config runs the Worker for /api/* and serves the build behind it', () => {
  for (const app of APPS) {
    const config = wrangler(app);
    assert.match(config.main, /worker\/index\.js$/, `${app}: main must point at worker/index.js`);
    assert.equal(config.assets?.binding, 'ASSETS', `${app}: the Worker reads env.ASSETS`);
    assert.deepEqual(config.assets?.run_worker_first, ['/api/*'], `${app}: only /api/* should run the Worker first`);
    assert.ok(config.vars?.BACKEND_URL, `${app}: BACKEND_URL is required`);
  }
});

test('all apps forward to the same backend', () => {
  const urls = new Set(APPS.map((app) => wrangler(app).vars.BACKEND_URL));
  assert.equal(urls.size, 1, `BACKEND_URL differs between apps: ${[...urls].join(' | ')}`);
  for (const url of urls) assert.doesNotMatch(url, /\/$/, 'BACKEND_URL must not end with a slash');
});

test('the nurse service worker never answers /api/ navigations with the app shell', () => {
  const config = read('nurse/vite.config.ts');
  assert.match(config, /navigateFallbackDenylist:[^\]]*\/\^\\\/api\\\//, 'add /^\\/api\\// to navigateFallbackDenylist in nurse/vite.config.ts');
});

test('the nurse client does not refuse to call a same-origin API', () => {
  assert.doesNotMatch(read('nurse/src/lib/api/client.ts'), /assertApiConfigured/, 'a build without VITE_API_URL is valid when the Worker forwards /api/*');
});
