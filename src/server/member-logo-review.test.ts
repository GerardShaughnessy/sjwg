import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import type { AppSession } from './auth/session';

/** One member row. The update applies only while logo_key is still the reviewed key. */
const fake = vi.hoisted(() => ({
  member: null as null | Record<string, unknown>,
  updates: [] as Record<string, unknown>[],
  /** A new upload lands between the officer's read and the write. */
  uploadDuringReview: false,
}));
vi.mock('./db/client', () => ({
  db: () => ({
    select: () => ({
      from: () => ({
        where: () => ({ limit: async () => (fake.member ? [{ ...fake.member }] : []) }),
      }),
    }),
    update: () => ({
      set: (s: Record<string, unknown>) => ({
        where: () => ({
          returning: async () => {
            if (fake.uploadDuringReview) {
              fake.member!.logoKey = 'member-logos/m1/ccc.png';
              fake.member!.logoStatus = 'pending';
              return [];
            }
            fake.updates.push(s);
            Object.assign(fake.member!, s);
            return [{ ...fake.member }];
          },
        }),
      }),
    }),
  }),
}));

const { PUT } = await import('../pages/api/members/[id]/logo');

const officer: AppSession = {
  userId: 'u1',
  authUserId: 'a1',
  email: 'o@example.com',
  name: 'Otto Officer',
  role: 'admin',
  memberId: null as unknown as string,
  siteAdmin: false,
  title: '',
  director: false,
};
const ctx = (body: unknown) =>
  ({
    locals: { session: officer },
    params: { id: 'm1' },
    request: new Request('http://x/api/members/m1/logo', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  }) as unknown as APIContext;

beforeEach(() => {
  fake.member = {
    id: 'm1',
    logoKey: 'member-logos/m1/bbb.png',
    logoStatus: 'pending',
    logoApprovedKey: null,
    logoNote: '',
  };
  fake.updates = [];
  fake.uploadDuringReview = false;
});

describe('officer logo review', () => {
  it('approves the logo the officer reviewed', async () => {
    const res = await PUT(ctx({ action: 'approve', logoKey: 'member-logos/m1/bbb.png' }));
    expect(res.status).toBe(200);
    expect(fake.updates[0]).toMatchObject({ logoStatus: 'approved', logoApprovedKey: 'member-logos/m1/bbb.png' });
  });

  it('refuses with 409 when a newer logo replaced the reviewed one', async () => {
    const res = await PUT(ctx({ action: 'approve', logoKey: 'member-logos/m1/aaa.png' }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe('The logo changed. Review the new one.');
    expect(body.logo.key).toBe('member-logos/m1/bbb.png');
    expect(fake.updates).toHaveLength(0);
  });

  it('refuses a decline of an older logo too', async () => {
    const res = await PUT(ctx({ action: 'reject', note: 'Has prices', logoKey: 'member-logos/m1/aaa.png' }));
    expect(res.status).toBe(409);
    expect(fake.updates).toHaveLength(0);
  });

  it('refuses with 409 when a new upload lands during the write', async () => {
    fake.uploadDuringReview = true;
    const res = await PUT(ctx({ action: 'approve', logoKey: 'member-logos/m1/bbb.png' }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.logo.key).toBe('member-logos/m1/ccc.png');
    expect(fake.member!.logoApprovedKey).toBeNull();
  });

  it('needs the reviewed key', async () => {
    const res = await PUT(ctx({ action: 'approve' }));
    expect(res.status).toBe(400);
  });
});
