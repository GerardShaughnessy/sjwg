import type { APIRoute } from 'astro';
import { directoryRedirectTarget } from '@/lib/directory-redirect';

export const prerender = false;

/**
 * The old tradesmen directory and roster are gone. /directory, /directory/
 * and /hire (netlify.toml) answer with a permanent redirect to /sponsors,
 * whatever the query string (see directoryRedirectTarget).
 */
export const GET: APIRoute = ({ url }) =>
  new Response(null, {
    status: 301,
    headers: {
      location: directoryRedirectTarget(url.search),
      'cache-control': 'public, max-age=3600',
    },
  });

export const HEAD = GET;
