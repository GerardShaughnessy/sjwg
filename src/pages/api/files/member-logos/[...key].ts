import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db/client';
import { members } from '@/server/db/schema';
import { notFound, route } from '@/server/http';
import { fileResponse, readBlob } from '@/server/uploads';

export const prerender = false;

/**
 * Public business logos for the sponsors page. Only a logo an officer
 * approved is served (members.logo_approved_key); a pending or declined
 * upload answers 404 here. Immutable: the key carries a content hash. SVG is
 * sent with a sandbox CSP (see fileResponse).
 */
export const GET: APIRoute = route(async (ctx) => {
  const key = ctx.params.key ?? '';
  if (!/^[A-Za-z0-9._\/-]+$/.test(key) || key.includes('..')) throw notFound();
  const full = `member-logos/${key}`;
  const [m] = await db()
    .select({ id: members.id })
    .from(members)
    .where(eq(members.logoApprovedKey, full))
    .limit(1);
  if (!m) throw notFound();
  const blob = await readBlob(full);
  if (!blob) throw notFound();
  return fileResponse(blob, 'immutable');
});
