import { z } from 'zod';
import type { BookingCopy } from '../../../locales/en/booking';
import { isValidUgPhone } from '../../../lib/phone';

export const RELATIONSHIPS = ['self', 'parent', 'spouse', 'child', 'other'] as const;
export const START_OPTIONS = ['today', 'this_week', 'later', 'not_sure'] as const;
export const NOTE_MAX = 500;

// Same link test as the server: refuse links in the name field (spec 6.4).
const LINK = /(https?:|www\.|:\/\/|\b[\w-]+\.(?:com|net|org|info|biz|xyz|ru|cn|io|co|ug)\b)/i;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

const clean = (value: string) => value.replace(CONTROL, '').trim();
// Optional email: simple shape check here, the server does the strict one.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Zod schema for the booking form. Messages come from the copy so they can be translated. */
export function createBookingSchema(errors: BookingCopy['errors'], general = false) {
  const full = z.object({
    name: z
      .string()
      .transform(clean)
      .pipe(
        z
          .string()
          .min(2, errors.name)
          .max(80, errors.name)
          .refine((v) => !LINK.test(v), errors.nameLink),
      ),
    phone: z.string().transform(clean).pipe(z.string().refine(isValidUgPhone, errors.phone)),
    email: z
      .string()
      .transform(clean)
      .pipe(
        z
          .string()
          .max(254, errors.email)
          .refine((v) => v === '' || EMAIL.test(v), errors.email),
      ),
    relationship: z.enum(RELATIONSHIPS, { error: errors.relationship }),
    service_ids: z.array(z.string()).min(1, errors.services).max(8, errors.services),
    area: z.string().transform(clean).pipe(z.string().min(2, errors.area).max(80, errors.area)),
    preferred_start: z.union([z.enum(START_OPTIONS), z.literal('')]),
    note: z.string().transform(clean).pipe(z.string().max(NOTE_MAX, errors.note)),
    consent: z.literal(true, { error: errors.consent }),
    website: z.string(), // honeypot: sent as typed; the server rejects anything non-empty
  });
  if (!general) return full;
  // The contact form asks only for name, phone and an optional message.
  return full.extend({
    relationship: z.enum(RELATIONSHIPS).optional(),
    service_ids: z.array(z.string()),
    area: z.string(),
  }) as unknown as typeof full;
}

export type BookingValues = z.input<ReturnType<typeof createBookingSchema>>;
export type BookingPayload = z.output<ReturnType<typeof createBookingSchema>> & { general?: boolean };
