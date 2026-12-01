import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MESSAGE_LIMITS,
  directoryMessageSchema,
  messageAddress,
  messageLimitBreach,
  messageSubject,
  relayDirectoryMessage,
  visitorEmailHash,
  type MessageCounts,
  type RecipientRow,
  type RelayDeps,
} from './directory-message';
import { signDirCookie } from './directory-cookie';
import { issueFormToken } from './spam';
import { HttpError } from './http';
import { DIRECTORY_MESSAGE_FOOTER, directoryMessage } from './email/templates/directory';

const SECRET = 'test-secret';
const TERMS = 'abcdef0123456789';
const NOW = Date.parse('2026-11-30T18:00:00Z');
const MEMBER = '19602426-314c-45d0-9b7a-d0382ef3f68f';
const LOGIN_EMAIL = 'john.private.login@example.net';
const PRIVATE_EMAIL = 'john.on.file@example.org';

const recipient = (over: Partial<RecipientRow> = {}): RecipientRow => ({
  id: MEMBER,
  name: 'John Sampleton',
  public: true,
  privateEmail: PRIVATE_EMAIL,
  loginEmails: [LOGIN_EMAIL],
  ...over,
});

const zero: MessageCounts = { email: 0, ip: 0, member: 0, pair: 0, total: 0 };

function setup(o: { row?: RecipientRow | null; counts?: Partial<MessageCounts>; cookie?: string }) {
  const sent: Parameters<RelayDeps['send']>[0][] = [];
  const recorded: Parameters<RelayDeps['record']>[0][] = [];
  const deps: RelayDeps = {
    findRecipient: vi.fn(async () => (o.row === undefined ? recipient() : o.row)),
    countRecent: vi.fn(async () => ({ ...zero, ...o.counts })),
    record: vi.fn(async (r) => {
      recorded.push(r);
    }),
    send: vi.fn(async (m) => {
      sent.push(m);
      return { status: 'sent' as const, id: 're_1' };
    }),
    buildEmail: directoryMessage,
    dirCookie: {
      value: o.cookie === undefined ? signDirCookie(TERMS, SECRET, NOW).value : o.cookie,
      termsVersion: TERMS,
      secret: SECRET,
    },
    now: NOW,
  };
  return { deps, sent, recorded };
}

const body = (over: Record<string, unknown> = {}) => ({
  memberId: MEMBER,
  name: 'Mary Visitor',
  email: 'Mary@Example.com',
  phone: '',
  message: 'Our kitchen sink leaks. Could you look at it this week?',
  formToken: issueFormToken('message', NOW - 10_000),
  ...over,
});

async function fail(p: Promise<unknown>): Promise<HttpError> {
  try {
    await p;
  } catch (err) {
    if (err instanceof HttpError) return err;
    throw err;
  }
  throw new Error('expected an HttpError');
}

/** Everything a visitor could see from one attempt: the result or the error response. */
async function visible(p: Promise<unknown>): Promise<string> {
  try {
    return JSON.stringify(await p);
  } catch (err) {
    if (err instanceof HttpError) return await err.toResponse().text();
    throw err;
  }
}

beforeEach(() => {
  vi.stubEnv('NEON_AUTH_COOKIE_SECRET', 'form-secret');
});

describe('where a message goes', () => {
  it('uses the linked login email first', () => {
    expect(messageAddress(recipient())).toBe(LOGIN_EMAIL);
  });
  it('falls back to the private email when there is no login', () => {
    expect(messageAddress(recipient({ loginEmails: [] }))).toBe(PRIVATE_EMAIL);
    expect(messageAddress(recipient({ loginEmails: ['  '] }))).toBe(PRIVATE_EMAIL);
  });
  it('is nobody for a listing that is not public', () => {
    expect(messageAddress(recipient({ public: false }))).toBeNull();
  });
  it('is nobody without any email on file', () => {
    expect(messageAddress(recipient({ loginEmails: [], privateEmail: null }))).toBeNull();
    expect(messageAddress(recipient({ loginEmails: [], privateEmail: 'not an email' }))).toBeNull();
    expect(messageAddress(null)).toBeNull();
  });
});

describe('message limits', () => {
  it('allows a message under every limit', () => {
    expect(messageLimitBreach(zero)).toBeNull();
    expect(messageLimitBreach({ ...zero, ip: null })).toBeNull();
  });
  it('holds 3 a day per visitor email, 10 per address, 10 per tradesman, 1 per pair', () => {
    expect(MESSAGE_LIMITS).toMatchObject({ perEmail: 3, perIp: 10, perMember: 10, perPair: 1 });
    expect(messageLimitBreach({ ...zero, email: 2 })).toBeNull();
    expect(messageLimitBreach({ ...zero, email: 3 })).toBe('email');
    expect(messageLimitBreach({ ...zero, ip: 9 })).toBeNull();
    expect(messageLimitBreach({ ...zero, ip: 10 })).toBe('ip');
    expect(messageLimitBreach({ ...zero, member: 10 })).toBe('member');
    expect(messageLimitBreach({ ...zero, pair: 1 })).toBe('pair');
    expect(messageLimitBreach({ ...zero, total: MESSAGE_LIMITS.total })).toBe('total');
  });
  it('never counts a missing address against the visitor', () => {
    expect(messageLimitBreach({ ...zero, ip: null, email: 1 })).toBeNull();
  });
  it('refuses with 429 and sends nothing when a limit is reached', async () => {
    for (const counts of [{ email: 3 }, { ip: 10 }, { member: 10 }, { pair: 1 }]) {
      const { deps, sent, recorded } = setup({ counts });
      const err = await fail(relayDirectoryMessage(body(), 'iphash', deps));
      expect(err.status).toBe(429);
      expect(sent).toHaveLength(0);
      expect(recorded).toHaveLength(0);
    }
  });
  it('counts by a hash of the visitor email, never the email itself', async () => {
    const { deps, recorded } = setup({});
    await relayDirectoryMessage(body(), 'iphash', deps);
    expect(deps.countRecent).toHaveBeenCalledWith(
      expect.objectContaining({
        memberId: MEMBER,
        emailHash: visitorEmailHash('mary@example.com'),
        ipHash: 'iphash',
      }),
    );
    expect(recorded).toEqual([
      { memberId: MEMBER, emailHash: visitorEmailHash('mary@example.com'), ipHash: 'iphash' },
    ]);
    expect(JSON.stringify(recorded)).not.toContain('mary');
    expect(JSON.stringify(recorded)).not.toContain('sink');
  });
});

describe('the directory gate', () => {
  it('refuses a visitor without the directory cookie', async () => {
    const { deps, sent } = setup({ cookie: '' });
    const err = await fail(relayDirectoryMessage(body(), null, deps));
    expect(err.status).toBe(403);
    expect(sent).toHaveLength(0);
    expect(deps.findRecipient).not.toHaveBeenCalled();
  });
  it('refuses a cookie for older terms, or a forged one', async () => {
    for (const cookie of [
      signDirCookie('0000000000000000', SECRET, NOW).value,
      signDirCookie(TERMS, 'other-secret', NOW).value,
    ]) {
      const { deps, sent } = setup({ cookie });
      expect((await fail(relayDirectoryMessage(body(), null, deps))).status).toBe(403);
      expect(sent).toHaveLength(0);
    }
  });
  it('needs the message form token', async () => {
    const { deps, sent } = setup({});
    expect((await fail(relayDirectoryMessage(body({ formToken: '' }), null, deps))).status).toBe(
      400,
    );
    const wrongForm = issueFormToken('contact', NOW - 10_000);
    expect(
      (await fail(relayDirectoryMessage(body({ formToken: wrongForm }), null, deps))).status,
    ).toBe(400);
    expect(sent).toHaveLength(0);
  });
});

describe('sending', () => {
  it('emails the tradesman, with the visitor as reply-to', async () => {
    const { deps, sent } = setup({});
    const res = await relayDirectoryMessage(body({ phone: '314-555-0100' }), 'iphash', deps);
    expect(res).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    const m = sent[0];
    expect(m.to).toBe(LOGIN_EMAIL);
    expect(m.replyTo).toBe('mary@example.com');
    expect(m.email.subject).toBe('A message from the Guild directory: Mary Visitor');
    expect(m.email.text).toContain('Our kitchen sink leaks.');
    expect(m.email.text).toContain('Phone: 314-555-0100');
    expect(m.email.text).toContain(DIRECTORY_MESSAGE_FOOTER);
    expect(m.email.html).toContain('Your email address was not shown to them. Reply only if you wish.');
  });
  it('sends to the private email when there is no linked login', async () => {
    const { deps, sent } = setup({ row: recipient({ loginEmails: [] }) });
    await relayDirectoryMessage(body(), null, deps);
    expect(sent[0].to).toBe(PRIVATE_EMAIL);
  });
  it('refuses a listing that is not public, or has no email, with the same answer', async () => {
    for (const row of [
      recipient({ public: false }),
      recipient({ loginEmails: [], privateEmail: null }),
      null,
    ]) {
      const { deps, sent } = setup({ row });
      const err = await fail(relayDirectoryMessage(body(), null, deps));
      expect(err.status).toBe(404);
      expect(sent).toHaveLength(0);
    }
  });
  it('records nothing when the email could not be sent', async () => {
    const { deps, recorded } = setup({});
    deps.send = vi.fn(async () => ({ status: 'failed' as const, error: 'down' }));
    expect((await fail(relayDirectoryMessage(body(), null, deps))).status).toBe(503);
    expect(recorded).toHaveLength(0);
  });
  it('keeps a name or phone on one line, so the subject cannot be split', () => {
    const v = directoryMessageSchema.parse({
      memberId: MEMBER,
      name: 'Mary\r\nBcc: x@y.z',
      email: 'a@b.co',
      phone: '1\n2',
      message: 'Hi',
    });
    expect(v.name).not.toMatch(/[\r\n]/);
    expect(v.phone).not.toMatch(/[\r\n]/);
    expect(messageSubject(v.name)).not.toMatch(/[\r\n]/);
  });
  it('caps the message at 1500 characters and needs a name, email and message', () => {
    const base = { memberId: MEMBER, name: 'M', email: 'a@b.co', message: 'x'.repeat(1500) };
    expect(directoryMessageSchema.safeParse(base).success).toBe(true);
    expect(directoryMessageSchema.safeParse({ ...base, message: 'x'.repeat(1501) }).success).toBe(
      false,
    );
    expect(directoryMessageSchema.safeParse({ ...base, message: '  ' }).success).toBe(false);
    expect(directoryMessageSchema.safeParse({ ...base, name: '' }).success).toBe(false);
    expect(directoryMessageSchema.safeParse({ ...base, email: 'nope' }).success).toBe(false);
    expect(directoryMessageSchema.safeParse({ ...base, memberId: 'x' }).success).toBe(false);
  });
});

describe("the tradesman's email never reaches the visitor", () => {
  it('appears in no response, success or failure', async () => {
    const cases: { o: Parameters<typeof setup>[0]; b?: Record<string, unknown> }[] = [
      { o: {} },
      { o: { row: recipient({ loginEmails: [] }) } },
      { o: { counts: { email: 3 } } },
      { o: { counts: { member: 10 } } },
      { o: { row: recipient({ public: false }) } },
      { o: { cookie: '' } },
      { o: {}, b: { email: 'bad' } },
      { o: {}, b: { formToken: 'x' } },
    ];
    for (const c of cases) {
      const { deps } = setup(c.o);
      const out = await visible(relayDirectoryMessage(body(c.b), 'iphash', deps));
      expect(out).not.toContain(LOGIN_EMAIL);
      expect(out).not.toContain(PRIVATE_EMAIL);
      expect(out).not.toContain('example.net');
      expect(out).not.toContain('example.org');
    }
    const { deps } = setup({ row: recipient() });
    deps.send = vi.fn(async () => ({ status: 'failed' as const, error: `bad ${LOGIN_EMAIL}` }));
    const out = await visible(relayDirectoryMessage(body(), null, deps));
    expect(out).not.toContain(LOGIN_EMAIL);
  });
});
