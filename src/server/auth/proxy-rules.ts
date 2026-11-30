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

export const RESET_FAILED_MESSAGE =
  "We couldn't send the reset email right now. Try again in a few minutes.";

/** An upstream answer that only means "no account uses that email". */
export function isUserNotFound(status: number, body: string): boolean {
  if (status === 404) return true;
  if (status < 400 || status >= 500) return false;
  let code = '';
  let message = body;
  try {
    const j = JSON.parse(body) as { code?: unknown; message?: unknown; error?: unknown };
    code = typeof j.code === 'string' ? j.code : '';
    message = [j.message, j.error].filter((x) => typeof x === 'string').join(' ');
  } catch {
    // Not JSON: look at the text itself.
  }
  return /^USER_NOT_FOUND$/i.test(code) || /user (was )?not found|no user/i.test(message);
}

/**
 * The same answer for a known and an unknown email: success, and an upstream
 * "user not found", both become the same 200. A rate limit (429) says to
 * wait. Anything else (another 4xx, or a 5xx) is a real failure: it passes
 * through as a generic message, and the detail goes to the server log only.
 */
export async function normalizeResetResponse(
  upstream: Response,
  log: (msg: string) => void = (m) => console.warn(m),
): Promise<Response> {
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (upstream.ok) return new Response(JSON.stringify(RESET_SENT_BODY), { status: 200, headers });
  if (upstream.status === 429)
    return new Response(
      JSON.stringify({ message: 'Too many tries. Wait a few minutes and try again.' }),
      { status: 429, headers },
    );
  const body = await upstream.text().catch(() => '');
  if (isUserNotFound(upstream.status, body))
    return new Response(JSON.stringify(RESET_SENT_BODY), { status: 200, headers });
  log(`[auth] password reset failed upstream: ${upstream.status} ${body.slice(0, 500)}`);
  return new Response(JSON.stringify({ message: RESET_FAILED_MESSAGE }), {
    status: upstream.status >= 500 ? 502 : upstream.status,
    headers,
  });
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
