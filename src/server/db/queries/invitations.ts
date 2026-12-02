import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from '../client';
import { appUsers, invitations, members } from '../schema';
import { makeToken, sha256 } from '../../refs';
import { sendEmail } from '../../email/send';
import { memberInvitation } from '../../email/templates/account';
import { HttpError } from '../../http';
import type { AppSession } from '../../auth/server';
import { createMember } from './members';
import { assertCanInvite } from '../../permissions';
import { mayLinkAuthUser } from '../../auth/proxy-rules';

export const INVITE_TTL_MS = 7 * 24 * 3600 * 1000;

export async function listInvitations() {
  const rows = await db()
    .select({ inv: invitations, invitedByName: appUsers.name, memberName: members.name })
    .from(invitations)
    .leftJoin(appUsers, eq(invitations.invitedBy, appUsers.id))
    .leftJoin(members, eq(invitations.memberId, members.id))
    .orderBy(desc(invitations.createdAt))
    .limit(200);
  return rows.map(({ inv, invitedByName, memberName }) => ({
    id: inv.id,
    email: inv.email,
    name: inv.name,
    role: inv.role,
    memberId: inv.memberId,
    memberName,
    invitedBy: invitedByName,
    expiresAt: inv.expiresAt.toISOString(),
    openedAt: inv.openedAt?.toISOString() ?? null,
    acceptedAt: inv.acceptedAt?.toISOString() ?? null,
    createdAt: inv.createdAt.toISOString(),
    /** The newest email (a resend moves it; createdAt stays). */
    sentAt: invitationSentAt(inv.expiresAt).toISOString(),
    state: inv.acceptedAt ? 'accepted' : inv.expiresAt < new Date() ? 'expired' : 'pending',
  }));
}

/** Creates (or refreshes) an invitation and emails the link. Returns the row and whether mail went out. */
export async function invite(
  input: { email: string; name: string; role: 'admin' | 'member'; memberId?: string | null },
  by: AppSession,
) {
  assertCanInvite(by, input.role);
  const d = db();
  const email = input.email.toLowerCase();
  const [existingUser] = await d
    .select({ id: appUsers.id })
    .from(appUsers)
    .where(sql`lower(${appUsers.email}) = ${email}`)
    .limit(1);
  if (existingUser)
    throw new HttpError(
      409,
      'That email already has a Guild account. They can log in or reset their password.',
    );
  // Only the Admin may replace a pending officer invitation.
  if (!(by.role === 'admin' && by.siteAdmin)) {
    const [officerInvite] = await d
      .select({ id: invitations.id })
      .from(invitations)
      .where(
        and(
          sql`lower(${invitations.email}) = ${email}`,
          isNull(invitations.acceptedAt),
          eq(invitations.role, 'admin'),
          gt(invitations.expiresAt, new Date()),
        ),
      )
      .limit(1);
    if (officerInvite)
      throw new HttpError(409, 'An officer invitation is already pending for that email.');
  }
  // One live invitation per email: supersede any pending one.
  await d
    .delete(invitations)
    .where(and(sql`lower(${invitations.email}) = ${email}`, isNull(invitations.acceptedAt)));
  const token = makeToken();
  const [row] = await d
    .insert(invitations)
    .values({
      email,
      name: input.name || null,
      role: input.role,
      memberId: input.memberId ?? null,
      tokenHash: sha256(token),
      invitedBy: by.userId,
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    })
    .returning();
  const mail = await sendEmail({
    to: email,
    email: memberInvitation({ name: input.name, invitedBy: by.name, role: input.role, token }),
    template: 'member-invitation',
    related: { type: 'invitation', id: row.id },
  });
  return {
    row,
    token,
    emailed: mail.status === 'sent',
    mailError: mail.status === 'sent' ? null : mail.error,
  };
}

/**
 * A fresh link for the same invitation, updated in place: new token and
 * expiry, same row and the same createdAt. Keeping createdAt matters: a login
 * the person made from the first email (say, before a failed link step) is
 * still newer than the invitation, so complete() can link it.
 */
export async function resend(id: string, by: AppSession) {
  const d = db();
  const [row] = await d.select().from(invitations).where(eq(invitations.id, id)).limit(1);
  if (!row) throw new HttpError(404, 'That invitation was not found.');
  if (row.acceptedAt) throw new HttpError(409, 'That invitation was already accepted.');
  // Resending an officer invitation is the Admin's call, like sending it.
  assertCanInvite(by, row.role);
  const [existingUser] = await d
    .select({ id: appUsers.id })
    .from(appUsers)
    .where(sql`lower(${appUsers.email}) = ${row.email.toLowerCase()}`)
    .limit(1);
  if (existingUser)
    throw new HttpError(
      409,
      'That email already has a Guild account. They can log in or reset their password.',
    );
  const token = makeToken();
  const [updated] = await d
    .update(invitations)
    .set({ tokenHash: sha256(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) })
    .where(and(eq(invitations.id, id), isNull(invitations.acceptedAt)))
    .returning();
  if (!updated) throw new HttpError(409, 'That invitation was already accepted.');
  const mail = await sendEmail({
    to: updated.email,
    email: memberInvitation({
      name: updated.name ?? '',
      invitedBy: by.name,
      role: updated.role,
      token,
    }),
    template: 'member-invitation',
    related: { type: 'invitation', id: updated.id },
  });
  return {
    row: updated,
    token,
    emailed: mail.status === 'sent',
    mailError: mail.status === 'sent' ? null : mail.error,
  };
}

/** When the newest email for an invitation went out: expiry minus the 7 days a link lasts. */
export const invitationSentAt = (expiresAt: Date) => new Date(expiresAt.getTime() - INVITE_TTL_MS);

/** Revoking an officer invitation is the Admin's call, like sending it. */
export async function revoke(id: string, by: AppSession) {
  const d = db();
  const [row] = await d
    .select({ role: invitations.role })
    .from(invitations)
    .where(and(eq(invitations.id, id), isNull(invitations.acceptedAt)))
    .limit(1);
  if (!row) throw new HttpError(404, 'That invitation was not found, or it was already accepted.');
  assertCanInvite(by, row.role, 'revoke');
  const [gone] = await d
    .delete(invitations)
    .where(
      and(eq(invitations.id, id), isNull(invitations.acceptedAt), eq(invitations.role, row.role)),
    )
    .returning({ id: invitations.id });
  if (!gone) throw new HttpError(404, 'That invitation was not found, or it was already accepted.');
}

export async function markOpened(token: string) {
  const d = db();
  const [row] = await d
    .select()
    .from(invitations)
    .where(eq(invitations.tokenHash, sha256(token)))
    .limit(1);
  if (!row) return { state: 'missing' as const };
  if (row.acceptedAt) return { state: 'accepted' as const, row };
  if (row.expiresAt < new Date()) return { state: 'expired' as const, row };
  await d.update(invitations).set({ openedAt: new Date() }).where(eq(invitations.id, row.id));
  return { state: 'open' as const, row };
}

/**
 * After sign-up: link the fresh Better Auth user to a Guild account. An
 * invitation that is not tied to an existing entry gets a new private entry,
 * so the man lands in My entry ready to finish it himself.
 */
/**
 * When Neon Auth made this login. Read from neon_auth.user in our own
 * database; if that cannot be read, the createdAt Neon Auth put in the
 * server-side session is used. Null when neither is known.
 */
async function authUserCreatedAt(id: string, fromSession?: Date | string | null) {
  try {
    const res = await db().execute(
      sql`select (extract(epoch from "createdAt") * 1000)::bigint::text as ms
          from neon_auth."user" where id::text = ${id} limit 1`,
    );
    const ms = Number((res.rows?.[0] as { ms?: string } | undefined)?.ms);
    if (Number.isFinite(ms) && ms > 0) return new Date(ms);
  } catch (err) {
    console.error('[invitations] could not read neon_auth.user', err);
  }
  return fromSession ? new Date(fromSession) : null;
}

export async function complete(
  token: string,
  authUser: { id: string; email: string; name?: string | null; createdAt?: Date | string | null },
  setup: { trade: string; phone: string } = { trade: '', phone: '' },
) {
  const d = db();
  const [row] = await d
    .select()
    .from(invitations)
    .where(eq(invitations.tokenHash, sha256(token)))
    .limit(1);
  if (!row || row.acceptedAt || row.expiresAt < new Date())
    throw new HttpError(410, 'That invitation link has expired or was already used.');
  if (row.email.toLowerCase() !== authUser.email.toLowerCase())
    throw new HttpError(403, 'This invitation was sent to a different email address.');
  // An existing account keeps its role, disabled flag and Admin flag: an
  // invitation link can link an entry, never re-enable or promote anyone.
  const [existing] = await d
    .select({ id: appUsers.id, disabled: appUsers.disabled })
    .from(appUsers)
    .where(eq(appUsers.authUserId, authUser.id))
    .limit(1);
  if (existing?.disabled)
    throw new HttpError(403, "This account is disabled. Ask the Guild's Admin.");
  // A login made before this invitation was sent was not made from it:
  // someone may have registered the address first. An account already linked
  // to the Guild, or to this invitation, is the exception.
  if (
    !mayLinkAuthUser({
      authCreatedAt: await authUserCreatedAt(authUser.id, authUser.createdAt),
      invitationCreatedAt: row.createdAt,
      alreadyLinked: Boolean(existing) || row.authUserId === authUser.id,
    })
  )
    throw new HttpError(
      403,
      'This login was made before your invitation was sent, so it cannot be linked. Ask the officer who invited you for help.',
    );
  let memberId = row.memberId;
  if (!memberId && (row.role === 'member' || setup.trade)) {
    if (!setup.trade) throw new HttpError(400, 'Pick your trade.', { trade: 'Pick your trade.' });
    const entry = await createMember({
      name: authUser.name || row.name || row.email,
      trade: setup.trade,
      businessName: '',
      areas: [],
      yearsInTrade: 0,
      bio: '',
      availability: 'available',
      public: false,
      sortOrder: 0,
      privatePhone: setup.phone,
      privateEmail: row.email,
      publicPhone: '',
      publicEmail: '',
      showContact: undefined,
      contactDisplay: undefined,
    });
    memberId = entry.id;
  }
  const [user] = await d
    .insert(appUsers)
    .values({
      authUserId: authUser.id,
      email: row.email,
      name: authUser.name ?? row.name,
      role: row.role,
      memberId,
    })
    .onConflictDoUpdate({
      target: appUsers.authUserId,
      // Keep an entry they already have when this invitation brings none.
      set: { memberId: sql`coalesce(excluded.member_id, ${appUsers.memberId})` },
      setWhere: eq(appUsers.disabled, false),
    })
    .returning();
  if (!user) throw new HttpError(403, "This account is disabled. Ask the Guild's Admin.");
  await d
    .update(invitations)
    .set({ acceptedAt: new Date(), authUserId: authUser.id })
    .where(eq(invitations.id, row.id));
  return user;
}
