import { describe, expect, it } from 'vitest';
import { guildToday, insuranceStatus, insuredMemberIds, isInsured } from './insurance';

const TODAY = '2026-11-29';
const doc = (o: Partial<{ kind: string; status: string; expiresOn: string | null }> = {}) => ({
  kind: 'insurance',
  status: 'verified',
  expiresOn: '2027-06-30',
  ...o,
});

describe('isInsured', () => {
  it('is true for approved proof of insurance that has not expired', () => {
    expect(isInsured([doc()], TODAY)).toBe(true);
  });
  it('still counts on the day the policy expires', () => {
    expect(isInsured([doc({ expiresOn: TODAY })], TODAY)).toBe(true);
  });
  it('is false once the policy has expired', () => {
    expect(isInsured([doc({ expiresOn: '2026-11-28' })], TODAY)).toBe(false);
  });
  it('is false while waiting for review, or when not approved', () => {
    expect(isInsured([doc({ status: 'pending' })], TODAY)).toBe(false);
    expect(isInsured([doc({ status: 'rejected' })], TODAY)).toBe(false);
  });
  it('is false for an approved copy with no expiration date', () => {
    expect(isInsured([doc({ expiresOn: null })], TODAY)).toBe(false);
  });
  it('ignores other kinds of documents', () => {
    expect(isInsured([doc({ kind: 'license' })], TODAY)).toBe(false);
  });
  it('one good copy is enough, even beside an expired or rejected one', () => {
    expect(
      isInsured([doc({ expiresOn: '2025-01-01' }), doc({ status: 'rejected' }), doc()], TODAY),
    ).toBe(true);
  });
});

describe('insuranceStatus', () => {
  it('uses the four words the tradesman sees', () => {
    expect(insuranceStatus(doc({ status: 'pending' }), TODAY)).toBe('pending');
    expect(insuranceStatus(doc(), TODAY)).toBe('approved');
    expect(insuranceStatus(doc({ status: 'rejected' }), TODAY)).toBe('rejected');
    expect(insuranceStatus(doc({ expiresOn: '2026-01-01' }), TODAY)).toBe('expired');
  });
});

describe('insuredMemberIds', () => {
  it('returns each insured tradesman once, and nobody else', () => {
    const ids = insuredMemberIds(
      [
        { ownerId: 'a', ...doc() },
        { ownerId: 'a', ...doc({ expiresOn: '2028-01-01' }) },
        { ownerId: 'b', ...doc({ expiresOn: '2026-11-01' }) },
        { ownerId: 'c', ...doc({ status: 'pending' }) },
      ],
      TODAY,
    );
    expect(ids).toEqual(['a']);
  });
});

describe('guildToday', () => {
  it('uses the St. Louis calendar date', () => {
    // 3 a.m. UTC on Nov 30 is still Nov 29 in St. Louis.
    expect(guildToday(new Date('2026-11-30T03:00:00Z'))).toBe('2026-11-29');
  });
});
