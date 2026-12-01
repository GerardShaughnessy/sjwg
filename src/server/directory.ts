import { z } from 'astro/zod';
import { isEmail } from '@/lib/validate';
import { AFFIRMATION_IDS } from '@/config/directory-terms';
import {
  CONTACT_DISPLAYS,
  contactDisplayFromShowContact,
  type ContactDisplay,
} from '@/lib/contact';
import { memberAdminSchema, profileSchema, publicContactFields } from './schemas';

/* Directory gate and contact opt-in. Kept out of schemas.ts on purpose. */

const trimmed = (max: number, msg?: string) =>
  z
    .string()
    .trim()
    .max(max, msg ?? `Keep this under ${max} characters.`);

const TIME_ZONE = 'America/Chicago';

/** Today on the Guild's clock, as YYYY-MM-DD. */
export function chicagoToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** True when `ymd` is a real date within two days of today (Chicago). */
export function isNearToday(ymd: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const d = Date.parse(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d) || new Date(d).toISOString().slice(0, 10) !== ymd) return false;
  const today = Date.parse(`${chicagoToday(now)}T00:00:00Z`);
  return Math.abs(d - today) <= 2 * DAY_MS;
}

export const affirmSchema = z
  .object({
    fullName: trimmed(120).min(1, 'Your full name.'),
    email: z
      .string()
      .trim()
      .max(200)
      .refine(isEmail, 'That email does not look right, like name@example.com.')
      .transform((v) => v.toLowerCase()),
    signedDate: z
      .string()
      .trim()
      .refine((v) => isNearToday(v), "Use today's date."),
    catholic: z.enum(['catholic', 'not-catholic'], {
      message: 'Choose the line that describes you.',
    }),
    alignmentNote: trimmed(2000, 'Keep this under 2000 characters.').default(''),
    affirm: z.record(z.string(), z.boolean()).default({}),
  })
  .superRefine((v, ctx) => {
    for (const id of AFFIRMATION_IDS) {
      if (v.affirm[id] !== true)
        ctx.addIssue({
          code: 'custom',
          path: ['affirm', id],
          message: 'Tick this box to continue.',
        });
    }
    if (v.catholic === 'not-catholic' && !v.alignmentNote)
      ctx.addIssue({
        code: 'custom',
        path: ['alignmentNote'],
        message: 'Tell us how your values align.',
      });
  });

export type AffirmInput = z.output<typeof affirmSchema>;

/**
 * A tradesman saving his own entry. Availability is no longer edited.
 * `contactDisplay` is what his public listing shows; `showContact` is the old
 * yes or no, still accepted from older pages (yes means both).
 */
export const profileUpdateSchema = profileSchema.omit({ availability: true }).extend({
  ...publicContactFields,
  contactDisplay: z.enum(CONTACT_DISPLAYS, { message: 'Pick what to show.' }).optional(),
  showContact: z.boolean().optional(),
});

/** The contact choice a profile save asks for, or undefined to leave it alone. */
export function requestedContactDisplay(input: {
  contactDisplay?: ContactDisplay;
  showContact?: boolean;
}): ContactDisplay | undefined {
  if (input.contactDisplay) return input.contactDisplay;
  if (input.showContact !== undefined) return contactDisplayFromShowContact(input.showContact);
  return undefined;
}

/**
 * An officer saving any entry. Only the tradesman himself can choose to show
 * his phone or email (his consent), so an officer's save never changes it.
 */
export const memberUpdateSchema = memberAdminSchema.omit({ availability: true }).extend({
  showContact: z.unknown().transform((): boolean | undefined => undefined),
  contactDisplay: z.unknown().transform((): ContactDisplay | undefined => undefined),
});
export type MemberUpdate = z.output<typeof memberUpdateSchema>;

export const PLEDGE_FIRST_MESSAGE =
  'Sign the Ethical Pledge first, then you can show your listing.';

/**
 * Whether a save from My listing may leave the entry public. Turning it
 * private, or keeping an entry that is already public, is always fine. Going
 * public needs a signed Ethical Pledge (any version). Officers can publish any
 * entry from the officer form, so their own save is not held back here.
 */
export function mayGoPublic(o: {
  wasPublic: boolean;
  wantsPublic: boolean;
  isOfficer: boolean;
  pledgeSigned: boolean;
}): boolean {
  if (!o.wantsPublic || o.wasPublic || o.isOfficer) return true;
  return o.pledgeSigned;
}
