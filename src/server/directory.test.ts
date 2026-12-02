import { describe, expect, it } from 'vitest';
import {
  mayGoPublic,
  memberUpdateSchema,
  profileUpdateSchema,
  requestedContactDisplay,
} from './directory';
import * as terms from '@/config/directory-terms';
import {
  SPONSORS_DISCLAIMER,
  SPONSORS_DONATE_LINE,
  SPONSORS_EMPTY,
  SPONSORS_HEADING,
  SPONSORS_INTRO,
} from '@/config/sponsors';

describe('retired roster text (kept for history only)', () => {
  it('keeps Greg\'s full statement, unused', () => {
    expect(terms.DIRECTORY_INTRO.length).toBe(2);
    expect(terms.DIRECTORY_PRINCIPLES.map((p) => p.title)).toEqual([
      'The common good',
      'Solidarity',
      'Subsidiarity',
      'The dignity of work',
    ]);
  });
  it('no longer has a gate, an affirmation, or a terms version', () => {
    const keys = Object.keys(terms);
    for (const k of ['ROSTER_AFFIRMATION', 'ROSTER_DISCLAIMER', 'ROSTER_HEADING', 'DIRECTORY_TERMS_VERSION'])
      expect(keys).not.toContain(k);
  });
});

describe('sponsors page copy', () => {
  const all = [SPONSORS_HEADING, SPONSORS_INTRO, SPONSORS_DISCLAIMER, SPONSORS_EMPTY, SPONSORS_DONATE_LINE];
  it('uses the review wording exactly', () => {
    expect(SPONSORS_HEADING).toBe('Our Sponsors');
    expect(SPONSORS_INTRO).toBe(
      "The tradesmen and businesses listed here are sponsors of St. Joseph the Worker Guild. Their gifts help fund the Guild's charitable work.",
    );
    expect(SPONSORS_DISCLAIMER).toMatch(/^This page is an acknowledgment of sponsors\. It is not a directory, an advertisement, or a referral service\./);
    expect(SPONSORS_EMPTY).toBe('Sponsors will be listed here.');
  });
  it('has no soliciting words and no em dashes', () => {
    for (const t of all) {
      expect(t).not.toMatch(/\bhire\b|trusted|\brecommended\b|find a tradesman|get listed|be seen|grow your business|payment|\bfees?\b|price/i);
      expect(t).not.toContain('\u2014');
    }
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
