import { describe, expect, it } from 'vitest';
import {
  isResetRequest,
  mayLinkAuthUser,
  normalizeAuthPath,
  normalizeResetResponse,
  RESET_FAILED_MESSAGE,
  RESET_SENT_BODY,
  signUpDecision,
} from './proxy-rules';

describe('signUpDecision (M4: only the invited email sign-up may create a user)', () => {
  it('sends the invited email sign-up through the invitation check', () => {
    expect(signUpDecision('sign-up/email')).toBe('invite');
  });
  it('refuses every other sign-up path, however it is spelled', () => {
    for (const p of [
      'sign-up',
      'sign-up/social',
      'sign-up/phone-number',
      'Sign-Up/Email',
      'sign-up/email/',
      '/sign-up/email',
      'sign-in/../sign-up/email',
      './sign-up/anything',
      'sign-in/anonymous',
    ])
      expect(signUpDecision(p), p).toBe('deny');
  });
  it('leaves sign-in, sign-out, and session alone', () => {
    for (const p of ['sign-in/email', 'sign-out', 'get-session', 'reset-password'])
      expect(signUpDecision(p)).toBe('pass');
  });
  it('normalizes paths', () => {
    expect(normalizeAuthPath('/A//b/./c/../d/')).toBe('a/b/d');
  });
});

describe('password reset answers (L6)', () => {
  it('spots reset requests', () => {
    expect(isResetRequest('POST', 'request-password-reset')).toBe(true);
    expect(isResetRequest('POST', 'forget-password')).toBe(true);
    expect(isResetRequest('POST', 'forgot-password/')).toBe(true);
    expect(isResetRequest('GET', 'request-password-reset')).toBe(false);
    expect(isResetRequest('POST', 'reset-password')).toBe(false);
  });
  it('gives a known and an unknown email the same status and body', async () => {
    const known = await normalizeResetResponse(new Response('{"status":true}', { status: 200 }));
    const unknown = await normalizeResetResponse(
      new Response('{"code":"USER_NOT_FOUND","message":"User not found"}', { status: 400 }),
    );
    const missing = await normalizeResetResponse(new Response('', { status: 404 }));
    for (const r of [known, unknown, missing]) {
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual(RESET_SENT_BODY);
    }
  });
  it('passes a rate limit through, and other failures as a generic message', async () => {
    const quiet = () => {};
    expect((await normalizeResetResponse(new Response('', { status: 429 }), quiet)).status).toBe(
      429,
    );
    const logged: string[] = [];
    const down = await normalizeResetResponse(new Response('secret detail', { status: 500 }), (m) =>
      logged.push(m),
    );
    expect(down.status).toBe(502);
    const text = await down.text();
    expect(text).not.toContain('secret');
    expect(JSON.parse(text).message).toBe(RESET_FAILED_MESSAGE);
    expect(logged[0]).toContain('secret detail');
    // A 4xx that is not "user not found" (say, a bad redirect) is not hidden as success.
    const bad = await normalizeResetResponse(
      new Response('{"code":"INVALID_REDIRECT_URL","message":"Invalid redirectTo"}', {
        status: 400,
      }),
      quiet,
    );
    expect(bad.status).toBe(400);
    expect((await bad.json()).message).toBe(RESET_FAILED_MESSAGE);
  });
});

describe('mayLinkAuthUser (M4: no linking a login older than the invitation)', () => {
  const inv = new Date('2026-11-01T12:00:00Z');
  it('links a login made after the invitation', () => {
    const later = new Date('2026-11-01T12:05:00Z');
    expect(
      mayLinkAuthUser({ authCreatedAt: later, invitationCreatedAt: inv, alreadyLinked: false }),
    ).toBe(true);
  });
  it('refuses a login made before it, or of unknown age', () => {
    const earlier = new Date('2026-10-31T12:00:00Z');
    expect(
      mayLinkAuthUser({ authCreatedAt: earlier, invitationCreatedAt: inv, alreadyLinked: false }),
    ).toBe(false);
    expect(
      mayLinkAuthUser({ authCreatedAt: null, invitationCreatedAt: inv, alreadyLinked: false }),
    ).toBe(false);
    expect(
      mayLinkAuthUser({
        authCreatedAt: new Date('nope'),
        invitationCreatedAt: inv,
        alreadyLinked: false,
      }),
    ).toBe(false);
  });
  it('allows the account that is already linked', () => {
    const earlier = new Date('2026-10-31T12:00:00Z');
    expect(
      mayLinkAuthUser({ authCreatedAt: earlier, invitationCreatedAt: inv, alreadyLinked: true }),
    ).toBe(true);
  });
});
