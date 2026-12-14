/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import type { SiteSettings } from './queries/site';
import { realText } from './siteText';

/** Values the backend seeds. An unchanged seed leaves the built-in design and wording alone. */
export const SHIPPED = {
  name: 'Bloomwell Home Care Uganda Limited',
  tagline: 'Trusted · Reliable · Compassionate',
  consent: 'I agree that Bloomwell Home Care may contact me about this request.',
  thanks: 'Thank you. A nurse will contact you shortly.',
  theme: { forest: '#0B2E2A', gold: '#F8991E', leaf: '#1F8A5B', mint: '#DFF0E6' },
} as const;

const HEX = /^#[0-9a-fA-F]{6}$/;

/** The admin's text, only when it was actually edited from the seeded default. */
export function editedText(value: unknown, shipped: string): string | undefined {
  const text = realText(value);
  return text && text !== shipped ? text : undefined;
}

/** Applies colours edited in the admin as CSS variables on <html>; unchanged colours are skipped. */
export function applyTheme(theme: Record<string, unknown> | undefined, root: HTMLElement = document.documentElement): void {
  for (const name of ['forest', 'gold', 'leaf', 'mint'] as const) {
    const value = theme?.[name];
    const edited = typeof value === 'string' && HEX.test(value) && value.toLowerCase() !== SHIPPED.theme[name].toLowerCase();
    if (edited) root.style.setProperty(`--${name}`, value);
    else root.style.removeProperty(`--${name}`);
  }
}

/** Points the tab icon at the favicon URL set in the admin. */
export function applyFavicon(url: unknown, doc: Document = document): void {
  const href = realText(url);
  if (!href || !/^(https:\/\/|\/)/.test(href)) return;
  let link = doc.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = doc.createElement('link');
    link.rel = 'icon';
    doc.head.appendChild(link);
  }
  link.href = href;
}

/** A safe https image URL for the logo, or undefined. */
export function logoUrl(site: SiteSettings): string | undefined {
  const href = realText(site.theme?.logo);
  return href && /^(https:\/\/|\/)/.test(href) ? href : undefined;
}

/** A safe https link for a social profile, or undefined. */
export function socialUrl(value: unknown): string | undefined {
  const href = realText(value);
  return href && /^https:\/\//.test(href) ? href : undefined;
}
