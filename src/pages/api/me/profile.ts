import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { members } from '@/server/db/schema';
import { HttpError, json, readJson, requireSession, route } from '@/server/http';
import { parseOrThrow } from '@/server/schemas';
import {
  mayGoPublic,
  PLEDGE_FIRST_MESSAGE,
  profileUpdateSchema,
  requestedContactDisplay,
} from '@/server/directory';
import { showContactFor } from '@/lib/contact';
import { hasSignedPledge } from '@/server/esign';
import { requestRebuild } from '@/server/build-hook';

export const prerender = false;

/**
 * A member edits only their own directory row. `public` is the consent gate,
 * and going public needs a signed Ethical Pledge.
 */
export const PUT: APIRoute = route(async (ctx) => {
  const session = requireSession(ctx);
  if (!session.memberId)
    throw new HttpError(
      409,
      'Your account is not linked to a directory entry yet. Ask an officer.',
    );
  const { showContact, contactDisplay, ...input } = parseOrThrow(
    profileUpdateSchema,
    await readJson(ctx),
  );
  // His own choice of what the public listing shows. show_contact mirrors it.
  const display = requestedContactDisplay({ contactDisplay, showContact });
  const d = db();
  const [before] = await d
    .select({ public: members.public })
    .from(members)
    .where(eq(members.id, session.memberId))
    .limit(1);
  if (
    !mayGoPublic({
      wasPublic: Boolean(before?.public),
      wantsPublic: input.public,
      isOfficer: session.role === 'admin',
      pledgeSigned: input.public && !before?.public && (await hasSignedPledge(session.memberId)),
    })
  )
    throw new HttpError(409, PLEDGE_FIRST_MESSAGE, { public: PLEDGE_FIRST_MESSAGE });
  const [row] = await d
    .update(members)
    .set({
      ...input,
      ...(display === undefined
        ? {}
        : { contactDisplay: display, showContact: showContactFor(display) }),
      updatedAt: new Date(),
    })
    .where(eq(members.id, session.memberId))
    .returning();
  if (!row) throw new HttpError(404, 'Your directory entry was not found.');
  let rebuild: string | null = null;
  if (row.public || before?.public) rebuild = await requestRebuild(`profile: ${row.name}`);
  return json({ member: row, rebuild });
});
