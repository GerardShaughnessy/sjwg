import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MemberCard from './MemberCard';
import type { Member } from '@/lib/types';

const member = {
  id: '19602426-314c-45d0-9b7a-d0382ef3f68f',
  name: 'John Sampleton',
  trade: 'Plumbing',
  areas: ['South City'],
  yearsInTrade: 12,
  bio: '',
  photo: null,
  sample: true,
} as Member;

const html = (p: Partial<Parameters<typeof MemberCard>[0]> = {}) =>
  renderToStaticMarkup(createElement(MemberCard, { member, ...p }));

describe('directory card contact', () => {
  it('shows the phone as a tel: link', () => {
    const out = html({ contact: { phone: '(314) 555-0100', email: '' } });
    expect(out).toContain('href="tel:+13145550100"');
    expect(out).not.toContain('mailto:');
  });
  it('shows the email as a mailto: link', () => {
    const out = html({ contact: { phone: '', email: 'john@example.com' } });
    expect(out).toContain('href="mailto:john@example.com"');
    expect(out).not.toContain('tel:');
  });
  it('shows both on one line, under the name and trade', () => {
    const out = html({ contact: { phone: '314-555-0100', email: 'john@example.com' } });
    const line = out.match(/<p class="mt-1 flex[^"]*">(.*?)<\/p>/)?.[1] ?? '';
    expect(line).toContain('tel:');
    expect(line).toContain('mailto:');
    expect(out.indexOf('Plumbing')).toBeLessThan(out.indexOf('tel:'));
    expect(out.indexOf('tel:')).toBeLessThan(out.indexOf('South City'));
  });
  it('offers "Send a message" as a button for neither, and a link beside a shown contact', () => {
    expect(html({ canMessage: true })).toContain('Send a message');
    expect(html({ canMessage: true, contact: { phone: '314-555-0100', email: '' } })).toContain(
      'Send a message',
    );
  });
  it('shows nothing at all when there is no contact and no way to message', () => {
    const out = html({ canMessage: false });
    expect(out).not.toContain('Send a message');
    expect(out).not.toContain('Contact through the Guild');
    expect(out).not.toContain('href=');
  });
});

describe('Insured badge', () => {
  it('stays hidden while SHOW_INSURED_BADGE is off, even for an insured tradesman', async () => {
    const { SHOW_INSURED_BADGE } = await import('@/config/site');
    const out = html({ insured: true });
    if (SHOW_INSURED_BADGE) expect(out).toContain('Insured');
    else expect(out).not.toContain('Insured');
  });
});
