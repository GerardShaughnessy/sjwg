import { describe, expect, it } from 'vitest';
import { versionMarkers } from './version-markers';
import { BLANK_VARS, composeForSigning } from '@/config/documents';

describe('versionMarkers', () => {
  it('reads every document version, sorted', () => {
    const html = '<section data-doc="b" data-version="2"></section><section data-doc="a" data-version="1">';
    expect(versionMarkers(html)).toBe('a@1|b@2');
  });
  it('ignores merged names and duties', () => {
    const one = composeForSigning('officer-agreement', {
      name: 'Pat',
      title: 'Secretary',
      duties: ['Keep minutes.'],
    }).html;
    const two = composeForSigning('officer-agreement', BLANK_VARS).html;
    expect(versionMarkers(one)).toBe(versionMarkers(two));
    expect(versionMarkers(one)).not.toBe('');
  });
  it('the listing packet carries the pledge version', () => {
    expect(versionMarkers(composeForSigning('listing-packet').html)).toContain('ethical-pledge@');
  });
});
