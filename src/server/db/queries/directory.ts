import { and, asc, eq, gte, ne, sql } from 'drizzle-orm';
import { db } from '../client';
import { appUsers, directoryMessages, documents, members } from '../schema';
import { directoryContactFor, toContactDisplay } from '@/lib/contact';
import {
  MESSAGE_LIMITS,
  messageAddress,
  messageLimitBreach,
  type MessageCounts,
  type RecipientRow,
  type Reservation,
} from '../../directory-message';
import { guildToday, insuredMemberIds, isInsured } from '@/lib/insurance';
import { pledgeSignedSql, publicListingWhere } from './roster';

export type DirectoryContact = { phone: string; email: string };

/**
 * Phone and email for listed tradesmen (public, with a signed pledge), limited to what each chose to show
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
    .where(and(publicListingWhere(), ne(members.contactDisplay, 'none')));
  const out: Record<string, DirectoryContact> = {};
  for (const r of rows) {
    const { phone, email } = directoryContactFor(toContactDisplay(r.contactDisplay), r);
    if (phone || email) out[r.id] = { phone, email };
  }
  return out;
}

/**
 * Ids of listed tradesmen (public, with a signed pledge) with approved, unexpired proof of general liability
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
        publicListingWhere(),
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
      pledged: pledgeSignedSql(members.id).mapWith(Boolean),
      privateEmail: members.privateEmail,
    })
    .from(members)
    .where(eq(members.id, memberId))
    .limit(1);
  if (!m) return null;
  const { pledged, ...row } = m;
  const logins = await db()
    .select({ email: appUsers.email, disabled: appUsers.disabled })
    .from(appUsers)
    .where(eq(appUsers.memberId, memberId))
    .orderBy(asc(appUsers.disabled), asc(appUsers.createdAt));
  // Only a listed tradesman (public, with a signed pledge) can be messaged.
  return {
    ...row,
    public: row.public && pledged,
    loginEmails: logins.filter((l) => !l.disabled).map((l) => l.email),
  };
}

/**
 * Ids of listed tradesmen (public, with a signed pledge) who can receive a message through the site: those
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
    .where(publicListingWhere());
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

/** One advisory lock for every directory message reservation (an arbitrary constant). */
const MESSAGE_LOCK_KEY = 7_311_204_501;

/**
 * Reserves a directory message: in one transaction, takes a global advisory
 * lock, counts the window (this visitor email, this address, this tradesman,
 * the pair, and all), and inserts the row only when every count is under its
 * limit. The lock serializes concurrent reservations, so two requests cannot
 * both see room for the last slot. Neon's HTTP driver runs a batch as one
 * transaction; the lock is released when it commits. Volume is tiny (300 a
 * day at most), so one global lock costs nothing and covers every limit.
 */
export async function reserveDirectoryMessage(o: {
  memberId: string;
  emailHash: string;
  ipHash: string | null;
  since: Date;
}): Promise<Reservation> {
  const l = MESSAGE_LIMITS;
  const since = o.since.toISOString();
  const [, res] = await db().batch([
    db().execute(sql`select pg_advisory_xact_lock(${MESSAGE_LOCK_KEY}::bigint)`),
    db().execute(sql`
      with c as (
        select
          count(*) filter (where visitor_email_hash = ${o.emailHash})::int as email,
          count(*) filter (where ip_hash = ${o.ipHash})::int as ip,
          count(*) filter (where member_id = ${o.memberId})::int as member,
          count(*) filter (where member_id = ${o.memberId} and visitor_email_hash = ${o.emailHash})::int as pair,
          count(*)::int as total
        from directory_messages
        where created_at > ${since}::timestamptz
      ),
      ins as (
        insert into directory_messages (member_id, visitor_email_hash, ip_hash)
        select ${o.memberId}::uuid, ${o.emailHash}, ${o.ipHash}
        from c
        where c.pair < ${l.perPair}
          and c.email < ${l.perEmail}
          and (${o.ipHash}::text is null or c.ip < ${l.perIp})
          and c.member < ${l.perMember}
          and c.total < ${l.total}
        returning id
      )
      select c.email, c.ip, c.member, c.pair, c.total, (select id from ins) as id from c
    `),
  ]);
  const rows = (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as {
    email: number;
    ip: number;
    member: number;
    pair: number;
    total: number;
    id: string | null;
  }[];
  return reservationFromRow(rows[0], o.ipHash !== null);
}

/** Turns the reservation statement's row into a Reservation. */
export function reservationFromRow(
  r:
    | { email: number; ip: number; member: number; pair: number; total: number; id: string | null }
    | undefined,
  hasIp: boolean,
): Reservation {
  if (r?.id) return { ok: true, id: r.id };
  const counts: MessageCounts = {
    email: Number(r?.email ?? 0),
    ip: hasIp ? Number(r?.ip ?? 0) : null,
    member: Number(r?.member ?? 0),
    pair: Number(r?.pair ?? 0),
    total: Number(r?.total ?? 0),
  };
  // The insert was refused, so some limit was reached; name it for the visitor.
  return { ok: false, breach: messageLimitBreach(counts) ?? 'total' };
}

/** Deletes a reserved row after a send failed, so it does not count. */
export async function releaseDirectoryMessage(id: string): Promise<void> {
  await db().delete(directoryMessages).where(eq(directoryMessages.id, id));
}
