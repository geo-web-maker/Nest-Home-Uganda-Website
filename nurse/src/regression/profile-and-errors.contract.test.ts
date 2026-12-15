import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(__dirname, '..');
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) { if (!['shared', 'node_modules'].includes(name)) walk(file, out); }
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(file);
  }
  return out;
}

describe('nurse profile tick box', () => {
  const css = readFileSync(join(src, 'styles.css'), 'utf8');
  it('keeps checkboxes small despite the global input rule', () => {
    expect(css).toMatch(/input\[type='checkbox'\], input\[type='radio'\]\s*\{[^}]*min-height: 0/);
  });
  it('lays the automatic sign-in toggle out as a row', () => {
    expect(css).toMatch(/\.mk-profile-auto-sso-toggle\s*\{[^}]*display: flex/);
  });
});

describe('nurse raw load errors', () => {
  const skip = ['lib/friendlyError.ts', 'lib/clientErrors.ts', 'lib/api/client.ts', 'platform/location.ts'];
  it('screens use friendlyError instead of printing error.message', () => {
    const offenders = walk(src).flatMap((file) => {
      const rel = relative(src, file).replaceAll('\\', '/');
      if (skip.includes(rel)) return [];
      return readFileSync(file, 'utf8').split('\n').flatMap((line, i) =>
        /instanceof Error\s*(&&[^?]*)?\?\s*[\w.]+\.message\s*:/.test(line) ? [`${rel}:${i + 1}`] : []);
    });
    expect(offenders).toEqual([]);
  });
});
