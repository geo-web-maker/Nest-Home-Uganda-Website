import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildModel, render } from '../generate-repo-map.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function tree(folders, files = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repo-map-'));
  for (const folder of folders) fs.mkdirSync(path.join(root, folder), { recursive: true });
  for (const file of files) fs.writeFileSync(path.join(root, file), 'x');
  return root;
}
const config = (overrides = {}) => ({
  dirs: { app: 'The app.', 'app/src': 'Source.' },
  child_roots: {},
  entrypoints: [],
  mirrors: [],
  tasks: [['Change a <thing>', 'app/src | here']],
  backend_commands: [],
  ...overrides,
});
const noScripts = () => ({});

test('a described tree has no problems', () => {
  const root = tree(['app/src']);
  assert.deepEqual(buildModel(root, config(), noScripts).problems, []);
});

test('a new folder without a description is reported by name', () => {
  const root = tree(['app/src', 'app/new-feature', 'extra']);
  const { problems } = buildModel(root, config(), noScripts);
  assert.equal(problems.length, 2);
  assert.match(problems.join('\n'), /"app\/new-feature"/);
  assert.match(problems.join('\n'), /"extra"/);
});

test('a description for a folder that no longer exists is reported', () => {
  const root = tree(['app']);
  assert.match(buildModel(root, config(), noScripts).problems.join('\n'), /"app\/src".*does not exist/);
});

test('feature folders under a child root must each be described, and stale ones are reported', () => {
  const root = tree(['app/src', 'app/mods/a', 'app/mods/b']);
  const cfg = config({ dirs: { app: 'x', 'app/src': 'x', 'app/mods': 'x' }, child_roots: { 'app/mods': { a: 'Module a.', gone: 'Old.' } } });
  const { problems } = buildModel(root, cfg, noScripts);
  assert.match(problems.join('\n'), /"app\/mods\/b"/);
  assert.match(problems.join('\n'), /"app\/mods\/gone".*does not exist/);
});

test('missing entry points and mirrors are reported', () => {
  const root = tree(['app/src']);
  const cfg = config({ entrypoints: [['nope.md', 'x']], mirrors: [['app/copy', 'app/src', 'cmd', 'n']] });
  const text = buildModel(root, cfg, noScripts).problems.join('\n');
  assert.match(text, /Entry point "nope.md"/);
  assert.match(text, /Mirror "app\/copy"/);
});

test('node_modules, dist and dot folders are never required', () => {
  const root = tree(['app/src', 'app/node_modules/x', 'app/dist', 'app/.cache', 'node_modules/y']);
  assert.deepEqual(buildModel(root, config(), noScripts).problems, []);
});

test('the output is stable and escapes angle brackets and pipes in table cells', () => {
  const root = tree(['app/src']);
  const cfg = config();
  const model = buildModel(root, cfg, () => ({ dev: 'vite', test: 'vitest', other: 'x' }));
  const text = render(cfg, model);
  assert.equal(text, render(cfg, model));
  assert.match(text, /Change a &lt;thing&gt;/);
  assert.match(text, /app\/src \\\| here/);
  assert.match(text, /`npm run dev`, `npm run test`/);
  assert.doesNotMatch(text, /npm run other/);
});

test('the committed docs/REPO_MAP.md is current and every folder in this repo is described', () => {
  const run = spawnSync(process.execPath, ['scripts/generate-repo-map.mjs', '--check'], { cwd: repo, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
});
