import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { members } from '@/server/db/schema';
import { json, requireSession, route } from '@/server/http';
import { isMemberInsured } from '@/server/db/queries/directory';
import { hasSignedPledge } from '@/server/esign';

export const prerender = false;

/** Who am I. The middleware already refused anyone without a Guild account. */
export const GET: APIRoute = route(async (ctx) => {
  const session = requireSession(ctx);
  const member = session.memberId
    ? ((await db().select().from(members).where(eq(members.id, session.memberId)).limit(1))[0] ??
      null)
    : null;
  // Only the yes or no: the badge on their own listing preview.
  const insured = member ? await isMemberInsured(member.id) : false;
  // Going public needs a signed Ethical Pledge; the listing toggle waits for it.
  const pledgeSigned = member ? await hasSignedPledge(member.id) : false;
  const canPublish = Boolean(member?.public) || session.role === 'admin' || pledgeSigned;
  return json({ session, member, insured, pledgeSigned, canPublish });
});
