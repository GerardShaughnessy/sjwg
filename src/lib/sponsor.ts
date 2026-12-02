/**
 * The sponsor model (Gerard and Greg, Dec 1, 2026), as pure rules shared by
 * the server, the portal islands and the tests. No database here.
 *
 * - A pledged tradesman is an active sponsor while sponsor_until (or, for
 *   those listed before the change, sponsor_grace_until) is today or later,
 *   in Guild time (America/Chicago).
 * - A recorded sponsor donation of at least $25 for a month, or $200 for a
 *   year, extends sponsor_until by that period, counted from the latest of
 *   today, the current sponsor_until and sponsor_grace_until (so a donation
 *   made during the grace period counts after the grace ends). Below the
 *   minimum the donation is recorded and nothing is extended.
 *
 * Wording: always "donation" or "monthly donation". Never "payment", "fee",
 * "price" or "subscription" in anything a person reads.
 */

export const SPONSOR_MIN_CENTS = { month: 2500, year: 20000 } as const;
export type SponsorPeriod = keyof typeof SPONSOR_MIN_CENTS;
export const SPONSOR_PERIODS: SponsorPeriod[] = ['month', 'year'];

/** The one grace date, set once by migration 0020. */
export const SPONSOR_GRACE_UNTIL = '2027-01-31';

/** The only invitation the site makes (review, Section 3). No other pitch. */
export const SPONSOR_INVITE_LINE =
  "Pledged tradesmen may become sponsors of the Guild with a donation of $25 a month or $200 a year. The Guild thanks its sponsors by name on its sponsors page.";

export const PERIOD_LABELS: Record<SponsorPeriod, string> = {
  month: 'Monthly',
  year: 'Yearly',
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(v: unknown): v is string {
  if (typeof v !== 'string' || !ISO.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function meetsSponsorMinimum(amountCents: number, period: SponsorPeriod): boolean {
  return Number.isFinite(amountCents) && amountCents >= SPONSOR_MIN_CENTS[period];
}

/**
 * One month or one year after a YYYY-MM-DD date. A day that does not exist in
 * the target month falls back to that month's last day (Jan 31 + 1 month is
 * Feb 28 or 29).
 */
export function addPeriod(date: string, period: SponsorPeriod): string {
  const [y, m, d] = date.split('-').map(Number);
  const ty = period === 'year' ? y + 1 : m === 12 ? y + 1 : y;
  const tm = period === 'year' ? m : m === 12 ? 1 : m + 1;
  const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  const day = Math.min(d, last);
  return `${ty}-${String(tm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The later of two YYYY-MM-DD dates (null counts as never). */
export function laterDate(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a >= b ? a : b;
}

/**
 * The new sponsor_until after a sponsor donation, or null when the donation is
 * below the minimum for its period (record it, extend nothing).
 */
export function extendedSponsorUntil(o: {
  current: string | null | undefined;
  /** sponsor_grace_until: a donation during the grace period starts when it ends. */
  grace?: string | null;
  today: string;
  amountCents: number;
  period: SponsorPeriod;
}): string | null {
  if (!meetsSponsorMinimum(o.amountCents, o.period)) return null;
  const base = laterDate(laterDate(o.today, o.current), o.grace) ?? o.today;
  return addPeriod(base, o.period);
}

export type SponsorState =
  | { kind: 'sponsor'; until: string }
  | { kind: 'grace'; until: string }
  | { kind: 'none'; lapsedOn: string | null };

/** Where a tradesman stands today. A current sponsorship wins over the grace date. */
export function sponsorState(
  m: { sponsorUntil?: string | null; sponsorGraceUntil?: string | null },
  today: string,
): SponsorState {
  if (m.sponsorUntil && m.sponsorUntil >= today) return { kind: 'sponsor', until: m.sponsorUntil };
  if (m.sponsorGraceUntil && m.sponsorGraceUntil >= today)
    return { kind: 'grace', until: m.sponsorGraceUntil };
  return { kind: 'none', lapsedOn: laterDate(m.sponsorUntil, m.sponsorGraceUntil) };
}

export function isActiveSponsor(
  m: { sponsorUntil?: string | null; sponsorGraceUntil?: string | null },
  today: string,
): boolean {
  return sponsorState(m, today).kind !== 'none';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "Mar 1, 2027" from "2027-03-01", with no time zone shift. */
export function formatSponsorDate(iso: string, long = false): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${(long ? MONTHS_LONG : MONTHS)[m - 1]} ${d}, ${y}`;
}

/** "Sponsor through Mar 1, 2027", "Grace period through Jan 31, 2027", or "Not a sponsor". */
export function sponsorStateLabel(s: SponsorState): string {
  if (s.kind === 'sponsor') return `Sponsor through ${formatSponsorDate(s.until)}`;
  if (s.kind === 'grace') return `Grace period through ${formatSponsorDate(s.until)}`;
  return 'Not a sponsor';
}

export function dollars(cents: number): string {
  const n = cents / 100;
  return `$${Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Draft A from the sponsorship review (Section 4): the Guild's thank-you while
 * gifts go through the parish. It is not a tax receipt and is never sent
 * automatically: the officer copies it, checks it, and sends it.
 */
export function sponsorThankYouNote(o: {
  donorName: string;
  amountCents: number;
  period: SponsorPeriod;
  receivedAt: string;
  method: 'check' | 'cash';
  signerName?: string;
  signerOffice?: string;
}): string {
  const gift =
    o.period === 'month'
      ? `monthly donation of ${dollars(o.amountCents)}`
      : `donation of ${dollars(o.amountCents)}`;
  return [
    `Dear ${o.donorName || '______'},`,
    '',
    `Thank you for your ${gift}, received on ${formatSponsorDate(o.receivedAt, true)} by ${o.method}, to support the work of St. Joseph the Worker Guild.`,
    '',
    'While the Guild awaits recognition as a 501(c)(3) organization, gifts for its work are received by St. Mary of Victories Catholic Church. Your gift was made to the parish. This note is our thanks and is not a tax receipt. Please keep the receipt or giving statement you receive from St. Mary of Victories, and ask your tax advisor about deductibility.',
    '',
    'In thanks, the Guild lists you among its sponsors on its website. The listing is an acknowledgment of your gift. It is not an advertisement or an endorsement.',
    '',
    "With gratitude, and St. Joseph's prayers,",
    `${o.signerName || '______'}, ${o.signerOffice || '[office]'}`,
  ].join('\n');
}

/**
 * The public URL for an approved business logo. Keys are stored as
 * "member-logos/<memberId>/<hash>.<ext>"; the file route adds the prefix back
 * and serves only keys an officer approved.
 */
export function memberLogoUrl(approvedKey: string | null | undefined): string | null {
  return approvedKey ? `/api/files/member-logos/${approvedKey.replace(/^member-logos\//, '')}` : null;
}
