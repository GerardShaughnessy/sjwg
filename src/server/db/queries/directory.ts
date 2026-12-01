import { and, eq, gte, ne } from 'drizzle-orm';
import { db } from '../client';
import { documents, members } from '../schema';
import { directoryContactFor, toContactDisplay } from '@/lib/contact';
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
