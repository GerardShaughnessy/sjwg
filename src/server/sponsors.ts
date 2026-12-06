import { and, desc, eq } from 'drizzle-orm';
import { z } from 'astro/zod';
import { db } from './db/client';
import { donations, members, sponsorChanges } from './db/schema';
import { upsertDonor } from './db/queries/donations';
import { HttpError } from './http';
import { isUniqueViolation } from './refs';
import { guildToday } from '@/lib/insurance';
import {
  extendedSponsorUntil,
  isIsoDate,
  sponsorState,
  type SponsorPeriod,
  type SponsorState,
} from '@/lib/sponsor';

/*
 * Sponsor donations and sponsor dates. Officers record check and cash gifts
 * received through the parish; the Stripe webhook records card gifts once
 * online giving is on (DONATIONS_LIVE). Both go through recordSponsorDonation,
 * so the rule for extending members.sponsor_until lives in one place
 * (extendedSponsorUntil in src/lib/sponsor.ts). Every change is logged in
 * sponsor_changes.
 */

const trimmed = (max: number) => z.string().trim().max(max);

/** The officer's "Record a sponsor donation" form. Check or cash only, for now. */
export const sponsorDonationSchema = z.object({
  amountCents: z
    .number({ message: 'Enter the amount.' })
    .int()
    .min(100, 'At least one dollar.')
    .max(10_000_000, 'That amount looks too large. Check it.'),
  receivedAt: z.string().refine(isIsoDate, 'Date received, as YYYY-MM-DD.'),
  method: z.enum(['check', 'cash'], { message: 'Check or cash.' }),
  period: z.enum(['month', 'year'], { message: 'Monthly or yearly.' }),
  receivedBy: trimmed(120).min(1, 'Who received it?'),
  note: trimmed(500).default(''),
});
export type SponsorDonationInput = z.output<typeof sponsorDonationSchema>;

/** An officer extending or ending a sponsorship by hand. A note is required. */
export const sponsorshipChangeSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('extend'),
    until: z.string().refine(isIsoDate, 'Pick the last day, as YYYY-MM-DD.'),
    note: trimmed(500).min(1, 'Say why, for the record.'),
  }),
  z.object({
    action: z.literal('end'),
    note: trimmed(500).min(1, 'Say why, for the record.'),
  }),
]);
export type SponsorshipChange = z.output<typeof sponsorshipChangeSchema>;

export type SponsorBy = { userId: string | null; name: string };

export interface SponsorDonationResult {
  donationId: string | null;
  /** False when this Stripe invoice or charge was already recorded. */
  recorded: boolean;
  previousUntil: string | null;
  sponsorUntil: string | null;
  /** True when this donation moved sponsor_until. False below the minimum. */
  extended: boolean;
  state: SponsorState;
}

async function loadMember(memberId: string) {
  const [m] = await db()
    .select({
      id: members.id,
      name: members.name,
      privateEmail: members.privateEmail,
      sponsorUntil: members.sponsorUntil,
      sponsorGraceUntil: members.sponsorGraceUntil,
    })
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);
  if (!m) throw new HttpError(404, 'That tradesman was not found.');
  return m;
}

/**
 * Records one sponsor donation for a tradesman and extends sponsor_until when
 * it meets the minimum for its period. Idempotent for Stripe: a second
 * delivery of the same invoice or charge records nothing and extends nothing.
 */
export async function recordSponsorDonation(o: {
  memberId: string;
  amountCents: number;
  receivedAt: string;
  method: 'check' | 'cash' | 'card';
  period: SponsorPeriod;
  receivedBy?: string | null;
  note?: string;
  by: SponsorBy;
  donor?: { name?: string | null; email?: string | null; stripeCustomerId?: string | null };
  stripe?: {
    checkoutSessionId?: string | null;
    paymentIntentId?: string | null;
    invoiceId?: string | null;
    subscriptionId?: string | null;
  };
  /** Officer-recorded gifts went to the parish: thank by hand. Card gifts wait for the treasurer. */
  ackStatus?: 'manual' | 'pending_review';
  /** Stripe: true for every invoice of a recurring gift, monthly or yearly. Default: monthly. */
  recurring?: boolean;
  now?: Date;
}): Promise<SponsorDonationResult> {
  const m = await loadMember(o.memberId);
  const today = guildToday(o.now);
  const donorName = o.donor?.name?.trim() || m.name;
  const donorEmail = o.donor?.email?.trim() || m.privateEmail || null;
  const donor = await upsertDonor({
    name: donorName,
    email: donorEmail,
    stripeCustomerId: o.donor?.stripeCustomerId ?? null,
  });

  const next = extendedSponsorUntil({
    current: m.sponsorUntil,
    grace: m.sponsorGraceUntil,
    today,
    amountCents: o.amountCents,
    period: o.period,
  });
  // The donation, the new sponsor_until and the log line go in one batch,
  // which Neon's HTTP driver runs as a single transaction: a failure leaves
  // nothing recorded, never a gift recorded but not extended.
  const donationId = crypto.randomUUID();
  const insertDonation = db()
    .insert(donations)
    .values({
      id: donationId,
      donorId: donor.id,
      donorName,
      donorEmail,
      amountCents: o.amountCents,
      method: o.method,
      fund: 'general',
      recurring: o.recurring ?? o.period === 'month',
      interval: o.period,
      receivedAt: o.receivedAt,
      // Officer-recorded gifts went to the parish: the Guild sends a thank-you
      // by hand (Draft A), never a receipt. Nothing here sends email.
      ackStatus: o.ackStatus ?? 'manual',
      enteredBy: o.by.userId,
      note: o.note?.trim() || null,
      memberId: m.id,
      isSponsorship: true,
      period: o.period,
      receivedBy: o.receivedBy?.trim() || null,
      stripeCheckoutSessionId: o.stripe?.checkoutSessionId ?? null,
      stripePaymentIntentId: o.stripe?.paymentIntentId ?? null,
      stripeInvoiceId: o.stripe?.invoiceId ?? null,
      stripeSubscriptionId: o.stripe?.subscriptionId ?? null,
    });
  const insertChange = db()
    .insert(sponsorChanges)
    .values({
      memberId: m.id,
      kind: 'donation',
      donationId,
      previousUntil: m.sponsorUntil,
      newUntil: next ?? m.sponsorUntil,
      note: next ? '' : 'Below the sponsor minimum for its period: recorded, not extended.',
      byUser: o.by.userId,
      byName: o.by.name,
    });
  try {
    if (next) {
      const extend = db()
        .update(members)
        .set({ sponsorUntil: next, updatedAt: new Date() })
        .where(eq(members.id, m.id));
      await db().batch([insertDonation, extend, insertChange]);
    } else {
      await db().batch([insertDonation, insertChange]);
    }
  } catch (err) {
    if (o.stripe && isUniqueViolation(err))
      return {
        donationId: null,
        recorded: false,
        previousUntil: m.sponsorUntil,
        sponsorUntil: m.sponsorUntil,
        extended: false,
        state: sponsorState(m, today),
      };
    throw err;
  }
  const sponsorUntil = next ?? m.sponsorUntil;
  return {
    donationId,
    recorded: true,
    previousUntil: m.sponsorUntil,
    sponsorUntil,
    extended: Boolean(next),
    state: sponsorState({ sponsorUntil, sponsorGraceUntil: m.sponsorGraceUntil }, today),
  };
}

/**
 * An officer extends a sponsorship to a given last day, or ends it. Ending
 * clears sponsor_until and the grace date, so the tradesman leaves the
 * sponsors page today; the old dates stay in sponsor_changes.
 */
export async function changeSponsorship(
  memberId: string,
  change: SponsorshipChange,
  by: SponsorBy,
  now = new Date(),
): Promise<{ sponsorUntil: string | null; sponsorGraceUntil: string | null; state: SponsorState }> {
  const m = await loadMember(memberId);
  const today = guildToday(now);
  if (change.action === 'extend' && change.until < today)
    throw new HttpError(400, 'Pick today or a later day.', { until: 'Pick today or a later day.' });
  const set =
    change.action === 'extend'
      ? { sponsorUntil: change.until }
      : { sponsorUntil: null, sponsorGraceUntil: null };
  const graceNote =
    change.action === 'end' && m.sponsorGraceUntil
      ? ` (grace date ${m.sponsorGraceUntil} cleared)`
      : '';
  // One batch, so a change is never saved without its log line.
  await db().batch([
    db()
      .update(members)
      .set({ ...set, updatedAt: new Date() })
      .where(eq(members.id, m.id)),
    db()
      .insert(sponsorChanges)
      .values({
        memberId: m.id,
        kind: change.action,
        previousUntil: m.sponsorUntil,
        newUntil: change.action === 'extend' ? change.until : null,
        note: change.note + graceNote,
        byUser: by.userId,
        byName: by.name,
      }),
  ]);
  const after = {
    sponsorUntil: change.action === 'extend' ? change.until : null,
    sponsorGraceUntil: change.action === 'extend' ? m.sponsorGraceUntil : null,
  };
  return { ...after, state: sponsorState(after, today) };
}

/** Stripe: a sponsor's monthly donation was cancelled. It lapses at the end of the period paid for. */
export async function noteSponsorCancellation(
  memberId: string,
  periodEnd: string | null,
  subscriptionId: string,
): Promise<void> {
  const m = await loadMember(memberId);
  await db()
    .insert(sponsorChanges)
    .values({
      memberId: m.id,
      kind: 'stripe-cancel',
      previousUntil: m.sponsorUntil,
      newUntil: m.sponsorUntil,
      note: `Monthly donation ${subscriptionId} cancelled in Stripe${periodEnd ? `, paid through ${periodEnd}` : ''}. Not renewed; the sponsorship lapses after ${m.sponsorUntil ?? 'its last day'}.`,
      byUser: null,
      byName: 'Stripe',
    });
}

export interface SponsorHistoryItem {
  id: string;
  kind: string;
  previousUntil: string | null;
  newUntil: string | null;
  note: string;
  byName: string;
  at: string;
  donation: {
    id: string;
    amountCents: number;
    receivedAt: string;
    method: string;
    period: string | null;
    receivedBy: string | null;
  } | null;
}

/** Newest first: every sponsor change for one tradesman, with its donation. */
export async function sponsorHistory(memberId: string): Promise<SponsorHistoryItem[]> {
  const rows = await db()
    .select({ c: sponsorChanges, d: donations })
    .from(sponsorChanges)
    .leftJoin(donations, eq(donations.id, sponsorChanges.donationId))
    .where(eq(sponsorChanges.memberId, memberId))
    .orderBy(desc(sponsorChanges.createdAt))
    .limit(100);
  return rows.map(({ c, d }) => ({
    id: c.id,
    kind: c.kind,
    previousUntil: c.previousUntil,
    newUntil: c.newUntil,
    note: c.note,
    byName: c.byName,
    at: c.createdAt.toISOString(),
    donation: d
      ? {
          id: d.id,
          amountCents: d.amountCents,
          receivedAt: d.receivedAt,
          method: d.method,
          period: d.period,
          receivedBy: d.receivedBy,
        }
      : null,
  }));
}

/** The member a Stripe subscription belongs to, from an earlier sponsor donation. */
export async function memberForSubscription(subscriptionId: string): Promise<string | null> {
  const [r] = await db()
    .select({ memberId: donations.memberId })
    .from(donations)
    .where(
      and(eq(donations.stripeSubscriptionId, subscriptionId), eq(donations.isSponsorship, true)),
    )
    .limit(1);
  return r?.memberId ?? null;
}
