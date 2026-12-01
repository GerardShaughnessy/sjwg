import { describe, expect, it } from 'vitest';
import { EVENT_TEMPLATES, nextDate } from './event-templates';
import { formatClock } from './site';

const t = (k: string) => EVENT_TEMPLATES.find((x) => x.key === k)!;
const oct8 = new Date('2026-10-08T15:00:00Z');

describe('event template dates', () => {
  it('finds the next first and third Thursday', () => {
    expect(nextDate(t('meeting'), oct8)).toBe('2026-11-05');
    expect(nextDate(t('holy_hour'), oct8)).toBe('2026-10-15');
    expect(nextDate(t('holy_hour'), new Date('2026-10-16T15:00:00Z'))).toBe('2026-11-19');
  });
  it('finds the third Sunday, the December party, May 1, and the next Saturday', () => {
    expect(nextDate(t('mass'), oct8)).toBe('2026-10-18');
    expect(nextDate(t('christmas'), oct8)).toBe('2026-12-20');
    expect(nextDate(t('procession'), oct8)).toBe('2027-05-01');
    expect(nextDate(t('workday'), oct8)).toBe('2026-10-10');
  });
  it('leaves the retreat for the officer to pick', () => {
    expect(nextDate(t('retreat'), oct8)).toBeNull();
  });
});

describe('regular gathering times', () => {
  it('keeps the Guild Meeting at 7:00 PM and the Holy Hour at 6:30 PM', () => {
    expect(t('meeting').startTime).toBe('19:00');
    expect(t('meeting').label).toBe('Guild Meeting (first Thursday, 7:00 PM)');
    expect(t('holy_hour').startTime).toBe('18:30');
    expect(t('holy_hour').endTime).toBe('19:30');
    expect(t('holy_hour').label).toBe('Guild Holy Hour (third Thursday, 6:30 PM)');
  });
  it('formats clock times', () => {
    expect(formatClock('18:30')).toBe('6:30 PM');
    expect(formatClock('19:00')).toBe('7:00 PM');
    expect(formatClock('00:05')).toBe('12:05 AM');
    expect(formatClock('12:00')).toBe('12:00 PM');
  });
});
