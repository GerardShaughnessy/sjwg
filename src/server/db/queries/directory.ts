import { and, asc, eq, gt, gte, ne, sql } from 'drizzle-orm';
import { db } from '../client';
import { appUsers, directoryMessages, documents, members } from '../schema';
import { directoryContactFor, toContactDisplay } from '@/lib/contact';
import { messageAddress, type MessageCounts, type RecipientRow } from '../../directory-message';
import { guildToday, insuredMemberIds, isInsured } from '@/lib/insurance';

export type DirectoryContact = { phone: string; email: string };

/**
 * Phone and email for public tradesmen, limited to what each chose to show
 * (phone, email, both, or neither): the public value when set, else the
 * private one on file. Read at request time for visitors with a valid
 * directory cookie only.
 */
export async function listDirectoryContacts(): Promise<Record<string, DirectoryContact>> {
  const rows = await db()
    .select({
      id: members.id,
      privatePhone: members.privatePhone,
      privateEmail: members.privateEmail,
      publicPhone: members.publicPhone,
      publicEmail: members.publicEmail,
      contactDisplay: members.contactDisplay,
    })
    .from(members)
    .where(and(eq(members.public, true), ne(members.contactDisplay, 'none')));
  const out: Record<string, DirectoryContact> = {};
  for (const r of rows) {
    const { phone, email } = directoryContactFor(toContactDisplay(r.contactDisplay), r);
    if (phone || email) out[r.id] = { phone, email };
  }
  return out;
}

/**
 * Ids of public tradesmen with approved, unexpired proof of general liability
 * insurance. Only the yes or no leaves the server: never the document, its
 * dates, or its file.
 */
export async function listInsuredMemberIds(now = new Date()): Promise<string[]> {
  const today = guildToday(now);
  const rows = await db()
    .select({
      ownerId: documents.ownerId,
      kind: documents.kind,
      status: documents.status,
      expiresOn: documents.expiresOn,
    })
    .from(documents)
    .innerJoin(members, eq(members.id, documents.ownerId))
    .where(
      and(
        eq(documents.ownerType, 'member'),
        eq(documents.kind, 'insurance'),
        eq(documents.status, 'verified'),
        gte(documents.expiresOn, today),
        eq(members.public, true),
      ),
    );
  return insuredMemberIds(rows, today);
}

/** Whether one tradesman is insured today, for their own portal listing. */
export async function isMemberInsured(memberId: string, now = new Date()): Promise<boolean> {
  const today = guildToday(now);
  const rows = await db()
    .select({ kind: documents.kind, status: documents.status, expiresOn: documents.expiresOn })
    .from(documents)
    .where(
      and(
        eq(documents.ownerType, 'member'),
        eq(documents.ownerId, memberId),
        eq(documents.kind, 'insurance'),
      ),
    );
  return isInsured(rows, today);
}

/**
 * What the relay needs to pick an address for one tradesman: whether the entry
 * is public, the private email, and the emails of linked logins (enabled
 * first). Never sent to the browser.
 */
export async function findMessageRecipient(memberId: string): Promise<RecipientRow | null> {
  const [m] = await db()
    .select({
      id: members.id,
      name: members.name,
      public: members.public,
      privateEmail: members.privateEmail,
    })
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);
  if (!m) return null;
  const logins = await db()
    .select({ email: appUsers.email, disabled: appUsers.disabled })
    .from(appUsers)
    .where(eq(appUsers.memberId, memberId))
    .orderBy(asc(appUsers.disabled), asc(appUsers.createdAt));
  return { ...m, loginEmails: logins.filter((l) => !l.disabled).map((l) => l.email) };
}

/**
 * Ids of public tradesmen who can receive a message through the site: those
 * with a linked, enabled login or a private email on file. A yes or no only.
 */
export async function listMessageableMemberIds(): Promise<string[]> {
  const rows = await db()
    .select({
      id: members.id,
      name: members.name,
      public: members.public,
      privateEmail: members.privateEmail,
      loginEmail: appUsers.email,
      disabled: appUsers.disabled,
    })
    .from(members)
    .leftJoin(appUsers, eq(appUsers.memberId, members.id))
    .where(eq(members.public, true));
  const byId = new Map<string, RecipientRow>();
  for (const r of rows) {
    const cur = byId.get(r.id) ?? {
      id: r.id,
      name: r.name,
      public: r.public,
      privateEmail: r.privateEmail,
      loginEmails: [],
    };
    if (r.loginEmail && !r.disabled) cur.loginEmails.push(r.loginEmail);
    byId.set(r.id, cur);
  }
  return [...byId.values()].filter((r) => messageAddress(r)).map((r) => r.id);
}

/** Messages in the window: from this visitor email, this address, to this tradesman, and in all. */
export async function countRecentMessages(o: {
  memberId: string;
  emailHash: string;
  ipHash: string | null;
  since: Date;
}): Promise<MessageCounts> {
  const t = directoryMessages;
  const [r] = await db()
    .select({
      email: sql<number>`count(*) filter (where ${t.visitorEmailHash} = ${o.emailHash})::int`,
      ip: o.ipHash
        ? sql<number>`count(*) filter (where ${t.ipHash} = ${o.ipHash})::int`
        : sql<null>`null`,
      member: sql<number>`count(*) filter (where ${t.memberId} = ${o.memberId})::int`,
      pair: sql<number>`count(*) filter (where ${t.memberId} = ${o.memberId} and ${t.visitorEmailHash} = ${o.emailHash})::int`,
      total: sql<number>`count(*)::int`,
    })
    .from(t)
    .where(gt(t.createdAt, o.since));
  return {
    email: r?.email ?? 0,
    ip: o.ipHash ? (r?.ip ?? 0) : null,
    member: r?.member ?? 0,
    pair: r?.pair ?? 0,
    total: r?.total ?? 0,
  };
}

export async function recordDirectoryMessage(o: {
  memberId: string;
  emailHash: string;
  ipHash: string | null;
}): Promise<void> {
  await db()
    .insert(directoryMessages)
    .values({ memberId: o.memberId, visitorEmailHash: o.emailHash, ipHash: o.ipHash });
}
