import { desc, isNull, sql } from 'drizzle-orm';
import { db } from '../client';
import { subscribers } from '../schema';
import { toCsv } from '@/lib/csv';

export type SubscriberRow = {
  id: string;
  email: string;
  name: string | null;
  source: string;
  /** When they ticked a news opt-in box (RSVP form, from 2026-11-30), or null. */
  optedInAt: string | null;
  createdAt: string;
};

/** Sources that add someone without asking first (notice only). */
const NOTICE_ONLY_SOURCES = new Set(['christmas-rsvp']);

/**
 * How a person came to be on the list, in words for the export. RSVPs before
 * the opt-in box were added by notice only ("we'll also add you"); from
 * 2026-11-30 an RSVP joins the list only when its box is ticked.
 */
export function subscriberOptIn(r: Pick<SubscriberRow, 'source' | 'optedInAt'>): string {
  if (r.optedInAt) return 'Opted in (ticked the box)';
  if (NOTICE_ONLY_SOURCES.has(r.source)) return 'Not opted in (added by RSVP notice, no box)';
  return 'Signed up on the site';
}

/**
 * Adds an email to the list, or re-subscribes one that left. Signing up twice
 * is not an error: the first source is kept and a missing name is filled in.
 */
export async function addSubscriber(input: {
  email: string;
  name?: string;
  source: string;
  ipHash: string | null;
  /** True when they ticked a box asking for news; recorded as opted_in_at. */
  optedIn?: boolean;
}): Promise<void> {
  const now = new Date();
  await db()
    .insert(subscribers)
    .values({
      email: input.email,
      name: input.name || null,
      source: input.source,
      ipHash: input.ipHash,
      optedInAt: input.optedIn ? now : null,
    })
    .onConflictDoUpdate({
      target: subscribers.email,
      set: {
        unsubscribedAt: null,
        name: sql`coalesce(${subscribers.name}, excluded.name)`,
        // The first opt-in is kept; a later box tick fills in one that was missing.
        optedInAt: sql`coalesce(${subscribers.optedInAt}, excluded.opted_in_at)`,
        updatedAt: now,
      },
    });
}

export async function listSubscribers(): Promise<SubscriberRow[]> {
  const rows = await db()
    .select()
    .from(subscribers)
    .where(isNull(subscribers.unsubscribedAt))
    .orderBy(desc(subscribers.createdAt));
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name,
    source: r.source,
    optedInAt: r.optedInAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }));
}

export function subscribersCsv(rows: SubscriberRow[]): string {
  return toCsv(
    rows.map((r) => ({
      email: r.email,
      name: r.name ?? '',
      signed_up_from: r.source,
      signed_up: r.createdAt.slice(0, 10),
      opt_in: subscriberOptIn(r),
      opted_in_on: r.optedInAt?.slice(0, 10) ?? '',
    })),
  );
}
