import { createHash } from 'node:crypto';

/**
 * The roster of pledged tradesmen on the Request Help page (/request#tradesmen):
 * its heading, the disclaimer, the one affirmation a visitor ticks before the
 * list opens, and Greg's full statement (shown folded under "Why the Guild
 * keeps this roster"). Server-only (node:crypto): the page passes the text to
 * the roster island as props.
 *
 * DIRECTORY_TERMS_VERSION is a hash of the affirmation and the disclaimer.
 * Change a word and every visitor ticks the box again, and the affirmations
 * table records which wording each visitor agreed to. (Older rows carry the
 * hash of the earlier eight-box gate, which is in git history.)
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

/* ----------------------------------------------------------------- roster */
export const ROSTER_HEADING = 'Tradesmen Who Serve With Us';

export const ROSTER_INTRO =
  'We are proud of these Catholic tradesmen who have signed our Ethical Pledge and are open to helping build up our community, often through charitable or discounted work for those we serve.';

/** Plain and short. Shown above the list, before and after the box is ticked. */
export const ROSTER_DISCLAIMER: string[] = [
  'The Guild does not employ, supervise, recommend, or guarantee any tradesman listed here, and it is not part of any agreement you make with one. The scope, the price, and the quality of the work are between you and the tradesman.',
  'The Guild charges no fees and takes no commission, from the tradesmen or from you. Check licenses, insurance, and references as you would for anyone.',
];

/** The one box a visitor ticks before the roster opens. */
export const ROSTER_AFFIRMATION =
  "I understand this is a roster of pledged Catholic tradesmen, not a marketplace. I'm not shopping for the lowest price, and the Guild doesn't recommend or guarantee anyone or take part in any agreement I make.";

export const ETHICAL_PLEDGE_URL = '/documents/ethical-pledge';

/** Everything the visitor affirms, as one string. Its hash is the terms version. */
export function termsText(): string {
  return [ROSTER_AFFIRMATION, ...ROSTER_DISCLAIMER].join('\n');
}

export const DIRECTORY_TERMS_VERSION = createHash('sha256')
  .update(termsText())
  .digest('hex')
  .slice(0, 16);
