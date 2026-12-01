/**
 * Single place for site-wide constants. Everything that a real launch will
 * change lives here so nothing is buried in a component.
 */
export const SITE_NAME = 'St. Joseph the Worker Guild';
export const SITE_SHORT = 'SJWG';
export const SITE_DESCRIPTION =
  'A community of Catholic tradesmen and tradeswomen at St. Mary of Victories in St. Louis, offering formation, charitable help for tradesmen and those in need, and mentoring for the trades.';
/**
 * The public "Insured" badge on roster cards and the My listing preview. Off
 * until the attorney rules on it. While off, the public roster response leaves
 * out insurance status entirely. Uploads, Admin review, and portal statuses
 * work either way. Set to true to bring the badge back.
 */
export const SHOW_INSURED_BADGE = false;

export const PARISH_NAME = 'Saint Mary of Victories Catholic Church';
export const PARISH_CITY = 'St. Louis, Missouri';
/** Confirmed 2026-09-22 against the parish listing. */
export const PARISH_STREET = '744 S Third St';
export const PARISH_ZIP = '63102';
export const PARISH_PHONE = '(314) 231-8101';
export const PARISH_WEBSITE = 'https://smov.info';

/**
 * Where and when the Guild gathers each month. The one source for the Get
 * Involved schedule, the home page, the Events page lede, and the portal's
 * event templates. Times are Central, 24-hour "HH:MM". The print proofs in
 * public/print-proofs-7k3q are static HTML and are kept in step by hand.
 */
export const MEETING_PLACE = {
  name: 'St. Mary of Victories Catholic Church',
  street: '744 S. Third St.',
  area: 'Downtown St. Louis',
  room: 'church hall',
} as const;
/** "St. Mary of Victories Catholic Church, 744 S. Third St., Downtown St. Louis (church hall)" */
export const MEETING_PLACE_LINE = `${MEETING_PLACE.name}, ${MEETING_PLACE.street}, ${MEETING_PLACE.area} (${MEETING_PLACE.room})`;

export type Gathering = {
  title: string;
  /** "first Thursday" */
  day: string;
  /** nth weekday of the month (weekday: 0 = Sunday ... 6 = Saturday) */
  nth: number;
  weekday: number;
  startTime: string;
  endTime: string;
};

export const GATHERINGS = {
  meeting: {
    title: 'Guild Meeting',
    day: 'first Thursday',
    nth: 1,
    weekday: 4,
    startTime: '19:00',
    endTime: '20:30',
  },
  holyHour: {
    title: 'Holy Hour',
    day: 'third Thursday',
    nth: 3,
    weekday: 4,
    startTime: '18:30',
    endTime: '19:30',
  },
} as const satisfies Record<string, Gathering>;

/** "18:30" to "6:30 PM". */
export function formatClock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** "third Thursday, 6:30 PM" */
export function gatheringWhen(g: Gathering): string {
  return `${g.day}, ${formatClock(g.startTime)}`;
}

/**
 * The give form lives on the donate page. The button there creates a Stripe
 * Checkout session on the server; no processor keys reach the browser.
 */
export const DONATE_URL = '/donate#give';

/**
 * The funds a gift can go to. The one list behind the checkout route (which
 * accepts nothing else) and the officers' manual entry form.
 */
export const DONATION_FUNDS = [
  { key: 'general', label: 'General' },
  { key: 'parish-repairs', label: 'Parish repair days' },
  { key: 'medical', label: 'Medical assistance' },
  { key: 'hardship', label: 'Emergency home maintenance' },
  { key: 'education', label: 'Trades education' },
] as const;
export const DONATION_FUND_KEYS = DONATION_FUNDS.map((f) => f.key) as [
  (typeof DONATION_FUNDS)[number]['key'],
  ...(typeof DONATION_FUNDS)[number]['key'][],
];

/**
 * Giving levels, in cents. The one list behind the donate page, the give
 * form, the Stripe checkout route, receipts, and the giving_tiers seed.
 *
 * `goodsOrServices` is true when a level gives the donor something of value
 * (a book or a handmade token). Those are quid pro quo gifts: an accountant
 * must set their fair market value (giving_tiers.fmv_cents) before formal
 * receipts go out. A level whose only benefit is prayer or recognition gives
 * no goods or services, so its receipt goes out in full right away. No level
 * offers labor, repairs, or other services. See DONOR-SYSTEM-OPTIONS.md.
 */
export const GIVING_LEVELS = [
  {
    key: 'master',
    name: 'Master',
    minCents: 2_000_000,
    amount: '$20,000 and up',
    goodsOrServices: true,
    benefits: [
      'Named, with a special intention, at our Masses and holy hours.',
      'A copy of Fr. Calloway\u2019s Consecration to St. Joseph.',
      'A handmade token of thanks from Guild tradesmen; your receipt states its value.',
      'Invitations to all public Guild events.',
    ],
  },
  {
    key: 'foreman',
    name: 'Foreman',
    minCents: 500_000,
    amount: '$5,000 and up',
    goodsOrServices: true,
    benefits: [
      'Named, with a special intention, at our Masses and holy hours.',
      'A copy of Consecration to St. Joseph.',
      'A handmade token of thanks from Guild tradesmen; your receipt states its value.',
      'Invitations to all public Guild events.',
    ],
  },
  {
    key: 'journeyman',
    name: 'Journeyman',
    minCents: 100_000,
    amount: '$1,000 and up',
    goodsOrServices: true,
    benefits: [
      'Named, with a special intention, at our Masses and holy hours.',
      'A copy of Consecration to St. Joseph.',
      'Invitations to all public Guild events.',
    ],
  },
  {
    key: 'apprentice',
    name: 'Apprentice',
    minCents: 50_000,
    amount: '$500 and up',
    goodsOrServices: true,
    benefits: [
      'Named, with a special intention, at our Masses and holy hours.',
      'A copy of Consecration to St. Joseph.',
    ],
  },
  {
    key: 'pre-apprentice',
    name: 'Pre-apprentice',
    minCents: 2_500,
    amount: '$25 and up',
    goodsOrServices: false,
    benefits: ['Named in the prayer intentions at our Masses and holy hours.'],
  },
] as const;

export type GivingLevelKey = (typeof GIVING_LEVELS)[number]['key'];

/**
 * Facts that have not been supplied. Each has the real fact needed (`text`)
 * and fake stand-in copy (`sample`) so the mockup reads as finished. Rendered
 * through <Tk /> with a dotted underline and data-tk so every one is auditable.
 * All samples are fictional and listed in CONTENT-TODO.md.
 */
/** Confirmed facts (November 2026). Update TAX_STATUS at incorporation, at Form 1023 filing, and at the IRS letter. */
export const TAX_STATUS =
  'St. Joseph the Worker Guild is forming as a Missouri nonprofit corporation and will apply to the IRS for recognition as a 501(c)(3) public charity. Until then, gifts are received by Saint Mary of Victories for the Guild\u2019s charitable work.';
export const MAILING_ADDRESS = '5732 Mardel Ave, St. Louis, MO 63109';

export const TK = {
  mailingAddress: {
    text: 'mailing address for the Guild',
    sample: '5732 Mardel Ave, St. Louis, MO 63109',
  },
  taxStatus: {
    text: 'tax status line: update when the EIN arrives and again when the 501(c)(3) determination letter arrives (expected 1 to 5 months from September 2026)',
    sample:
      'St. Joseph the Worker Guild is forming as a Missouri nonprofit corporation and will apply to the IRS for recognition as a 501(c)(3) public charity. Until then, gifts are received by Saint Mary of Victories for the Guild\u2019s charitable work.',
  },
  phone: { text: 'Guild phone number', sample: '(636) 288-7002' },
  email: { text: 'Guild email address', sample: 'hello@sjwg.org' },
  responseCommitment: {
    text: 'what actually happens after a request comes in, and how fast',
    sample:
      'A Guild volunteer reads new requests every day. You will get a call within two business days. If you said no heat, no water, no power, or not safe, someone calls the same day.',
  },
  serviceArea: {
    text: 'does the Guild have a service area boundary?',
    sample:
      'The Guild serves St. Louis City and County, St. Charles County, the nearby parts of Jefferson and Franklin counties, and the Illinois communities near the river. If you are farther out, send it anyway and we will try to refer you.',
  },
  promoVideo: { text: 'promo video file and poster still', sample: 'Promo video coming soon.' },
  partnershipContact: {
    text: 'who handles partnership inquiries',
    sample: 'Partnership inquiries go to the Guild president, Greg Miller.',
  },
  legalName: { text: 'legal name for checks', sample: 'St. Joseph the Worker Guild' },
  leadership: {
    text: 'board and officer names, and the chaplain',
    sample:
      'Greg Miller, president. Sam Naumann, vice president. Angela Miller, secretary. Michael Cross, treasurer.',
  },
  whoReplies: {
    text: 'who replies to contact and volunteer messages, and how fast',
    sample: 'A Guild officer replies within two business days.',
  },
  volunteerRoles: {
    text: 'volunteer roles and who coordinates them',
    sample:
      'Work-day crews, procession setup, and the Christmas party kitchen. The secretary coordinates volunteers.',
  },
  fundingGoalPeriod: {
    text: 'confirm whether $60,000 is the first-year or first-six-months goal; the Case for Support and the decks differ',
    sample: 'first year',
  },
  onlineGiving: {
    text: 'donation processor and hosted giving URL; see DONOR-SYSTEM-OPTIONS.md',
    sample: 'Online giving opens soon. Until then, give by check or in person.',
  },
  giftInPerson: {
    text: 'who to hand a gift to at a Mass or event',
    sample: 'Hand it to any Guild officer, or to the usher at a Guild Mass.',
  },
  consentCases: {
    text: 'written consent before either member case is attributed',
    sample: 'Names withheld at the members\u2019 request.',
  },
} as const;
