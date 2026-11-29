import { describe, expect, it } from 'vitest';
import { withSecurityHeaders } from './security-headers';

describe('withSecurityHeaders (L1)', () => {
  it('adds framing, referrer, and permissions headers', () => {
    const r = withSecurityHeaders(new Response('hi'));
    expect(r.headers.get('x-frame-options')).toBe('DENY');
    expect(r.headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
    expect(r.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(r.headers.get('permissions-policy')).toBe('camera=(), microphone=(), geolocation=()');
  });
  it("keeps a served file's sandbox policy", () => {
    const r = withSecurityHeaders(
      new Response('<svg/>', { headers: { 'content-security-policy': 'sandbox' } }),
    );
    expect(r.headers.get('content-security-policy')).toBe("sandbox; frame-ancestors 'none'");
  });
  it('handles a response with read-only headers', () => {
    const r = withSecurityHeaders(Response.redirect('https://sjwg.org/login', 302));
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('https://sjwg.org/login');
    expect(r.headers.get('x-frame-options')).toBe('DENY');
  });
});
