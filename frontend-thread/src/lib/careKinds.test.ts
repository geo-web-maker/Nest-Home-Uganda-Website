import { careKinds } from './careKinds';

describe('careKinds', () => {
  it('spells the published count and falls back while loading', () => {
    expect(careKinds(10)).toEqual({ kinds: 'Ten', kindsLower: 'ten' });
    expect(careKinds(25).kinds).toBe('25');
    expect(careKinds(undefined).kinds).toBe('Many');
  });
});
