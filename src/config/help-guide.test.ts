import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  helpAudiencesFor,
  helpSectionsFor,
  helpMarkdown,
  whoDoesWhat,
  whoDoesWhatDoc,
} from './help-guide';

const base = {
  role: 'member' as const,
  siteAdmin: false,
  director: false,
  vendor: false,
};
const ids = (s: Parameters<typeof helpSectionsFor>[0]) => helpSectionsFor(s).map((x) => x.id);

describe('help guide sections by role', () => {
  it('a tradesman sees the portal basics, the tradesman sections and who to ask', () => {
    expect(ids(base)).toEqual(['basics', 'tradesmen', 'who']);
  });

  it('a vendor sees the same as a tradesman', () => {
    expect(ids({ ...base, vendor: true })).toEqual(['basics', 'tradesmen', 'who']);
  });

  it('a director who is not an officer also sees the board section', () => {
    expect(ids({ ...base, director: true })).toEqual(['basics', 'tradesmen', 'board', 'who']);
  });

  it('an officer sees the tradesman and officer sections, and the board section', () => {
    expect(ids({ ...base, role: 'admin' })).toEqual([
      'basics',
      'tradesmen',
      'officers',
      'board',
      'who',
    ]);
  });

  it('the Admin sees everything', () => {
    expect(ids({ ...base, role: 'admin', siteAdmin: true })).toEqual([
      'basics',
      'tradesmen',
      'officers',
      'board',
      'admin',
      'who',
    ]);
    expect(helpAudiencesFor({ ...base, role: 'admin', siteAdmin: true })).toContain('admin');
  });

  it('a non-officer never gets the Admin flag through siteAdmin alone', () => {
    expect(ids({ ...base, siteAdmin: true })).not.toContain('admin');
  });
});

describe('help guide content', () => {
  it('has unique topic ids within each section and no em dashes', () => {
    for (const s of helpSectionsFor({ ...base, role: 'admin', siteAdmin: true })) {
      const tids = s.topics.map((t) => t.id);
      expect(new Set(tids).size).toBe(tids.length);
    }
    expect(helpMarkdown()).not.toMatch(/—/);
  });

  it('every screenshot points into /help/ and has alt text', () => {
    for (const s of helpSectionsFor({ ...base, role: 'admin', siteAdmin: true }))
      for (const t of s.topics)
        if (t.shot) {
          expect(t.shot.src).toMatch(/^\/help\/[\w-]+\.png$/);
          expect(t.shot.alt.length).toBeGreaterThan(10);
          const file = `public${t.shot.src}`;
          expect(existsSync(file), file).toBe(true);
          expect(statSync(file).size).toBeLessThan(250 * 1024);
        }
  });

  it('matches officers to roles by title, and the Admin by the Admin flag', () => {
    const rows = whoDoesWhat([
      { name: 'Pat Example', title: 'Executive Director', siteAdmin: true, service: '' },
      { name: 'Lee Sample', title: 'Executive Assistant', siteAdmin: false, service: '' },
      { name: 'Site Person', title: '', siteAdmin: true, service: 'Website' },
    ]);
    const by = Object.fromEntries(rows.map((r) => [r.role, r.names]));
    expect(by['Executive Director']).toEqual(['Pat Example']);
    expect(by['Executive Assistant']).toEqual(['Lee Sample']);
    // A titled Admin is matched by title, so the Executive Director is not listed twice.
    expect(by['Admin']).toEqual(['Site Person']);
  });

  it('the Markdown has a header for every section', () => {
    const md = helpMarkdown();
    for (const s of helpSectionsFor({ ...base, role: 'admin', siteAdmin: true }))
      expect(md).toContain(`## ${s.title}`);
  });

  it('both Docs end with Questions for Greg, each with an Answer line', () => {
    for (const md of [helpMarkdown(), whoDoesWhatDoc()]) {
      const tail = md.slice(md.indexOf('## Questions for Greg'));
      expect(md.indexOf('## Questions for Greg')).toBeGreaterThan(0);
      expect(tail).not.toMatch(/\n## (?!Questions)/);
      const asked = (tail.match(/^\*\*\d+\.\*\* /gm) ?? []).length;
      expect(asked).toBeGreaterThan(5);
      expect((tail.match(/Answer:/g) ?? []).length).toBe(
        (tail.match(/^\*\*\d+\.\*\* /gm) ?? []).length,
      );
    }
  });
});
