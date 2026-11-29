import { GIVING_LEVELS } from '@/config/site';

/**
 * IRS substantiation rules, reduced to the cases the Guild meets:
 * - A gift with no goods or services in return gets a full receipt saying so.
 *   That includes a level whose only benefit is prayer or recognition: being
 *   named in prayer intentions is an intangible religious benefit, not goods
 *   or services.
 * - A gift at a level with benefits is a quid pro quo contribution. For gifts
 *   over $75 the receipt must state the fair market value (FMV) of the benefits
 *   and that only the excess is deductible. Until an accountant sets the FMV,
 *   we send a plain thank-you and hold the formal receipt for review.
 */
export interface TierFmv {
  key: string;
  name: string;
  benefits: readonly string[];
  fmvCents: number | null;
  /**
   * False when the level's only benefits are prayer or recognition. Left out,
   * any listed benefit is treated as goods or services.
   */
  goodsOrServices?: boolean;
}

/**
 * The tier facts a receipt needs, from the config (the source of truth for
 * names, benefits, and whether a level gives goods or services) and the
 * giving_tiers row (the accountant's fair market value). Works without the
 * row, so an unseeded table still holds a benefit level's receipt.
 */
export function tierForReceipt(
  key: string | null,
  row: { key: string; name: string; benefits: readonly string[]; fmvCents: number | null } | null,
): TierFmv | null {
  const level = key ? GIVING_LEVELS.find((g) => g.key === key) : undefined;
  if (level)
    return {
      key: level.key,
      name: level.name,
      benefits: level.benefits,
      fmvCents: row?.fmvCents ?? null,
      goodsOrServices: level.goodsOrServices,
    };
  return row
    ? { key: row.key, name: row.name, benefits: row.benefits, fmvCents: row.fmvCents }
    : null;
}

export type ReceiptDecision =
  | { kind: 'full'; deductibleCents: number; fmvCents: 0; benefits: [] }
  | { kind: 'full'; deductibleCents: number; fmvCents: number; benefits: readonly string[] }
  | { kind: 'pending_review'; reason: string; benefits: readonly string[] };

export const QUID_PRO_QUO_THRESHOLD_CENTS = 7_500;

/** Map a Checkout amount to the highest giving level it reaches, unless a tier was chosen. */
export function tierForAmount(amountCents: number): (typeof GIVING_LEVELS)[number] | null {
  return (
    [...GIVING_LEVELS]
      .sort((a, b) => b.minCents - a.minCents)
      .find((g) => amountCents >= g.minCents) ?? null
  );
}

export function decideReceipt(amountCents: number, tier: TierFmv | null): ReceiptDecision {
  if (!tier || tier.benefits.length === 0 || tier.goodsOrServices === false) {
    return { kind: 'full', deductibleCents: amountCents, fmvCents: 0, benefits: [] };
  }
  if (tier.fmvCents === null) {
    return {
      kind: 'pending_review',
      reason: `The ${tier.name} level includes benefits whose fair market value has not been set.`,
      benefits: tier.benefits,
    };
  }
  // Token benefits (insubstantial value) still get a full receipt; the FMV line covers it either way.
  const deductible = Math.max(0, amountCents - tier.fmvCents);
  return {
    kind: 'full',
    deductibleCents: deductible,
    fmvCents: tier.fmvCents,
    benefits: tier.benefits,
  };
}

export const dollars = (cents: number) =>
  (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  });
