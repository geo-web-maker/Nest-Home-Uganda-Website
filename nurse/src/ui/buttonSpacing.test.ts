import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', 'styles.css'), 'utf8');

describe('nurse ButtonRow owns the space above pill buttons', () => {
  it('adds space above a row that follows something, and not above the first child', () => {
    expect(css).toMatch(/\.mk-btnrow:not\(:first-child\) \{ margin-top: 0\.8rem; \}/);
  });

  it('lets a parent that already has a gap opt out with --flush', () => {
    expect(css).toMatch(/\.mk-btnrow--flush \{ margin-top: 0; \}/);
  });

  it('stacks full width on a phone', () => {
    expect(css).toMatch(/@media \(max-width: 600px\) \{\s*\.mk-btnrow--stack \{ flex-direction: column/);
  });

  it('no longer uses the sibling-selector guess', () => {
    expect(css).not.toContain('System rule: a pill button');
    expect(css).not.toMatch(/\+ :where\(\.mk-btn\)/);
  });
});
