import type { APIRoute } from 'astro';
import { requireRole, route } from '@/server/http';
import { christmasRsvps, rsvpsCsv } from '@/server/rsvp/christmas';

export const prerender = false;

/** Officers only: the Christmas RSVPs (latest answer per email) as a CSV download. */
export const GET: APIRoute = route(async (ctx) => {
  requireRole(ctx, 'admin');
  const rows = [...(await christmasRsvps())].sort((a, b) => b.at.getTime() - a.at.getTime());
  const csv = rsvpsCsv(rows);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="sjwg-christmas-rsvps-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  });
});
