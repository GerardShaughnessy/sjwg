import { describe, expect, it } from 'vitest';
import { rsvpNewsOptIn, rsvpsCsv, type RsvpRow } from './christmas';
import { formSchemas } from '@/server/schemas';
import { subscriberOptIn } from '@/server/db/queries/subscribers';

const row = (o: Partial<RsvpRow> = {}): RsvpRow => ({
  name: 'Pat Smith',
  email: 'pat@example.com',
  phone: '3145550100',
  attending: 'yes',
  adults: 2,
  children: 1,
  newsOptIn: true,
  at: new Date('2026-12-01T15:00:00Z'),
  ...o,
});

describe('RSVP news opt-in', () => {
  const base = {
    name: 'Pat',
    email: 'pat@example.com',
    phone: '3145550100',
    attending: 'no',
  };
  it('is unticked unless the form sends true', () => {
    const r = formSchemas.rsvp.safeParse(base);
    expect(r.success && r.data.newsOptIn).toBe(false);
    const t = formSchemas.rsvp.safeParse({ ...base, newsOptIn: true });
    expect(t.success && t.data.newsOptIn).toBe(true);
  });
  it('says "Not asked" for RSVPs from before the box', () => {
    expect(rsvpNewsOptIn(null)).toMatch(/^Not asked/);
    expect(rsvpNewsOptIn(true)).toBe('Yes');
    expect(rsvpNewsOptIn(false)).toBe('No');
  });
});

describe('rsvpsCsv', () => {
  it('has the columns officers asked for', () => {
    const [head, first] = rsvpsCsv([row()]).split('\r\n');
    expect(head).toBe(
      'name,email,phone,answer,party_size,adults,children,rsvp_date,news_opt_in',
    );
    expect(first).toBe('Pat Smith,pat@example.com,3145550100,Yes,3,2,1,2026-12-01,Yes');
  });
  it('defuses spreadsheet formulas', () => {
    const csv = rsvpsCsv([row({ name: '=HYPERLINK("x")', attending: 'no', adults: 0, children: 0 })]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain(',No,0,');
  });
});

describe('subscriberOptIn', () => {
  it('tells a ticked box from an RSVP added by notice', () => {
    expect(subscriberOptIn({ source: 'christmas-rsvp', optedInAt: '2026-12-01T00:00:00Z' })).toMatch(
      /^Opted in/,
    );
    expect(subscriberOptIn({ source: 'christmas-rsvp', optedInAt: null })).toMatch(/^Not opted in/);
    expect(subscriberOptIn({ source: 'footer', optedInAt: null })).toBe('Signed up on the site');
  });
});
