import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRAND_KIT_INTRO, BRAND_RULES, BRAND_SECTIONS } from './brand-kit';

const pub = (href: string) => join(process.cwd(), 'public', href);

describe('brand kit', () => {
  const items = BRAND_SECTIONS.flatMap((s) => s.items);

  it('every file and preview exists in public/', () => {
    const missing = items
      .flatMap((i) => [...i.files.map((f) => f.href), ...(i.preview ? [i.preview] : [])])
      .filter((h) => !existsSync(pub(h)));
    expect(missing).toEqual([]);
  });

  it('every file lives under /brand-kit/', () => {
    for (const i of items)
      for (const f of i.files) expect(f.href.startsWith('/brand-kit/')).toBe(true);
  });

  it('no retired wording in the kit text', () => {
    const text = JSON.stringify(BRAND_SECTIONS).toLowerCase();
    expect(text).not.toMatch(/directory|need a tradesman|hire/);
    expect(JSON.stringify(BRAND_SECTIONS) + BRAND_KIT_INTRO + BRAND_RULES.join(' ')).not.toMatch(
      /—/,
    );
  });
});
