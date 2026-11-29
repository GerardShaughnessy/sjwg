/**
 * Proof of general liability insurance, and the "Insured" badge it earns.
 * Pure and safe for islands: no database, no clock. Callers pass `today` as a
 * St. Louis calendar date (YYYY-MM-DD), so a policy is good through the end
 * of the day it expires.
 */

export const INSURANCE_LABEL = 'Proof of insurance (general liability)';
export const INSURED_BADGE = 'Insured';
export const INSURED_HINT = 'Proof of general liability insurance reviewed by the Guild';

export interface InsuranceDocLite {
  kind: string;
  status: string;
  expiresOn: string | null;
}

export type InsuranceStatus = 'pending' | 'approved' | 'rejected' | 'expired';

export const INSURANCE_STATUS_LABEL: Record<InsuranceStatus, string> = {
  pending: 'Waiting for review',
  approved: 'Approved',
  rejected: 'Not approved',
  expired: 'Expired',
};

/** Today on the Guild's clock (St. Louis), as YYYY-MM-DD. */
export function guildToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Where one insurance document stands, as the tradesman and the Admins see it. */
export function insuranceStatus(d: InsuranceDocLite, today: string): InsuranceStatus {
  if (d.status === 'rejected') return 'rejected';
  if (d.expiresOn && d.expiresOn < today) return 'expired';
  return d.status === 'verified' ? 'approved' : 'pending';
}

/**
 * True when one of these documents is approved proof of insurance with an
 * expiration date that has not passed. An approved copy without a date does
 * not count: the Guild cannot say it is still in force.
 */
export function isInsured(docs: readonly InsuranceDocLite[], today: string): boolean {
  return docs.some(
    (d) =>
      d.kind === 'insurance' &&
      d.status === 'verified' &&
      Boolean(d.expiresOn) &&
      insuranceStatus(d, today) === 'approved',
  );
}

/** The ids of the tradesmen who are insured today, from rows of their documents. */
export function insuredMemberIds(
  rows: readonly (InsuranceDocLite & { ownerId: string })[],
  today: string,
): string[] {
  const out = new Set<string>();
  for (const r of rows) if (isInsured([r], today)) out.add(r.ownerId);
  return [...out];
}
