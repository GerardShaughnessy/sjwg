import { describe, expect, it } from 'vitest';
import { limitBreach, requireFormToken, TOKEN_FORMS } from './form-guard';
import { issueFormToken } from './spam';
import { mayReplaceRsvp } from './rsvp/christmas';

describe('limitBreach (durable form limits)', () => {
  const limits = { perIp: 5, perEmail: 3, total: 50 };
  it('passes under every limit', () => {
    expect(limitBreach({ ip: 4, email: 2, total: 49 }, limits)).toBeNull();
  });
  it('stops one address, one email, and everyone together', () => {
    expect(limitBreach({ ip: 5, email: 0, total: 5 }, limits)).toBe('ip');
    expect(limitBreach({ ip: 0, email: 3, total: 5 }, limits)).toBe('email');
    expect(limitBreach({ ip: 0, email: 0, total: 50 }, limits)).toBe('total');
  });
  it('skips a check it has no value for', () => {
    expect(limitBreach({ ip: null, email: null, total: 1 }, limits)).toBeNull();
    expect(limitBreach({ ip: 0, email: 99, total: 1 }, { perIp: 5, total: 50 })).toBeNull();
  });
});

describe('mayReplaceRsvp (an open form cannot overwrite a Yes)', () => {
  const yes = { attending: 'yes' as const };
  const no = { attending: 'no' as const };
  it('allows a first answer, or replacing a No', () => {
    expect(mayReplaceRsvp(undefined, 'a@x.org', null)).toBe(true);
    expect(mayReplaceRsvp(no, 'a@x.org', null)).toBe(true);
  });
  it('keeps a Yes when nobody is signed in', () => {
    expect(mayReplaceRsvp(yes, 'a@x.org', null)).toBe(false);
    expect(mayReplaceRsvp(yes, 'a@x.org', undefined)).toBe(false);
  });
  it('lets the guest signed in with that email, or an officer, change it', () => {
    expect(mayReplaceRsvp(yes, 'a@x.org', { email: 'A@x.org', role: 'member' })).toBe(true);
    expect(mayReplaceRsvp(yes, 'a@x.org', { email: 'b@x.org', role: 'member' })).toBe(false);
    expect(mayReplaceRsvp(yes, 'a@x.org', { email: 'b@x.org', role: 'admin' })).toBe(true);
  });
});

describe('requireFormToken (public forms need a signed token)', () => {
  it('covers every public form', () => {
    for (const f of [
      'rsvp',
      'subscribe',
      'request',
      'contact',
      'partner',
      'membership',
      'interest',
    ])
      expect(TOKEN_FORMS).toContain(f);
  });
  it('refuses a missing, fresh, or other-form token and strips a good one', () => {
    expect(() => requireFormToken('subscribe', {})).toThrow();
    expect(() => requireFormToken('subscribe', { formToken: issueFormToken('subscribe') })).toThrow(
      /very fast/,
    );
    const old = issueFormToken('rsvp', Date.now() - 10_000);
    expect(() => requireFormToken('subscribe', { formToken: old })).toThrow();
    const raw: Record<string, unknown> = { formToken: old, email: 'a@b.co' };
    requireFormToken('rsvp', raw);
    expect(raw).toEqual({ email: 'a@b.co' });
  });
});
