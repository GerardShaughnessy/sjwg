import type { APIRoute } from 'astro';
import { json, readJson, route } from '@/server/http';
import { handleUnsubscribeByEmail } from '@/server/unsubscribe-by-email';

export const prerender = false;

/** The /unsubscribe page's "type your email" form. Always the same answer. */
export const POST: APIRoute = route(async (ctx) => {
  const raw = (await readJson<Record<string, unknown>>(ctx)) ?? {};
  return json(await handleUnsubscribeByEmail(ctx, raw));
});
