import { verifyUnsubscribe } from './unsubscribe';

/**
 * Astro's cross-site form check (security.checkOrigin), done here instead so
 * that one route can be let through: RFC 8058 one-click unsubscribe, which a
 * mail provider POSTs from its own servers with no Origin header. The rule is
 * Astro's own: a POST/PUT/PATCH/DELETE from another origin is refused when it
 * carries a form-like body or no content type at all. JSON fetches from the
 * site's islands carry a matching Origin either way.
 */
const FORM_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isForbiddenCrossSite(request: Request, url: URL): boolean {
  if (SAFE.has(request.method)) return false;
  if (isSignedUnsubscribe(request.method, url)) return false;
  const origin = request.headers.get('origin');
  const sameOrigin = origin === url.origin;
  // Stricter than Astro: any unsafe request that names another origin is refused,
  // whatever its content type (JSON included). Stripe and one-click unsubscribe
  // send no Origin, so they are judged by the rules below.
  if (origin !== null && !sameOrigin) return true;
  const type = request.headers.get('content-type');
  if (type !== null) {
    const formLike = FORM_TYPES.some((t) => type.toLowerCase().includes(t));
    return formLike && !sameOrigin;
  }
  return !sameOrigin;
}

/** A POST to /unsubscribe with a valid signature. The signature is the access control. */
function isSignedUnsubscribe(method: string, url: URL): boolean {
  return (
    method === 'POST' &&
    /^\/unsubscribe\/?$/.test(url.pathname) &&
    verifyUnsubscribe(url.searchParams.get('s'), url.searchParams.get('t'))
  );
}

export const crossSiteForbidden = (method: string) =>
  new Response(`Cross-site ${method} form submissions are forbidden`, { status: 403 });
