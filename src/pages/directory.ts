import type { APIRoute } from 'astro';
import { directoryRedirectTarget } from '@/lib/directory-redirect';

export const prerender = false;

/**
 * The tradesmen directory became a section of the charity page. /directory,
 * /directory/ and any old query string answer with a permanent redirect to
 * /request#tradesmen (see directoryRedirectTarget). Done here rather than in
 * netlify.toml so the fragment and the query come out in the right order.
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
