import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * jsdom has no layout, so these pin the source instead:
 *  1. a care-form must never restyle a tick box like a text field (big square, label pushed below),
 *  2. no screen may print `error.message` straight to a person.
 */
const src = join(__dirname, '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) { if (!['_shared', 'shared', 'node_modules'].includes(name)) walk(file, out); }
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(file);
  }
  return out;
}

describe('care-form checkboxes', () => {
  const css = readFileSync(join(src, 'features/admin/care/care.css'), 'utf8');

  it('does not give tick boxes the full-width, 44px text-field styling', () => {
    expect(css).toMatch(/\.care-form input:not\(\[type='checkbox'\]\):not\(\[type='radio'\]\)/);
    expect(css).not.toMatch(/\.care-form input,\s*\n\.care-form textarea/);
  });

  it('does not turn a label that wraps a tick box into a stacked grid', () => {
    expect(css).toMatch(/\.care-form label:not\(:has\(> input\[type='checkbox'\]/);
  });
});

describe('raw load errors', () => {
  const offenders = walk(src).flatMap((file) => {
    const text = readFileSync(file, 'utf8');
    return text.split('\n').flatMap((line, i) =>
      /instanceof Error\s*(&&[^?]*)?\?\s*[\w.]+\.message\s*:/.test(line) && !file.endsWith('connection.ts')
        ? [`${relative(src, file)}:${i + 1}`] : []);
  });

  it('every screen goes through friendlyError instead of printing error.message', () => {
    expect(offenders).toEqual([]);
  });
});
