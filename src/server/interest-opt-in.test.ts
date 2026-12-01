import { beforeEach, describe, expect, it, vi } from 'vitest';

/* The welcome pop-up's form route, with the database, mail, and list mocked. */
const fake = vi.hoisted(() => ({
  added: [] as Record<string, unknown>[],
  payloads: [] as Record<string, unknown>[],
  mailed: [] as Record<string, unknown>[],
}));
vi.mock('@/server/db/client', () => ({
  db: () => ({
    select: () => ({ from: () => ({ where: async () => [{ n: 0 }] }) }),
    insert: () => ({
      values: (v: Record<string, unknown>) => {
        fake.payloads.push(v);
        return { returning: async () => [{ id: 'form-1' }] };
      },
    }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  }),
}));
vi.mock('@/server/email/send', () => ({
  sendEmail: async (o: Record<string, unknown>) => {
    fake.mailed.push(o);
    return { status: 'skipped', error: 'test' };
  },
}));
vi.mock('@/server/db/queries/subscribers', () => ({
  addSubscriber: async (o: Record<string, unknown>) => {
    fake.added.push(o);
  },
}));

const { POST } = await import('@/pages/api/forms/[kind]');
const { issueFormToken } = await import('./spam');
const { formSchemas } = await import('./schemas');

let n = 0;
async function submit(extra: Record<string, unknown>) {
  const ip = `10.1.0.${++n}`;
  const body = {
    name: 'Pat Smith',
    email: 'Pat@Example.com',
    trade: 'Carpenter',
    formToken: issueFormToken('interest', Date.now() - 5_000),
    ...extra,
  };
  const ctx = {
    params: { kind: 'interest' },
    request: new Request('https://sjwg.org/api/forms/interest', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
    clientAddress: ip,
    locals: {},
  };
  return (POST as unknown as (c: typeof ctx) => Promise<Response>)(ctx);
}

beforeEach(() => {
  fake.added = [];
  fake.payloads = [];
  fake.mailed = [];
});

describe('welcome pop-up news opt-in', () => {
  it('is unticked unless the form sends true', () => {
    const base = { name: 'Pat', email: 'pat@example.com', trade: 'None yet' };
    const r = formSchemas.interest.safeParse(base);
    expect(r.success && r.data.newsOptIn).toBe(false);
  });
  it('does not touch the email list when the box is not ticked', async () => {
    const res = await submit({});
    expect(res.status).toBe(201);
    expect(fake.added).toEqual([]);
    expect(fake.payloads[0].payload).toMatchObject({ newsOptIn: false });
  });
  it('adds a ticked sign-up with opted_in_at', async () => {
    const res = await submit({ newsOptIn: true });
    expect(res.status).toBe(201);
    expect(fake.added).toEqual([
      expect.objectContaining({ email: 'pat@example.com', source: 'popup', optedIn: true }),
    ]);
    expect(fake.payloads[0].payload).toMatchObject({ newsOptIn: true });
  });
  it('tells the Guild the answer in words', async () => {
    await submit({ newsOptIn: true });
    const email = fake.mailed[0].email as { text: string };
    expect(email.text).toContain('Guild News: Yes');
  });
});
