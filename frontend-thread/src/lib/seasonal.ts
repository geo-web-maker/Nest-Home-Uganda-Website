/** Holiday theme for the public site. The server picks the active one (Kampala time); this applies it. */
export type SeasonalDecor = 'none' | 'snow' | 'lights' | 'confetti' | 'hearts' | 'stars';
export type SeasonalActive = {
  id: string;
  name: string;
  colours: Partial<Record<'forest' | 'gold' | 'leaf' | 'mint', string>>;
  banner: string;
  decor: SeasonalDecor;
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const STYLE_ID = 'season-theme';
export const DECORS: SeasonalDecor[] = ['none', 'snow', 'lights', 'confetti', 'hearts', 'stars'];

function luminance(hex: string): number {
  const lin = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

/** Only colours that stay readable with the site's fixed text colours are used; the rest keep the brand colour. */
export function safeColours(colours: SeasonalActive['colours'] | undefined): SeasonalActive['colours'] {
  const out: SeasonalActive['colours'] = {};
  const c = colours ?? {};
  const ok = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);
  if (ok(c.forest) && contrast('#F2F8F6', c.forest) >= 4.5) out.forest = c.forest;
  if (ok(c.leaf) && contrast('#F2F8F6', c.leaf) >= 4.5) out.leaf = c.leaf;
  if (ok(c.gold) && contrast('#1B1706', c.gold) >= 4.5) out.gold = c.gold;
  if (ok(c.mint) && contrast('#0B2E2A', c.mint) >= 4.5) out.mint = c.mint;
  return out;
}

/**
 * Light theme: the holiday colours as chosen. Dark theme: the same colours blended into the dark palette,
 * so surfaces stay dark and the fixed light text stays readable.
 */
export function seasonCss(active: SeasonalActive | null | undefined): string {
  if (!active) return '';
  const { forest, leaf, gold, mint } = safeColours(active.colours);
  const light: string[] = [];
  const dark: string[] = [];
  const mix = (colour: string, percent: number, base: string) => `color-mix(in srgb,${colour} ${percent}%,${base})`;
  if (forest) {
    light.push(
      `--strong-bg:${forest}`, `--shape-4:${forest}`, `--cta-btn:${forest}`,
      `--strong-surface:${mix(forest, 78, '#fff')}`,
      `--cta-btn-hover:${mix(forest, 78, '#fff')}`,
    );
    dark.push(
      `--paper:${mix(forest, 35, '#0A201E')}`, `--paper-2:${mix(forest, 35, '#133733')}`,
      `--card:${mix(forest, 30, '#1F4F49')}`, `--strong-bg:${mix(forest, 45, '#030C0B')}`,
      `--strong-surface:${mix(forest, 50, '#12332F')}`, `--cta-bg:${mix(forest, 60, '#1A4F48')}`,
    );
  }
  if (leaf) {
    light.push(`--hero-bg:${leaf}`, `--door-leaf:${leaf}`);
    dark.push(`--hero-bg:${mix(leaf, 70, '#030C0B')}`, `--door-leaf:${leaf}`);
  }
  if (gold) {
    const accent = [`--accent:${gold}`, `--shape-2:${gold}`, `--accent-hover:${mix(gold, 80, '#fff')}`];
    light.push(...accent, `--cta-bg:${gold}`);
    // In the dark theme the gold button is --cta-btn, and gold is also used as text on dark surfaces.
    dark.push(
      ...accent, `--cta-btn:${gold}`, `--cta-btn-hover:${mix(gold, 80, '#fff')}`,
      `--accent-text:${mix(gold, 75, '#fff')}`, `--strong-accent:${mix(gold, 75, '#fff')}`,
    );
  }
  if (mint) light.push(`--paper-2:${mint}`);
  const rule = (selector: string, declarations: string[]) =>
    declarations.length ? `${selector}{${declarations.join(';')}}` : '';
  return rule('html:root:not([data-theme="dark"])', light) + rule('html:root[data-theme="dark"]', dark);
}

export const SEASON_CACHE_KEY = 'nest-season';

/** The last holiday theme the server sent, so a returning visitor sees it from the first paint. */
export function readSeasonCache(): SeasonalActive | null {
  try {
    const raw = window.localStorage.getItem(SEASON_CACHE_KEY);
    return raw ? readActive((JSON.parse(raw) as { active?: unknown }).active) : null;
  } catch {
    return null;
  }
}

/** "No holiday" is saved too, so ordinary days do not show the loading screen again. */
export function writeSeasonCache(active: SeasonalActive | null): void {
  try {
    window.localStorage.setItem(
      SEASON_CACHE_KEY,
      JSON.stringify({ at: Date.now(), active, css: seasonCss(active) }),
    );
  } catch {
    /* Storage can be blocked; the theme still applies once the server answers. */
  }
}

/** Lifts the first-visit loading screen that index.html puts up. */
export function finishSeasonBoot(doc: Document = document): void {
  doc.documentElement.removeAttribute('data-season-boot');
}

/** Adds or removes one <style> element. Safe to call repeatedly. */
export function applySeason(active: SeasonalActive | null | undefined, doc: Document = document): void {
  const css = seasonCss(active);
  let el = doc.getElementById(STYLE_ID);
  if (!css) {
    el?.remove();
    return;
  }
  if (!el) {
    el = doc.createElement('style');
    el.id = STYLE_ID;
    doc.head.appendChild(el);
  }
  el.textContent = css;
}

/** Reads the server value defensively; anything unexpected means "no seasonal theme". */
export function readActive(value: unknown): SeasonalActive | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || typeof v.name !== 'string') return null;
  return {
    id: v.id,
    name: v.name,
    colours: v.colours && typeof v.colours === 'object' ? (v.colours as SeasonalActive['colours']) : {},
    banner: typeof v.banner === 'string' ? v.banner.slice(0, 140) : '',
    decor: DECORS.includes(v.decor as SeasonalDecor) ? (v.decor as SeasonalDecor) : 'none',
  };
}
