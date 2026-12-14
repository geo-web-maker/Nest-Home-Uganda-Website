/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import { SHIPPED, applyFavicon, applyTheme, editedText, logoUrl, socialUrl } from './siteAppearance';
import { bookingCopyWithSettings } from './bookingSettings';
import { bookingCopyEn } from '../locales/en/booking';
import { DEFAULT_SITE } from './queries/site';

describe('siteAppearance', () => {
  it('ignores seeded text and uses edited text', () => {
    expect(editedText(SHIPPED.name, SHIPPED.name)).toBeUndefined();
    expect(editedText('New Name', SHIPPED.name)).toBe('New Name');
  });
  it('applies only edited, valid colours', () => {
    const root = document.createElement('div');
    applyTheme({ forest: '#112233', gold: SHIPPED.theme.gold, leaf: 'red' }, root);
    expect(root.style.getPropertyValue('--forest')).toBe('#112233');
    expect(root.style.getPropertyValue('--gold')).toBe('');
    expect(root.style.getPropertyValue('--leaf')).toBe('');
  });
  it('accepts only https or root-relative icon and logo URLs', () => {
    applyFavicon('javascript:alert(1)');
    expect(document.querySelector('link[rel="icon"]')?.getAttribute('href') ?? '').not.toContain('javascript');
    applyFavicon('https://cdn.example/f.png');
    expect(document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href).toBe('https://cdn.example/f.png');
    expect(logoUrl({ ...DEFAULT_SITE, theme: { logo: 'http://x/y.png' } })).toBeUndefined();
    expect(logoUrl({ ...DEFAULT_SITE, theme: { logo: 'https://x/y.png' } })).toBe('https://x/y.png');
  });
  it('allows only https social links', () => {
    expect(socialUrl('https://facebook.com/x')).toBe('https://facebook.com/x');
    expect(socialUrl('javascript:1')).toBeUndefined();
    expect(socialUrl('')).toBeUndefined();
  });
  it('swaps booking consent and thanks text only when edited', () => {
    const same = bookingCopyWithSettings(bookingCopyEn, { ...DEFAULT_SITE, forms: { consent_text: SHIPPED.consent } });
    expect(same.consent).toBe(bookingCopyEn.consent);
    const edited = bookingCopyWithSettings(bookingCopyEn, { ...DEFAULT_SITE, forms: { consent_text: 'I agree.', thanks_message: 'Thanks!' } });
    expect([edited.consent, edited.thanksHeading]).toEqual(['I agree.', 'Thanks!']);
  });
});
