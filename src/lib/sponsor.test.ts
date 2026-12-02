import { describe, expect, it } from 'vitest';
import {
  addPeriod,
  extendedSponsorUntil,
  formatSponsorDate,
  isIsoDate,
  meetsSponsorMinimum,
  SPONSOR_INVITE_LINE,
  sponsorState,
  sponsorStateLabel,
  sponsorThankYouNote,
} from './sponsor';

describe('sponsor minimum', () => {
  it('is $25 for a month and $200 for a year', () => {
    expect(meetsSponsorMinimum(2500, 'month')).toBe(true);
    expect(meetsSponsorMinimum(2499, 'month')).toBe(false);
    expect(meetsSponsorMinimum(20000, 'year')).toBe(true);
    expect(meetsSponsorMinimum(19999, 'year')).toBe(false);
    // A $25 gift marked yearly does not make a yearly sponsor.
    expect(meetsSponsorMinimum(2500, 'year')).toBe(false);
  });
});

describe('addPeriod', () => {
  it('adds a month or a year', () => {
    expect(addPeriod('2026-12-01', 'month')).toBe('2027-01-01');
    expect(addPeriod('2026-12-15', 'year')).toBe('2027-12-15');
    expect(addPeriod('2027-03-10', 'month')).toBe('2027-04-10');
  });
  it('falls back to the last day of a short month', () => {
    expect(addPeriod('2027-01-31', 'month')).toBe('2027-02-28');
    expect(addPeriod('2028-01-31', 'month')).toBe('2028-02-29');
    expect(addPeriod('2028-02-29', 'year')).toBe('2029-02-28');
  });
});

describe('extendedSponsorUntil', () => {
  const today = '2026-12-01';
  it('counts from today when there is no current sponsorship', () => {
    expect(extendedSponsorUntil({ current: null, today, amountCents: 2500, period: 'month' })).toBe(
      '2027-01-01',
    );
    expect(
      extendedSponsorUntil({ current: '2026-10-01', today, amountCents: 20000, period: 'year' }),
    ).toBe('2027-12-01');
  });
  it('counts from the current end date when it is later than today', () => {
    expect(
      extendedSponsorUntil({ current: '2027-03-01', today, amountCents: 2500, period: 'month' }),
    ).toBe('2027-04-01');
  });
  it('counts from the end of the grace period when that is latest', () => {
    expect(
      extendedSponsorUntil({ current: null, grace: '2027-01-31', today, amountCents: 2500, period: 'month' }),
    ).toBe('2027-02-28');
    expect(
      extendedSponsorUntil({
        current: '2027-03-01',
        grace: '2027-01-31',
        today,
        amountCents: 20000,
        period: 'year',
      }),
    ).toBe('2028-03-01');
    expect(
      extendedSponsorUntil({ current: null, grace: '2026-11-30', today, amountCents: 2500, period: 'month' }),
    ).toBe('2027-01-01');
  });
  it('extends nothing below the minimum', () => {
    expect(
      extendedSponsorUntil({ current: '2027-03-01', today, amountCents: 2000, period: 'month' }),
    ).toBeNull();
    expect(extendedSponsorUntil({ current: null, today, amountCents: 15000, period: 'year' })).toBeNull();
  });
});

describe('sponsorState', () => {
  const today = '2026-12-01';
  it('is a sponsor while sponsor_until is today or later', () => {
    expect(sponsorState({ sponsorUntil: '2026-12-01' }, today)).toEqual({
      kind: 'sponsor',
      until: '2026-12-01',
    });
    expect(sponsorState({ sponsorUntil: '2026-11-30' }, today).kind).toBe('none');
  });
  it('uses the grace date like sponsor_until', () => {
    expect(sponsorState({ sponsorGraceUntil: '2027-01-31' }, today)).toEqual({
      kind: 'grace',
      until: '2027-01-31',
    });
    expect(sponsorState({ sponsorGraceUntil: '2027-01-31' }, '2027-02-01').kind).toBe('none');
  });
  it('prefers a current sponsorship over the grace date', () => {
    expect(
      sponsorState({ sponsorUntil: '2027-03-01', sponsorGraceUntil: '2027-01-31' }, today).kind,
    ).toBe('sponsor');
  });
  it('labels each state', () => {
    expect(sponsorStateLabel({ kind: 'sponsor', until: '2027-03-01' })).toBe(
      'Sponsor through Mar 1, 2027',
    );
    expect(sponsorStateLabel({ kind: 'grace', until: '2027-01-31' })).toBe(
      'Grace period through Jan 31, 2027',
    );
    expect(sponsorStateLabel({ kind: 'none', lapsedOn: null })).toBe('Not a sponsor');
  });
});

describe('dates', () => {
  it('formats without a time zone shift', () => {
    expect(formatSponsorDate('2027-01-01')).toBe('Jan 1, 2027');
    expect(formatSponsorDate('2027-01-01', true)).toBe('January 1, 2027');
  });
  it('checks real calendar dates', () => {
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('12/01/2026')).toBe(false);
  });
});

describe('wording', () => {
  const banned = /payment|\bfee\b|price|subscription|advertis|hire|trusted|recommended/i;
  it('the invitation line says donation and nothing else', () => {
    expect(SPONSOR_INVITE_LINE).toBe(
      'Pledged tradesmen may become sponsors of the Guild with a donation of $25 a month or $200 a year. The Guild thanks its sponsors by name on its sponsors page.',
    );
    expect(SPONSOR_INVITE_LINE).not.toMatch(banned);
    expect(SPONSOR_INVITE_LINE).not.toMatch(/—/);
  });
  it('the thank-you note follows Draft A and is not a receipt', () => {
    const note = sponsorThankYouNote({
      donorName: 'John Sampleton',
      amountCents: 2500,
      period: 'month',
      receivedAt: '2026-12-01',
      method: 'check',
      signerName: 'Greg',
      signerOffice: 'President',
    });
    expect(note).toMatch(/^Dear John Sampleton,/);
    expect(note).toMatch(/monthly donation of \$25, received on December 1, 2026 by check/);
    expect(note).toMatch(/is not a tax receipt/);
    expect(note).toMatch(/It is not an advertisement or an endorsement\./);
    expect(note).toMatch(/Greg, President$/);
    expect(note).not.toMatch(/payment|\bfee\b|tax-deductible|—/i);
    const yearly = sponsorThankYouNote({
      donorName: '',
      amountCents: 20000,
      period: 'year',
      receivedAt: '2026-12-01',
      method: 'cash',
    });
    expect(yearly).toMatch(/your donation of \$200, received on December 1, 2026 by cash/);
    expect(yearly).toMatch(/^Dear ______,/);
  });
});
