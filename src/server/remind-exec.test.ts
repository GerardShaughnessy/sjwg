import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemindPlan, RemindRow } from './remind-plan';

// No database and no email: esign and the db client are stand-ins.
const m = vi.hoisted(() => ({
  calls: [] as string[],
  resendSignRequest: vi.fn(),
  sendForSignature: vi.fn(),
  voidSignRequest: vi.fn(),
}));
vi.mock('./esign', () => ({
  resendSignRequest: m.resendSignRequest,
  sendForSignature: m.sendForSignature,
  voidSignRequest: m.voidSignRequest,
}));
vi.mock('./db/client', () => ({
  db: () => ({
    select: () => ({
      from: async () => [
        {
          id: 'u1',
          name: 'Pat Officer',
          email: 'pat@example.com',
          role: 'admin',
          siteAdmin: false,
          vendor: false,
          director: false,
          disabled: false,
          title: 'Secretary',
          boardTitle: '',
          duties: '',
        },
      ],
    }),
  }),
}));

const { executeReminderPlan } = await import('./remind');

const ADMIN = { userId: 'admin-1', name: 'Ada Admin' };
const row = (over: Partial<RemindRow>): RemindRow => ({
  doc: 'listing-packet',
  action: 'send_new',
  name: 'Sam Mason',
  email: 'sam@example.com',
  userId: null,
  memberId: 'm1',
  requestId: null,
  voidIds: [],
  ...over,
});

describe('carrying out the reminder plan', () => {
  beforeEach(() => {
    m.calls.length = 0;
    m.resendSignRequest.mockReset().mockImplementation(async (id: string) => {
      m.calls.push(`resend ${id}`);
      return { emailed: true, mailError: null, row: { signerEmail: 'old@example.com' } };
    });
    m.voidSignRequest.mockReset().mockImplementation(async (id: string) => {
      m.calls.push(`void ${id}`);
    });
    m.sendForSignature.mockReset().mockImplementation(async (input: { email: string }) => {
      m.calls.push(`send ${input.email}`);
      if (input.email === 'bad@example.com') throw new Error('Mail is down.');
      return {
        emailed: true,
        mailError: null,
        existing: false,
        row: { signerEmail: input.email },
      };
    });
  });

  it('runs every row, voids before replacing, and keeps going past a failure', async () => {
    const plan: Pick<RemindPlan, 'rows' | 'noEmail'> = {
      noEmail: [],
      rows: [
        row({ action: 'resend', requestId: 'r1', email: 'old@example.com' }),
        row({ email: 'bad@example.com' }),
        row({ action: 'replace_outdated', voidIds: ['r2'], email: 'new@example.com' }),
        row({ doc: 'officer-agreement', userId: 'u1', memberId: null, email: 'pat@example.com' }),
      ],
    };
    const out = await executeReminderPlan(plan, ADMIN);
    // Two run at a time, so only the per-row order is fixed: void before its replacement.
    expect([...m.calls].sort()).toEqual(
      [
        'resend r1',
        'send bad@example.com',
        'void r2',
        'send new@example.com',
        'send pat@example.com',
      ].sort(),
    );
    expect(m.calls.indexOf('void r2')).toBeLessThan(m.calls.indexOf('send new@example.com'));
    expect(out.map((r) => r.ok)).toEqual([true, false, true, true]);
    expect(out[1].error).toBe('Mail is down.');
    // The Admin is the actor on every send, resend, and void (sign_events).
    expect(m.resendSignRequest).toHaveBeenCalledWith('r1', ADMIN);
    expect(m.voidSignRequest).toHaveBeenCalledWith('r2', ADMIN);
    for (const [input] of m.sendForSignature.mock.calls) expect(input.sentBy).toBe(ADMIN);
    // The officer agreement is merged with the person's title.
    const officer = m.sendForSignature.mock.calls.find(
      ([i]) => i.docKind === 'officer-agreement',
    )![0];
    expect(officer).toMatchObject({ docKind: 'officer-agreement', userId: 'u1' });
    expect(officer.vars.title).toBe('Secretary');
  });

  it('reports a send whose email did not go out as failed', async () => {
    m.sendForSignature.mockResolvedValueOnce({
      emailed: false,
      mailError: 'Mail is not set up.',
      existing: false,
      row: { signerEmail: 'sam@example.com' },
    });
    const [r] = await executeReminderPlan({ rows: [row({})] }, ADMIN);
    expect(r).toMatchObject({ ok: false, error: 'Mail is not set up.' });
  });
});
