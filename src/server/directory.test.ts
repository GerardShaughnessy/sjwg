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
import { AFFIRMATION_IDS, DIRECTORY_TERMS_VERSION } from '@/config/directory-terms';

const allTrue = Object.fromEntries(AFFIRMATION_IDS.map((id) => [id, true]));
const good = {
  fullName: 'Mary Smith',
  email: 'Mary@Example.com',
  signedDate: chicagoToday(),
  catholic: 'catholic',
  alignmentNote: '',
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

  it('requires a note when not Catholic, under 2000 characters', () => {
    const base = { ...good, catholic: 'not-catholic' };
    expect(affirmSchema.safeParse(base).success).toBe(false);
    expect(affirmSchema.safeParse({ ...base, alignmentNote: 'We share the values.' }).success).toBe(
      true,
    );
    expect(affirmSchema.safeParse({ ...base, alignmentNote: 'x'.repeat(2001) }).success).toBe(
      false,
    );
  });

  it('requires a Catholic status, a name and a valid email', () => {
    expect(affirmSchema.safeParse({ ...good, catholic: '' }).success).toBe(false);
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
