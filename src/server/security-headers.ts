/**
 * Headers every server-rendered response carries. netlify.toml sets the same
 * ones on static files. Only frame-ancestors goes in the CSP: a full script
 * policy could break Stripe and the React islands.
 */
export const SECURITY_HEADERS: Record<string, string> = {
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};
const FRAME_ANCESTORS = "frame-ancestors 'none'";

function apply(headers: Headers) {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!headers.has(k)) headers.set(k, v);
  // A served file keeps its own policy (e.g. `sandbox` on SVGs), with framing added.
  const csp = headers.get('content-security-policy');
  if (!csp) headers.set('content-security-policy', FRAME_ANCESTORS);
  else if (!/frame-ancestors/i.test(csp))
    headers.set('content-security-policy', `${csp.replace(/;\s*$/, '')}; ${FRAME_ANCESTORS}`);
}

export function withSecurityHeaders(res: Response): Response {
  try {
    apply(res.headers);
    return res;
  } catch {
    // Some responses (Response.redirect, fetch results) have read-only headers.
    const copy = new Response(res.body, res);
    apply(copy.headers);
    return copy;
  }
}
