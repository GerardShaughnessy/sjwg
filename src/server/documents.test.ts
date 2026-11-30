import { describe, expect, it } from 'vitest';
import { documentHeaders } from './documents';

describe('document file headers', () => {
  it('downloads a PDF, with no sandbox to blank the viewer', () => {
    const h = documentHeaders('application/pdf', 'Baptism cert.pdf');
    expect(h['content-disposition']).toMatch(/^attachment; filename="Baptism cert.pdf"/);
    expect(h['content-security-policy']).toBeUndefined();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['cache-control']).toBe('private, no-store');
  });
  it('shows an image inline, sandboxed', () => {
    const h = documentHeaders('image/jpeg', 'photo.jpg');
    expect(h['content-disposition']).toMatch(/^inline;/);
    expect(h['content-security-policy']).toBe('sandbox');
  });
  it('keeps odd characters out of the plain filename', () => {
    const h = documentHeaders('application/pdf', 'a"b\\cé.pdf');
    expect(h['content-disposition']).toContain('filename="a_b_c_.pdf"');
    expect(h['content-disposition']).toContain("filename*=UTF-8''a%22b%5Cc%C3%A9.pdf");
  });
});
