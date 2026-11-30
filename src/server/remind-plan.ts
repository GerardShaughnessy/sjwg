/**
 * Pure planning for "Remind everyone who hasn't signed": who gets which
 * document, and whether that is a fresh link, a first send, or a replacement
 * for a request frozen with outdated text. No database, no email.
 */
import {
  composeForSigning,
  PACKET_KIND,
  TRADESMAN_DOCUMENTS,
  type AccountDocKind,
} from '@/config/documents';
import { docSha256 } from './esign-core';
import {
  agreementIsStale,
  pledgeCountsForPublishing,
  requiredAgreements,
  signedAtCurrentVersion,
  type AccountLike,
  type AgreementPerson,
} from './agreement-rules';

export type RemindDoc = AccountDocKind | typeof PACKET_KIND;
export type RemindAction = 'resend' | 'send_new' | 'replace_outdated';

export interface RemindUser extends AccountLike {
  name: string | null;
  email: string;
  title: string | null;
  boardTitle: string | null;
  duties: string;
  disabled: boolean;
}

export interface RemindMember {
  id: string;
  name: string;
  /** Listed in the public directory. */
  public: boolean;
  privateEmail: string | null;
  /** The linked login's email, if any. */
  accountEmail: string | null;
  /** The linked login is disabled. */
  accountDisabled: boolean;
}

export interface RemindRequest {
  id: string;
  docKind: string;
  userId: string | null;
  memberId: string | null;
  status: string;
  sentAt: Date;
  signedAt: Date | null;
  voidedAt: Date | null;
  signerEmail: string;
  docSha256: string;
  /**
   * The version frozen into the request: for a listing packet, the
   * data-version on its Ethical Pledge section; for an officer or board
   * agreement, the agreement's own data-version.
   */
  docVersion: string | null;
  /**
   * When it was last emailed: the newest sent or resent event, else sentAt.
   * Omitted means sentAt.
   */
  lastMailedAt?: Date | null;
}

/** An open request with current text emailed this recently is not emailed again. */
export const RECENTLY_MAILED_MS = 10 * 60_000;

export interface RemindCurrent {
  pledgeVersion: string;
  /** sha256 of the listing packet as it would be frozen today. */
  packetSha256: string;
}

export interface RemindRow {
  doc: RemindDoc;
  action: RemindAction;
  name: string;
  email: string;
  userId: string | null;
  memberId: string | null;
  /** The open request to resend. */
  requestId: string | null;
  /** Open requests with outdated text, voided before the new one goes out. */
  voidIds: string[];
}

/** Someone skipped because their current request went out moments ago. */
export interface RemindSkipped {
  doc: RemindDoc;
  name: string;
  email: string;
  mailedAt: Date;
}

export interface RemindPlan {
  rows: RemindRow[];
  /** Emailed within RECENTLY_MAILED_MS (a double click, or a rerun after a timeout): not resent. */
  justMailed: RemindSkipped[];
  /** Members who need the packet but have no email on file. */
  noEmail: { memberId: string; name: string }[];
}

/** sha256 of the listing packet as it would be frozen today. */
export const currentPacketSha256 = () => docSha256(composeForSigning(PACKET_KIND).html);

/** The Ethical Pledge version and packet hash a request would be frozen with today. */
export function currentRemindVersions(): RemindCurrent {
  const pledge = TRADESMAN_DOCUMENTS.find((d) => d.slug === 'ethical-pledge');
  if (!pledge) throw new Error('The Ethical Pledge is missing from the listing packet.');
  return { pledgeVersion: pledge.version, packetSha256: currentPacketSha256() };
}

const PLEDGE_VERSION_RE = /data-doc="ethical-pledge" data-version="([^"]*)"/;

/**
 * The Ethical Pledge version frozen into a packet or pledge: renderDocHtml
 * writes `data-doc="ethical-pledge" data-version="..."` on the pledge's
 * section. Null when the marker is missing.
 */
export function frozenPledgeVersion(html: string): string | null {
  return PLEDGE_VERSION_RE.exec(html)?.[1] ?? null;
}

/** An officer or board agreement's own frozen version (its section's data-version). */
export function frozenAgreementVersion(html: string): string | null {
  return /data-version="([^"]*)"/.exec(html)?.[1] ?? null;
}

/** The same pattern, for Postgres `substring(... from ...)`, so the HTML is never loaded. */
export const PLEDGE_VERSION_SQL_PATTERN = 'data-doc="ethical-pledge" data-version="([^"]*)"';
/** An officer or board agreement's own version: the first (only) data-version in it. */
export const AGREEMENT_VERSION_SQL_PATTERN = 'data-version="([^"]*)"';

/**
 * True when a signed packet carries the current pledge. Packets frozen without
 * the version marker count as current only when their text matches today's
 * packet byte for byte.
 */
export function packetHasCurrentPledge(r: RemindRequest, cur: RemindCurrent): boolean {
  if (r.docVersion) return r.docVersion === cur.pledgeVersion;
  return r.docSha256 === cur.packetSha256;
}

/**
 * True when an open request was frozen with text that is no longer current,
 * by the same rules the planner uses to replace it: a listing packet must
 * match today's packet byte for byte; an officer or board agreement must
 * match what would be frozen today for that person (name, title, duties and
 * text). Other documents are never treated as outdated. Such a request cannot
 * be signed: the signer is sent to the newest email instead.
 */
export function openRequestIsOutdated(
  r: { docKind: string; docSha256: string },
  ctx: { current: Pick<RemindCurrent, 'packetSha256'>; person?: AgreementPerson | null },
): boolean {
  if (r.docKind === PACKET_KIND) return r.docSha256 !== ctx.current.packetSha256;
  if (r.docKind === 'officer-agreement' || r.docKind === 'board-agreement')
    return ctx.person
      ? agreementIsStale({ docKind: r.docKind, docSha256: r.docSha256 }, ctx.person)
      : false;
  return false;
}

const live = (r: RemindRequest) => !r.voidedAt && r.status !== 'voided';
const isOpen = (r: RemindRequest) => live(r) && !r.signedAt;
const newestFirst = (a: RemindRequest, b: RemindRequest) => b.sentAt.getTime() - a.sentAt.getTime();

const mailedAt = (r: RemindRequest) => r.lastMailedAt ?? r.sentAt;

type Decision = Pick<RemindRow, 'action' | 'requestId' | 'voidIds'> & {
  resendEmail: string | null;
};

function decide(
  open: RemindRequest[],
  isCurrent: (r: RemindRequest) => boolean,
  now: Date,
): Decision | { skip: Date; resendEmail: string } {
  const sorted = open.slice().sort(newestFirst);
  const current = sorted.find(isCurrent);
  if (current && now.getTime() - mailedAt(current).getTime() < RECENTLY_MAILED_MS)
    return { skip: mailedAt(current), resendEmail: current.signerEmail };
  if (current)
    return {
      action: 'resend',
      requestId: current.id,
      voidIds: [],
      resendEmail: current.signerEmail,
    };
  if (sorted.length)
    return {
      action: 'replace_outdated',
      requestId: null,
      voidIds: sorted.map((r) => r.id),
      resendEmail: null,
    };
  return { action: 'send_new', requestId: null, voidIds: [], resendEmail: null };
}

/**
 * Everyone who should get a reminder, and what each gets:
 * - Officer Agreement: enabled officers (see isOfficer), unsigned.
 * - Board Agreement: enabled directors, unsigned.
 * - Listing packet: public members with no signed packet on the current
 *   pledge, and hidden members with a linked login and no signed pledge at
 *   all (they need it to go public).
 * An open request with the current text is resent (fresh link); one with
 * outdated text is voided and replaced; otherwise a new one is sent. An open
 * request with the current text emailed in the last ten minutes is skipped
 * (listed in justMailed), so a double click across function instances or a
 * rerun after a timeout never emails anyone twice.
 */
export function planReminders(input: {
  users: RemindUser[];
  members: RemindMember[];
  requests: RemindRequest[];
  current: RemindCurrent;
  now?: Date;
}): RemindPlan {
  const { users, members, requests, current } = input;
  const now = input.now ?? new Date();
  const rows: RemindRow[] = [];
  const justMailed: RemindSkipped[] = [];
  const noEmail: RemindPlan['noEmail'] = [];

  const byUser = new Map<string, RemindRequest[]>();
  const byMember = new Map<string, RemindRequest[]>();
  for (const r of requests) {
    if (!live(r)) continue;
    if (r.userId) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r]);
    if (r.memberId) byMember.set(r.memberId, [...(byMember.get(r.memberId) ?? []), r]);
  }

  const sortedUsers = users
    .slice()
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  for (const kind of ['officer-agreement', 'board-agreement'] as const) {
    for (const u of sortedUsers) {
      if (u.disabled || !requiredAgreements(u).includes(kind)) continue;
      const mine = (byUser.get(u.id) ?? []).filter((r) => r.docKind === kind);
      // Signed at the current version: done. A copy signed from an older
      // version stays on file, and a new request goes out.
      if (mine.some((r) => r.signedAt && signedAtCurrentVersion(r, kind))) continue;
      const d = decide(
        mine.filter(isOpen),
        (r) => !openRequestIsOutdated(r, { current, person: u }),
        now,
      );
      if ('skip' in d) {
        justMailed.push({
          doc: kind,
          name: u.name || u.email,
          email: d.resendEmail,
          mailedAt: d.skip,
        });
        continue;
      }
      rows.push({
        doc: kind,
        action: d.action,
        name: u.name || u.email,
        email: d.resendEmail ?? u.email.toLowerCase(),
        userId: u.id,
        memberId: null,
        requestId: d.requestId,
        voidIds: d.voidIds,
      });
    }
  }

  const seen = new Set<string>();
  const sortedMembers = members.slice().sort((a, b) => a.name.localeCompare(b.name));
  for (const m of sortedMembers) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    // A hidden entry with a linked login needs the pledge before it can go
    // public, so it gets the packet too. A hidden entry with no login is left alone.
    const hasLogin = Boolean(m.accountEmail);
    if (m.accountDisabled || (!m.public && !hasLogin)) continue;
    const mine = byMember.get(m.id) ?? [];
    const packets = mine.filter((r) => r.docKind === PACKET_KIND);
    if (m.public) {
      // Listed: reminded until a packet with the current pledge is signed.
      if (packets.some((r) => r.signedAt && packetHasCurrentPledge(r, current))) continue;
    } else if (mine.some((r) => r.signedAt && pledgeCountsForPublishing(r))) {
      // Hidden: any signed pledge already lets them go public (see pledgeCountsForPublishing).
      continue;
    }
    const d = decide(packets.filter(isOpen), (r) => !openRequestIsOutdated(r, { current }), now);
    if ('skip' in d) {
      justMailed.push({ doc: PACKET_KIND, name: m.name, email: d.resendEmail, mailedAt: d.skip });
      continue;
    }
    // The same address the Tradesmen page sends to: private email, then the login's.
    const email = (d.resendEmail ?? (m.privateEmail || m.accountEmail || '')).trim().toLowerCase();
    if (!email) {
      noEmail.push({ memberId: m.id, name: m.name });
      continue;
    }
    rows.push({
      doc: PACKET_KIND,
      action: d.action,
      name: m.name,
      email,
      userId: null,
      memberId: m.id,
      requestId: d.requestId,
      voidIds: d.voidIds,
    });
  }

  return { rows, justMailed, noEmail };
}
