import { describe, expect, it } from 'vitest';
import {
  isResetRequest,
  mayLinkAuthUser,
  normalizeAuthPath,
  normalizeResetResponse,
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
    const known = normalizeResetResponse(new Response('{"status":true}', { status: 200 }));
    const unknown = normalizeResetResponse(
      new Response('{"code":"USER_NOT_FOUND","message":"User not found"}', { status: 400 }),
    );
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(await known.json()).toEqual(RESET_SENT_BODY);
    expect(await unknown.json()).toEqual(RESET_SENT_BODY);
  });
  it('passes a rate limit and an outage through as generic errors', async () => {
    expect(normalizeResetResponse(new Response('', { status: 429 })).status).toBe(429);
    const down = normalizeResetResponse(new Response('secret detail', { status: 500 }));
    expect(down.status).toBe(502);
    expect(await down.text()).not.toContain('secret');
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
