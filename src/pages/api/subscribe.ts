import type { APIRoute } from 'astro';
import { addSubscriber } from '@/server/db/queries/subscribers';
import { badRequest, clientIp, json, rateLimit, readJson, route } from '@/server/http';
import { hashIp } from '@/server/refs';
import { enforceDurableLimits, requireFormToken } from '@/server/form-guard';
import { subscribers } from '@/server/db/schema';
import { parseOrThrow, subscribeSchema } from '@/server/schemas';

export const prerender = false;

/** Public email-list sign-up from the popup, footer, contact, and donate pages. */
export const POST: APIRoute = route(async (ctx) => {
  const raw = (await readJson<Record<string, unknown>>(ctx)) ?? {};
  // Honeypot: bots fill every field. Pretend it worked and drop it.
  if (typeof raw.website === 'string' && raw.website.trim()) return json({ ok: true }, 201);
  const ip = clientIp(ctx);
  if (!rateLimit(`subscribe:${ip ?? 'none'}`, 5, 10 * 60 * 1000))
    throw badRequest('Too many sign-ups in a row. Wait a few minutes and try again.');
  requireFormToken('subscribe', raw);
  const data = parseOrThrow(subscribeSchema, raw);
  const ipHash = hashIp(ip);
  // New sign-ups in the last day from this address and in all. One email is
  // one row, so signing up again is harmless and is not counted.
  await enforceDurableLimits({
    table: subscribers,
    createdAt: subscribers.createdAt,
    ipHashCol: subscribers.ipHash,
    ipHash,
    limits: { perIp: 10, total: 300 },
    messages: {
      ip: 'We already have several sign-ups from you today. Email hello@sjwg.org if you need help.',
      total:
        "We're receiving a lot of sign-ups right now. Please try again tomorrow, or email hello@sjwg.org.",
    },
  });
  await addSubscriber({ ...data, ipHash });
  return json({ ok: true }, 201);
});
