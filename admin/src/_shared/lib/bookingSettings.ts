/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import type { BookingCopy } from '../locales/en/booking';
import type { SiteSettings } from './queries/site';
import { SHIPPED, editedText } from './siteAppearance';

/** Booking-form copy with the consent and thank-you wording edited in the admin. */
export function bookingCopyWithSettings(base: BookingCopy, site: SiteSettings): BookingCopy {
  return {
    ...base,
    consent: editedText(site.forms?.consent_text, SHIPPED.consent) ?? base.consent,
    thanksHeading: editedText(site.forms?.thanks_message, SHIPPED.thanks) ?? base.thanksHeading,
  };
}
