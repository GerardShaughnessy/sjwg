import { describe, expect, it } from 'vitest';
import {
  affirmSchema,
  mayGoPublic,
  memberUpdateSchema,
  profileUpdateSchema,
  requestedContactDisplay,
} from './directory';
import * as terms from '@/config/directory-terms';
import {
  DIRECTORY_TERMS_VERSION,
  ROSTER_AFFIRMATION,
  ROSTER_DISCLAIMER,
  termsText,
} from '@/config/directory-terms';

describe('affirmSchema (the roster\'s one box)', () => {
  it('accepts the ticked box, with no name, email, or date', () => {
    const r = affirmSchema.safeParse({ understood: true });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toEqual({ understood: true });
  });

  it('refuses an unticked or missing box', () => {
    for (const bad of [{}, { understood: false }, { understood: 'yes' }]) {
      const r = affirmSchema.safeParse(bad);
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues[0].path).toEqual(['understood']);
    }
  });

  it('drops anything an older page still sends (name, email, Catholic status)', () => {
    const r = affirmSchema.safeParse({
      understood: true,
      fullName: 'Mary Smith',
      email: 'mary@example.com',
      catholic: 'catholic',
      affirm: { readAgree: true },
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toEqual({ understood: true });
  });
});

describe('DIRECTORY_TERMS_VERSION', () => {
  it('is 16 hex characters', () => {
    expect(DIRECTORY_TERMS_VERSION).toMatch(/^[0-9a-f]{16}$/);
  });
  it('covers the one affirmation and the disclaimer', () => {
    const text = termsText();
    expect(text).toContain(ROSTER_AFFIRMATION);
    for (const d of ROSTER_DISCLAIMER) expect(text).toContain(d);
  });
});

describe('roster terms', () => {
  it('never ask for Catholic status, and the old eight-box gate is gone', () => {
    const text = termsText();
    expect(text).not.toMatch(/I am (not )?a (baptized|confirmed)/);
    expect(Object.keys(terms)).not.toContain('CATHOLIC_STATUS');
    expect(Object.keys(terms)).not.toContain('AFFIRMATIONS');
  });
  it('say it is a roster, not a marketplace, and the Guild takes no part in agreements', () => {
    expect(ROSTER_AFFIRMATION).toMatch(/not a marketplace/);
    expect(ROSTER_AFFIRMATION).toMatch(/doesn't recommend or guarantee anyone/);
    expect(ROSTER_DISCLAIMER.join(' ')).toMatch(/does not employ, supervise, recommend, or guarantee/);
  });
  it('keep Greg\'s full statement', () => {
    expect(terms.DIRECTORY_INTRO.length).toBe(2);
    expect(terms.DIRECTORY_PRINCIPLES.map((p) => p.title)).toEqual([
      'The common good',
      'Solidarity',
      'Subsidiarity',
      'The dignity of work',
    ]);
  });
  it('use no em dashes', () => {
    for (const t of [terms.ROSTER_HEADING, terms.ROSTER_INTRO, ROSTER_AFFIRMATION, ...ROSTER_DISCLAIMER])
      expect(t).not.toContain('\u2014');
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
