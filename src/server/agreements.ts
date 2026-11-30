import { eq } from 'drizzle-orm';
import {
  BLANK_VARS,
  composeForSigning,
  isAccountDocKind,
  PACKET_KIND,
  type AccountDocKind,
} from '@/config/documents';
import type { AppSession } from './auth/server';
import { db } from './db/client';
import { appUsers } from './db/schema';
import { HttpError } from './http';
import {
  accountSignRequests,
  getSignRequest,
  resendSignRequest,
  sendForSignature,
  toView,
  voidSignRequest,
} from './esign';
import {
  agreementIsStale,
  agreementNoLongerApplies,
  agreementStatus,
  agreementVars,
  requiredAgreements,
  type AgreementStatus,
} from './agreement-rules';
import { executeReminderPlan, loadReminderPlan } from './remind';
import { currentPacketSha256, openRequestIsOutdated } from './remind-plan';
import { versionMarkers } from './version-markers';

export { agreementVars };

/**
 * Officer and board agreements: sent to an account (sign_requests.user_id),
 * with the person's name, title, and duties merged in. A missing signature
 * shows a banner and a to-do but never blocks the portal.
 */
type UserRow = typeof appUsers.$inferSelect;

async function loadUser(id: string): Promise<UserRow> {
  const [u] = await db().select().from(appUsers).where(eq(appUsers.id, id)).limit(1);
  if (!u) throw new HttpError(404, 'That account was not found.');
  return u;
}

function assertNeeds(u: UserRow, kind: AccountDocKind) {
  if (!requiredAgreements(u).includes(kind))
    throw new HttpError(
      400,
      kind === 'officer-agreement'
        ? 'Only an enabled officer gets the officer agreement.'
        : 'Only an enabled director gets the board agreement.',
    );
}

/** Send one agreement. Refuses when one is already signed or waiting: resend that instead. */
export async function sendAgreement(
  kind: AccountDocKind,
  userId: string,
  by: Pick<AppSession, 'userId' | 'name'>,
) {
  const u = await loadUser(userId);
  assertNeeds(u, kind);
  const now = agreementStatus(await accountSignRequests(u.id), u.id, kind);
  if (now.state === 'signed') throw new HttpError(409, `${u.name || u.email} already signed it.`);
  if (now.state === 'sent')
    throw new HttpError(409, 'It was already sent. Use Resend to email a new link.');
  const out = await sendForSignature({
    docKind: kind,
    userId: u.id,
    vars: agreementVars(u, kind),
    name: u.name || u.email,
    email: u.email,
    sentBy: by,
  });
  return {
    request: toView(out.row),
    emailed: out.emailed,
    mailError: out.mailError,
    link: out.link,
    // A double click: the first click's request, not a second one.
    existing: out.existing,
  };
}

export const STALE_RESENT =
  'Their name, title, or duties, or the agreement itself, changed since it was sent, so the old request was voided and a new one was sent with the current text.';

/**
 * A new link for an open officer or board agreement. When the person's name,
 * title, or duties no longer match the frozen text, the old request is voided
 * and a fresh one goes out with the current text (`replaced`).
 */
export async function resendAgreement(requestId: string, by: Pick<AppSession, 'userId' | 'name'>) {
  const row = await getSignRequest(requestId);
  if (!row) throw new HttpError(404, 'That signature request was not found.');
  if (!isAccountDocKind(row.docKind))
    throw new HttpError(400, 'That is not an officer or board agreement.');
  const kind = row.docKind;
  const u = row.userId && !row.signedAt && !row.voidedAt ? await loadUser(row.userId) : null;
  if (u && agreementIsStale({ docKind: kind, docSha256: row.docSha256 }, u)) {
    assertNeeds(u, kind);
    await voidSignRequest(row.id, by);
    const out = await sendForSignature({
      docKind: kind,
      userId: u.id,
      vars: agreementVars(u, kind),
      name: u.name || u.email,
      email: u.email,
      sentBy: by,
    });
    return {
      row: out.row,
      emailed: out.emailed,
      mailError: out.mailError,
      link: out.link,
      replaced: true,
      message: STALE_RESENT,
    };
  }
  const out = await resendSignRequest(requestId, by);
  return {
    row: out.row,
    emailed: out.emailed,
    mailError: out.mailError,
    link: out.link,
    replaced: false,
    message: null,
  };
}

/**
 * 410 when an open officer or board agreement can no longer be signed: the
 * person is disabled, or no longer an officer (or no longer on the board).
 * Tradesman paperwork passes through untouched.
 */
export async function assertAgreementStillApplies(row: {
  docKind: string;
  userId: string | null;
}): Promise<void> {
  if (!isAccountDocKind(row.docKind)) return;
  const [u] = row.userId
    ? await db().select().from(appUsers).where(eq(appUsers.id, row.userId)).limit(1)
    : [];
  const why = agreementNoLongerApplies(row.docKind, u ?? null);
  if (why) throw new HttpError(410, why);
}

export const REPLACED_MESSAGE =
  'This version has been replaced. Check your email for the newest link, or ask the Guild to send it.';

/**
 * True when an open request was frozen with outdated text (see
 * openRequestIsOutdated), so it must not be signed. Signed and voided
 * requests are never outdated; they have their own states.
 */
export async function requestIsOutdated(row: {
  docKind: string;
  docSha256: string;
  frozenHtml?: string | null;
  userId: string | null;
  signedAt: Date | null;
  voidedAt: Date | null;
}): Promise<boolean> {
  if (row.signedAt || row.voidedAt) return false;
  // Signing is blocked only when a document's VERSION changed, never because
  // someone's name, title, or duties were edited after it was sent.
  const frozen = row.frozenHtml ? versionMarkers(row.frozenHtml) : '';
  if (frozen && (row.docKind === PACKET_KIND || isAccountDocKind(row.docKind))) {
    const now = isAccountDocKind(row.docKind)
      ? composeForSigning(row.docKind, BLANK_VARS)
      : composeForSigning(row.docKind);
    return frozen !== versionMarkers(now.html);
  }
  if (row.docKind === PACKET_KIND)
    return openRequestIsOutdated(row, { current: { packetSha256: currentPacketSha256() } });
  if (isAccountDocKind(row.docKind) && row.userId) {
    const [u] = await db().select().from(appUsers).where(eq(appUsers.id, row.userId)).limit(1);
    return openRequestIsOutdated(row, {
      current: { packetSha256: '' },
      person: u ?? null,
    });
  }
  return false;
}

/** 410 for a request that can no longer be signed: role gone, or text replaced. */
export async function assertStillSignable(row: {
  docKind: string;
  docSha256: string;
  userId: string | null;
  signedAt: Date | null;
  voidedAt: Date | null;
}): Promise<void> {
  await assertAgreementStillApplies(row);
  if (await requestIsOutdated(row)) throw new HttpError(410, REPLACED_MESSAGE);
}

/**
 * Everyone who needs this agreement and has not signed it at the current
 * version, worked out by the same planner as "Remind everyone who hasn't
 * signed": a first send for those never sent one (or who signed only an older
 * version), a fresh link for an open request with the current text, and a
 * void plus new request for an open one with outdated text.
 */
export async function sendAgreementToAll(
  kind: AccountDocKind,
  by: Pick<AppSession, 'userId' | 'name'>,
) {
  const plan = await loadReminderPlan();
  const rows = plan.rows.filter((r) => r.doc === kind);
  const done = await executeReminderPlan({ rows }, by);
  const result = {
    sent: [] as string[],
    resent: [] as string[],
    /** Resent as a new request, because the text frozen into the old one is out of date. */
    replaced: [] as string[],
    failed: [] as string[],
    /** Emailed in the last ten minutes, so not sent again. */
    justMailed: plan.justMailed.filter((j) => j.doc === kind).map((j) => j.name),
  };
  for (const r of done) {
    if (!r.ok) result.failed.push(r.name);
    else if (r.action === 'resend') result.resent.push(r.name);
    else if (r.action === 'replace_outdated') result.replaced.push(r.name);
    else result.sent.push(r.name);
  }
  return result;
}

/** Every required agreement for every enabled account, for the Officers and Board pages. */
export async function allAgreementStatuses(): Promise<AgreementStatus[]> {
  const [users, requests] = await Promise.all([
    db().select().from(appUsers).where(eq(appUsers.disabled, false)),
    accountSignRequests(),
  ]);
  return users.flatMap((u) => requiredAgreements(u).map((k) => agreementStatus(requests, u.id, k)));
}

/** The logged-in person's own required agreements. */
export async function myAgreements(
  s: Pick<AppSession, 'userId' | 'role' | 'siteAdmin' | 'title' | 'director' | 'vendor'>,
): Promise<AgreementStatus[]> {
  const kinds = requiredAgreements({
    id: s.userId,
    role: s.role,
    siteAdmin: s.siteAdmin,
    title: s.title,
    vendor: Boolean(s.vendor),
    director: s.director,
  });
  if (kinds.length === 0) return [];
  const requests = await accountSignRequests(s.userId);
  return kinds.map((k) => agreementStatus(requests, s.userId, k));
}
