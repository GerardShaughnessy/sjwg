import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import type { SQL } from 'drizzle-orm';
import { MESSAGE_LIMITS } from './directory-message';

/*
 * The reservation SQL, run for real against an in-memory Postgres (PGlite).
 * The Neon HTTP batch is stood in for by one transaction that runs each
 * statement in order, which is what Neon does with a batch.
 */
const pg = new PGlite();
const pdb = drizzle(pg);
vi.mock('./db/client', () => ({
  db: () => ({
    execute: (q: SQL) => q,
    batch: (qs: SQL[]) =>
      pdb.transaction(async (tx) => {
        const out: unknown[] = [];
        for (const q of qs) out.push(await tx.execute(q));
        return out;
      }),
    delete: pdb.delete.bind(pdb),
  }),
}));
const { reserveDirectoryMessage, releaseDirectoryMessage, reservationFromRow } =
  await import('./db/queries/directory');

const NOW = Date.parse('2026-11-30T18:00:00Z');
const SINCE = new Date(NOW - 86_400_000);
const M1 = '19602426-314c-45d0-9b7a-d0382ef3f68f';
const M2 = '29602426-314c-45d0-9b7a-d0382ef3f68f';

const count = async () =>
  Number(
    ((await pg.query('select count(*)::int as n from directory_messages')).rows[0] as { n: number })
      .n,
  );

/** Rows already in the window (or before it, with `at`). */
async function seed(
  n: number,
  o: { member?: string; email?: string; ip?: string | null; at?: Date } = {},
) {
  for (let i = 0; i < n; i++)
    await pg.query(
      'insert into directory_messages (member_id, visitor_email_hash, ip_hash, created_at) values ($1, $2, $3, $4)',
      [
        o.member ?? M2,
        o.email ?? `other-${i}-${Math.random()}`,
        o.ip === undefined ? `ip-${i}-${Math.random()}` : o.ip,
        (o.at ?? new Date(NOW - 3_600_000)).toISOString(),
      ],
    );
}

const reserve = (o: Partial<{ memberId: string; emailHash: string; ipHash: string | null }> = {}) =>
  reserveDirectoryMessage({
    memberId: M1,
    emailHash: 'visitor',
    ipHash: 'ip-a',
    since: SINCE,
    ...o,
  });

beforeAll(async () => {
  await pg.exec(`
    create table directory_messages (
      id uuid primary key default gen_random_uuid(),
      member_id uuid not null,
      visitor_email_hash text not null,
      ip_hash text,
      created_at timestamptz not null default now()
    );
  `);
});

beforeEach(async () => {
  await pg.exec('delete from directory_messages');
});

describe('reserving a directory message (real SQL)', () => {
  it('inserts the row and returns its id when every limit has room', async () => {
    const r = await reserve();
    expect(r.ok).toBe(true);
    expect(await count()).toBe(1);
  });

  it('holds 1 per visitor and tradesman pair', async () => {
    expect((await reserve()).ok).toBe(true);
    expect(await reserve()).toEqual({ ok: false, breach: 'pair' });
    expect((await reserve({ memberId: M2 })).ok).toBe(true);
    expect(await count()).toBe(2);
  });

  it('holds 3 per visitor email', async () => {
    await seed(MESSAGE_LIMITS.perEmail, { email: 'visitor' });
    expect(await reserve()).toEqual({ ok: false, breach: 'email' });
    expect(await count()).toBe(3);
  });

  it('holds 10 per address, and never counts a missing address', async () => {
    await seed(MESSAGE_LIMITS.perIp, { ip: 'ip-a' });
    expect(await reserve()).toEqual({ ok: false, breach: 'ip' });
    expect((await reserve({ ipHash: 'ip-b' })).ok).toBe(true);
    await seed(MESSAGE_LIMITS.perIp, { ip: null });
    expect((await reserve({ ipHash: null, emailHash: 'v2' })).ok).toBe(true);
  });

  it('holds 10 per tradesman', async () => {
    await seed(MESSAGE_LIMITS.perMember, { member: M1 });
    expect(await reserve()).toEqual({ ok: false, breach: 'member' });
  });

  it('holds 300 in all', async () => {
    await seed(MESSAGE_LIMITS.total);
    expect(await reserve()).toEqual({ ok: false, breach: 'total' });
    expect(await count()).toBe(MESSAGE_LIMITS.total);
  });

  it('only counts the last day', async () => {
    await seed(MESSAGE_LIMITS.perEmail, { email: 'visitor', at: new Date(NOW - 2 * 86_400_000) });
    await seed(1, { member: M1, email: 'visitor', at: new Date(NOW - 2 * 86_400_000) });
    expect((await reserve()).ok).toBe(true);
  });

  it('lets only as many through as there is room for when requests overlap', async () => {
    await seed(MESSAGE_LIMITS.perMember - 1, { member: M1 });
    const rs = await Promise.all(
      Array.from({ length: 5 }, (_, i) => reserve({ emailHash: `v${i}`, ipHash: `ip${i}` })),
    );
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(await count()).toBe(MESSAGE_LIMITS.perMember);
  });

  it('releasing a reserved row frees the slot', async () => {
    const r = await reserve();
    if (!r.ok) throw new Error('expected a reservation');
    expect((await reserve()).ok).toBe(false);
    await releaseDirectoryMessage(r.id);
    expect(await count()).toBe(0);
    expect((await reserve()).ok).toBe(true);
  });
});

describe('reading the reservation row', () => {
  const row = { email: 0, ip: 0, member: 0, pair: 0, total: 0, id: null };
  it('is ok with an id', () => {
    expect(reservationFromRow({ ...row, id: 'x' }, true)).toEqual({ ok: true, id: 'x' });
  });
  it('names the limit that was reached', () => {
    expect(reservationFromRow({ ...row, pair: 1 }, true)).toEqual({ ok: false, breach: 'pair' });
    expect(reservationFromRow({ ...row, ip: 10 }, true)).toEqual({ ok: false, breach: 'ip' });
    expect(reservationFromRow({ ...row, ip: 10, total: 300 }, false)).toEqual({
      ok: false,
      breach: 'total',
    });
  });
  it('still refuses when no count explains it', () => {
    expect(reservationFromRow(undefined, true)).toEqual({ ok: false, breach: 'total' });
  });
});
