/**
 * Rules for the /api/auth proxy, kept apart from the route so they can be
 * tested without Neon.
 */

/** Lowercased, without leading or trailing slashes, with `.` and `..` resolved. */
export function normalizeAuthPath(path: string): string {
  const out: string[] = [];
  for (const part of path.toLowerCase().split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

/**
 * What to do with a path that could create a user. `invite` is the invited
 * email sign-up, which still has to pass guardSignUp. Every other sign-up
 * path (and anonymous sign-in, which also creates a user) is refused.
 */
export function signUpDecision(path: string): 'invite' | 'deny' | 'pass' {
  if (path === 'sign-up/email') return 'invite';
  const p = normalizeAuthPath(path);
  if (p === 'sign-up' || p.startsWith('sign-up/')) return 'deny';
  if (p === 'sign-in/anonymous') return 'deny';
  return 'pass';
}

const RESET_PATHS = new Set(['forget-password', 'forgot-password', 'request-password-reset']);

/** A request for a password-reset email, whose answer must not reveal whether the email exists. */
export function isResetRequest(method: string, path: string): boolean {
  return method === 'POST' && RESET_PATHS.has(normalizeAuthPath(path));
}

export const RESET_SENT_BODY = {
  status: true,
  message: 'If this email has an account, a reset link is on its way.',
} as const;

/**
 * The same answer for a known and an unknown email. A rate limit (429) or an
 * outage (5xx) passes through as a generic error, since neither says anything
 * about the email; everything else becomes the same 200.
 */
export function normalizeResetResponse(upstream: Response): Response {
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (upstream.status === 429)
    return new Response(
      JSON.stringify({ message: 'Too many tries. Wait a few minutes and try again.' }),
      { status: 429, headers },
    );
  if (upstream.status >= 500)
    return new Response(
      JSON.stringify({ message: 'Could not send the link. Try again in a minute.' }),
      { status: 502, headers },
    );
  return new Response(JSON.stringify(RESET_SENT_BODY), { status: 200, headers });
}

/**
 * Invitation completion: a login made before the invitation existed is not
 * the person the invitation was for (someone may have registered the address
 * first), unless it is already the linked account.
 */
export function mayLinkAuthUser(o: {
  authCreatedAt: Date | null;
  invitationCreatedAt: Date;
  alreadyLinked: boolean;
}): boolean {
  if (o.alreadyLinked) return true;
  if (!o.authCreatedAt || Number.isNaN(o.authCreatedAt.getTime())) return false;
  return o.authCreatedAt.getTime() >= o.invitationCreatedAt.getTime();
}
