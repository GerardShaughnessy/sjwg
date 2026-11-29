import type { APIRoute } from 'astro';
import { json, requireRole, route } from '@/server/http';
import { transition } from '@/server/db/queries/requests';

export const prerender = false;

export const POST: APIRoute = route(async (ctx) => {
  const session = requireRole(ctx, 'admin');
  const updated = await transition(ctx.params.id!, 'reopen', session);
  return json({ id: updated.id, status: updated.status });
});
