import { describe, expect, it } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import { shuffled, sponsorListingWhere, toSponsorListing } from './roster';

describe('sponsorListingWhere (public, pledged, and an active sponsor)', () => {
  const { sql, params } = new PgDialect().sqlToQuery(sponsorListingWhere('2026-12-01'));
  it('needs a public entry and a signed, not voided pledge or packet', () => {
    expect(sql).toMatch(/"members"\."public" = \$1/);
    expect(sql).toMatch(/exists \(/);
    expect(sql).toMatch(/sr\.status = 'signed'/);
    expect(sql).toMatch(/sr\.voided_at is null/);
    expect(params).toEqual(expect.arrayContaining([true, 'listing-packet', 'ethical-pledge']));
  });
  it('needs sponsor_until or the grace date on or after today', () => {
    expect(sql).toMatch(/"members"\."sponsor_until" >= \$\d+/);
    expect(sql).toMatch(/"members"\."sponsor_grace_until" >= \$\d+/);
    expect(sql).toMatch(/ or /);
    expect(params.filter((p) => p === '2026-12-01')).toHaveLength(2);
  });
});

describe('toSponsorListing', () => {
  const row = {
    id: 'm1',
    name: 'John Sampleton',
    businessName: ' Sampleton Plumbing ',
    trade: 'Plumbing',
    logoApprovedKey: 'member-logos/m1/abcd1234.png',
    contactDisplay: 'phone' as const,
    publicPhone: '',
    publicEmail: 'shop@example.com',
    privatePhone: '314-555-0100',
    privateEmail: 'john@example.com',
    legacyId: null,
  };
  it('shows only the chosen contact and the approved logo', () => {
    expect(toSponsorListing(row)).toEqual({
      id: 'm1',
      name: 'John Sampleton',
      businessName: 'Sampleton Plumbing',
      trade: 'Plumbing',
      logo: '/api/files/member-logos/m1/abcd1234.png',
      phone: '314-555-0100',
      email: '',
      sample: false,
    });
  });
  it('shows no contact when the tradesman chose none', () => {
    const l = toSponsorListing({ ...row, contactDisplay: 'none', logoApprovedKey: null });
    expect(l.phone).toBe('');
    expect(l.email).toBe('');
    expect(l.logo).toBeNull();
  });
  it('never carries directory extras', () => {
    expect(Object.keys(toSponsorListing(row)).sort()).toEqual(
      ['businessName', 'email', 'id', 'logo', 'name', 'phone', 'sample', 'trade'].sort(),
    );
  });
});

describe('shuffled', () => {
  it('keeps every item and does not change the input', () => {
    const list = [1, 2, 3, 4, 5];
    const out = shuffled(list, () => 0);
    expect(out.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(list).toEqual([1, 2, 3, 4, 5]);
  });
});
