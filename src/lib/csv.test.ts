import { describe, it, expect } from 'vitest';
import { toCsv } from './csv';

describe('toCsv', () => {
  it('writes a header row and quotes fields with commas, quotes, or newlines', () => {
    const out = toCsv([
      { name: 'Sample, Donor', amount: 25, note: 'said "thanks"' },
      { name: 'Plain', amount: 500, note: 'line1\nline2' },
    ]);
    expect(out.split('\r\n')).toEqual([
      'name,amount,note',
      '"Sample, Donor",25,"said ""thanks"""',
      'Plain,500,"line1\nline2"',
    ]);
  });
  it('returns an empty string for no rows', () => {
    expect(toCsv([])).toBe('');
  });
});

describe('toCsv formula injection (L2)', () => {
  it('prefixes cells a spreadsheet would run as a formula', () => {
    const out = toCsv([
      { a: '=HYPERLINK("http://x")', b: '+1', c: '-2', d: '@SUM(A1)', e: '\tx', f: '\rx' },
    ]);
    expect(out.split('\r\n')[1]).toBe(
      `"'=HYPERLINK(""http://x"")",'+1,'-2,'@SUM(A1),'\tx,"'\rx"`,
    );
  });
  it('leaves numbers and ordinary text alone', () => {
    expect(toCsv([{ amount: -25, name: 'Ann - Smith', ok: true }]).split('\r\n')[1]).toBe(
      '-25,Ann - Smith,true',
    );
  });
});
