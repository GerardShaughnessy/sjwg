import type { APIRoute } from 'astro';
import { and, eq } from 'drizzle-orm';
import { z } from 'astro/zod';
import { db } from '@/server/db/client';
import { members } from '@/server/db/schema';
import {
  badRequest,
  HttpError,
  json,
  notFound,
  readJson,
  requireRole,
  requireSession,
  route,
} from '@/server/http';
import { parseOrThrow, uploadSchema } from '@/server/schemas';
import {
  fileResponse,
  LOGO_MAX_BYTES,
  putMemberLogo,
  readBlob,
  validateImage,
} from '@/server/uploads';
import { logoView } from '@/server/member-logo';

export const prerender = false;

export const LOGO_CHANGED = 'The logo changed. Review the new one.';

/** PNG, JPEG, WebP or SVG. HEIC passes the photo check but browsers cannot show it as a logo. */
const LOGO_OK = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);

async function owned(ctx: Parameters<APIRoute>[0]) {
  const session = requireSession(ctx);
  const id = ctx.params.id!;
  if (session.role !== 'admin' && session.memberId !== id)
    throw new HttpError(403, 'You can only change your own logo.');
  const [m] = await db().select().from(members).where(eq(members.id, id)).limit(1);
  if (!m) throw notFound('That tradesman was not found.');
  return { session, m };
}

/**
 * The latest uploaded logo, approved or not, for the tradesman himself and
 * officers (the review preview). Private; SVG is sandboxed.
 */
export const GET: APIRoute = route(async (ctx) => {
  const { m } = await owned(ctx);
  if (!m.logoKey) throw notFound('No logo yet.');
  const blob = await readBlob(m.logoKey);
  if (!blob) throw notFound('No logo yet.');
  return fileResponse(blob, 'private');
});

/**
 * Upload a business logo: JSON { name, dataBase64 }, 1 MB at most. It waits
 * for an officer's approval before it shows on the sponsors page; an approved
 * logo keeps showing until the new one is approved.
 */
export const POST: APIRoute = route(async (ctx) => {
  const { m } = await owned(ctx);
  const { dataBase64 } = parseOrThrow(uploadSchema, await readJson(ctx));
  if (dataBase64.length > LOGO_MAX_BYTES * 1.4)
    throw badRequest('That logo is too big. Keep it under 1 MB.', { logo: 'Keep it under 1 MB.' });
  const v = validateImage(new Uint8Array(Buffer.from(dataBase64, 'base64')), 'logo');
  if ('error' in v) throw badRequest(v.error, { logo: v.error });
  if (!LOGO_OK.has(v.contentType))
    throw badRequest('Use a PNG, JPEG, WebP, or SVG logo.', {
      logo: 'Use a PNG, JPEG, WebP, or SVG logo.',
    });
  const key = await putMemberLogo(m.id, v);
  const [row] = await db()
    .update(members)
    .set({ logoKey: key, logoStatus: 'pending', logoNote: '', logoReviewedAt: null, updatedAt: new Date() })
    .where(eq(members.id, m.id))
    .returning();
  return json({ logo: logoView(row) });
});

/** Remove the logo entirely: it comes off the sponsors page at once. */
export const DELETE: APIRoute = route(async (ctx) => {
  const { m } = await owned(ctx);
  const [row] = await db()
    .update(members)
    .set({
      logoKey: null,
      logoApprovedKey: null,
      logoStatus: 'none',
      logoNote: '',
      logoReviewedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(members.id, m.id))
    .returning();
  return json({ logo: logoView(row) });
});

/** The logo the officer looked at: the review applies only if it is still the latest upload. */
const reviewedKey = z.string({ message: 'Reload the page and review the logo again.' }).min(1);
const reviewSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve'), logoKey: reviewedKey }),
  z.object({
    action: z.literal('reject'),
    logoKey: reviewedKey,
    note: z.string().trim().min(1, 'Tell them why, so they can fix it.').max(300),
  }),
]);

/** Officers only: approve the latest logo (it shows on the sponsors page) or decline it with a reason. */
export const PUT: APIRoute = route(async (ctx) => {
  requireRole(ctx, 'admin');
  const r = parseOrThrow(reviewSchema, await readJson(ctx));
  const [m] = await db().select().from(members).where(eq(members.id, ctx.params.id!)).limit(1);
  if (!m) throw notFound('That tradesman was not found.');
  if (!m.logoKey) throw badRequest('There is no logo to review.');
  const changed = () => json({ error: LOGO_CHANGED, logo: logoView(m) }, 409);
  // The tradesman may have uploaded a new logo since the officer opened this one.
  if (r.logoKey !== m.logoKey) return changed();
  const [row] = await db()
    .update(members)
    .set(
      r.action === 'approve'
        ? {
            logoStatus: 'approved',
            logoApprovedKey: m.logoKey,
            logoNote: '',
            logoReviewedAt: new Date(),
            updatedAt: new Date(),
          }
        : {
            logoStatus: 'rejected',
            logoNote: r.note,
            logoReviewedAt: new Date(),
            updatedAt: new Date(),
          },
    )
    // Still the reviewed upload at write time, so a replacement in between is never approved.
    .where(and(eq(members.id, m.id), eq(members.logoKey, r.logoKey)))
    .returning();
  if (!row) {
    const [now] = await db().select().from(members).where(eq(members.id, m.id)).limit(1);
    return json({ error: LOGO_CHANGED, logo: now ? logoView(now) : null }, 409);
  }
  return json({ logo: logoView(row) });
});
