import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { members } from '@/server/db/schema';
import { json, requireSession, route } from '@/server/http';
import { isMemberInsured } from '@/server/db/queries/directory';
import { hasSignedPledge } from '@/server/esign';
import { logoView } from '@/server/member-logo';
import { donationsLive } from '@/server/stripe';
import { guildToday } from '@/lib/insurance';
import { sponsorState } from '@/lib/sponsor';

export const prerender = false;

/** Who am I. The middleware already refused anyone without a Guild account. */
export const GET: APIRoute = route(async (ctx) => {
  const session = requireSession(ctx);
  const member = session.memberId
    ? ((await db().select().from(members).where(eq(members.id, session.memberId)).limit(1))[0] ??
      null)
    : null;
  // Only the yes or no, for their own documents view. Never shown publicly.
  const insured = member ? await isMemberInsured(member.id) : false;
  // Being shown needs a signed Ethical Pledge; the box waits for it.
  const pledgeSigned = member ? await hasSignedPledge(member.id) : false;
  const canPublish = Boolean(member?.public) || session.role === 'admin' || pledgeSigned;
  const sponsor = member ? sponsorState(member, guildToday()) : null;
  return json({
    session,
    member,
    insured,
    pledgeSigned,
    canPublish,
    sponsor,
    logo: member ? logoView(member) : null,
    // Online sponsor donations stay hidden until online giving is turned on.
    onlineGiving: donationsLive(),
  });
});
