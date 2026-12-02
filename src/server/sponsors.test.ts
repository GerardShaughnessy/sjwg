import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import type { AppSession } from './auth/session';

/** The database stand-in: one member row, and a log of every insert and update. */
const fake = vi.hoisted(() => ({
  member: null as null | Record<string, unknown>,
  inserts: [] as Record<string, unknown>[],
  updates: [] as Record<string, unknown>[],
  uniqueOnInsert: false,
  failUpdate: false,
  batches: 0,
}));
vi.mock('./db/client', () => {
  // Builders are lazy, like Drizzle's: awaiting one runs it; batch() runs
  // several as one transaction (all or nothing).
  type Op = { kind: 'insert' | 'update'; v: Record<string, unknown> };
  const check = (op: Op) => {
    if (fake.uniqueOnInsert && op.kind === 'insert' && 'amountCents' in op.v) throw { code: '23505' };
    if (fake.failUpdate && op.kind === 'update') throw new Error('connection lost');
  };
  const apply = (op: Op) => {
    if (op.kind === 'insert') fake.inserts.push(op.v);
    else fake.updates.push(op.v);
    return [{ id: `row-${fake.inserts.length}` }];
  };
  const builder = (op: Op) => {
    const run = async () => {
      check(op);
      return apply(op);
    };
    return {
      op,
      returning: run,
      then: (r: (x: unknown) => unknown, j: (e: unknown) => unknown) => run().then(r, j),
    };
  };
  return {
    db: () => ({
      select: () => ({
        from: () => ({
          where: () => ({ limit: async () => (fake.member ? [fake.member] : []) }),
        }),
      }),
      insert: () => ({ values: (v: Record<string, unknown>) => builder({ kind: 'insert', v }) }),
      update: () => ({
        set: (v: Record<string, unknown>) => ({ where: () => builder({ kind: 'update', v }) }),
      }),
      batch: async (items: { op: Op }[]) => {
        fake.batches++;
        items.forEach((i) => check(i.op));
        return items.map((i) => apply(i.op));
      },
    }),
  };
});
vi.mock('./db/queries/donations', () => ({ upsertDonor: async () => ({ id: 'donor-1' }) }));

const { recordSponsorDonation, changeSponsorship, sponsorDonationSchema, sponsorshipChangeSchema } =
  await import('./sponsors');
const { POST: recordPOST } = await import('../pages/api/members/[id]/sponsor-donations');
const { PUT: changePUT } = await import('../pages/api/members/[id]/sponsorship');

const NOW = new Date('2026-12-01T18:00:00Z');
const by = { userId: 'off-1', name: 'Otto Officer' };

beforeEach(() => {
  fake.member = {
    id: 'm1',
    name: 'John Sampleton',
    privateEmail: 'john@example.com',
    sponsorUntil: null,
    sponsorGraceUntil: null,
  };
  fake.inserts = [];
  fake.updates = [];
  fake.uniqueOnInsert = false;
  fake.failUpdate = false;
  fake.batches = 0;
});

const base = {
  memberId: 'm1',
  receivedAt: '2026-12-01',
  method: 'check' as const,
  receivedBy: 'Greg',
  by,
  now: NOW,
};

describe('recordSponsorDonation', () => {
  it('stores a sponsor donation linked to the member and extends by a month', async () => {
    const r = await recordSponsorDonation({ ...base, amountCents: 2500, period: 'month' });
    expect(r.extended).toBe(true);
    expect(r.sponsorUntil).toBe('2027-01-01');
    expect(r.state).toEqual({ kind: 'sponsor', until: '2027-01-01' });
    const [donation, change] = fake.inserts;
    expect(donation).toMatchObject({
      memberId: 'm1',
      isSponsorship: true,
      period: 'month',
      method: 'check',
      receivedBy: 'Greg',
      amountCents: 2500,
      ackStatus: 'manual',
      enteredBy: 'off-1',
    });
    expect(change).toMatchObject({ kind: 'donation', previousUntil: null, newUntil: '2027-01-01' });
    expect(fake.updates[0]).toMatchObject({ sponsorUntil: '2027-01-01' });
  });

  it('extends a yearly gift from the current end date when that is later', async () => {
    fake.member!.sponsorUntil = '2027-03-01';
    const r = await recordSponsorDonation({ ...base, amountCents: 20000, period: 'year' });
    expect(r.sponsorUntil).toBe('2028-03-01');
    expect(r.previousUntil).toBe('2027-03-01');
  });

  it('records a gift below the minimum without extending', async () => {
    fake.member!.sponsorUntil = '2027-03-01';
    const r = await recordSponsorDonation({ ...base, amountCents: 15000, period: 'year' });
    expect(r.recorded).toBe(true);
    expect(r.extended).toBe(false);
    expect(r.sponsorUntil).toBe('2027-03-01');
    expect(fake.updates).toHaveLength(0);
    expect(fake.inserts[0]).toMatchObject({ isSponsorship: true, amountCents: 15000 });
    expect(fake.inserts[1]).toMatchObject({ kind: 'donation', newUntil: '2027-03-01' });
  });

  it('records a Stripe invoice only once', async () => {
    fake.uniqueOnInsert = true;
    const r = await recordSponsorDonation({
      ...base,
      method: 'card',
      amountCents: 2500,
      period: 'month',
      stripe: { invoiceId: 'in_1', subscriptionId: 'sub_1' },
    });
    expect(r.recorded).toBe(false);
    expect(r.extended).toBe(false);
    expect(fake.updates).toHaveLength(0);
  });

  it('counts a donation made during the grace period from the end of the grace', async () => {
    fake.member!.sponsorGraceUntil = '2027-01-31';
    const r = await recordSponsorDonation({ ...base, amountCents: 2500, period: 'month' });
    expect(r.sponsorUntil).toBe('2027-02-28');
    expect(r.state).toEqual({ kind: 'sponsor', until: '2027-02-28' });
  });

  it('records the gift and the new end date in one transaction', async () => {
    fake.failUpdate = true;
    await expect(recordSponsorDonation({ ...base, amountCents: 2500, period: 'month' })).rejects.toThrow(
      /connection lost/,
    );
    expect(fake.inserts).toHaveLength(0);
    expect(fake.updates).toHaveLength(0);
    fake.failUpdate = false;
    await recordSponsorDonation({ ...base, amountCents: 2500, period: 'month' });
    expect(fake.batches).toBe(2);
    expect(fake.inserts[1]).toMatchObject({ donationId: fake.inserts[0].id });
  });

  it('marks a recurring yearly Stripe gift as recurring', async () => {
    await recordSponsorDonation({
      ...base,
      method: 'card',
      amountCents: 20000,
      period: 'year',
      recurring: true,
      stripe: { invoiceId: 'in_2', subscriptionId: 'sub_2' },
    });
    expect(fake.inserts[0]).toMatchObject({ recurring: true, interval: 'year' });
  });

  it('refuses an unknown tradesman', async () => {
    fake.member = null;
    await expect(recordSponsorDonation({ ...base, amountCents: 2500, period: 'month' })).rejects.toThrow(
      /not found/,
    );
  });
});

describe('changeSponsorship', () => {
  it('extends to a given day with a note', async () => {
    const r = await changeSponsorship('m1', { action: 'extend', until: '2027-06-30', note: 'Paid in person' }, by, NOW);
    expect(r.state).toEqual({ kind: 'sponsor', until: '2027-06-30' });
    expect(fake.inserts[0]).toMatchObject({ kind: 'extend', newUntil: '2027-06-30', note: 'Paid in person' });
  });
  it('ends a sponsorship and the grace date', async () => {
    fake.member!.sponsorUntil = '2027-03-01';
    fake.member!.sponsorGraceUntil = '2027-01-31';
    const r = await changeSponsorship('m1', { action: 'end', note: 'Asked to be removed' }, by, NOW);
    expect(r.state.kind).toBe('none');
    expect(fake.updates[0]).toEqual(expect.objectContaining({ sponsorUntil: null, sponsorGraceUntil: null }));
    expect(fake.inserts[0]).toMatchObject({ kind: 'end', previousUntil: '2027-03-01' });
    expect(String(fake.inserts[0].note)).toMatch(/grace date 2027-01-31 cleared/);
  });
  it('refuses a past end date', async () => {
    await expect(
      changeSponsorship('m1', { action: 'extend', until: '2026-11-30', note: 'x' }, by, NOW),
    ).rejects.toThrow(/today or a later day/);
  });
});

describe('validation', () => {
  const ok = {
    amountCents: 2500,
    receivedAt: '2026-12-01',
    method: 'check',
    period: 'month',
    receivedBy: 'Greg',
    note: '',
  };
  it('accepts a check or cash gift, monthly or yearly', () => {
    expect(sponsorDonationSchema.safeParse(ok).success).toBe(true);
    expect(sponsorDonationSchema.safeParse({ ...ok, method: 'cash', period: 'year' }).success).toBe(true);
  });
  it('refuses card, a bad date, a missing receiver, or no amount', () => {
    for (const bad of [
      { ...ok, method: 'card' },
      { ...ok, receivedAt: '2026-02-30' },
      { ...ok, receivedBy: ' ' },
      { ...ok, amountCents: 0 },
      { ...ok, period: 'week' },
    ])
      expect(sponsorDonationSchema.safeParse(bad).success).toBe(false);
  });
  it('needs a note to extend or end by hand', () => {
    expect(sponsorshipChangeSchema.safeParse({ action: 'end', note: '' }).success).toBe(false);
    expect(
      sponsorshipChangeSchema.safeParse({ action: 'extend', until: '2027-01-01', note: 'ok' }).success,
    ).toBe(true);
  });
});

describe('officer only', () => {
  const session = (role: 'admin' | 'member'): AppSession => ({
    userId: 'u1',
    authUserId: 'a1',
    email: 'x@example.com',
    name: 'X',
    role,
    memberId: 'm1',
    siteAdmin: false,
    title: '',
    director: false,
  });
  const ctx = (s: AppSession | null, body: unknown, method = 'POST') =>
    ({
      locals: { session: s },
      params: { id: 'm1' },
      request: new Request('http://x/api/members/m1/sponsor-donations', {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    }) as unknown as APIContext;
  const body = {
    amountCents: 2500,
    receivedAt: '2026-12-01',
    method: 'cash',
    period: 'month',
    receivedBy: 'Greg',
  };

  it('a tradesman cannot record a sponsor donation, even for himself', async () => {
    const res = await recordPOST(ctx(session('member'), body));
    expect(res.status).toBe(403);
    expect(fake.inserts).toHaveLength(0);
  });
  it('nobody signed out can', async () => {
    const res = await recordPOST(ctx(null, body));
    expect(res.status).toBe(401);
  });
  it('a tradesman cannot extend or end a sponsorship', async () => {
    const res = await changePUT(ctx(session('member'), { action: 'end', note: 'x' }, 'PUT'));
    expect(res.status).toBe(403);
    expect(fake.updates).toHaveLength(0);
  });
  it('an officer can, and bad input gets a 400', async () => {
    expect((await recordPOST(ctx(session('admin'), body))).status).toBe(201);
    expect((await recordPOST(ctx(session('admin'), { ...body, amountCents: 'x' }))).status).toBe(400);
  });
});
