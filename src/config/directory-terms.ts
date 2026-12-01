import { createHash } from 'node:crypto';

/**
 * Everything a visitor reads before the directory opens: Greg's statement, the
 * gate text, and the affirmations. Server-only (node:crypto): the page passes
 * the text to the gate island as props.
 *
 * DIRECTORY_TERMS_VERSION is a hash of the gate text and every affirmation.
 * Change a word and every visitor sees the gate again, and the affirmations
 * table records which wording each visitor agreed to.
 */

/* ------------------------------------------------------------------ intro */
export const DIRECTORY_INTRO: string[] = [
  'As Catholics, we believe that the marketplace is not separate from the moral life of society. Indeed, it is one of the surest places it is lived out every day, when men and women go to work. This directory is the Guild\'s roster of Catholic tradesmen who have taken its Ethical Pledge. It exists for two reasons: so that families, parishes, schools, and others the Guild serves can find tradesmen open to charitable and discounted work, and to make visible the Church\'s teaching on the dignity of work.',
  "More specifically, we aim to strengthen the Catholic community by advancing the Church's social teaching along four principles.",
];

export const DIRECTORY_PRINCIPLES: { title: string; body: string[] }[] = [
  {
    title: 'The common good',
    body: [
      'Economic activity should contribute to the conditions in which individuals, families, and communities can morally flourish in harmony, based on a Catholic understanding.',
    ],
  },
  {
    title: 'Solidarity',
    body: [
      'We have responsibilities toward one another. We are not merely independent economic actors pursuing our own interests. Locally based Catholic businesses and clients of shared values are more likely to view their clients not as customers, but as fathers and mothers, husbands and wives, and fellow sisters and brothers in Christ. We ask Catholic tradesmen and the community alike: "Are you your brother\'s keeper?"',
    ],
  },
  {
    title: 'Subsidiarity',
    body: [
      'A well-ordered society needs businesses that may act in accordance with their state in life, respective towards their role in society. Small, family-owned, and local work promotes the common good in its very nature, and it is how skills are passed down to the next generation.',
    ],
  },
  {
    title: 'The dignity of work',
    body: [
      'Work is not simply a means of making money. It is a human vocation through which people serve their families and society. Work was ordered towards man in the Book of Genesis as a gift that God bestowed on man, in order to participate in His creative work.',
    ],
  },
];

export const DIRECTORY_INTRO_CLOSING =
  "These principles are articulated in the Vatican's Compendium of the Social Doctrine of the Church and the Catechism, particularly paragraphs 2426–2436. The Compendium recognizes the social function of businesses and describes them as communities of persons, not merely collections of capital and commercial interests.";

export const DIRECTORY_CITATION =
  'Compendium of the Social Doctrine of the Church and the Catechism of the Catholic Church, nos. 2426–2436.';

/* ------------------------------------------------------------------- gate */
export const GATE_HEADING = 'For directory access, please read and affirm the following';

export const GATE_TEXT: string[] = [
  'As such, the Guild has done its part in promoting the common good of the Catholic community by organizing a directory of practising Catholic tradesmen who have taken its Ethical Pledge to live out their faith in their work, their businesses, their families, and their communities. Many are open to charitable or discounted work for those the Guild serves.',
  'The primary function of this directory is not to incur private benefit to any individual, business, or organization. The intent is to strengthen our Catholic community. As a potential participant in this community, please read and affirm the following below.',
];

export type Affirmation = { id: string; text: string };

/**
 * The affirmations, in order. Nobody is asked whether they are Catholic: the
 * directory is open to anyone who reads and affirms these.
 */
export const AFFIRMATIONS: Affirmation[] = [
  {
    id: 'readAgree',
    text: 'I have read and agree with the aforementioned content relevant to these affirmations.',
  },
  {
    id: 'commonGood',
    text: 'My primary intent is not merely shopping for the best price or services, but supporting the common good and the Church\'s teaching on the dignity of work.',
  },
  {
    id: 'notShopping',
    text: 'I am not using this directory to shop for the lowest price or to compare services. I understand it lists Catholic tradesmen who share the Guild\'s values, and that the Guild does not recommend or guarantee anyone or take part in any agreement I make.',
  },
  {
    id: 'goodFaith',
    text: 'I intend to act in good faith, transparency, reason, and understanding, and to be a good steward toward any tradesman I work with.',
  },
  {
    id: 'noEmployment',
    text: 'I am fully aware that the St. Joseph the Worker Guild does not employ, supervise, negotiate with, guarantee the work and quality thereof, formally endorse, or warranty any tradesman who might appear on this directory.',
  },
  {
    id: 'betweenUs',
    text: 'I am fully aware that the business practices, risks, services, and terms of agreement are solely between the tradesman and myself.',
  },
  {
    id: 'noLiability',
    text: 'I am fully aware that the St. Joseph the Worker Guild is in no way, shape, or form liable for any occurrence that might happen as a result of hiring a contractor from its directory.',
  },
  {
    id: 'pledgeNotGuarantee',
    text: 'I am fully aware that the ethical pledge does not act as a legal or implied guarantee of any particular standard, and that the pledge is merely taken in good faith.',
  },
];

export const AFFIRMATION_IDS = AFFIRMATIONS.map((a) => a.id);

export const ETHICAL_PLEDGE_URL = '/documents/ethical-pledge';

/** Everything the visitor affirms, as one string. Its hash is the terms version. */
export function termsText(): string {
  return [
    GATE_HEADING,
    ...GATE_TEXT,
    ...AFFIRMATIONS.map((a) => a.text),
  ].join('\n');
}

export const DIRECTORY_TERMS_VERSION = createHash('sha256')
  .update(termsText())
  .digest('hex')
  .slice(0, 16);
