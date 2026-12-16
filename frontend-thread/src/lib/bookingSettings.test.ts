import { bookingCopyEn } from '../locales/en/booking';
import { bookingCopyWithSettings } from './bookingSettings';
import { DEFAULT_SITE } from './queries/site';

describe('bookingCopyWithSettings', () => {
  it('uses consent wording edited in the admin', () => {
    const site = { ...DEFAULT_SITE, forms: { consent_text: 'My own consent.' } };
    expect(bookingCopyWithSettings(bookingCopyEn, site).consent).toBe('My own consent.');
  });
});
