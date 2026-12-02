import { describe, expect, it } from 'vitest';
import { directoryRedirectTarget } from './directory-redirect';

describe('directoryRedirectTarget', () => {
  it('sends every old directory link to the sponsors page', () => {
    expect(directoryRedirectTarget('')).toBe('/sponsors');
    expect(directoryRedirectTarget('?')).toBe('/sponsors');
  });
  it('drops the old filters and anything else in the query', () => {
    expect(directoryRedirectTarget('?trade=plumbing&area=south-city&sort=name')).toBe('/sponsors');
    expect(directoryRedirectTarget('?utm_source=card&trade=%3Cscript%3E')).toBe('/sponsors');
  });
});
