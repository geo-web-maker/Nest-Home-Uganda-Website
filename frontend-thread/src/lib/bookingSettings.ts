import type { BookingCopy } from '../locales/en/booking';
import type { SiteSettings } from './queries/site';

/** Wording the backend seeds. An unchanged seed leaves the built-in wording alone. */
const SEEDED = {
  consent: 'I agree that Bloomwell Home Care may contact me about this request.',
  thanks: 'Thank you. A nurse will contact you shortly.',
};

const edited = (value: string | undefined, seeded: string) => {
  const text = value?.trim();
  return text && text !== seeded ? text : undefined;
};

/** Booking-form copy with the consent and thank-you wording edited in the admin. */
export function bookingCopyWithSettings(base: BookingCopy, site: SiteSettings): BookingCopy {
  return {
    ...base,
    consent: edited(site.forms?.consent_text, SEEDED.consent) ?? base.consent,
    thanksHeading: edited(site.forms?.thanks_message, SEEDED.thanks) ?? base.thanksHeading,
  };
}
