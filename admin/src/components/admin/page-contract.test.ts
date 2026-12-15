import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * jsdom has no layout, so these tests pin the rules in the source that stop two regressions seen on
 * the phone: (1) a gap of about 40px between a page title and its first block, caused by the title
 * row's own bottom margin stacking on a grid gap; (2) a text "Refresh" button that sat in a different
 * place on every page.
 */
const src = join(__dirname, '..', '..');
function walk(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path, pattern);
    return pattern.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}
const rel = (file: string) => relative(src, file).replaceAll('\\', '/');

describe('page title spacing', () => {
  it('lets a page remove the title row margin through --page-header-gap', () => {
    const css = readFileSync(join(src, 'components', 'admin', 'PageHeader.module.css'), 'utf8');
    expect(css).toMatch(/margin-bottom:\s*var\(--page-header-gap,\s*16px\)/);
  });

  it('every admin page that lays out its children with a grid gap sets --page-header-gap: 0', () => {
    const offenders = walk(join(src, 'features', 'admin'), /\.module\.css$/).filter((file) => {
      const css = readFileSync(file, 'utf8');
      const rule = /(?:^|\n|\})\s*\.page\s*\{([^}]*)\}/.exec(css)?.[1];
      if (!rule) return false;
      return /display:\s*grid/.test(rule) && /gap:/.test(rule) && !/--page-header-gap:\s*0(px)?/.test(rule);
    });
    expect(offenders.map(rel)).toEqual([]);
  });
});

describe('one Refresh control', () => {
  const tsx = walk(src, /\.tsx$/).filter((file) => !file.endsWith('RefreshButton.tsx'));
  it('no page draws its own text Refresh button', () => {
    const offenders = tsx.filter((file) => />\s*Refresh( gallery)?\s*<\/Button>/.test(readFileSync(file, 'utf8')));
    expect(offenders.map(rel)).toEqual([]);
  });
  it('the Refresh icon button is at least 44px and has an accessible name', () => {
    const css = readFileSync(join(src, 'components', 'admin', 'RefreshButton.module.css'), 'utf8');
    expect(/width:\s*(\d+)px/.exec(css)?.[1]).toBe('44');
    expect(/height:\s*(\d+)px/.exec(css)?.[1]).toBe('44');
    expect(readFileSync(join(src, 'components', 'admin', 'RefreshButton.tsx'), 'utf8')).toContain('aria-label');
  });
});
