import { describe, expect, it } from 'vitest';
import type { APIContext } from 'astro';
import { HttpError, requireRole, requireSiteAdmin } from './http';
import {
  assertCanDeleteDoc,
  assertCanInvite,
  assertCanReviewDoc,
  assertUserPatchAllowed,
} from './permissions';
import {
  portalNameFor,
  roleLabelFor,
  toAppSession,
  type AppSession,
  type AppUserRow,
} from './auth/session';
import { userPatchSchema } from './schemas';

const base: AppSession = {
  userId: 'admin-1',
  authUserId: 'auth-1',
  email: 'admin@example.com',
  name: 'Ada Admin',
  role: 'admin',
  memberId: null,
  siteAdmin: true,
  title: '',
  director: false,
};
const ADMIN = base;
const OFFICER: AppSession = { ...base, userId: 'off-1', siteAdmin: false, title: 'Secretary' };
const MEMBER: AppSession = { ...base, userId: 'mem-1', role: 'member', siteAdmin: false };

const ctx = (session: AppSession | null) => ({ locals: { session } }) as unknown as APIContext;

function status(fn: () => unknown): number | null {
  try {
    fn();
    return null;
  } catch (err) {
    if (err instanceof HttpError) return err.status;
    throw err;
  }
}

describe('Admin guards', () => {
  it('only the Admin passes requireSiteAdmin; an officer cannot PATCH users', () => {
    expect(requireSiteAdmin(ctx(ADMIN)).userId).toBe('admin-1');
    expect(status(() => requireSiteAdmin(ctx(OFFICER)))).toBe(403);
    expect(status(() => requireSiteAdmin(ctx(MEMBER)))).toBe(403);
    expect(status(() => requireSiteAdmin(ctx(null)))).toBe(401);
    // The flag means nothing without officer access.
    expect(status(() => requireSiteAdmin(ctx({ ...MEMBER, siteAdmin: true })))).toBe(403);
    // Officers keep everything else.
    expect(requireRole(ctx(OFFICER), 'admin').userId).toBe('off-1');
  });

  it('the Admin cannot remove their own Admin flag, disable, or demote themself', () => {
    const me = { id: ADMIN.userId, role: 'admin' as const };
    expect(status(() => assertUserPatchAllowed(ADMIN, me, { siteAdmin: false }))).toBe(400);
    expect(status(() => assertUserPatchAllowed(ADMIN, me, { disabled: true }))).toBe(400);
    expect(status(() => assertUserPatchAllowed(ADMIN, me, { role: 'member' }))).toBe(400);
    expect(status(() => assertUserPatchAllowed(ADMIN, me, { title: 'Chair' }))).toBeNull();
  });

  it('the Admin can change other people', () => {
    const other = { id: 'off-1', role: 'admin' as const };
    expect(status(() => assertUserPatchAllowed(ADMIN, other, { role: 'member' }))).toBeNull();
    expect(status(() => assertUserPatchAllowed(ADMIN, other, { disabled: true }))).toBeNull();
    expect(status(() => assertUserPatchAllowed(ADMIN, other, { siteAdmin: true }))).toBeNull();
    // Only an officer can be the Admin.
    const tradesman = { id: 'mem-1', role: 'member' as const };
    expect(status(() => assertUserPatchAllowed(ADMIN, tradesman, { siteAdmin: true }))).toBe(400);
    expect(
      status(() => assertUserPatchAllowed(ADMIN, tradesman, { siteAdmin: true, role: 'admin' })),
    ).toBeNull();
  });

  it('an officer cannot invite an officer, but can invite tradesmen', () => {
    expect(status(() => assertCanInvite(OFFICER, 'admin'))).toBe(403);
    expect(status(() => assertCanInvite(OFFICER, 'member'))).toBeNull();
    expect(status(() => assertCanInvite(ADMIN, 'admin'))).toBeNull();
  });

  it('only the Admin can revoke an officer invitation (L5)', () => {
    expect(status(() => assertCanInvite(OFFICER, 'admin', 'revoke'))).toBe(403);
    expect(status(() => assertCanInvite(OFFICER, 'member', 'revoke'))).toBeNull();
    expect(status(() => assertCanInvite(ADMIN, 'admin', 'revoke'))).toBeNull();
  });

  it('the user patch body is strict', () => {
    expect(userPatchSchema.safeParse({ title: '  Vice President ' }).data).toEqual({
      title: 'Vice President',
    });
    expect(userPatchSchema.safeParse({}).success).toBe(false);
    expect(userPatchSchema.safeParse({ email: 'x@y.z' }).success).toBe(false);
    expect(userPatchSchema.safeParse({ role: 'owner' }).success).toBe(false);
  });
});

describe('sessions', () => {
  const row: AppUserRow = {
    id: 'u1',
    authUserId: 'a1',
    email: 'sam@example.com',
    name: 'Sam',
    role: 'admin',
    memberId: null,
    disabled: false,
    siteAdmin: true,
    title: 'Clerk',
    director: false,
  };
  it('a disabled user gets no session', () => {
    expect(toAppSession({ ...row, disabled: true }, {})).toBeNull();
    expect(toAppSession(undefined, {})).toBeNull();
  });
  it('carries the Admin flag and title, only for officers', () => {
    expect(toAppSession(row, {})).toMatchObject({ siteAdmin: true, title: 'Clerk' });
    expect(toAppSession({ ...row, role: 'member' }, {})).toMatchObject({
      siteAdmin: false,
      title: '',
    });
  });
  it('the header shows Admin for the Admin, then the title, then Guild officer', () => {
    expect(roleLabelFor({ role: 'admin', siteAdmin: true, title: 'Vice President' })).toBe('Admin');
    expect(roleLabelFor({ role: 'admin', siteAdmin: false, title: 'Vice President' })).toBe(
      'Vice President',
    );
    expect(roleLabelFor({ role: 'admin', siteAdmin: true, title: '' })).toBe('Admin');
    expect(roleLabelFor({ role: 'admin', siteAdmin: false, title: '' })).toBe('Guild officer');
    expect(roleLabelFor({ role: 'member', siteAdmin: false, title: '' }, 'Plumber')).toBe(
      'Plumber',
    );
  });
  it('directors and vendors who are not officers get their own portal name and label', () => {
    const m = { role: 'member' as const, siteAdmin: false, title: '' };
    expect(roleLabelFor({ ...m, director: true, boardTitle: 'Chair' }, 'Plumber')).toBe('Chair');
    expect(roleLabelFor({ ...m, director: true, boardTitle: '' })).toBe('Director');
    expect(roleLabelFor({ ...m, vendor: true, vendorService: 'Web design' })).toBe('Web design');
    expect(roleLabelFor({ ...m, vendor: true })).toBe('Vendor');
    expect(roleLabelFor(m)).toBe('Guild member');
    expect(portalNameFor({ ...m, director: true })).toBe('Director');
    expect(portalNameFor({ ...m, vendor: true })).toBe('Vendor');
    expect(portalNameFor(m)).toBe('Tradesman');
    // Officers and the Admin are unchanged, director or not.
    expect(portalNameFor({ role: 'admin', siteAdmin: false, director: true })).toBe('Officer');
    expect(portalNameFor({ role: 'admin', siteAdmin: true, vendor: true })).toBe('Admin');
    expect(
      roleLabelFor({ role: 'admin', siteAdmin: false, title: 'Treasurer', director: true }),
    ).toBe('Treasurer');
  });
});

describe('proof of insurance is reviewed by site Admins only', () => {
  const insurance = { kind: 'insurance', expiresOn: '2027-06-30' };
  const license = { kind: 'license', expiresOn: null };

  it('an officer who is not the Admin cannot approve or reject insurance', () => {
    expect(status(() => assertCanReviewDoc(OFFICER, insurance, { status: 'verified' }))).toBe(403);
    expect(status(() => assertCanReviewDoc(OFFICER, insurance, { status: 'rejected' }))).toBe(403);
    expect(status(() => assertCanReviewDoc(OFFICER, insurance, { expiresOn: '2030-01-01' }))).toBe(
      403,
    );
    // An officer can still leave a note.
    expect(status(() => assertCanReviewDoc(OFFICER, insurance, { note: 'Looks fine' }))).toBeNull();
  });

  it('the site Admin can approve or reject insurance', () => {
    expect(status(() => assertCanReviewDoc(ADMIN, insurance, { status: 'verified' }))).toBeNull();
    expect(status(() => assertCanReviewDoc(ADMIN, insurance, { status: 'rejected' }))).toBeNull();
  });

  it('approving insurance needs an expiration date', () => {
    const undated = { kind: 'insurance', expiresOn: null };
    expect(status(() => assertCanReviewDoc(ADMIN, undated, { status: 'verified' }))).toBe(400);
    expect(
      status(() =>
        assertCanReviewDoc(ADMIN, undated, { status: 'verified', expiresOn: '2027-01-01' }),
      ),
    ).toBeNull();
    expect(
      status(() => assertCanReviewDoc(ADMIN, insurance, { status: 'verified', expiresOn: null })),
    ).toBe(400);
  });

  it('any officer still reviews other documents', () => {
    expect(status(() => assertCanReviewDoc(OFFICER, license, { status: 'verified' }))).toBeNull();
  });

  it('does not let an Admin approve their own proof of insurance', () => {
    const own = { kind: 'insurance', expiresOn: '2030-01-01', ownerId: 'm1' };
    const me = { ...ADMIN, memberId: 'm1' };
    expect(status(() => assertCanReviewDoc(me, own, { status: 'verified' }))).toBe(403);
    expect(status(() => assertCanReviewDoc(me, own, { note: 'Uploaded the renewal' }))).toBeNull();
    expect(
      status(() => assertCanReviewDoc({ ...ADMIN, memberId: 'm2' }, own, { status: 'verified' })),
    ).toBeNull();
  });

  it('only the site Admin deletes insurance as an officer', () => {
    expect(status(() => assertCanDeleteDoc(OFFICER, insurance))).toBe(403);
    expect(status(() => assertCanDeleteDoc(ADMIN, insurance))).toBeNull();
    expect(status(() => assertCanDeleteDoc(OFFICER, license))).toBeNull();
  });
});
