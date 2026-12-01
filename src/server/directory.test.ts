import { describe, expect, it } from 'vitest';
import {
  affirmSchema,
  chicagoToday,
  isNearToday,
  mayGoPublic,
  memberUpdateSchema,
  profileUpdateSchema,
  requestedContactDisplay,
} from './directory';
import * as terms from '@/config/directory-terms';
import {
  AFFIRMATIONS,
  AFFIRMATION_IDS,
  DIRECTORY_TERMS_VERSION,
  termsText,
} from '@/config/directory-terms';

const allTrue = Object.fromEntries(AFFIRMATION_IDS.map((id) => [id, true]));
const good = {
  fullName: 'Mary Smith',
  email: 'Mary@Example.com',
  signedDate: chicagoToday(),
  affirm: allTrue,
};

describe('affirmSchema', () => {
  it('accepts a complete affirmation', () => {
    const r = affirmSchema.safeParse(good);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.email).toBe('mary@example.com');
  });

  it('requires every box', () => {
    for (const id of AFFIRMATION_IDS) {
      const r = affirmSchema.safeParse({ ...good, affirm: { ...allTrue, [id]: false } });
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues[0].path).toEqual(['affirm', id]);
    }
    expect(affirmSchema.safeParse({ ...good, affirm: {} }).success).toBe(false);
  });

  it('never asks whether the visitor is Catholic', () => {
    // Nothing about Catholic status is required.
    expect(affirmSchema.safeParse(good).success).toBe(true);
    // An older page that still sends the old answers is accepted, and they are dropped.
    for (const old of [
      { catholic: 'catholic', alignmentNote: '' },
      { catholic: 'not-catholic', alignmentNote: '' },
      { catholic: 'not-catholic', alignmentNote: 'x'.repeat(5000) },
    ]) {
      const r = affirmSchema.safeParse({ ...good, ...old });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data).not.toHaveProperty('catholic');
        expect(r.data).not.toHaveProperty('alignmentNote');
        expect(r.data.fullName).toBe('Mary Smith');
        expect(r.data.email).toBe('mary@example.com');
      }
    }
  });

  it('requires a name and a valid email', () => {
    expect(affirmSchema.safeParse({ ...good, fullName: '  ' }).success).toBe(false);
    expect(affirmSchema.safeParse({ ...good, email: 'nope' }).success).toBe(false);
  });

  it('accepts dates within two days of today only', () => {
    const now = new Date('2026-11-21T18:00:00Z');
    expect(isNearToday('2026-11-21', now)).toBe(true);
    expect(isNearToday('2026-11-19', now)).toBe(true);
    expect(isNearToday('2026-11-23', now)).toBe(true);
    expect(isNearToday('2026-11-18', now)).toBe(false);
    expect(isNearToday('2026-11-24', now)).toBe(false);
    expect(isNearToday('2026-02-30', now)).toBe(false);
    expect(isNearToday('11/21/2026', now)).toBe(false);
  });

  it('uses the Chicago date, not UTC', () => {
    // 03:00 UTC on the 22nd is still the 21st in St. Louis.
    expect(chicagoToday(new Date('2026-11-22T03:00:00Z'))).toBe('2026-11-21');
  });
});

describe('DIRECTORY_TERMS_VERSION', () => {
  it('is 16 hex characters', () => {
    expect(DIRECTORY_TERMS_VERSION).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('directory terms', () => {
  it('no longer ask for Catholic status', () => {
    const text = termsText();
    expect(text).not.toMatch(/I am (not )?a (baptized|confirmed)/);
    expect(text).not.toContain('Please state how you');
    expect(Object.keys(terms)).not.toContain('CATHOLIC_STATUS');
  });
  it('include the price-shopping affirmation, right after the common good one', () => {
    const ids = AFFIRMATIONS.map((a) => a.id);
    expect(ids.indexOf('notShopping')).toBe(ids.indexOf('commonGood') + 1);
    expect(AFFIRMATIONS.find((a) => a.id === 'notShopping')?.text).toBe(
      "I am not using this directory to shop for the lowest price or to compare services. I understand it lists Catholic tradesmen who share the Guild's values, and that the Guild does not recommend or guarantee anyone or take part in any agreement I make.",
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('mayGoPublic (H1: a tradesman cannot publish without the pledge)', () => {
  const base = { wasPublic: false, wantsPublic: true, isOfficer: false, pledgeSigned: false };
  it('refuses a tradesman going public without a signed pledge', () => {
    expect(mayGoPublic(base)).toBe(false);
  });
  it('allows going public once the pledge is signed', () => {
    expect(mayGoPublic({ ...base, pledgeSigned: true })).toBe(true);
  });
  it('always allows turning it private or staying private', () => {
    expect(mayGoPublic({ ...base, wantsPublic: false })).toBe(true);
    expect(mayGoPublic({ ...base, wasPublic: true, wantsPublic: false })).toBe(true);
  });
  it('leaves an entry that is already public alone', () => {
    expect(mayGoPublic({ ...base, wasPublic: true })).toBe(true);
  });
  it('does not hold back an officer', () => {
    expect(mayGoPublic({ ...base, isOfficer: true })).toBe(true);
  });
});

describe('contact choice on a profile save', () => {
  it('uses the new choice when sent', () => {
    expect(requestedContactDisplay({ contactDisplay: 'phone' })).toBe('phone');
    expect(requestedContactDisplay({ contactDisplay: 'email', showContact: true })).toBe('email');
  });
  it('maps the old yes or no from older pages', () => {
    expect(requestedContactDisplay({ showContact: true })).toBe('both');
    expect(requestedContactDisplay({ showContact: false })).toBe('none');
  });
  it('leaves it alone when neither is sent', () => {
    expect(requestedContactDisplay({})).toBeUndefined();
  });
  it('only accepts the four choices', () => {
    const shape = profileUpdateSchema.shape.contactDisplay;
    for (const d of ['phone', 'email', 'both', 'none'])
      expect(shape.safeParse(d).success).toBe(true);
    expect(shape.safeParse('fax').success).toBe(false);
  });
  it("never lets an officer's save change it", () => {
    const shape = memberUpdateSchema.shape;
    expect(shape.contactDisplay.parse('both')).toBeUndefined();
    expect(shape.showContact.parse(true)).toBeUndefined();
  });
});
