import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MESSAGE_LIMITS,
  directoryMessageSchema,
  messageAddress,
  messageLimitBreach,
  messageSubject,
  relayDirectoryMessage,
  visitorEmailHash,
  MESSAGE_LOG_SUBJECT,
  LIMIT_MESSAGES,
  NOT_AVAILABLE,
  type MessageBreach,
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

function setup(o: {
  row?: RecipientRow | null;
  breach?: Exclude<MessageBreach, null>;
  cookie?: string;
}) {
  const sent: Parameters<RelayDeps['send']>[0][] = [];
  const reserved: Parameters<RelayDeps['reserve']>[0][] = [];
  const released: string[] = [];
  const deps: RelayDeps = {
    findRecipient: vi.fn(async () => (o.row === undefined ? recipient() : o.row)),
    reserve: vi.fn(async (r) => {
      reserved.push(r);
      return o.breach
        ? { ok: false as const, breach: o.breach }
        : { ok: true as const, id: 'slot-1' };
    }),
    release: vi.fn(async (id: string) => {
      released.push(id);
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
  return { deps, sent, reserved, released };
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
  it('refuses with 429 and sends nothing when the reservation is refused', async () => {
    for (const breach of ['email', 'ip', 'member', 'pair', 'total'] as const) {
      const { deps, sent, released } = setup({ breach });
      const err = await fail(relayDirectoryMessage(body(), 'iphash', deps));
      expect(err.status).toBe(429);
      expect(sent).toHaveLength(0);
      expect(released).toHaveLength(0);
    }
  });
  it('reserves by a hash of the visitor email, never the email itself', async () => {
    const { deps, reserved } = setup({});
    await relayDirectoryMessage(body(), 'iphash', deps);
    expect(reserved).toEqual([
      {
        memberId: MEMBER,
        emailHash: visitorEmailHash('mary@example.com'),
        ipHash: 'iphash',
        since: new Date(NOW - 86_400_000),
      },
    ]);
    expect(JSON.stringify(reserved)).not.toContain('mary');
    expect(JSON.stringify(reserved)).not.toContain('sink');
  });
  it('reserves before it sends, and keeps the row when the send succeeds', async () => {
    const order: string[] = [];
    const { deps, released } = setup({});
    const reserve = deps.reserve;
    const send = deps.send;
    deps.reserve = vi.fn(async (r) => (order.push('reserve'), reserve(r)));
    deps.send = vi.fn(async (m) => (order.push('send'), send(m)));
    await relayDirectoryMessage(body(), 'iphash', deps);
    expect(order).toEqual(['reserve', 'send']);
    expect(released).toHaveLength(0);
  });
  it('releases the reserved row when the send fails, so it does not count', async () => {
    const { deps, released } = setup({});
    deps.send = vi.fn(async () => ({ status: 'failed' as const, error: 'down' }));
    expect((await fail(relayDirectoryMessage(body(), null, deps))).status).toBe(503);
    expect(released).toEqual(['slot-1']);
  });
  it('releases the reserved row when the send is skipped or throws', async () => {
    const skipped = setup({});
    skipped.deps.send = vi.fn(async () => ({ status: 'skipped' as const, error: 'no key' }));
    expect((await fail(relayDirectoryMessage(body(), null, skipped.deps))).status).toBe(503);
    expect(skipped.released).toEqual(['slot-1']);

    const thrown = setup({});
    thrown.deps.send = vi.fn(async () => {
      throw new Error('boom');
    });
    await expect(relayDirectoryMessage(body(), null, thrown.deps)).rejects.toThrow('boom');
    expect(thrown.released).toEqual(['slot-1']);
  });
  it('still answers 503 when releasing the row also fails', async () => {
    const { deps } = setup({});
    deps.send = vi.fn(async () => ({ status: 'failed' as const, error: 'down' }));
    deps.release = vi.fn(async () => {
      throw new Error('db down');
    });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await fail(relayDirectoryMessage(body(), null, deps))).status).toBe(503);
    spy.mockRestore();
  });
  it('reserves nothing for a refused visitor or listing', async () => {
    const gate = setup({ cookie: '' });
    await fail(relayDirectoryMessage(body(), null, gate.deps));
    const hidden = setup({ row: recipient({ public: false }) });
    await fail(relayDirectoryMessage(body(), null, hidden.deps));
    expect(gate.reserved).toHaveLength(0);
    expect(hidden.reserved).toHaveLength(0);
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
    expect(m.email.html).toContain(
      'Your email address was not shown to them. Reply only if you wish.',
    );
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
  it('speaks to visitors without assuming the tradesman is a man', () => {
    for (const m of [...Object.values(LIMIT_MESSAGES), NOT_AVAILABLE])
      expect(m).not.toMatch(/tradesman/i);
  });
  it('logs a generic subject, with no visitor name, while the email keeps it', () => {
    expect(MESSAGE_LOG_SUBJECT).toBe('Directory message');
    expect(MESSAGE_LOG_SUBJECT).not.toContain('Mary');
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
      { o: { breach: 'email' } },
      { o: { breach: 'member' } },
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
