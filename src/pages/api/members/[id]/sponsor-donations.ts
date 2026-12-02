import type { APIRoute } from 'astro';
import { json, readJson, requireRole, route } from '@/server/http';
import { parseOrThrow } from '@/server/schemas';
import { recordSponsorDonation, sponsorDonationSchema } from '@/server/sponsors';

export const prerender = false;

/**
 * Officers only: "Record a sponsor donation" for a check or cash gift
 * received through the parish. Stores the donation linked to the tradesman
 * and extends sponsor_until by a month ($25 or more, monthly) or a year ($200
 * or more, yearly). Below the minimum it is recorded and nothing is extended.
 * Sends no email: the officer copies the thank-you note and sends it by hand.
 */
export const POST: APIRoute = route(async (ctx) => {
  const session = requireRole(ctx, 'admin');
  const input = parseOrThrow(sponsorDonationSchema, await readJson(ctx));
  const result = await recordSponsorDonation({
    memberId: ctx.params.id!,
    ...input,
    by: { userId: session.userId, name: session.name },
  });
  return json(result, 201);
});
