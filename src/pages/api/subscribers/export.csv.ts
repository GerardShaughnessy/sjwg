import type { APIRoute } from 'astro';
import { requireRole, route } from '@/server/http';
import { listSubscribers, subscribersCsv } from '@/server/db/queries/subscribers';

export const prerender = false;

export const GET: APIRoute = route(async (ctx) => {
  requireRole(ctx, 'admin');
  // The default file is the list to email. ?all=1 adds people who unsubscribed,
  // at the end, with their unsubscribed_at date and no link.
  const all = ctx.url.searchParams.get('all') === '1';
  const csv = subscribersCsv(await listSubscribers({ includeUnsubscribed: all }));
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="sjwg-email-list${all ? '-with-unsubscribed' : ''}-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  });
});
