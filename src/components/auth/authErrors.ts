import { safeNextPath } from '@/lib/safe-next';

/** Turn Better Auth error codes into plain sentences that say what to fix. */
export function authMessage(
  err: { code?: string; message?: string } | null | undefined,
  fallback: string,
) {
  const code = err?.code ?? '';
  const msg = (err?.message ?? '').toLowerCase();
  if (
    code === 'INVALID_EMAIL_OR_PASSWORD' ||
    code === 'invalid_credentials' ||
    msg.includes('invalid email or password')
  )
    return 'That email and password do not match. Check both and try again.';
  if (code === 'USER_NOT_FOUND' || msg.includes('user not found'))
    return 'No member account uses that email. Ask a Guild officer if you need an invitation.';
  if (code === 'PASSWORD_TOO_SHORT' || msg.includes('too short'))
    return 'Use at least 10 characters for the password.';
  if (code === 'INVALID_TOKEN' || msg.includes('invalid token') || msg.includes('expired'))
    return 'That link has expired or was already used. Ask for a new one.';
  if (code === 'USER_ALREADY_EXISTS' || msg.includes('already exists'))
    return 'An account with that email already exists. Log in instead, or reset the password.';
  if (msg.includes('rate') || code === 'TOO_MANY_REQUESTS')
    return 'Too many tries in a row. Wait a minute and try again.';
  if (msg.includes('fetch') || msg.includes('network'))
    return 'Could not reach the login service. Check your connection and try again.';
  // A bare "HTTP 403 Forbidden" says nothing a person can act on.
  if (/^http \d{3}\b/.test(msg)) return fallback;
  return err?.message && err.message.length < 140 ? err.message : fallback;
}

/** A same-site /portal or /sign path from `?next=`, or /portal. */
export function safeNext(raw: string | null): string {
  return safeNextPath(raw) ?? '/portal';
}

/** Why the login page was shown, from `?reason=`. */
export function loginReasonMessage(reason: string | null): string {
  if (reason === 'disabled')
    return "This account is turned off or not set up. Ask the Guild's Admin for help (hello@sjwg.org).";
  return '';
}

/** A thrown signIn/reset call with no HTTP status means the request never got an answer. */
export const NETWORK_MESSAGE =
  'Could not reach the login service. Check your connection and try again.';

/**
 * The message for an auth call that threw. The Neon Auth client throws an
 * AuthApiError (with the HTTP status) when the server answered with an error,
 * such as a wrong password, and a plain TypeError when it never got an answer.
 */
export function thrownAuthMessage(err: unknown, fallback: string): string {
  const e = err as { status?: unknown; code?: string; message?: string } | null;
  if (!e || typeof e.status !== 'number' || e.status <= 0) return NETWORK_MESSAGE;
  if (e.status === 429) return 'Too many tries in a row. Wait a minute and try again.';
  return authMessage(e, fallback);
}

export const ALREADY_HAVE_LOGIN = 'You already have a login. Log in, then open this link again.';

/** Better Auth's answer when the email already has a login. */
export function isAlreadyExists(err: { code?: string; message?: string } | null | undefined) {
  return (
    err?.code === 'USER_ALREADY_EXISTS' ||
    err?.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' ||
    (err?.message ?? '').toLowerCase().includes('already exists')
  );
}
