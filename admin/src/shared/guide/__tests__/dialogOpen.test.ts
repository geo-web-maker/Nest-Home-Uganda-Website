/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { hasOpenDialog } from '../dialogOpen';

afterEach(() => { document.body.innerHTML = ''; });

describe('hasOpenDialog', () => {
  it('ignores the tour card', () => {
    document.body.innerHTML = '<section role="dialog" class="nest-guide-tour__card"></section>';
    expect(hasOpenDialog(document)).toBe(false);
  });

  it.each(['<div role="dialog"></div>', '<div role="alertdialog"></div>', '<dialog open></dialog>'])('finds %s', (markup) => {
    document.body.innerHTML = markup;
    expect(hasOpenDialog(document)).toBe(true);
  });
});
