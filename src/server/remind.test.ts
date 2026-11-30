import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIContext } from 'astro';
import {
  composeForSigning,
  getDocText,
  PACKET_KIND,
  TRADESMAN_DOCUMENTS,
  type AccountDocKind,
} from '@/config/documents';
import { docSha256 } from './esign-core';
import {
  agreementStatus,
  agreementVars,
  countsAsSigned,
  pledgeCountsForPublishing,
} from './agreement-rules';
import type { AppSession } from './auth/server';
import {
  currentRemindVersions,
  frozenAgreementVersion,
  frozenPledgeVersion,
  openRequestIsOutdated,
  packetHasCurrentPledge,
  planReminders,
  type RemindMember,
  type RemindRequest,
  type RemindUser,
} from './remind-plan';

// The routes must never reach the database or email in these tests.
const remindMocks = vi.hoisted(() => ({
  loadReminderPlan: vi.fn(async () => ({ rows: [], justMailed: [], noEmail: [] })),
  remindEveryone: vi.fn(async () => ({ results: [], noEmail: [] })),
}));
vi.mock('@/server/remind', () => remindMocks);

const current = currentRemindVersions();
const PLEDGE = TRADESMAN_DOCUMENTS.find((d) => d.slug === 'ethical-pledge')!;
const OFFICER = getDocText('officer-agreement')!;
const packetHtml = composeForSigning(PACKET_KIND).html;
const OLD_VERSION = '2026-11-01';
const oldPacketHtml = packetHtml.replace(
  `data-doc="ethical-pledge" data-version="${PLEDGE.version}"`,
  `data-doc="ethical-pledge" data-version="${OLD_VERSION}"`,
);

const user = (over: Partial<RemindUser> = {}): RemindUser => ({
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
  ...over,
});
const member = (over: Partial<RemindMember> = {}): RemindMember => ({
  id: 'm1',
  name: 'Sam Mason',
  public: true,
  privateEmail: 'sam@example.com',
  accountEmail: null,
  accountDisabled: false,
  ...over,
});
let n = 0;
const req = (over: Partial<RemindRequest>): RemindRequest => ({
  id: `r${++n}`,
  docKind: PACKET_KIND,
  userId: null,
  memberId: null,
  status: 'sent',
  sentAt: new Date('2026-11-20T12:00:00Z'),
  signedAt: null,
  voidedAt: null,
  signerEmail: 'old@example.com',
  docSha256: docSha256(packetHtml),
  docVersion: frozenPledgeVersion(packetHtml),
  ...over,
});
const packet = (html: string, over: Partial<RemindRequest> = {}) =>
  req({
    memberId: 'm1',
    docSha256: docSha256(html),
    docVersion: frozenPledgeVersion(html),
    ...over,
  });
const agreementSha = (u: RemindUser, kind: AccountDocKind) =>
  docSha256(composeForSigning(kind, agreementVars(u, kind)).html);

const plan = (p: { users?: RemindUser[]; members?: RemindMember[]; requests?: RemindRequest[] }) =>
  planReminders({ users: [], members: [], requests: [], current, ...p });

describe('the frozen pledge version', () => {
  it('is read from the data-version on the frozen pledge section', () => {
    expect(frozenPledgeVersion(packetHtml)).toBe(PLEDGE.version);
    expect(frozenPledgeVersion(oldPacketHtml)).toBe(OLD_VERSION);
    expect(frozenPledgeVersion(composeForSigning('ethical-pledge').html)).toBe(PLEDGE.version);
    // The waiver and agreement carry their own versions; only the pledge's counts.
    expect(frozenPledgeVersion('<section data-doc="tradesman-waiver" data-version="x">')).toBe(
      null,
    );
  });
  it('falls back to an exact text match when the marker is missing', () => {
    const r = req({ docVersion: null, docSha256: current.packetSha256 });
    expect(packetHasCurrentPledge(r, current)).toBe(true);
    expect(packetHasCurrentPledge({ ...r, docSha256: 'other' }, current)).toBe(false);
  });
});

describe('the listing packet plan', () => {
  it('skips a member who signed the current pledge', () => {
    const out = plan({
      members: [member()],
      requests: [packet(packetHtml, { status: 'signed', signedAt: new Date() })],
    });
    expect(out.rows).toEqual([]);
  });

  it('sends a new packet to someone who signed an older pledge, leaving the old copy alone', () => {
    const out = plan({
      members: [member()],
      requests: [packet(oldPacketHtml, { status: 'signed', signedAt: new Date() })],
    });
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({
      doc: PACKET_KIND,
      action: 'send_new',
      email: 'sam@example.com',
      memberId: 'm1',
      voidIds: [],
    });
  });

  it('resends an open packet with the current text, to the address it went to', () => {
    const open = packet(packetHtml, { status: 'viewed' });
    const out = plan({ members: [member()], requests: [open] });
    expect(out.rows[0]).toMatchObject({
      action: 'resend',
      requestId: open.id,
      email: 'old@example.com',
    });
  });

  it('replaces an open packet frozen with outdated text', () => {
    const open = packet(oldPacketHtml);
    const out = plan({ members: [member()], requests: [open] });
    expect(out.rows[0]).toMatchObject({
      action: 'replace_outdated',
      requestId: null,
      voidIds: [open.id],
      email: 'sam@example.com',
    });
  });

  it('sends a new packet when none was ever sent', () => {
    const out = plan({ members: [member()] });
    expect(out.rows[0]).toMatchObject({ action: 'send_new', name: 'Sam Mason' });
  });

  it('ignores voided requests', () => {
    const out = plan({
      members: [member()],
      requests: [
        packet(packetHtml, { status: 'voided', voidedAt: new Date() }),
        packet(packetHtml, { status: 'signed', signedAt: new Date(), voidedAt: new Date() }),
      ],
    });
    expect(out.rows[0]).toMatchObject({ action: 'send_new' });
  });

  it('skips hidden members with no login, and anyone whose login is disabled', () => {
    expect(plan({ members: [member({ public: false })] }).rows).toEqual([]);
    expect(plan({ members: [member({ accountDisabled: true })] }).rows).toEqual([]);
    expect(
      plan({
        members: [
          member({ public: false, accountEmail: 'sam@example.com', accountDisabled: true }),
        ],
      }).rows,
    ).toEqual([]);
  });

  it('sends the packet to a hidden member with a login who has no signed pledge', () => {
    const hidden = member({ public: false, accountEmail: 'Sam.Login@example.com' });
    const out = plan({ members: [hidden] });
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({ doc: PACKET_KIND, action: 'send_new', memberId: 'm1' });
    // Any signed pledge, even an older version or a standalone one, lets them go public.
    const signedOld = packet(oldPacketHtml, { status: 'signed', signedAt: new Date() });
    expect(plan({ members: [hidden], requests: [signedOld] }).rows).toEqual([]);
    const standalone = req({
      memberId: 'm1',
      docKind: 'ethical-pledge',
      status: 'signed',
      signedAt: new Date(),
    });
    expect(plan({ members: [hidden], requests: [standalone] }).rows).toEqual([]);
  });

  it('uses the private email, then the linked login, and lists those with neither', () => {
    expect(
      plan({ members: [member({ privateEmail: '', accountEmail: 'Login@Example.com' })] }).rows[0]
        .email,
    ).toBe('login@example.com');
    const none = plan({ members: [member({ privateEmail: null, accountEmail: null })] });
    expect(none.rows).toEqual([]);
    expect(none.noEmail).toEqual([{ memberId: 'm1', name: 'Sam Mason' }]);
  });
});

describe('outdated open requests and what counts as signed', () => {
  it('treats a packet as outdated unless it matches today, and an agreement by its person', () => {
    expect(openRequestIsOutdated(packet(packetHtml), { current })).toBe(false);
    expect(openRequestIsOutdated(packet(oldPacketHtml), { current })).toBe(true);
    const u = user();
    const fresh = { docKind: 'officer-agreement', docSha256: agreementSha(u, 'officer-agreement') };
    expect(openRequestIsOutdated(fresh, { current, person: u })).toBe(false);
    expect(openRequestIsOutdated(fresh, { current, person: { ...u, title: 'Treasurer' } })).toBe(
      true,
    );
    // Other documents are never outdated.
    expect(openRequestIsOutdated({ docKind: 'ethical-pledge', docSha256: 'x' }, { current })).toBe(
      false,
    );
  });
  it('counts any signed pledge for publishing, but only the current agreement version', () => {
    const base = { status: 'signed', signedAt: new Date(), voidedAt: null };
    expect(pledgeCountsForPublishing({ ...base, docKind: PACKET_KIND })).toBe(true);
    expect(pledgeCountsForPublishing({ ...base, docKind: 'ethical-pledge' })).toBe(true);
    expect(pledgeCountsForPublishing({ ...base, docKind: 'tradesman-waiver' })).toBe(false);
    expect(pledgeCountsForPublishing({ ...base, docKind: PACKET_KIND, voidedAt: new Date() })).toBe(
      false,
    );
    expect(countsAsSigned({ ...base, docKind: PACKET_KIND, docVersion: OLD_VERSION })).toBe(true);
    expect(
      countsAsSigned({ ...base, docKind: 'officer-agreement', docVersion: OFFICER.version }),
    ).toBe(true);
    expect(
      countsAsSigned({ ...base, docKind: 'officer-agreement', docVersion: '2000-01-01' }),
    ).toBe(false);
  });
});

describe('the officer and board agreement plan', () => {
  it('skips a signed agreement and sends one never sent', () => {
    const u = user({ director: true });
    const out = plan({
      users: [u],
      requests: [
        req({
          docKind: 'officer-agreement',
          userId: u.id,
          status: 'signed',
          signedAt: new Date(),
          docSha256: 'whatever',
          docVersion: OFFICER.version,
        }),
      ],
    });
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({
      doc: 'board-agreement',
      action: 'send_new',
      email: 'pat@example.com',
    });
  });

  it('resends an open agreement whose text is current, and replaces one that is outdated', () => {
    const u = user();
    const fresh = req({
      docKind: 'officer-agreement',
      userId: u.id,
      docSha256: agreementSha(u, 'officer-agreement'),
    });
    expect(plan({ users: [u], requests: [fresh] }).rows[0]).toMatchObject({
      action: 'resend',
      requestId: fresh.id,
    });
    const stale = req({
      docKind: 'officer-agreement',
      userId: u.id,
      docSha256: agreementSha({ ...u, title: 'Treasurer' }, 'officer-agreement'),
    });
    expect(plan({ users: [u], requests: [stale] }).rows[0]).toMatchObject({
      action: 'replace_outdated',
      voidIds: [stale.id],
    });
  });

  it('sends the final officer agreement to someone who signed only the Nov 24 draft', () => {
    const u = user();
    const draftHtml = composeForSigning(
      'officer-agreement',
      agreementVars(u, 'officer-agreement'),
    ).html.replace(`data-version="${OFFICER.version}"`, 'data-version="2026-11-24-draft"');
    expect(OFFICER).toMatchObject({ version: '2026-11-29', draft: false });
    expect(frozenAgreementVersion(draftHtml)).toBe('2026-11-24-draft');
    const signedDraft = req({
      docKind: 'officer-agreement',
      userId: u.id,
      status: 'signed',
      signedAt: new Date('2026-11-25T12:00:00Z'),
      docSha256: docSha256(draftHtml),
      docVersion: frozenAgreementVersion(draftHtml),
    });
    const out = plan({ users: [u], requests: [signedDraft] });
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({
      doc: 'officer-agreement',
      action: 'send_new',
      voidIds: [],
      email: 'pat@example.com',
    });
    // An open request frozen from the draft is voided and replaced, never resent.
    const openDraft = { ...signedDraft, id: 'open-draft', status: 'sent', signedAt: null };
    expect(plan({ users: [u], requests: [signedDraft, openDraft] }).rows[0]).toMatchObject({
      action: 'replace_outdated',
      voidIds: ['open-draft'],
    });
    // Once the final version is signed, nothing goes out.
    const final = composeForSigning('officer-agreement', agreementVars(u, 'officer-agreement'));
    const signedFinal = req({
      docKind: 'officer-agreement',
      userId: u.id,
      status: 'signed',
      signedAt: new Date(),
      docSha256: docSha256(final.html),
      docVersion: frozenAgreementVersion(final.html),
    });
    expect(plan({ users: [u], requests: [signedDraft, signedFinal] }).rows).toEqual([]);
  });

  it('shows a copy signed from an older version as not signed, noting when', () => {
    const rq = {
      id: 'r-old',
      docKind: 'officer-agreement',
      userId: 'u1',
      status: 'signed',
      sentAt: '2026-11-24T12:00:00Z',
      signedAt: '2026-11-25T12:00:00Z',
      voidedAt: null,
      hasPdf: true,
      docVersion: '2026-11-24-draft',
    };
    const st = agreementStatus([rq], 'u1', 'officer-agreement');
    expect(st).toMatchObject({ state: 'not_sent', olderSignedAt: rq.signedAt });
    const open = {
      ...rq,
      id: 'r-new',
      status: 'sent',
      signedAt: null,
      docVersion: OFFICER.version,
      sentAt: '2026-11-29T12:00:00Z',
    };
    expect(agreementStatus([rq, open], 'u1', 'officer-agreement')).toMatchObject({
      state: 'sent',
      requestId: 'r-new',
      olderSignedAt: rq.signedAt,
    });
    const done = { ...open, status: 'signed', signedAt: '2026-11-29T13:00:00Z' };
    expect(agreementStatus([rq, done], 'u1', 'officer-agreement')).toMatchObject({
      state: 'signed',
      olderSignedAt: null,
    });
  });

  it('skips disabled accounts, the Admin for the officer agreement, and plain members', () => {
    const out = plan({
      users: [
        user({ id: 'a', disabled: true, director: true }),
        user({ id: 'b', siteAdmin: true, title: '' }),
        user({ id: 'c', role: 'member' }),
      ],
    });
    expect(out.rows).toEqual([]);
    // The Admin on the board still gets the board agreement.
    const board = plan({ users: [user({ id: 'b', siteAdmin: true, title: '', director: true })] });
    expect(board.rows.map((r) => r.doc)).toEqual(['board-agreement']);
  });

  it('includes a titled Admin (the Executive Director) for the officer agreement', () => {
    const greg = user({
      id: 'g',
      name: 'Greg Miller',
      siteAdmin: true,
      title: 'Executive Director',
    });
    const out = plan({ users: [greg] });
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({
      doc: 'officer-agreement',
      userId: 'g',
      action: 'send_new',
    });
  });
});

describe('nobody is emailed twice within ten minutes', () => {
  const NOW = new Date('2026-11-29T15:00:00Z');
  const ago = (ms: number) => new Date(NOW.getTime() - ms);
  const at = (p: Parameters<typeof plan>[0]) =>
    planReminders({ ...{ users: [], members: [], requests: [], current }, ...p, now: NOW });

  it('skips an open agreement with current text mailed 2 minutes ago', () => {
    const u = user();
    const r = req({
      docKind: 'officer-agreement',
      userId: u.id,
      docSha256: agreementSha(u, 'officer-agreement'),
      sentAt: ago(3 * 3_600_000),
      lastMailedAt: ago(2 * 60_000),
    });
    const out = at({ users: [u], requests: [r] });
    expect(out.rows).toEqual([]);
    expect(out.justMailed).toEqual([
      {
        doc: 'officer-agreement',
        name: 'Pat Officer',
        email: 'old@example.com',
        mailedAt: ago(2 * 60_000),
      },
    ]);
  });

  it('resends one mailed 2 hours ago', () => {
    const u = user();
    const r = req({
      docKind: 'officer-agreement',
      userId: u.id,
      docSha256: agreementSha(u, 'officer-agreement'),
      sentAt: ago(5 * 3_600_000),
      lastMailedAt: ago(2 * 3_600_000),
    });
    const out = at({ users: [u], requests: [r] });
    expect(out.justMailed).toEqual([]);
    expect(out.rows[0]).toMatchObject({ action: 'resend', requestId: r.id });
  });

  it('falls back to sentAt, and covers listing packets too', () => {
    const fresh = packet(packetHtml, { sentAt: ago(2 * 60_000) });
    const out = at({ members: [member()], requests: [fresh] });
    expect(out.rows).toEqual([]);
    expect(out.justMailed.map((s) => s.doc)).toEqual([PACKET_KIND]);
    const old = packet(packetHtml, { sentAt: ago(2 * 3_600_000) });
    expect(at({ members: [member()], requests: [old] }).rows[0]).toMatchObject({
      action: 'resend',
      requestId: old.id,
    });
  });

  it('still replaces an outdated request even if it went out just now', () => {
    const recent = packet(oldPacketHtml, { sentAt: ago(60_000) });
    const out = at({ members: [member()], requests: [recent] });
    expect(out.rows[0]).toMatchObject({ action: 'replace_outdated', voidIds: [recent.id] });
  });
});

describe('remind routes are Admin only', () => {
  const base: AppSession = {
    userId: 'admin-1',
    authUserId: 'auth-1',
    email: 'admin@example.com',
    name: 'Ada Admin',
    role: 'admin',
    memberId: null,
    siteAdmin: true,
    title: '',
    director: false,
  };
  const OFFICER: AppSession = { ...base, userId: 'off-1', siteAdmin: false, title: 'Secretary' };
  const MEMBER: AppSession = { ...base, userId: 'mem-1', role: 'member', siteAdmin: false };
  const ctx = (session: AppSession | null, method = 'GET') =>
    ({
      locals: { session },
      request: new Request('http://localhost/api/agreements/remind-all', {
        method,
        ...(method === 'POST' ? { body: JSON.stringify({ rows: [{ email: 'x@y.z' }] }) } : {}),
      }),
    }) as unknown as APIContext;

  beforeEach(() => {
    remindMocks.loadReminderPlan.mockClear();
    remindMocks.remindEveryone.mockClear();
  });

  it('refuses officers and members with a 403 and runs nothing', async () => {
    const { GET } = await import('@/pages/api/agreements/remind-preview');
    const { POST } = await import('@/pages/api/agreements/remind-all');
    for (const s of [OFFICER, MEMBER]) {
      expect((await GET(ctx(s))).status).toBe(403);
      expect((await POST(ctx(s, 'POST'))).status).toBe(403);
    }
    expect((await POST(ctx(null, 'POST'))).status).toBe(401);
    expect(remindMocks.loadReminderPlan).not.toHaveBeenCalled();
    expect(remindMocks.remindEveryone).not.toHaveBeenCalled();
  });

  it('lets the Admin preview and send, with the Admin as the sender', async () => {
    const { GET } = await import('@/pages/api/agreements/remind-preview');
    const { POST } = await import('@/pages/api/agreements/remind-all');
    expect((await GET(ctx(base))).status).toBe(200);
    expect((await POST(ctx(base, 'POST'))).status).toBe(200);
    // The body's list is ignored: the server recomputes the plan.
    expect(remindMocks.remindEveryone).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Ada Admin', userId: 'admin-1' }),
    );
  });
});
