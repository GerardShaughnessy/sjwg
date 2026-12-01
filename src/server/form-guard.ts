import { and, gt, sql, type SQL } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { db } from './db/client';
import { badRequest } from './http';
import { checkFormToken, formTokenMessage } from './spam';

/** Every public form that asks for a signed token before it accepts a submission. */
export const TOKEN_FORMS = [
  'directory',
  'aid',
  'rsvp',
  'subscribe',
  'request',
  'contact',
  'partner',
  'membership',
  'interest',
  'message',
  'unsubscribe',
] as const;
export type TokenForm = (typeof TOKEN_FORMS)[number];

/** Checks the form's signed token and removes it from the body before validation. */
export function requireFormToken(form: TokenForm, raw: Record<string, unknown>): void {
  const tok = checkFormToken(form, raw.formToken);
  if (tok !== 'ok') throw badRequest(formTokenMessage(tok));
  delete raw.formToken;
}

export interface DurableLimits {
  /** From one address (hashed) in the window. Skipped when there is no address. */
  perIp: number;
  /** For one email in the window. Skipped when the form has no email. */
  perEmail?: number;
  /** Everyone together in the window. */
  total: number;
}

export type LimitBreach = 'ip' | 'email' | 'total' | null;

/** Which limit, if any, the counts so far have reached. */
export function limitBreach(
  counts: { ip: number | null; email: number | null; total: number },
  limits: DurableLimits,
): LimitBreach {
  if (counts.ip !== null && counts.ip >= limits.perIp) return 'ip';
  if (counts.email !== null && limits.perEmail !== undefined && counts.email >= limits.perEmail)
    return 'email';
  if (counts.total >= limits.total) return 'total';
  return null;
}

const DEFAULT_MESSAGES: Record<Exclude<LimitBreach, null>, string> = {
  ip: 'We already have several of these from you today. Email hello@sjwg.org if you need to add something.',
  email:
    'We already have several of these from this email today. Email hello@sjwg.org if you need to add something.',
  total:
    "We're receiving a lot of these right now. Please email hello@sjwg.org and we will get back to you.",
};

/**
 * Durable limits, shared by every server instance: counts rows saved in the
 * last day by this address, by this email, and in all. The in-memory
 * rateLimit only slows one instance; this is what holds across all of them.
 */
export async function enforceDurableLimits(o: {
  table: PgTable;
  createdAt: PgColumn;
  ipHashCol: PgColumn;
  ipHash: string | null;
  emailCol?: PgColumn;
  email?: string | null;
  /** Narrows every count, e.g. to one form kind. */
  scope?: SQL;
  limits: DurableLimits;
  windowMs?: number;
  messages?: Partial<Record<Exclude<LimitBreach, null>, string>>;
}): Promise<void> {
  const since = new Date(Date.now() - (o.windowMs ?? 86_400_000));
  const countWhere = async (cond?: SQL) => {
    const [{ n }] = await db()
      .select({ n: sql<number>`count(*)::int` })
      .from(o.table)
      .where(and(gt(o.createdAt, since), o.scope, cond));
    return n;
  };
  const email = o.email?.trim().toLowerCase() || null;
  const counts = {
    ip: o.ipHash ? await countWhere(sql`${o.ipHashCol} = ${o.ipHash}`) : null,
    email:
      email && o.emailCol && o.limits.perEmail !== undefined
        ? await countWhere(sql`lower(${o.emailCol}) = ${email}`)
        : null,
    total: await countWhere(),
  };
  const breach = limitBreach(counts, o.limits);
  if (breach) throw badRequest(o.messages?.[breach] ?? DEFAULT_MESSAGES[breach]);
}
