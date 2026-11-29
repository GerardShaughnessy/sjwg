import { describe, expect, it } from 'vitest';
import { GIVING_LEVELS } from '@/config/site';
import { decideReceipt, tierForAmount, tierForReceipt } from './receipts';

describe('tierForAmount', () => {
  it('picks the highest level reached', () => {
    expect(tierForAmount(2_500)?.key).toBe('pre-apprentice');
    expect(tierForAmount(49_999)?.key).toBe('pre-apprentice');
    expect(tierForAmount(50_000)?.key).toBe('apprentice');
    expect(tierForAmount(2_000_000)?.key).toBe('master');
    expect(tierForAmount(1_000)).toBeNull();
  });
});

describe('decideReceipt', () => {
  it('gives a full receipt when nothing is received in return', () => {
    const d = decideReceipt(10_000, null);
    expect(d.kind).toBe('full');
    if (d.kind === 'full') expect(d.deductibleCents).toBe(10_000);
  });
  it('holds the receipt when benefits have no fair market value yet', () => {
    const d = decideReceipt(2_000_000, {
      key: 'master',
      name: 'Master',
      benefits: ['A crucifix'],
      fmvCents: null,
    });
    expect(d.kind).toBe('pending_review');
  });
  it('subtracts the fair market value once it is set', () => {
    const d = decideReceipt(500_000, {
      key: 'foreman',
      name: 'Foreman',
      benefits: ['Key holder', 'Repair'],
      fmvCents: 25_000,
    });
    expect(d.kind).toBe('full');
    if (d.kind === 'full') {
      expect(d.deductibleCents).toBe(475_000);
      expect(d.fmvCents).toBe(25_000);
    }
  });
  it('never reports a negative deductible amount', () => {
    const d = decideReceipt(1_000, { key: 'x', name: 'X', benefits: ['Thing'], fmvCents: 5_000 });
    if (d.kind === 'full') expect(d.deductibleCents).toBe(0);
  });
});

describe('prayer-only levels give no goods or services', () => {
  const row = (key: string) => ({ key, name: key, benefits: ['stale text'], fmvCents: null });

  it('the Pre-apprentice receipt goes out in full, not held for a value review', () => {
    const d = decideReceipt(10_000, tierForReceipt('pre-apprentice', row('pre-apprentice')));
    expect(d.kind).toBe('full');
    if (d.kind === 'full') {
      expect(d.deductibleCents).toBe(10_000);
      expect(d.fmvCents).toBe(0);
      expect(d.benefits).toEqual([]);
    }
  });

  it('a gift that only reaches Pre-apprentice by amount is not held either', () => {
    const level = tierForAmount(30_000);
    expect(level?.key).toBe('pre-apprentice');
    expect(decideReceipt(30_000, tierForReceipt(level!.key, null)).kind).toBe('full');
  });

  it('levels with a book or a token are still held until the value is set', () => {
    for (const key of ['apprentice', 'journeyman', 'foreman', 'master']) {
      expect(decideReceipt(2_000_000, tierForReceipt(key, row(key))).kind).toBe('pending_review');
      // Even with no giving_tiers row seeded.
      expect(decideReceipt(2_000_000, tierForReceipt(key, null)).kind).toBe('pending_review');
    }
  });

  it('uses the config benefits and name, and the fair market value from the row', () => {
    const t = tierForReceipt('foreman', { ...row('foreman'), fmvCents: 4_000 });
    expect(t?.name).toBe('Foreman');
    expect(t?.benefits).toEqual(GIVING_LEVELS.find((g) => g.key === 'foreman')!.benefits);
    expect(t?.fmvCents).toBe(4_000);
  });

  it('only prayer or recognition levels are marked as giving nothing in return', () => {
    for (const g of GIVING_LEVELS) {
      const intangible = g.benefits.every((b) => /prayer|named|invitation/i.test(b));
      expect(g.goodsOrServices).toBe(!intangible);
    }
  });

  it('no level offers labor, repairs, or other services', () => {
    const all = GIVING_LEVELS.flatMap((g) => g.benefits).join(' ');
    expect(all).not.toMatch(/repair|plumbing|pro bono|labor|hours of|at your home/i);
  });
});
