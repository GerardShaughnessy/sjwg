import { and, asc, eq, gte, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../client';
import { members } from '../schema';
import { PLEDGE_DOC_KINDS } from '../../agreement-rules';
import { guildToday } from '@/lib/insurance';
import { directoryContactFor, toContactDisplay } from '@/lib/contact';
import { memberLogoUrl } from '@/lib/sponsor';

/**
 * A signed Ethical Pledge, alone or in the listing packet, in any version,
 * not voided. Same rule as pledgeCountsForPublishing (agreement-rules.ts) and
 * pledgeSignedMemberIds (esign.ts), in SQL.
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

/**
 * An active sponsor on `today` (YYYY-MM-DD, Guild time): sponsor_until is
 * today or later, or the one-time grace date (sponsor_grace_until) is. The
 * same rule as sponsorState in src/lib/sponsor.ts.
 */
export function activeSponsorSql(today: string): SQL {
  return or(gte(members.sponsorUntil, today), gte(members.sponsorGraceUntil, today))!;
}

/**
 * THE public rule, used by every public members query (the sponsors page, the
 * build-time members collection, and anything else that shows a tradesman to
 * the public): the entry is public (he chose to be shown), he has a signed,
 * not voided Ethical Pledge, AND he is an active sponsor today.
 */
export function sponsorListingWhere(today: string = guildToday()): SQL {
  return and(eq(members.public, true), pledgeSignedSql(members.id), activeSponsorSql(today))!;
}

export type RosterMember = {
  id: string;
  name: string;
  trade: string;
  areas: string[];
  yearsInTrade: number;
  bio: string;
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
    photo: m.photoKey ? `/api/files/members/${m.photoKey.replace(/^members\//, '')}` : null,
    sample: Boolean(m.legacyId),
  };
}

/** Everyone the public rule shows, for the build-time members collection. */
export async function listRosterMembers(): Promise<RosterMember[]> {
  const rows = await db()
    .select()
    .from(members)
    .where(sponsorListingWhere())
    .orderBy(asc(members.trade), asc(members.name));
  return rows.map(toRosterMember);
}

/**
 * One acknowledgment on /sponsors. Only these fields ever leave the server:
 * name, business name, trade, the approved logo, and the contact the
 * tradesman chose (phone, email, both, or none).
 */
export type SponsorListing = {
  id: string;
  name: string;
  businessName: string;
  trade: string;
  logo: string | null;
  phone: string;
  email: string;
  /** True for the fictional sample rows on the dev database. */
  sample: boolean;
};

export function toSponsorListing(
  m: Pick<
    typeof members.$inferSelect,
    | 'id'
    | 'name'
    | 'businessName'
    | 'trade'
    | 'logoApprovedKey'
    | 'contactDisplay'
    | 'publicPhone'
    | 'publicEmail'
    | 'privatePhone'
    | 'privateEmail'
    | 'legacyId'
  >,
): SponsorListing {
  const { phone, email } = directoryContactFor(toContactDisplay(m.contactDisplay), m);
  return {
    id: m.id,
    name: m.name,
    businessName: m.businessName.trim(),
    trade: m.trade,
    logo: memberLogoUrl(m.logoApprovedKey),
    phone,
    email,
    sample: Boolean(m.legacyId),
  };
}

/** Fisher-Yates with a fresh random order on every call: no one is ever first by rule. */
export function shuffled<T>(list: T[], rand: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Every sponsor the public rule shows today, in random order. Read at request time. */
export async function listSponsors(now = new Date()): Promise<SponsorListing[]> {
  const rows = await db()
    .select({
      id: members.id,
      name: members.name,
      businessName: members.businessName,
      trade: members.trade,
      logoApprovedKey: members.logoApprovedKey,
      contactDisplay: members.contactDisplay,
      publicPhone: members.publicPhone,
      publicEmail: members.publicEmail,
      privatePhone: members.privatePhone,
      privateEmail: members.privateEmail,
      legacyId: members.legacyId,
    })
    .from(members)
    .where(sponsorListingWhere(guildToday(now)));
  return shuffled(rows.map(toSponsorListing));
}
