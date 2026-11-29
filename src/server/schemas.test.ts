import { describe, expect, it } from 'vitest';
import { formSchemas, issuesToFields, requestAnswersSchema, sponsorSchema } from './schemas';

const good = {
  trade: 'Plumbing',
  tradeSlug: 'plumbing',
  description: 'Water heater is leaking from the bottom and the floor is wet.',
  urgency: 'getting-worse',
  zip: '63118',
  neighborhood: '',
  contact: { name: 'Sam', phone: '(314) 555-0147', email: '', bestTime: 'Evenings' },
};

describe('requestAnswersSchema', () => {
  it('accepts a complete request', () => {
    expect(requestAnswersSchema.safeParse(good).success).toBe(true);
  });
  it('requires a phone or an email, not both', () => {
    const r = requestAnswersSchema.safeParse({ ...good, contact: { ...good.contact, phone: '' } });
    expect(r.success).toBe(false);
    if (!r.success)
      expect(issuesToFields(r.error.issues).fields['contact.phone']).toMatch(
        /phone number or an email/,
      );
    const ok = requestAnswersSchema.safeParse({
      ...good,
      contact: { ...good.contact, phone: '', email: 'sam@example.com' },
    });
    expect(ok.success).toBe(true);
  });
  it('takes an optional member id, and only a real id', () => {
    const id = '7e658453-8c96-4c68-a3e3-d1e6a9e8747c';
    expect(requestAnswersSchema.parse(good).memberId).toBe('');
    expect(requestAnswersSchema.parse({ ...good, memberId: id }).memberId).toBe(id);
    expect(requestAnswersSchema.safeParse({ ...good, memberId: 'nope' }).success).toBe(false);
  });
  it('says what to fix for a bad zip', () => {
    const r = requestAnswersSchema.safeParse({ ...good, zip: '631' });
    expect(r.success).toBe(false);
    if (!r.success) expect(issuesToFields(r.error.issues).fields.zip).toMatch(/Five digits/);
  });
  it('allows a neighborhood instead of a zip', () => {
    expect(
      requestAnswersSchema.safeParse({ ...good, zip: '', neighborhood: 'Dutchtown' }).success,
    ).toBe(true);
  });
});

describe('formSchemas', () => {
  it('drops the honeypot when filled', () => {
    expect(
      formSchemas.contact.safeParse({
        name: 'A',
        email: 'a@b.co',
        topic: 'Something else',
        message: 'hi',
        website: 'spam',
      }).success,
    ).toBe(false);
    expect(
      formSchemas.contact.safeParse({
        name: 'A',
        email: 'a@b.co',
        topic: 'Something else',
        message: 'hi',
        website: '',
      }).success,
    ).toBe(true);
  });
  it('contact needs a known topic', () => {
    expect(
      formSchemas.contact.safeParse({ name: 'A', email: 'a@b.co', message: 'hi' }).success,
    ).toBe(false);
    expect(
      formSchemas.contact.safeParse({ name: 'A', email: 'a@b.co', topic: 'Bogus', message: 'hi' })
        .success,
    ).toBe(false);
  });
  it('membership needs a phone or an email', () => {
    expect(formSchemas.membership.safeParse({ name: 'A', trade: 'Plumbing' }).success).toBe(false);
    expect(
      formSchemas.membership.safeParse({ name: 'A', trade: 'Plumbing', phone: '3145550147' })
        .success,
    ).toBe(true);
  });
});

describe('membership form', () => {
  it('keeps the "which describes you" answer', () => {
    const v = formSchemas.membership.parse({
      name: 'Pat',
      trade: 'Plumbing',
      email: 'pat@example.com',
      status: 'Retired from the trades',
    });
    expect(v.status).toBe('Retired from the trades');
  });
});

describe('christmas rsvp', () => {
  const base = { name: 'Ann', email: 'ann@example.com', attending: 'yes', adults: 2, children: 1 };
  it('needs a phone number', () => {
    expect(formSchemas.rsvp.safeParse(base).success).toBe(false);
    expect(formSchemas.rsvp.safeParse({ ...base, phone: '12' }).success).toBe(false);
    expect(formSchemas.rsvp.safeParse({ ...base, phone: '(314) 555-0147' }).success).toBe(true);
  });
  it('caps one RSVP at 10 people in all', () => {
    const ok = { ...base, phone: '(314) 555-0147' };
    expect(formSchemas.rsvp.safeParse({ ...ok, adults: 6, children: 4 }).success).toBe(true);
    expect(formSchemas.rsvp.safeParse({ ...ok, adults: 6, children: 5 }).success).toBe(false);
    expect(formSchemas.rsvp.safeParse({ ...ok, adults: 11, children: 0 }).success).toBe(false);
  });
});

describe('sponsorSchema url (L3)', () => {
  const base = { name: 'Acme' };
  it('accepts http and https addresses, or none', () => {
    expect(sponsorSchema.safeParse({ ...base, url: 'https://acme.example' }).success).toBe(true);
    expect(sponsorSchema.safeParse({ ...base, url: 'http://acme.example' }).success).toBe(true);
    expect(sponsorSchema.safeParse({ ...base, url: '' }).success).toBe(true);
  });
  it('refuses other schemes', () => {
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,hi',
      'ftp://acme.example',
      'mailto:a@b.co',
    ])
      expect(sponsorSchema.safeParse({ ...base, url }).success, url).toBe(false);
  });
});
