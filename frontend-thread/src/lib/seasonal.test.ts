import {
  SEASON_CACHE_KEY, applySeason, contrast, readActive, readSeasonCache, safeColours, seasonCss, writeSeasonCache,
  type SeasonalActive,
} from './seasonal';

const xmas: SeasonalActive = {
  id: 'christmas', name: 'Christmas', banner: 'Merry Christmas', decor: 'snow',
  colours: { forest: '#14391F', gold: '#E8A317', leaf: '#B3202A', mint: '#F6E6E0' },
};

describe('seasonal theme', () => {
  afterEach(() => document.getElementById('season-theme')?.remove());

  it('reads the server value defensively', () => {
    expect(readActive(null)).toBeNull();
    expect(readActive('x')).toBeNull();
    expect(readActive({ id: 1 })).toBeNull();
    expect(readActive({ id: 'a', name: 'A', decor: 'fire', banner: 'x'.repeat(500) })).toMatchObject({
      decor: 'none', colours: {}, banner: 'x'.repeat(140),
    });
  });

  it('keeps only colours that stay readable and drops malformed ones', () => {
    expect(safeColours(xmas.colours)).toEqual(xmas.colours);
    expect(safeColours({ forest: '#EEEEEE', gold: '#222222', leaf: '#9ADBA8', mint: '#335577' })).toEqual({});
    expect(safeColours({ forest: 'red', gold: 'url(x)' } as never)).toEqual({});
    expect(safeColours(undefined)).toEqual({});
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });

  it('builds CSS for both themes and never for no theme', () => {
    expect(seasonCss(null)).toBe('');
    const css = seasonCss(xmas);
    expect(css.startsWith('html:root:not([data-theme="dark"]){')).toBe(true);
    expect(css).toContain('--strong-bg:#14391F');
    expect(css).toContain('--accent:#E8A317');
    expect(css).toContain('--hero-bg:#B3202A');
    expect(css).toContain('--paper-2:#F6E6E0');
    expect(css).toContain('html:root[data-theme="dark"]{--paper:color-mix(in srgb,#14391F 35%,#0A201E)');
    expect(seasonCss({ ...xmas, colours: {} })).toBe('');
  });

  it('caches the theme, including "no holiday", and survives damaged storage', () => {
    writeSeasonCache(xmas);
    expect(readSeasonCache()).toEqual(xmas);
    writeSeasonCache(null);
    expect(readSeasonCache()).toBeNull();
    expect(window.localStorage.getItem(SEASON_CACHE_KEY)).toContain('"css":""');
    window.localStorage.setItem(SEASON_CACHE_KEY, '{bad');
    expect(readSeasonCache()).toBeNull();
    window.localStorage.clear();
  });

  it('adds one style element, updates it in place and removes it', () => {
    applySeason(xmas);
    applySeason({ ...xmas, colours: { gold: '#E8A317' } });
    const all = document.querySelectorAll('#season-theme');
    expect(all).toHaveLength(1);
    expect(all[0]?.textContent).not.toContain('--strong-bg');
    applySeason(null);
    expect(document.getElementById('season-theme')).toBeNull();
  });
});
