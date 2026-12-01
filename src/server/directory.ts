import { z } from 'astro/zod';
import {
  CONTACT_DISPLAYS,
  contactDisplayFromShowContact,
  type ContactDisplay,
} from '@/lib/contact';
import { memberAdminSchema, profileSchema, publicContactFields } from './schemas';

/* Directory gate and contact opt-in. Kept out of schemas.ts on purpose. */

/**
 * The roster's inline gate: one box. No name, email, or date is asked; the
 * server keeps a record of the terms version, a hashed address, and the time.
 * Older pages may still send name, email, or the eight boxes: accepted and
 * ignored.
 */
export const affirmSchema = z
  .object({
    understood: z.literal(true, { message: 'Tick the box to continue.' }),
  })
  .transform(() => ({ understood: true as const }));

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
