import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = (...parts: string[]) => join(__dirname, '..', '..', ...parts);
const read = (...parts: string[]) => readFileSync(src(...parts), 'utf8');

describe('space above buttons comes from ButtonGroup, not from a CSS guess', () => {
  const css = read('_shared', 'components', 'dialogs', 'ButtonGroup.module.css');
  const tsx = read('_shared', 'components', 'dialogs', 'ButtonGroup.tsx');

  it('adds space above a row that follows something, and not above the first child', () => {
    expect(css).toMatch(/\.space:not\(:first-child\)\s*\{\s*margin-top: var\(--button-group-space, 16px\)/);
  });

  it('lets a parent that already has a gap opt out with flush', () => {
    expect(css).toMatch(/\.flush\s*\{\s*margin-top: 0/);
    expect(tsx).toMatch(/flush\?: boolean/);
  });

  it('stacks full width on a phone only when asked', () => {
    expect(css).toMatch(/@media \(max-width: 600px\)\s*\{\s*\.stack/);
    expect(tsx).toMatch(/stack\?: boolean/);
  });

  it('is the only button row: no second component does the same job', () => {
    expect(existsSync(src('components', 'admin', 'ActionRow.tsx'))).toBe(false);
  });

  it('no longer relies on the old sibling-selector rules', () => {
    expect(existsSync(src('features', 'admin', 'admin-spacing.css'))).toBe(false);
    expect(read('features', 'admin', 'AdminLayout.tsx')).not.toMatch(/admin-spacing/);
  });
});
