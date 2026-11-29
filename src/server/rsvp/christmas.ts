import { asc, eq } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { formSubmissions } from '@/server/db/schema';
import type { AppSession } from '@/server/auth/session';
import { RSVP_MAX_PARTY } from '@/server/schemas';

/** The 2026 Christmas party. Temporary: delete with /christmas after the party. */
export const CHRISTMAS = {
  event: 'christmas-2026',
  capacity: 100,
  /** RSVPs close at the end of the party day, St. Louis time. */
  closesAt: new Date('2026-12-21T06:00:00Z'),
  /** Most people one RSVP can bring, adults and children together. */
  maxParty: RSVP_MAX_PARTY,
};

export const ALREADY_ON_LIST =
  "You're already on the list for the party. To change your RSVP, email hello@sjwg.org and we'll update it.";

/**
 * Whether a new answer may replace this email's earlier one. A Yes already on
 * the list is kept unless the guest is signed in with that email, or an
 * officer is making the change.
 */
export function mayReplaceRsvp(
  earlier: Pick<RsvpRow, 'attending'> | undefined,
  email: string,
  session: Pick<AppSession, 'email' | 'role'> | null | undefined,
): boolean {
  if (!earlier || earlier.attending !== 'yes') return true;
  if (!session) return false;
  return session.role === 'admin' || session.email.toLowerCase() === email.toLowerCase();
}

export interface RsvpRow {
  name: string;
  email: string;
  phone: string;
  attending: 'yes' | 'no';
  adults: number;
  children: number;
  at: Date;
}

/** Latest answer per email wins, so people can change their RSVP. */
export async function christmasRsvps(): Promise<RsvpRow[]> {
  const rows = await db()
    .select({ payload: formSubmissions.payload, createdAt: formSubmissions.createdAt })
    .from(formSubmissions)
    .where(eq(formSubmissions.kind, 'rsvp'))
    .orderBy(asc(formSubmissions.createdAt));
  const byEmail = new Map<string, RsvpRow>();
  for (const r of rows) {
    const p = r.payload as Record<string, unknown>;
    if (p.event !== CHRISTMAS.event) continue;
    const email = String(p.email ?? '').toLowerCase();
    byEmail.set(email, {
      name: String(p.name ?? ''),
      email,
      phone: String(p.phone ?? ''),
      attending: p.attending === 'yes' ? 'yes' : 'no',
      adults: Number(p.adults ?? 0),
      children: Number(p.children ?? 0),
      at: r.createdAt,
    });
  }
  return [...byEmail.values()];
}

export function headCount(rows: RsvpRow[], exceptEmail?: string): number {
  return rows
    .filter((r) => r.attending === 'yes' && r.email !== exceptEmail)
    .reduce((n, r) => n + r.adults + r.children, 0);
}
