import { describe, expect, it } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import { publicListingWhere } from './roster';

describe('publicListingWhere (listed only after signing the pledge)', () => {
  it('needs a public entry and a signed, not voided pledge or packet', () => {
    const { sql, params } = new PgDialect().sqlToQuery(publicListingWhere());
    expect(sql).toMatch(/"members"\."public" = \$1/);
    expect(sql).toMatch(/exists \(/);
    expect(sql).toMatch(/sr\.status = 'signed'/);
    expect(sql).toMatch(/sr\.voided_at is null/);
    expect(params).toEqual(expect.arrayContaining([true, 'listing-packet', 'ethical-pledge']));
  });
});
