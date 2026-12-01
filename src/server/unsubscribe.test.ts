import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';

/* No database and no mail here: the client and the subscriber queries are mocked. */
const fake = vi.hoisted(() => ({
  inserted: [] as Record<string, unknown>[],
  unsubscribedEmails: [] as string[],
  count: 0,
}));
vi.mock('./db/client', () => ({
  db: () => ({
    select: () => ({ from: () => ({ where: async () => [{ n: fake.count }] }) }),
    insert: () => ({
      values: async (v: Record<string, unknown>) => {
        fake.inserted.push(v);
      },
    }),
  }),
}));
vi.mock('./db/queries/subscribers', async (orig) => ({
  ...(await orig<typeof import('./db/queries/subscribers')>()),
  unsubscribeByEmail: async (email: string) => {
    fake.unsubscribedEmails.push(email);
  },
}));

const {
  signUnsubscribe,
  verifyUnsubscribe,
  unsubscribeUrl,
  withUnsubscribe,
  isOneClickBody,
  UNSUBSCRIBE_BY_EMAIL_MESSAGE,
} = await import('./unsubscribe');
const { unsubscribePage } = await import('./unsubscribe-page');
const { handleUnsubscribeByEmail } = await import('./unsubscribe-by-email');
const { resubscribeSet } = await import('./db/queries/subscribers');
const { issueFormToken } = await import('./spam');
const { isForbiddenCrossSite } = await import('./origin-check');

const ID = '3f1c2b9a-6d1e-4b7a-9c3e-0a1b2c3d4e5f';
const OTHER = '9a8b7c6d-1e2f-4a3b-8c9d-0e1f2a3b4c5d';

describe('unsubscribe link signature', () => {
  it('verifies its own signature', () => {
    expect(verifyUnsubscribe(ID, signUnsubscribe(ID))).toBe(true);
  });
  it('refuses a tampered signature', () => {
    const t = signUnsubscribe(ID);
    const flipped = (t[0] === 'A' ? 'B' : 'A') + t.slice(1);
    expect(verifyUnsubscribe(ID, flipped)).toBe(false);
    expect(verifyUnsubscribe(ID, t.slice(0, -1))).toBe(false);
    expect(verifyUnsubscribe(ID, `${t}x`)).toBe(false);
  });
  it("refuses one subscriber's signature on another's id", () => {
    expect(verifyUnsubscribe(OTHER, signUnsubscribe(ID))).toBe(false);
  });
  it('refuses missing values and a form token', () => {
    expect(verifyUnsubscribe(ID, null)).toBe(false);
    expect(verifyUnsubscribe(null, signUnsubscribe(ID))).toBe(false);
    expect(verifyUnsubscribe(ID, issueFormToken(ID))).toBe(false);
  });
  it('builds a /unsubscribe link carrying the id and signature', () => {
    const u = new URL(unsubscribeUrl({ id: ID }));
    expect(u.pathname).toBe('/unsubscribe');
    expect(verifyUnsubscribe(u.searchParams.get('s'), u.searchParams.get('t'))).toBe(true);
  });
});

describe('withUnsubscribe (newsletter mail)', () => {
  it('adds the footer line to both versions and the RFC 8058 headers', () => {
    const r = withUnsubscribe(
      { subject: 'News', text: 'Hello', html: '<html><body><p>Hello</p></body></html>' },
      { id: ID },
    );
    const url = unsubscribeUrl({ id: ID });
    expect(r.email.text).toContain(`Unsubscribe from Guild news: ${url}`);
    expect(r.email.html).toContain('Unsubscribe from Guild news:');
    expect(r.email.html).toContain(url.replace(/&/g, '&amp;'));
    expect(r.email.html.indexOf('Unsubscribe')).toBeLessThan(r.email.html.indexOf('</body>'));
    expect(r.headers).toEqual({
      'List-Unsubscribe': `<${url}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
  });
});

describe('/unsubscribe page', () => {
  const url = (id = ID, t = signUnsubscribe(id)) =>
    new URL(`https://sjwg.org/unsubscribe?s=${id}&t=${encodeURIComponent(t)}`);
  let calls: string[];
  let current: Date | null;
  const deps = {
    getSubscriber: async (id: string) =>
      id === ID ? { id, email: 'pat@example.com', unsubscribedAt: current } : null,
    unsubscribeById: async (id: string) => {
      calls.push(id);
      current = new Date();
    },
  };
  beforeEach(() => {
    calls = [];
    current = null;
  });

  it('asks first on GET and changes nothing', async () => {
    const v = await unsubscribePage({ method: 'GET', url: url() }, deps);
    expect(v).toEqual({ kind: 'confirm', email: 'pat@example.com' });
    expect(calls).toEqual([]);
  });
  it('unsubscribes on POST to the signed link', async () => {
    const v = await unsubscribePage({ method: 'POST', url: url(), body: 'confirm=yes' }, deps);
    expect(v).toEqual({ kind: 'done', oneClick: false });
    expect(calls).toEqual([ID]);
  });
  it('accepts an RFC 8058 one-click POST', async () => {
    const v = await unsubscribePage(
      { method: 'POST', url: url(), body: 'List-Unsubscribe=One-Click' },
      deps,
    );
    expect(v).toEqual({ kind: 'done', oneClick: true });
    expect(calls).toEqual([ID]);
    expect(isOneClickBody('List-Unsubscribe=One-Click')).toBe(true);
    expect(isOneClickBody('confirm=yes')).toBe(false);
  });
  it('does nothing for a tampered or swapped link, even on POST', async () => {
    const bad = signUnsubscribe(ID).replace(/^./, (c) => (c === 'A' ? 'B' : 'A'));
    expect(await unsubscribePage({ method: 'POST', url: url(ID, bad) }, deps)).toEqual({
      kind: 'invalid',
    });
    expect(
      await unsubscribePage({ method: 'POST', url: url(ID, signUnsubscribe(OTHER)) }, deps),
    ).toEqual({ kind: 'invalid' });
    expect(calls).toEqual([]);
  });
  it('says done on GET once already unsubscribed', async () => {
    current = new Date();
    expect(await unsubscribePage({ method: 'GET', url: url() }, deps)).toEqual({
      kind: 'done',
      oneClick: false,
    });
  });
  it('shows the email form with no link', async () => {
    const v = await unsubscribePage(
      { method: 'GET', url: new URL('https://sjwg.org/unsubscribe') },
      deps,
    );
    expect(v).toEqual({ kind: 'form' });
  });
});

describe('cross-site check, hardened', () => {
  const req = (method: string, u: string, headers: Record<string, string>) =>
    new Request(u, { method, headers, body: method === 'GET' ? undefined : '{}' });
  const api = 'https://sjwg.org/api/tasks';
  const url = new URL(api);
  it('refuses JSON and any unsafe method from another origin', () => {
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE'])
      expect(isForbiddenCrossSite(req(m, api, { 'content-type': 'application/json', origin: 'https://evil.example' }), url)).toBe(true);
  });
  it('refuses a null origin and a form post with no origin', () => {
    expect(isForbiddenCrossSite(req('POST', api, { 'content-type': 'application/json', origin: 'null' }), url)).toBe(true);
    expect(isForbiddenCrossSite(req('POST', api, { 'content-type': 'text/plain' }), url)).toBe(true);
    expect(isForbiddenCrossSite(req('POST', api, {}), url)).toBe(true);
  });
  it('allows same-origin JSON and an origin-less JSON post (Stripe webhooks)', () => {
    expect(isForbiddenCrossSite(req('POST', api, { 'content-type': 'application/json', origin: 'https://sjwg.org' }), url)).toBe(false);
    const hook = 'https://sjwg.org/api/webhooks/stripe';
    expect(isForbiddenCrossSite(req('POST', hook, { 'content-type': 'application/json' }), new URL(hook))).toBe(false);
  });
});

describe('cross-site check', () => {
  const post = (u: string, headers: Record<string, string>) =>
    new Request(u, { method: 'POST', headers, body: 'List-Unsubscribe=One-Click' });
  const form = { 'content-type': 'application/x-www-form-urlencoded' };
  it('lets a one-click POST with no Origin through on a signed link', () => {
    const u = new URL(`https://sjwg.org/unsubscribe?s=${ID}&t=${signUnsubscribe(ID)}`);
    expect(isForbiddenCrossSite(post(u.href, form), u)).toBe(false);
  });
  it('still refuses cross-site form posts elsewhere, or with a bad signature', () => {
    const u = new URL(`https://sjwg.org/unsubscribe?s=${ID}&t=nope`);
    expect(isForbiddenCrossSite(post(u.href, form), u)).toBe(true);
    const login = new URL('https://sjwg.org/login');
    expect(isForbiddenCrossSite(post(login.href, form), login)).toBe(true);
    expect(isForbiddenCrossSite(post(login.href, { ...form, origin: login.origin }), login)).toBe(
      false,
    );
  });
});

describe('unsubscribe by typed email', () => {
  const ctx = (ip: string) =>
    ({
      request: new Request('https://sjwg.org/api/unsubscribe', {
        method: 'POST',
        headers: { 'x-forwarded-for': ip },
      }),
      clientAddress: ip,
    }) as unknown as Parameters<typeof handleUnsubscribeByEmail>[0];
  const token = () => issueFormToken('unsubscribe', Date.now() - 5_000);
  beforeEach(() => {
    fake.inserted = [];
    fake.unsubscribedEmails = [];
    fake.count = 0;
  });

  it('answers the same for any address, on the list or not', async () => {
    const a = await handleUnsubscribeByEmail(ctx('10.0.0.1'), {
      email: 'On.List@Example.com',
      formToken: token(),
    });
    const b = await handleUnsubscribeByEmail(ctx('10.0.0.2'), {
      email: 'never-heard-of@example.com',
      formToken: token(),
    });
    expect(a).toEqual(b);
    expect(a.message).toBe(UNSUBSCRIBE_BY_EMAIL_MESSAGE);
    expect(fake.unsubscribedEmails).toEqual(['on.list@example.com', 'never-heard-of@example.com']);
    // Only hashes are kept for the limits, never the typed email.
    expect(JSON.stringify(fake.inserted)).not.toContain('example.com');
  });
  it('gives the same answer to a bot in the honeypot, and does nothing', async () => {
    const r = await handleUnsubscribeByEmail(ctx('10.0.0.3'), {
      email: 'x@example.com',
      website: 'spam',
    });
    expect(r.message).toBe(UNSUBSCRIBE_BY_EMAIL_MESSAGE);
    expect(fake.unsubscribedEmails).toEqual([]);
  });
  it('needs the form token', async () => {
    await expect(
      handleUnsubscribeByEmail(ctx('10.0.0.4'), { email: 'x@example.com' }),
    ).rejects.toThrow(/Reload the page/);
    expect(fake.unsubscribedEmails).toEqual([]);
  });
  it('stops at the daily limits', async () => {
    fake.count = 999;
    await expect(
      handleUnsubscribeByEmail(ctx('10.0.0.5'), { email: 'x@example.com', formToken: token() }),
    ).rejects.toThrow(/hello@sjwg.org/);
    expect(fake.unsubscribedEmails).toEqual([]);
  });
});

describe('re-subscribing', () => {
  const render = (now: Date) => {
    const set = resubscribeSet(now);
    const d = new PgDialect();
    return {
      set,
      optedIn: d.sqlToQuery(set.optedInAt),
    };
  };
  it('clears unsubscribed_at', () => {
    expect(render(new Date()).set.unsubscribedAt).toBeNull();
  });
  it('records a fresh opted_in_at for someone who had unsubscribed, and keeps it otherwise', () => {
    const now = new Date('2026-12-01T12:00:00Z');
    const { optedIn } = render(now);
    expect(optedIn.sql).toMatch(
      /case when "subscribers"\."unsubscribed_at" is not null then \$1::timestamptz else coalesce\("subscribers"\."opted_in_at", excluded\.opted_in_at\) end/,
    );
    expect(optedIn.params).toEqual([now.toISOString()]);
  });
});

describe('email list CSV', () => {
  it('has unsubscribed_at, and a signed link only for people still on the list', async () => {
    const { subscribersCsv } = await import('./db/queries/subscribers');
    const base = {
      name: null,
      source: 'footer',
      optedInAt: null,
      createdAt: '2026-11-01T00:00:00Z',
    };
    const [head, on, off] = subscribersCsv([
      { ...base, id: ID, email: 'on@example.com', unsubscribedAt: null },
      { ...base, id: OTHER, email: 'off@example.com', unsubscribedAt: '2026-11-30T10:00:00Z' },
    ]).split('\r\n');
    expect(head.split(',')).toEqual(expect.arrayContaining(['unsubscribed_at', 'unsubscribe_url']));
    expect(on).toContain('/unsubscribe?s=');
    expect(off).toContain(',2026-11-30,');
    expect(off).not.toContain('/unsubscribe?');
  });
});
