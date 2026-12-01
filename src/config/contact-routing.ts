/**
 * Who gets each website message. Every message is also copied to the shared
 * hello@ inbox so nothing is lost when someone is away. Change an address or a
 * topic here; the contact form's dropdown is built from CONTACT_TOPICS.
 */
export const INBOX = {
  hello: 'hello@sjwg.org',
  greg: 'greg@sjwg.org',
  michael: 'michael@sjwg.org',
  secretary: 'secretary@sjwg.org',
} as const;

export const CONTACT_TOPICS = [
  { label: 'Events or the Christmas party', to: [INBOX.michael] },
  { label: 'Donations and giving', to: [INBOX.michael, INBOX.greg, INBOX.secretary] },
  { label: 'Joining, volunteering, or the directory', to: [INBOX.greg] },
  { label: 'Parishes and partnerships', to: [INBOX.greg] },
  { label: 'Guild meetings and Holy Hours', to: [INBOX.greg] },
  { label: 'Calendar, records, or a general question', to: [INBOX.secretary] },
  { label: 'Something else', to: [] },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]['label'];
export const CONTACT_TOPIC_LABELS = CONTACT_TOPICS.map((t) => t.label) as [
  ContactTopic,
  ...ContactTopic[],
];

/**
 * The Get Involved form's "What is your question about?" dropdown. The page
 * builds its options from this list and the server accepts nothing else.
 */
export const INVOLVEMENT_TOPICS = [
  { key: 'question', label: 'A question about the Guild', to: [INBOX.greg] },
  { key: 'pledge', label: 'Taking the Pledge and serving with the Guild', to: [INBOX.greg] },
  { key: 'volunteer', label: 'Volunteering at Guild events', to: [INBOX.greg] },
  { key: 'charity', label: 'Charity work when the Guild asks', to: [INBOX.greg] },
  { key: 'gatherings', label: 'Holy Hours and meetings', to: [INBOX.greg] },
  { key: 'mentoring', label: 'Mentoring or learning a trade', to: [INBOX.greg] },
  { key: 'partner', label: 'Partnering (parish, school, or organization)', to: [INBOX.greg] },
  {
    key: 'give',
    label: 'Donating or sponsoring',
    to: [INBOX.michael, INBOX.greg, INBOX.secretary],
  },
  { key: 'other', label: 'Something else', to: [INBOX.greg] },
] as const;

/**
 * ?topic=<key> on /get-involved preselects a topic, so a link like
 * /get-involved?topic=pledge#ask opens the form ready to send.
 */
export const INVOLVEMENT_TOPIC_BY_KEY: Record<string, string> = Object.fromEntries(
  INVOLVEMENT_TOPICS.map((t) => [t.key, t.label]),
);

export type InvolvementTopic = (typeof INVOLVEMENT_TOPICS)[number]['label'];
export const INVOLVEMENT_TOPIC_LABELS = INVOLVEMENT_TOPICS.map((t) => t.label) as [
  InvolvementTopic,
  ...InvolvementTopic[],
];

/** Other website messages, by form kind. */
const BY_KIND: Record<string, readonly string[]> = {
  partner: [INBOX.greg],
  membership: [INBOX.greg],
  interest: [INBOX.greg],
  rsvp: [INBOX.michael],
  donation: [INBOX.michael, INBOX.greg, INBOX.secretary],
  /** Request Help applications for the Guild's charity aid. */
  aid: [INBOX.greg, INBOX.michael],
};

/** Recipients for a message: the topic's or kind's people, plus hello@, no duplicates. */
export function recipientsFor(kind: string, topic?: string): string[] {
  const people =
    kind === 'contact'
      ? (CONTACT_TOPICS.find((t) => t.label === topic)?.to ?? [])
      : kind === 'membership'
        ? (INVOLVEMENT_TOPICS.find((t) => t.label === topic)?.to ?? BY_KIND.membership)
        : (BY_KIND[kind] ?? []);
  return [...new Set<string>([...people, INBOX.hello])];
}
