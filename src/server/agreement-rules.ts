/**
 * Pure rules for officer and board agreements: who needs which one, where a
 * person stands, and who may sign a request from the portal. No database.
 */
import {
  composeForSigning,
  dutiesFromText,
  getDocText,
  isAccountDocKind,
  type AccountDocKind,
  type MergeVars,
} from '@/config/documents';
import { docSha256 } from './esign-core';
import { HttpError } from './http';
import { isOfficer } from '@/lib/officer';

export { isOfficer };

export interface AccountLike {
  id: string;
  role: 'admin' | 'member';
  siteAdmin: boolean;
  /** Officer title. A site Admin with a title is an officer; without one, not. */
  title: string | null;
  /** An Admin who serves as a vendor (the site's builder) is not an officer. */
  vendor: boolean;
  director: boolean;
  disabled?: boolean;
}

/**
 * Officers need the officer agreement and directors the board agreement. A
 * site Admin with no officer title is not an officer, so needs only the board
 * agreement if on the board; one with a title (the Executive Director) needs
 * the officer agreement too.
 */
export function requiredAgreements(u: AccountLike): AccountDocKind[] {
  if (u.disabled) return [];
  const out: AccountDocKind[] = [];
  if (isOfficer(u)) out.push('officer-agreement');
  if (u.director) out.push('board-agreement');
  return out;
}

export type AgreementState = 'not_sent' | 'sent' | 'signed';

export interface AgreementRequestLike {
  id: string;
  docKind: string;
  userId: string | null;
  status: string;
  sentAt: string;
  signedAt: string | null;
  voidedAt: string | null;
  hasPdf: boolean;
  /** The version frozen into the request (its data-version). */
  docVersion?: string | null;
}

/** The version an agreement is sent at today. */
export const currentAgreementVersion = (kind: AccountDocKind): string =>
  getDocText(kind)?.version ?? '';

/* ------------------------------------------------- what counts as signed */
/**
 * THE RULE for when a signed request counts, in one place:
 *
 * - Ethical Pledge (alone, or inside the listing packet): ANY signed version
 *   counts, for showing a listing in the directory and for the Tradesmen
 *   checklist. (hasSignedPledge / pledgeSignedMemberIds in esign.ts apply
 *   the same rule in SQL.) Reminders still offer listed members the current
 *   pledge, but an older signed one never hides a listing.
 * - Officer and board agreements: only a copy signed at the CURRENT version
 *   counts (signedAtCurrentVersion). An older signed copy stays on file and a
 *   new request goes out.
 * - An OPEN request whose frozen text is outdated (see openRequestIsOutdated
 *   in remind-plan.ts) cannot be signed at all; the signer is pointed to the
 *   newest email.
 */
export const PLEDGE_DOC_KINDS = ['listing-packet', 'ethical-pledge'] as const;

/** A signed, not voided pledge or packet, in any version: enough to publish. */
export function pledgeCountsForPublishing(r: {
  docKind: string;
  status: string;
  signedAt: Date | string | null;
  voidedAt?: Date | string | null;
}): boolean {
  return (
    (PLEDGE_DOC_KINDS as readonly string[]).includes(r.docKind) &&
    Boolean(r.signedAt) &&
    r.status !== 'voided' &&
    !r.voidedAt
  );
}

/** Whether a signed request counts as signed, by the rule above. */
export function countsAsSigned(r: {
  docKind: string;
  status: string;
  signedAt: Date | string | null;
  voidedAt?: Date | string | null;
  docVersion?: string | null;
}): boolean {
  if (!r.signedAt || r.voidedAt || r.status === 'voided') return false;
  if (isAccountDocKind(r.docKind)) return signedAtCurrentVersion(r, r.docKind);
  return true;
}

/**
 * A signed copy counts only at the current version: one signed from an older
 * version (the Nov 24 draft officer agreement, say) stays on file but needs a
 * new request. A copy with no version marker cannot be told apart, so it
 * counts (every request since e-signature began carries one).
 */
export function signedAtCurrentVersion(
  r: Pick<AgreementRequestLike, 'docVersion'>,
  kind: AccountDocKind,
): boolean {
  return !r.docVersion || r.docVersion === currentAgreementVersion(kind);
}

export interface AgreementStatus {
  kind: AccountDocKind;
  userId: string;
  state: AgreementState;
  requestId: string | null;
  sentAt: string | null;
  signedAt: string | null;
  hasPdf: boolean;
  /** When an older version was signed, if that is the only signed copy. */
  olderSignedAt: string | null;
}

/**
 * Where one person stands on one agreement. A signed copy at the current
 * version wins; otherwise the newest open request; voided requests and copies
 * signed from an older version do not count (olderSignedAt notes the latter).
 */
export function agreementStatus(
  requests: AgreementRequestLike[],
  userId: string,
  kind: AccountDocKind,
): AgreementStatus {
  const mine = requests
    .filter(
      (r) => r.userId === userId && r.docKind === kind && !r.voidedAt && r.status !== 'voided',
    )
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  const signed = mine.find((r) => r.signedAt && signedAtCurrentVersion(r, kind));
  const older = mine.find((r) => r.signedAt && !signedAtCurrentVersion(r, kind));
  const olderSignedAt = signed ? null : (older?.signedAt ?? null);
  const pick = signed ?? mine.find((r) => !r.signedAt);
  if (!pick)
    return {
      kind,
      userId,
      state: 'not_sent',
      requestId: null,
      sentAt: null,
      signedAt: null,
      hasPdf: false,
      olderSignedAt,
    };
  return {
    kind,
    userId,
    state: pick.signedAt ? 'signed' : 'sent',
    requestId: pick.id,
    sentAt: pick.sentAt,
    signedAt: pick.signedAt,
    hasPdf: pick.hasPdf,
    olderSignedAt,
  };
}

/**
 * Who may open and sign a request from the portal: the tradesman it was
 * addressed to (by directory entry), or the account it was sent to.
 */
export function canSignInPortal(
  s: { userId: string; memberId: string | null },
  row: { memberId: string | null; userId: string | null },
): boolean {
  if (row.userId && row.userId === s.userId) return true;
  return Boolean(s.memberId && row.memberId && row.memberId === s.memberId);
}

/** 403 for anyone else's paperwork. */
export function assertCanSignInPortal(
  s: { userId: string; memberId: string | null },
  row: { memberId: string | null; userId: string | null },
): void {
  if (!canSignInPortal(s, row))
    throw new HttpError(403, 'This paperwork was sent to someone else.');
}

export const AGREEMENT_NOUN: Record<AccountDocKind, string> = {
  'officer-agreement': 'officer agreement',
  'board-agreement': 'board agreement',
};

/** The account fields merged into an agreement. */
export interface AgreementPerson {
  name: string | null;
  email: string;
  title: string | null;
  boardTitle: string | null;
  duties: string;
}

export function agreementVars(u: AgreementPerson, kind: AccountDocKind): MergeVars {
  const title =
    kind === 'officer-agreement' ? u.title || 'an officer' : u.boardTitle || 'a director';
  return { name: u.name || u.email, title, duties: dutiesFromText(u.duties) };
}

/**
 * True when the person's name, title, or duties (or the agreement's text) no
 * longer match what was frozen into an open request, so a resend must void it
 * and send the current text instead.
 */
export function agreementIsStale(
  row: { docKind: AccountDocKind; docSha256: string },
  u: AgreementPerson,
): boolean {
  const now = composeForSigning(row.docKind, agreementVars(u, row.docKind));
  return docSha256(now.html) !== row.docSha256;
}

/**
 * Whether an open agreement can still be signed: the person must still hold
 * the role it is for (officer or director) and not be disabled. Null when
 * it may be signed; otherwise the reason, for a 410.
 */
export function agreementNoLongerApplies(
  kind: AccountDocKind,
  u: (AccountLike & { disabled: boolean }) | null,
): string | null {
  if (!u || u.disabled)
    return 'This agreement is no longer open: the account it was sent to is not active. If you think this is a mistake, contact the Guild.';
  if (!requiredAgreements(u).includes(kind))
    return kind === 'officer-agreement'
      ? 'This agreement is no longer open, since you are no longer listed as an officer. If you think this is a mistake, contact the Guild.'
      : 'This agreement is no longer open, since you are no longer listed on the board. If you think this is a mistake, contact the Guild.';
  return null;
}

/**
 * Who may see a signature request (its row and signed PDF). Officer and board
 * agreements: the Admin and the person it was sent to, nobody else, even if
 * the account was since deleted. Tradesman paperwork: every officer, and the
 * tradesman it was addressed to.
 */
export function canSeeSignRequest(
  s: { userId: string; role: 'admin' | 'member'; siteAdmin: boolean; memberId: string | null },
  row: { docKind: string; userId: string | null; memberId: string | null },
): boolean {
  if (isAccountDocKind(row.docKind)) return s.siteAdmin || row.userId === s.userId;
  return s.role === 'admin' || Boolean(s.memberId && row.memberId === s.memberId);
}
