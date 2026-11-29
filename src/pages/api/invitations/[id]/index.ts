import type { APIRoute } from 'astro';
import { json, requireRole, route } from '@/server/http';
import { revoke } from '@/server/db/queries/invitations';

export const prerender = false;

export const DELETE: APIRoute = route(async (ctx) => {
  const by = requireRole(ctx, 'admin');
  // An officer invitation can be revoked only by the Admin (assertCanInvite).
  await revoke(ctx.params.id!, by);
  return json({ ok: true });
});
