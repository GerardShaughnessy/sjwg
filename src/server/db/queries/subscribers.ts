import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../client';
import { subscribers } from '../schema';
import { toCsv } from '@/lib/csv';
import { unsubscribeUrl } from '@/server/unsubscribe';

export type SubscriberRow = {
  id: string;
  email: string;
  name: string | null;
  source: string;
  /** When they ticked a news opt-in box (RSVP form, from 2026-11-30), or null. */
  optedInAt: string | null;
  /** When they unsubscribed, or null while they are on the list. */
  unsubscribedAt: string | null;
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
 * What a sign-up changes on a row that already exists. Always clears
 * unsubscribed_at. Someone coming back after unsubscribing gets a fresh
 * opted_in_at (they asked again); for anyone else the first opt-in is kept and
 * a later box tick fills in one that was missing, so existing subscribers
 * (including RSVPs added by notice) are otherwise left as they were.
 */
export function resubscribeSet(now: Date) {
  return {
    unsubscribedAt: null,
    name: sql`coalesce(${subscribers.name}, excluded.name)`,
    optedInAt: sql`case when ${subscribers.unsubscribedAt} is not null then ${now.toISOString()}::timestamptz else coalesce(${subscribers.optedInAt}, excluded.opted_in_at) end`,
    updatedAt: now,
  };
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
    .onConflictDoUpdate({ target: subscribers.email, set: resubscribeSet(now) });
}

export async function getSubscriber(
  id: string,
): Promise<{ id: string; email: string; unsubscribedAt: Date | null } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db()
    .select({
      id: subscribers.id,
      email: subscribers.email,
      unsubscribedAt: subscribers.unsubscribedAt,
    })
    .from(subscribers)
    .where(eq(subscribers.id, id))
    .limit(1);
  return row ?? null;
}

/** Takes someone off the list. Doing it twice keeps the first date. */
export async function unsubscribeById(id: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const now = new Date();
  await db()
    .update(subscribers)
    .set({ unsubscribedAt: now, updatedAt: now })
    .where(and(eq(subscribers.id, id), isNull(subscribers.unsubscribedAt)));
}

/** The same, by typed email. Says nothing about whether the email was there. */
export async function unsubscribeByEmail(email: string): Promise<void> {
  const now = new Date();
  await db()
    .update(subscribers)
    .set({ unsubscribedAt: now, updatedAt: now })
    .where(
      and(eq(subscribers.email, email.trim().toLowerCase()), isNull(subscribers.unsubscribedAt)),
    );
}

/** Everyone still on the list, newest first; with `includeUnsubscribed`, those who left come last. */
export async function listSubscribers(
  opts: { includeUnsubscribed?: boolean } = {},
): Promise<SubscriberRow[]> {
  const rows = await db()
    .select()
    .from(subscribers)
    .where(opts.includeUnsubscribed ? undefined : isNull(subscribers.unsubscribedAt))
    .orderBy(
      sql`${subscribers.unsubscribedAt} is not null`,
      desc(subscribers.createdAt),
      asc(subscribers.email),
    );
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name,
    source: r.source,
    optedInAt: r.optedInAt?.toISOString() ?? null,
    unsubscribedAt: r.unsubscribedAt?.toISOString() ?? null,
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
      unsubscribed_at: r.unsubscribedAt?.slice(0, 10) ?? '',
      // A signed link for the newsletter footer (mail merge). Blank once they have left.
      unsubscribe_url: r.unsubscribedAt ? '' : unsubscribeUrl(r),
    })),
  );
}
