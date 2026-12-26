/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { describe, expect, it } from 'vitest';
import { guideProgress } from '../progress';

describe('guideProgress', () => {
  it('counts only open sections and points at the next unfinished one', () => {
    expect(guideProgress(['a', 'b', 'c'], ['a'], ['b'])).toEqual({ finished: 1, total: 2, next: 'c', complete: false });
  });
  it('is complete only when there is something to finish', () => {
    expect(guideProgress(['a'], ['a']).complete).toBe(true);
    expect(guideProgress([], []).complete).toBe(false);
  });
});
