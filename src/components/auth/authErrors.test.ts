import { describe, expect, it } from 'vitest';
import { NETWORK_MESSAGE, thrownAuthMessage } from './authErrors';

describe('thrownAuthMessage', () => {
  it('a wrong password (thrown AuthApiError) is not a network error', () => {
    const err = Object.assign(new Error('Invalid email or password'), {
      name: 'AuthApiError',
      status: 401,
      code: 'invalid_credentials',
    });
    expect(thrownAuthMessage(err, 'fallback')).toBe(
      'That email and password do not match. Check both and try again.',
    );
  });

  it('no answer at all is a network error', () => {
    expect(thrownAuthMessage(new TypeError('fetch failed'), 'fallback')).toBe(NETWORK_MESSAGE);
    expect(thrownAuthMessage(undefined, 'fallback')).toBe(NETWORK_MESSAGE);
  });

  it('a bare HTTP status line falls back to the plain sentence', () => {
    const err = Object.assign(new Error('HTTP 403 Forbidden'), { status: 403 });
    expect(thrownAuthMessage(err, 'Ask for a new link.')).toBe('Ask for a new link.');
  });

  it('a rate limit says to wait', () => {
    expect(thrownAuthMessage({ status: 429, message: 'x' }, 'fallback')).toMatch(/Wait a minute/);
  });

  it('an expired reset token says the link expired', () => {
    const err = { status: 401, code: 'bad_jwt', message: 'Invalid or expired session token' };
    expect(thrownAuthMessage(err, 'fallback')).toMatch(/expired or was already used/);
  });
});

describe('isAlreadyExists', async () => {
  const { isAlreadyExists, ALREADY_HAVE_LOGIN } = await import('./authErrors');
  it('spots the already-exists answer by code or message', () => {
    expect(isAlreadyExists({ code: 'USER_ALREADY_EXISTS' })).toBe(true);
    expect(isAlreadyExists({ message: 'User already exists. Use another email.' })).toBe(true);
    expect(isAlreadyExists({ code: 'INVALID_EMAIL_OR_PASSWORD' })).toBe(false);
    expect(isAlreadyExists(null)).toBe(false);
    expect(ALREADY_HAVE_LOGIN).toBe('You already have a login. Log in, then open this link again.');
  });
});
