import type { APIRoute } from 'astro';
import { json, requireSiteAdmin, route } from '@/server/http';
import { remindEveryone } from '@/server/remind';

export const prerender = false;

/**
 * Recompute the reminder list on the server and send it, one at a time.
 * Any list in the request body is ignored. Admin only.
 */
export const POST: APIRoute = route(async (ctx) => {
  const by = requireSiteAdmin(ctx);
  return json(await remindEveryone(by));
});
