import { beforeEach, describe, expect, it, vi } from 'vitest';

/* sendEmail never reaches Resend here: the provider and the log are mocked. */
const fake = vi.hoisted(() => ({
  logged: [] as Record<string, unknown>[],
  sent: [] as Record<string, unknown>[],
}));
vi.mock('resend', () => ({
  Resend: class {
    emails = {
      send: async (m: Record<string, unknown>) => {
        fake.sent.push(m);
        return { data: { id: 're_1' }, error: null };
      },
    };
  },
}));
vi.mock('../db/client', () => ({
  db: () => ({
    insert: () => ({
      values: async (v: Record<string, unknown>) => {
        fake.logged.push(v);
      },
    }),
  }),
}));
const { sendEmail } = await import('./send');

const email = {
  subject: 'A message from the Guild directory: Mary Visitor',
  text: 'hi',
  html: '<p>hi</p>',
};

beforeEach(() => {
  fake.logged = [];
  fake.sent = [];
  vi.stubEnv('RESEND_API_KEY', 're_test_key');
});

describe('the email log subject', () => {
  it('logs the real subject by default', async () => {
    await sendEmail({ to: 'a@b.co', email, template: 't' });
    expect(fake.logged[0].subject).toBe(email.subject);
  });
  it('logs logSubject instead when given, while the email keeps its subject', async () => {
    const r = await sendEmail({
      to: 'a@b.co',
      email,
      template: 'directory-message',
      logSubject: 'Directory message',
    });
    expect(r.status).toBe('sent');
    expect(fake.sent[0].subject).toBe(email.subject);
    expect(fake.logged[0].subject).toBe('Directory message');
    expect(JSON.stringify(fake.logged)).not.toContain('Mary');
  });
});

describe('custom headers', () => {
  it('passes headers through to Resend', async () => {
    const headers = {
      'List-Unsubscribe': '<https://example.org/unsubscribe?s=1&t=x>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    };
    await sendEmail({ to: 'a@b.co', email, template: 'newsletter', headers });
    expect(fake.sent[0].headers).toEqual(headers);
  });
  it('sends no headers field when none are given', async () => {
    await sendEmail({ to: 'a@b.co', email, template: 't' });
    expect('headers' in fake.sent[0]).toBe(false);
  });
});
