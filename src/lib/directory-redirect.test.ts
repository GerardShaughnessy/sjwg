import { describe, expect, it } from 'vitest';
import { directoryRedirectTarget } from './directory-redirect';

describe('directoryRedirectTarget', () => {
  it('sends the bare path to the roster section', () => {
    expect(directoryRedirectTarget('')).toBe('/request#tradesmen');
    expect(directoryRedirectTarget('?')).toBe('/request#tradesmen');
  });
  it('keeps the old filters, before the fragment', () => {
    expect(directoryRedirectTarget('?trade=plumbing&area=south-city')).toBe(
      '/request?trade=plumbing&area=south-city#tradesmen',
    );
  });
  it('drops anything else, and odd values', () => {
    expect(directoryRedirectTarget('?utm_source=card&trade=roofing')).toBe(
      '/request?trade=roofing#tradesmen',
    );
    expect(directoryRedirectTarget('?trade=%3Cscript%3E')).toBe('/request#tradesmen');
  });
});
