import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import { db } from '../client';
import { members } from '../schema';
import { PLEDGE_DOC_KINDS } from '../../agreement-rules';

/**
 * THE public listing rule: a tradesman appears anywhere public (the roster on
 * /request#tradesmen, the members content collection, the message relay) only
 * when the entry is public AND he has a signed Ethical Pledge, alone or in the
 * listing packet, in any version, not voided. Same rule as
 * pledgeCountsForPublishing (agreement-rules.ts) and pledgeSignedMemberIds
 * (esign.ts), in SQL.
 */
export function pledgeSignedSql(memberId: SQL | typeof members.id = members.id): SQL {
  return sql`exists (
    select 1 from sign_requests sr
    where sr.member_id = ${memberId}
      and sr.status = 'signed'
      and sr.signed_at is not null
      and sr.voided_at is null
      and sr.doc_kind in (${sql.join(
        PLEDGE_DOC_KINDS.map((k) => sql`${k}`),
        sql`, `,
      )})
  )`;
}

/** public = true and a signed pledge. Use in every public members query. */
export function publicListingWhere(): SQL {
  return and(eq(members.public, true), pledgeSignedSql(members.id))!;
}

export type RosterMember = {
  id: string;
  name: string;
  trade: string;
  areas: string[];
  yearsInTrade: number;
  bio: string;
  featured: boolean;
  photo: string | null;
  /** True for the fictional seed rows, so pages can label them. */
  sample: boolean;
};

export function toRosterMember(m: typeof members.$inferSelect): RosterMember {
  return {
    id: m.id,
    name: m.name,
    trade: m.trade,
    areas: m.areas,
    yearsInTrade: m.yearsInTrade,
    bio: m.bio,
    featured: m.featured,
    photo: m.photoKey ? `/api/files/members/${m.photoKey.replace(/^members\//, '')}` : null,
    sample: Boolean(m.legacyId),
  };
}

/** Everyone on the public roster, read at request time (no rebuild needed after a signature). */
export async function listRosterMembers(): Promise<RosterMember[]> {
  const rows = await db()
    .select()
    .from(members)
    .where(publicListingWhere())
    .orderBy(asc(members.trade), asc(members.name));
  return rows.map(toRosterMember);
}
