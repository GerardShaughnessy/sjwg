import { and, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { isAccountDocKind, PACKET_KIND } from '@/config/documents';
import type { AppSession } from './auth/server';
import { db } from './db/client';
import { appUsers, members, signEvents, signRequests } from './db/schema';
import { HttpError, rateLimit } from './http';
import { resendSignRequest, sendForSignature, voidSignRequest } from './esign';
import { agreementVars } from './agreement-rules';
import {
  currentRemindVersions,
  planReminders,
  AGREEMENT_VERSION_SQL_PATTERN,
  PLEDGE_VERSION_SQL_PATTERN,
  type RemindPlan,
  type RemindRow,
  type RemindUser,
} from './remind-plan';

/**
 * "Remind everyone who hasn't signed", for the Admin. The plan is always
 * computed here from the database, never taken from the client.
 */
export async function loadReminderPlan(): Promise<RemindPlan> {
  const [users, memberRows, requests] = await Promise.all([
    db().select().from(appUsers),
    db()
      .select({
        id: members.id,
        name: members.name,
        public: members.public,
        privateEmail: members.privateEmail,
        accountEmail: appUsers.email,
        accountDisabled: appUsers.disabled,
      })
      .from(members)
      .leftJoin(appUsers, eq(appUsers.memberId, members.id)),
    db()
      .select({
        id: signRequests.id,
        docKind: signRequests.docKind,
        userId: signRequests.userId,
        memberId: signRequests.memberId,
        status: signRequests.status,
        sentAt: signRequests.sentAt,
        signedAt: signRequests.signedAt,
        voidedAt: signRequests.voidedAt,
        signerEmail: signRequests.signerEmail,
        docSha256: signRequests.docSha256,
        // Only the version marker, not the whole frozen HTML: the pledge's for
        // a packet, the agreement's own for an officer or board agreement.
        docVersion: sql<string | null>`case when ${signRequests.docKind} = ${PACKET_KIND}
          then substring(${signRequests.frozenHtml} from ${PLEDGE_VERSION_SQL_PATTERN})
          else substring(${signRequests.frozenHtml} from ${AGREEMENT_VERSION_SQL_PATTERN}) end`,
        // When it last went out: the newest sent or resent event, else when it was made.
        // A request mailed in the last few minutes is not mailed again.
        lastMailedAt: sql<Date>`coalesce((select max(${signEvents.at}) from ${signEvents}
          where ${signEvents.signRequestId} = ${signRequests.id}
            and ${signEvents.type} in ('sent', 'resent')), ${signRequests.sentAt})`.mapWith(
          signEvents.at,
        ),
      })
      .from(signRequests)
      .where(
        and(
          isNull(signRequests.voidedAt),
          or(
            isNotNull(signRequests.userId),
            eq(signRequests.docKind, PACKET_KIND),
            // A standalone pledge counts for a hidden member going public.
            eq(signRequests.docKind, 'ethical-pledge'),
          ),
        ),
      ),
  ]);
  return planReminders({
    users: users as RemindUser[],
    members: memberRows.map((m) => ({ ...m, accountDisabled: Boolean(m.accountDisabled) })),
    requests,
    current: currentRemindVersions(),
  });
}

export interface RemindResult {
  doc: RemindRow['doc'];
  action: RemindRow['action'];
  name: string;
  email: string;
  ok: boolean;
  error: string | null;
}

type By = Pick<AppSession, 'userId' | 'name'>;

async function runRow(row: RemindRow, by: By, users: Map<string, RemindUser>) {
  if (row.action === 'resend') {
    const out = await resendSignRequest(row.requestId!, by);
    return { emailed: out.emailed, error: out.mailError, email: out.row.signerEmail };
  }
  for (const id of row.voidIds) await voidSignRequest(id, by);
  if (isAccountDocKind(row.doc)) {
    const u = users.get(row.userId!);
    if (!u) throw new HttpError(404, 'That account was not found.');
    const out = await sendForSignature({
      docKind: row.doc,
      userId: u.id,
      vars: agreementVars(u, row.doc),
      name: row.name,
      email: row.email,
      sentBy: by,
    });
    if (out.existing)
      return { emailed: false, error: 'An open request already exists.', email: row.email };
    return { emailed: out.emailed, error: out.mailError, email: out.row.signerEmail };
  }
  const out = await sendForSignature({
    docKind: PACKET_KIND,
    memberId: row.memberId,
    name: row.name,
    email: row.email,
    sentBy: by,
  });
  return { emailed: out.emailed, error: out.mailError, email: out.row.signerEmail };
}

/**
 * Carry out a plan one row at a time, so a bad address never stops the rest.
 * Every send, resend, and void is logged in sign_events with the Admin's name.
 */
export async function executeReminderPlan(
  plan: Pick<RemindPlan, 'rows'>,
  by: By,
): Promise<RemindResult[]> {
  const users = new Map<string, RemindUser>();
  if (plan.rows.some((r) => r.userId)) {
    for (const u of await db().select().from(appUsers)) users.set(u.id, u as RemindUser);
  }
  // Two at a time: fast enough to finish well inside a function's time limit,
  // and within the email provider's rate limit. Results keep the plan's order.
  const results: RemindResult[] = new Array(plan.rows.length);
  let next = 0;
  async function worker() {
    while (next < plan.rows.length) {
      const i = next++;
      results[i] = await runOne(plan.rows[i]);
    }
  }
  async function runOne(row: (typeof plan.rows)[number]): Promise<RemindResult> {
    const base = { doc: row.doc, action: row.action, name: row.name };
    try {
      const out = await runRow(row, by, users);
      return {
        ...base,
        email: out.email,
        ok: out.emailed,
        error: out.emailed ? null : (out.error ?? 'The email could not be sent.'),
      };
    } catch (err) {
      console.error('[remind] could not send', row.doc, 'to', row.userId ?? row.memberId, err);
      return {
        ...base,
        email: row.email,
        ok: false,
        error: err instanceof Error ? err.message : 'Something went wrong.',
      };
    }
  }
  await Promise.all([worker(), worker()]);
  return results;
}

export const REMIND_GUARD_MS = 60_000;

/**
 * Recompute, then send. Refuses a second run within a minute on this instance
 * (a double click); across instances, and on a rerun after a timeout, the
 * plan itself skips anything emailed in the last ten minutes.
 */
export async function remindEveryone(by: By) {
  if (!rateLimit('remind-all', 1, REMIND_GUARD_MS))
    throw new HttpError(
      429,
      'Reminders just went out. Wait a minute, then check the list again before sending more.',
    );
  const plan = await loadReminderPlan();
  const results = await executeReminderPlan(plan, by);
  return {
    results,
    noEmail: plan.noEmail,
    justMailed: plan.justMailed.map((j) => ({
      name: j.name,
      doc: j.doc,
      mailedAt: j.mailedAt.toISOString(),
    })),
  };
}
