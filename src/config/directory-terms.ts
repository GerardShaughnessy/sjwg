/**
 * Greg's statement that stood under "Why the Guild keeps this roster" on the
 * old tradesmen roster (/request#tradesmen). The roster became the sponsors
 * page in December 2026 and this statement was taken off the public site,
 * because it gives the list a find-a-tradesman purpose (sponsorship review,
 * Section 5.1). Kept here, unused, for history; the principles may return as
 * teaching on About or the pledge page.
 *
 * The roster's heading, intro, disclaimer and one-box gate text, with the
 * terms hash, were removed with the gate; they are in git history.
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
      'We have responsibilities toward one another. We are not merely independent economic actors pursuing our own interests. We ask Catholic tradesmen and the community alike: "Are you your brother\'s keeper?"',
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
