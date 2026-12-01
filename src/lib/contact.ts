/** The four contact fields on a directory entry. Nulls come from older rows. */
export type ContactFields = {
  publicEmail?: string | null;
  publicPhone?: string | null;
  privateEmail?: string | null;
  privatePhone?: string | null;
};

/**
 * What a tradesman chose to show on his public directory listing. Only he can
 * choose it (his consent). 'none' shows neither; visitors can still send a
 * message through the site, which arrives by email (see directory-message.ts).
 * Stored in members.contact_display; members.show_contact mirrors it
 * (true unless 'none') for older code.
 */
export const CONTACT_DISPLAYS = ['phone', 'email', 'both', 'none'] as const;
export type ContactDisplay = (typeof CONTACT_DISPLAYS)[number];

export const CONTACT_DISPLAY_LABELS: Record<ContactDisplay, string> = {
  phone: 'Phone only',
  email: 'Email only',
  both: 'Phone and email',
  none: 'Neither (visitors can send a message)',
};

export function isContactDisplay(v: unknown): v is ContactDisplay {
  return typeof v === 'string' && (CONTACT_DISPLAYS as readonly string[]).includes(v);
}

/** A stored value, read safely: anything unknown counts as 'none'. */
export function toContactDisplay(v: unknown): ContactDisplay {
  return isContactDisplay(v) ? v : 'none';
}

/** The old yes or no, for rows and callers that still send show_contact. */
export function contactDisplayFromShowContact(show: boolean): ContactDisplay {
  return show ? 'both' : 'none';
}

/** The old yes or no that mirrors a choice. */
export function showContactFor(display: ContactDisplay): boolean {
  return display !== 'none';
}

/**
 * The public email and phone when set, otherwise the private ones on file.
 * The fallback for whichever channel is shown; see directoryContactFor.
 */
export function directoryContact(c: ContactFields): { phone: string; email: string } {
  const pick = (pub?: string | null, priv?: string | null) =>
    (pub ?? '').trim() || (priv ?? '').trim();
  return {
    phone: pick(c.publicPhone, c.privatePhone),
    email: pick(c.publicEmail, c.privateEmail),
  };
}

/**
 * What the directory shows for a listing, given the tradesman's choice. Only
 * the chosen channels are filled; a chosen channel with no value on file is
 * left blank. The caller still checks that the listing is public.
 */
export function directoryContactFor(
  display: ContactDisplay,
  c: ContactFields,
): { phone: string; email: string } {
  const all = directoryContact(c);
  return {
    phone: display === 'phone' || display === 'both' ? all.phone : '',
    email: display === 'email' || display === 'both' ? all.email : '',
  };
}
