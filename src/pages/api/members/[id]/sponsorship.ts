import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { members } from '@/server/db/schema';
import { HttpError, json, readJson, requireRole, requireSession, route } from '@/server/http';
import { parseOrThrow } from '@/server/schemas';
import { changeSponsorship, sponsorHistory, sponsorshipChangeSchema } from '@/server/sponsors';
import { guildToday } from '@/lib/insurance';
import { sponsorState } from '@/lib/sponsor';

export const prerender = false;

/**
 * Sponsor status for one tradesman. He sees his own status; officers see
 * anyone's, with the dated history of donations and changes.
 */
export const GET: APIRoute = route(async (ctx) => {
  const session = requireSession(ctx);
  const id = ctx.params.id!;
  const officer = session.role === 'admin';
  if (!officer && session.memberId !== id)
    throw new HttpError(403, 'You can only see your own sponsor status.');
  const [m] = await db()
    .select({ sponsorUntil: members.sponsorUntil, sponsorGraceUntil: members.sponsorGraceUntil })
    .from(members)
    .where(eq(members.id, id))
    .limit(1);
  if (!m) throw new HttpError(404, 'That tradesman was not found.');
  return json({
    ...m,
    state: sponsorState(m, guildToday()),
    history: officer ? await sponsorHistory(id) : [],
  });
});

/** Officers only: extend a sponsorship to a given last day, or end it. A note is required. */
export const PUT: APIRoute = route(async (ctx) => {
  const session = requireRole(ctx, 'admin');
  const change = parseOrThrow(sponsorshipChangeSchema, await readJson(ctx));
  const out = await changeSponsorship(ctx.params.id!, change, {
    userId: session.userId,
    name: session.name,
  });
  return json(out);
});
