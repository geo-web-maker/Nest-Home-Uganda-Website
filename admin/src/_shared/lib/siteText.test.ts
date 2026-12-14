/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import i18n from 'i18next';
import { applyTextOverrides, realText } from './siteText';

describe('siteText', () => {
  it('applies an override and skips blanks and placeholders', async () => {
    await i18n.init({ lng: 'en', resources: { en: { site: { about: { title: 'Built-in' } } } } });
    applyTextOverrides({ 'site.about.title': 'Edited', 'site.about.lead': '  ', 'nodot': 'x' });
    expect(i18n.t('about.title', { ns: 'site' })).toBe('Edited');
    expect(i18n.exists('about.lead', { ns: 'site' })).toBe(false);
  });
  it('treats client-to-supply as no text', () => {
    expect(realText('client to supply')).toBeUndefined();
    expect(realText('  Hello ')).toBe('Hello');
  });
});
