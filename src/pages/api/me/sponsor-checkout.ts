import type { APIRoute } from 'astro';
import { z } from 'astro/zod';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { appUsers } from '@/server/db/schema';
import { clientIp, HttpError, json, rateLimit, readJson, requireSession, route } from '@/server/http';
import { parseOrThrow } from '@/server/schemas';
import { createSponsorCheckout, donationsLive } from '@/server/stripe';
import { hasSignedPledge } from '@/server/esign';

export const prerender = false;

const schema = z.object({ period: z.enum(['month', 'year'], { message: 'Monthly or yearly.' }) });

/**
 * A signed-in tradesman starts an online sponsor donation from My listing.
 * Hidden and inert while online giving is off: answers 404 unless
 * DONATIONS_LIVE is "true" and Stripe keys are set.
 */
export const POST: APIRoute = route(async (ctx) => {
  if (!donationsLive()) throw new HttpError(404, 'Not found.');
  const session = requireSession(ctx);
  if (!session.memberId)
    throw new HttpError(403, 'Your login is not linked to an entry. Ask an officer.');
  if (!rateLimit(`sponsor-checkout:${session.userId}:${clientIp(ctx) ?? 'none'}`, 6, 10 * 60 * 1000))
    throw new HttpError(429, 'Too many tries in a row. Wait a minute and try again.');
  if (!(await hasSignedPledge(session.memberId)))
    throw new HttpError(409, 'Sign the Ethical Pledge first. Sponsors are pledged tradesmen.');
  const { period } = parseOrThrow(schema, await readJson(ctx));
  const [u] = await db()
    .select({ email: appUsers.email })
    .from(appUsers)
    .where(eq(appUsers.id, session.userId))
    .limit(1);
  const url = await createSponsorCheckout({
    memberId: session.memberId,
    period,
    email: u?.email ?? session.email,
  });
  return json({ url });
});
