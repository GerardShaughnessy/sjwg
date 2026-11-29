import type { APIRoute } from 'astro';
import { json, readJson, requireRole, requireSiteAdmin, route } from '@/server/http';
import { deleteMember, getMember, memberView, updateMember } from '@/server/db/queries/members';
import { parseOrThrow } from '@/server/schemas';
import { memberUpdateSchema } from '@/server/directory';
import { requestRebuild } from '@/server/build-hook';

export const prerender = false;

export const PUT: APIRoute = route(async (ctx) => {
  requireRole(ctx, 'admin');
  const before = await getMember(ctx.params.id!);
  const input = parseOrThrow(memberUpdateSchema, await readJson(ctx));
  const row = await updateMember(before.id, input);
  const rebuild =
    row.public || before.public ? await requestRebuild(`member edited: ${row.name}`) : null;
  return json({ member: memberView(row), rebuild });
});

/** Deleting a tradesman also removes their private documents, so it is the site Admins' call. */
export const DELETE: APIRoute = route(async (ctx) => {
  requireSiteAdmin(ctx);
  const row = await deleteMember(ctx.params.id!);
  const rebuild = row.public ? await requestRebuild(`member removed: ${row.name}`) : null;
  return json({ ok: true, rebuild });
});
