import { describe, expect, it } from 'vitest';
import { NOTES_PREVIEW_CHARS, POLICY_PAGE_SIZE, clipNotes, pageOf } from './policyPaging';

const rows = Array.from({ length: 25 }, (_, i) => i + 1);

describe('published policy paging', () => {
  it('shows one page of policies at a time', () => {
    expect(pageOf(rows, 1)).toHaveLength(POLICY_PAGE_SIZE);
    expect(pageOf(rows, 1)[0]).toBe(1);
    expect(pageOf(rows, 3)).toEqual([21, 22, 23, 24, 25]);
  });

  it('clamps a page that is out of range instead of showing nothing', () => {
    expect(pageOf(rows, 99)).toEqual([21, 22, 23, 24, 25]);
    expect(pageOf(rows, 0)[0]).toBe(1);
    expect(pageOf([], 1)).toEqual([]);
  });

  it('caps long release notes to one short line and keeps short ones whole', () => {
    const long = 'Fixes the sign-in loop. '.repeat(40);
    const clipped = clipNotes(long);
    expect(clipped.length).toBeLessThanOrEqual(NOTES_PREVIEW_CHARS);
    expect(clipped.endsWith('…')).toBe(true);
    expect(clipNotes('Small fix')).toBe('Small fix');
    expect(clipNotes('Line one\n\n  line two')).toBe('Line one line two');
    expect(clipNotes(null)).toBe('—');
    expect(clipNotes('   ')).toBe('—');
  });
});
