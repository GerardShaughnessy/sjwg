import { badRequest, clientIp, rateLimit } from './http';
import { enforceDurableLimits, requireFormToken } from './form-guard';
import { hashIp } from './refs';
import { parseOrThrow, unsubscribeSchema } from './schemas';
import { db } from './db/client';
import { unsubscribeRequests } from './db/schema';
import { unsubscribeByEmail } from './db/queries/subscribers';
import { UNSUBSCRIBE_BY_EMAIL_MESSAGE } from './unsubscribe';
import type { APIContext } from 'astro';

/** Limits per day: from one address, for one typed email, and in all. */
export const UNSUBSCRIBE_LIMITS = { perIp: 10, perEmail: 3, total: 300 };

/**
 * The "type your email" unsubscribe. Every accepted request gets the same
 * answer whether or not the address was on the list, so the form can't be used
 * to find out who is subscribed. The token and limits match the other public forms.
 */
export async function handleUnsubscribeByEmail(
  ctx: APIContext,
  raw: Record<string, unknown>,
): Promise<{ ok: true; message: string }> {
  const done = { ok: true as const, message: UNSUBSCRIBE_BY_EMAIL_MESSAGE };
  // Honeypot: bots fill every field. Same answer, nothing done.
  if (typeof raw.website === 'string' && raw.website.trim()) return done;
  const ip = clientIp(ctx);
  if (!rateLimit(`unsubscribe:${ip ?? 'none'}`, 5, 10 * 60 * 1000))
    throw badRequest('Too many in a row. Wait a few minutes and try again.');
  requireFormToken('unsubscribe', raw);
  const { email } = parseOrThrow(unsubscribeSchema, raw);
  const ipHash = hashIp(ip);
  const emailHash = hashIp(email, 'sjwg-unsub')!;
  await enforceDurableLimits({
    table: unsubscribeRequests,
    createdAt: unsubscribeRequests.createdAt,
    ipHashCol: unsubscribeRequests.ipHash,
    ipHash,
    emailCol: unsubscribeRequests.emailHash,
    email: emailHash,
    limits: UNSUBSCRIBE_LIMITS,
    messages: {
      ip: 'We already have several of these from you today. Email hello@sjwg.org and we will take you off.',
      email:
        'We already have a few of these for this email today. Email hello@sjwg.org and we will take you off.',
      total:
        "We're receiving a lot of these right now. Email hello@sjwg.org and we will take you off.",
    },
  });
  await db().insert(unsubscribeRequests).values({ emailHash, ipHash });
  await unsubscribeByEmail(email);
  return done;
}
