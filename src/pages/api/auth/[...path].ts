import type { APIRoute } from 'astro';
import { handleAuthProxyRequest } from '@neondatabase/auth/server';
import { authConfig } from '@/server/auth/server';
import { guardSignUp } from '@/server/auth/signup-gate';
import { isResetRequest, normalizeResetResponse, signUpDecision } from '@/server/auth/proxy-rules';
import { json } from '@/server/http';

export const prerender = false;

/**
 * Proxies every auth call to Neon and re-issues the session cookies on this
 * domain. Sign-up is gated: only an opened, unexpired invitation may create a
 * user through the email sign-up, every other sign-up path is refused, so the
 * login page never needs a "create account" link. A password-reset request
 * answers the same way whether or not the email has an account.
 */
const handler: APIRoute = async (ctx) => {
  const path = ctx.params.path ?? '';
  const signUp = signUpDecision(path);
  if (signUp === 'deny')
    return json(
      { error: 'Membership is by invitation. Ask a Guild officer for an invitation link.' },
      403,
    );
  if (signUp === 'invite') {
    const denied = await guardSignUp(ctx);
    if (denied) return denied;
  }
  const c = authConfig();
  const res = await handleAuthProxyRequest({
    request: ctx.request,
    path,
    baseUrl: c.baseUrl,
    cookieSecret: c.cookieSecret,
    sessionDataTtl: c.sessionDataTtl,
    sameSite: c.sameSite,
    log: c.log,
  });
  if (isResetRequest(ctx.request.method, path)) {
    if (!res.ok) console.warn(`[auth] password reset request answered ${res.status} upstream`);
    return normalizeResetResponse(res);
  }
  return res;
};

export const GET = handler;
export const POST = handler;
