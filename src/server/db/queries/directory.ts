import { and, eq } from 'drizzle-orm';
import { db } from '../client';
import { documents } from '../schema';
import { guildToday, isInsured } from '@/lib/insurance';

/*
 * The public directory (filters, the message relay, the gate, the Insured
 * badge) was retired for the sponsors page (Dec 2026). Public reads now go
 * through listSponsors and sponsorListingWhere in ./roster.ts. The
 * directory_messages and directory_affirmations tables are kept, unused.
 */

/** Whether one tradesman is insured today, for the officer and his own portal views. */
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
