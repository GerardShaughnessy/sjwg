import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';

const fake = vi.hoisted(() => ({ approved: [] as unknown[], blobRead: 0 }));
vi.mock('./db/client', () => ({
  db: () => ({
    select: () => ({ from: () => ({ where: () => ({ limit: async () => fake.approved }) }) }),
  }),
}));
vi.mock('./uploads', () => ({
  readBlob: async () => {
    fake.blobRead++;
    return { bytes: new ArrayBuffer(4), contentType: 'image/svg+xml' };
  },
  fileResponse: (b: { contentType: string }) =>
    new Response('x', { headers: { 'content-type': b.contentType, 'content-security-policy': 'sandbox' } }),
}));

const { logoView } = await import('./member-logo');
const { GET } = await import('../pages/api/files/member-logos/[...key]');

const ctx = (key: string) =>
  ({ params: { key }, request: new Request(`http://x/api/files/member-logos/${key}`) }) as unknown as APIContext;

beforeEach(() => {
  fake.approved = [];
  fake.blobRead = 0;
});

describe('logoView', () => {
  const base = { id: 'm1', logoKey: null, logoStatus: 'none', logoApprovedKey: null, logoNote: '' };
  it('shows nothing publicly until approved', () => {
    const v = logoView({ ...base, logoKey: 'member-logos/m1/aaa.png', logoStatus: 'pending' });
    expect(v.status).toBe('pending');
    expect(v.approvedUrl).toBeNull();
    expect(v.previewUrl).toBe('/api/members/m1/logo?v=aaa.png');
  });
  it('keeps the approved logo public while a new one waits', () => {
    const v = logoView({
      ...base,
      logoKey: 'member-logos/m1/bbb.png',
      logoStatus: 'pending',
      logoApprovedKey: 'member-logos/m1/aaa.png',
    });
    expect(v.approvedUrl).toBe('/api/files/member-logos/m1/aaa.png');
    expect(v.replacing).toBe(true);
  });
});

describe('public logo route', () => {
  it('answers 404 for a logo no officer approved', async () => {
    const res = await GET(ctx('m1/aaa.png'));
    expect(res.status).toBe(404);
    expect(fake.blobRead).toBe(0);
  });
  it('serves an approved logo, SVG sandboxed', async () => {
    fake.approved = [{ id: 'm1' }];
    const res = await GET(ctx('m1/aaa.svg'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toBe('sandbox');
  });
  it('refuses odd keys', async () => {
    fake.approved = [{ id: 'm1' }];
    expect((await GET(ctx('../secrets'))).status).toBe(404);
  });
});
