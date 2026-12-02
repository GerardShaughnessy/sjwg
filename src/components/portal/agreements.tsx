import { useState } from 'react';
import {
  agreements as api,
  users,
  type AgreementKind,
  type AgreementStatus,
  type RemindAction,
  type RemindDoc,
  type RemindPreview,
  type RemindResult,
} from '@/lib/api';
import { useResource } from '@/lib/hooks';
import { getDocText } from '@/config/documents';
import { formatShortDate } from '@/lib/events';
import { emailedJustNow, nothingToSend } from '@/lib/remind-copy';
import { ErrorStrip, inputCls, msg, Status } from './ui';
import { Badge, Card, pBtn, pBtnQuiet, pLink } from './layout';

/** Officer and board agreements in the portal: the banner, the to-do, and the Admin's controls. */
export const NOUN: Record<AgreementKind, string> = {
  'officer-agreement': 'officer agreement',
  'board-agreement': 'board agreement',
};
const TITLE: Record<AgreementKind, string> = {
  'officer-agreement': 'Officer agreement',
  'board-agreement': 'Board agreement',
};
/** Still a draft for attorney review (the Board Agreement), or final (the Officer Agreement). */
const isDraft = (kind: AgreementKind) => getDocText(kind)?.draft ?? true;

/** The words and tone for one status: Not sent, Sent, not signed, or Signed <date>. */
export function statusBadge(st: AgreementStatus | undefined) {
  if (st?.olderSignedAt && st.state !== 'signed')
    return (
      <Badge tone="waiting">
        Signed an older version {formatShortDate(st.olderSignedAt)}
        {st.state === 'sent' ? '; current version sent' : ''}
      </Badge>
    );
  if (!st || st.state === 'not_sent') return <Badge tone="neutral">Not sent</Badge>;
  if (st.state === 'sent') return <Badge tone="waiting">Sent, not signed</Badge>;
  return <Badge tone="done">Signed {st.signedAt ? formatShortDate(st.signedAt) : ''}</Badge>;
}

const waiting = (list: AgreementStatus[] | undefined) =>
  (list ?? []).filter((a) => a.state === 'sent' && a.requestId);

/**
 * The prominent strip at the top of every portal page while a sent agreement
 * waits for a signature. It never blocks anything.
 */
export function AgreementBanner({ agreements }: { agreements: AgreementStatus[] | undefined }) {
  const open = waiting(agreements);
  if (open.length === 0) return null;
  return (
    <div className="mb-6 flex flex-col gap-3">
      {open.map((a) => (
        <section
          key={a.kind}
          aria-labelledby={`agreement-banner-${a.kind}`}
          className="border-brick bg-paper flex flex-wrap items-center justify-between gap-3 rounded-md border-2 border-l-8 px-4 py-3 font-sans"
        >
          <div className="min-w-0">
            <h2 id={`agreement-banner-${a.kind}`} className="text-[1.05rem] font-semibold">
              Please read and sign your {NOUN[a.kind]}
            </h2>
            <p className="text-ash text-[0.9rem]">
              The Admin sent it{a.sentAt ? ` on ${formatShortDate(a.sentAt)}` : ''}.{' '}
              {isDraft(a.kind)
                ? 'It is a draft for attorney review, so the portal keeps working while you read it.'
                : 'Read it, then sign with your typed name. The portal keeps working in the meantime.'}
            </p>
          </div>
          <a href={api.signUrl(a.requestId!)} className={pBtn}>
            Sign now
          </a>
        </section>
      ))}
    </div>
  );
}

/** The to-do on an officer's Dashboard or a director's Home. */
export function AgreementTodo({ agreements }: { agreements: AgreementStatus[] | undefined }) {
  const open = waiting(agreements);
  if (open.length === 0) return null;
  return (
    <Card title="To do">
      <ul className="divide-mortar flex flex-col divide-y font-sans">
        {open.map((a) => (
          <li
            key={a.kind}
            className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <p className="font-semibold">Sign your {NOUN[a.kind]}</p>
              <p className="text-ash text-[0.9rem]">
                Read it, then sign with your typed name. You get a signed PDF by email.
              </p>
            </div>
            <a href={api.signUrl(a.requestId!)} className={pBtn}>
              Sign now
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * "Your officer agreement: Signed Nov 24, 2026 (PDF)" on the person's own card.
 * `signLinkOnly` is for an Admin on their own card, whose Admin controls
 * already show the status: only a waiting request's Sign now link is added.
 */
export function MyAgreementLine({
  kind,
  signLinkOnly = false,
}: {
  kind: AgreementKind;
  signLinkOnly?: boolean;
}) {
  const { data } = useResource(() => api.mine(), []);
  const st = data?.find((a) => a.kind === kind);
  if (!data || !st) return null;
  if (signLinkOnly && !(st.state === 'sent' && st.requestId)) return null;
  return (
    <div className="border-mortar flex flex-wrap items-center gap-2 border-t pt-3 text-[0.95rem]">
      <span className="font-semibold">Your {NOUN[kind]}</span>
      {statusBadge(st)}
      {st.state === 'sent' && st.requestId && (
        <a href={api.signUrl(st.requestId)} className={pLink}>
          Sign now
        </a>
      )}
      {st.state === 'signed' && st.hasPdf && st.requestId && (
        <a href={api.pdfUrl(st.requestId)} className={pLink}>
          Signed PDF
        </a>
      )}
      {st.state === 'not_sent' && (
        <span className="text-ash">
          {st.olderSignedAt
            ? 'The Admin will send you the current version to sign.'
            : 'The Admin has not sent it yet.'}
        </span>
      )}
    </div>
  );
}

/** The Admin's controls for one person: status, then Send, or Resend and Void. */
export function AgreementControls({
  kind,
  userId,
  name,
  status,
}: {
  kind: AgreementKind;
  userId: string;
  name: string;
  status: AgreementStatus | undefined;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const first = name.split(' ')[0];

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setErr('');
    setNote('');
    try {
      const r = (await fn()) as
        { emailed?: boolean; message?: string | null; existing?: boolean } | undefined;
      const said = r?.existing
        ? 'It was already sent. Use Resend to email a new link.'
        : r?.message
          ? `${done} ${r.message}`
          : done;
      setNote(r && r.emailed === false && !r.existing ? `${said} The email did not go out.` : said);
    } catch (e) {
      setErr(msg(e, 'Could not do that.'));
    } finally {
      setBusy(false);
    }
  }

  const st = status;
  return (
    <div className="border-mortar flex flex-col gap-2 border-t pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[0.9rem] font-semibold">{TITLE[kind]}</span>
        {statusBadge(st)}
        {st?.state === 'signed' && st.hasPdf && st.requestId && (
          <a href={api.pdfUrl(st.requestId)} className={`${pLink} text-[0.9rem]`}>
            PDF
          </a>
        )}
      </div>
      {st?.state !== 'signed' && (
        <div className="flex flex-wrap items-center gap-2">
          {!st || st.state === 'not_sent' ? (
            <button
              type="button"
              className={pBtnQuiet}
              disabled={busy}
              aria-busy={busy}
              onClick={() =>
                act(() => api.send(kind, userId), `Sent the ${NOUN[kind]} to ${first}.`)
              }
            >
              {busy ? 'Sending…' : `Send ${NOUN[kind]}`}
            </button>
          ) : (
            <>
              <button
                type="button"
                className={pBtnQuiet}
                disabled={busy}
                onClick={() => act(() => api.resend(st.requestId!), `Sent ${first} a new link.`)}
              >
                Resend
              </button>
              <button
                type="button"
                className={pBtnQuiet}
                disabled={busy}
                onClick={() =>
                  act(() => api.void(st.requestId!), `Withdrew the ${NOUN[kind]} sent to ${first}.`)
                }
              >
                Void
              </button>
            </>
          )}
        </div>
      )}
      {err && <ErrorStrip>{err}</ErrorStrip>}
      <Status>{note}</Status>
    </div>
  );
}

/** "Send to every officer who hasn't signed" for the top of the page. */
export function SendAllAgreements({
  kind,
  statuses,
  who,
}: {
  kind: AgreementKind;
  statuses: AgreementStatus[];
  /** "officer" or "director" */
  who: string;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const mine = statuses.filter((s) => s.kind === kind);
  const unsigned = mine.filter((s) => s.state !== 'signed').length;
  const signed = mine.length - unsigned;

  async function go() {
    setBusy(true);
    setErr('');
    setNote('');
    try {
      const r = await api.sendAll(kind);
      const parts = [
        r.sent.length ? `Sent to ${r.sent.length}.` : '',
        r.resent.length ? `New link to ${r.resent.length}.` : '',
        r.replaced.length
          ? `Voided an out-of-date request and sent the current text: ${r.replaced.join(', ')}.`
          : '',
        r.failed.length ? `Did not go out for ${r.failed.join(', ')}.` : '',
      ].filter(Boolean);
      const recent = r.justMailed ?? [];
      setNote(
        [parts.length ? parts.join(' ') : nothingToSend(recent.length), emailedJustNow(recent)]
          .filter(Boolean)
          .join(' '),
      );
    } catch (e) {
      setErr(msg(e, 'Could not send them.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={`${TITLE[kind]}s`}>
      <div className="flex flex-col gap-3 font-sans">
        <p className="text-ash text-[0.95rem]">
          {isDraft(kind) ? 'A draft for attorney review. ' : ''}Each {who} gets it with their name,
          title, and duties filled in. {signed} of {mine.length} signed.{' '}
          <a href={`/documents/${kind}`} className={pLink}>
            {isDraft(kind) ? 'Read the draft' : 'Read the agreement'}
          </a>
        </p>
        <div>
          <button
            type="button"
            className={pBtn}
            disabled={busy || unsigned === 0}
            aria-busy={busy}
            onClick={go}
          >
            {busy ? 'Sending…' : `Send to every ${who} who hasn't signed`}
          </button>
        </div>
        {err && <ErrorStrip>{err}</ErrorStrip>}
        <Status>{note}</Status>
      </div>
    </Card>
  );
}

const REMIND_DOC: Record<RemindDoc, string> = {
  'officer-agreement': 'Officer Agreement',
  'board-agreement': 'Board Agreement',
  'listing-packet': 'Listing packet',
};
const REMIND_ACTION: Record<RemindAction, string> = {
  resend: 'Resend with a fresh link',
  send_new: 'Send new',
  replace_outdated: 'Replace outdated (voids the old request)',
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The Admin's "Remind everyone who hasn't signed": officer and board
 * agreements and the listing packet. Shows exactly who gets what before
 * anything is sent; the server works the list out again when sending.
 */
export function RemindEveryone() {
  const [stage, setStage] = useState<'idle' | 'loading' | 'preview' | 'sending' | 'done'>('idle');
  const [preview, setPreview] = useState<RemindPreview | null>(null);
  const [results, setResults] = useState<RemindResult[]>([]);
  const [doneJustMailed, setDoneJustMailed] = useState<NonNullable<RemindPreview['justMailed']>>(
    [],
  );
  const [doneNoEmail, setDoneNoEmail] = useState<string[]>([]);
  const [err, setErr] = useState('');

  async function load() {
    setErr('');
    setStage('loading');
    try {
      setPreview(await api.remindPreview());
      setStage('preview');
    } catch (e) {
      setErr(msg(e, 'Could not work out who needs a reminder.'));
      setStage('idle');
    }
  }
  async function send() {
    setErr('');
    setStage('sending');
    try {
      const r = await api.remindAll();
      setResults(r.results);
      setDoneJustMailed(r.justMailed ?? []);
      setDoneNoEmail((r.noEmail ?? []).map((m) => m.name));
      setStage('done');
    } catch (e) {
      setErr(msg(e, 'Could not send the reminders.'));
      setStage('preview');
    }
  }

  const rows = preview?.rows ?? [];
  const sent = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  const cell = 'py-2 pr-3 align-top';

  return (
    <Card title="Unsigned paperwork">
      <div className="flex flex-col gap-3 font-sans">
        <p className="text-ash text-[0.95rem]">
          One email per document to every officer and director who has not signed their agreement,
          and every tradesman with a public entry and no signed listing packet on the current Ethical Pledge.
          You see the list before anything is sent.
        </p>
        {(stage === 'idle' || stage === 'loading' || stage === 'done') && (
          <div>
            <button
              type="button"
              className={pBtn}
              disabled={stage === 'loading'}
              aria-busy={stage === 'loading'}
              onClick={load}
            >
              {stage === 'loading' ? 'Checking…' : "Remind everyone who hasn't signed"}
            </button>
          </div>
        )}
        {(stage === 'preview' || stage === 'sending') && preview && (
          <div className="flex flex-col gap-3">
            {rows.length === 0 ? (
              <p className="font-semibold">
                {nothingToSend(
                  preview.justMailed?.length ?? 0,
                  preview.noEmail.map((m) => m.name),
                )}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[0.92rem]">
                  <caption className="sr-only">Reminders that will be sent</caption>
                  <thead>
                    <tr className="border-mortar border-b">
                      <th scope="col" className={cell}>
                        Person
                      </th>
                      <th scope="col" className={cell}>
                        Email
                      </th>
                      <th scope="col" className={cell}>
                        Document
                      </th>
                      <th scope="col" className={cell}>
                        What happens
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-mortar divide-y">
                    {rows.map((r, i) => (
                      <tr key={`${r.doc}-${r.email}-${i}`}>
                        <td className={`${cell} font-semibold`}>{r.name}</td>
                        <td className={`${cell} break-all`}>{r.email}</td>
                        <td className={cell}>{REMIND_DOC[r.doc]}</td>
                        <td className={cell}>{REMIND_ACTION[r.action]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {preview.justMailed && preview.justMailed.length > 0 && (
              <p className="text-ash text-[0.9rem]">
                {emailedJustNow(preview.justMailed.map((s) => `${s.name} (${REMIND_DOC[s.doc]})`))}{' '}
                Not sent again.
              </p>
            )}
            {rows.length > 0 && preview.noEmail.length > 0 && (
              <p className="text-ash text-[0.9rem]">
                No email on file, so not included: {preview.noEmail.map((m) => m.name).join(', ')}.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {rows.length > 0 && (
                <button
                  type="button"
                  className={pBtn}
                  disabled={stage === 'sending'}
                  aria-busy={stage === 'sending'}
                  onClick={send}
                >
                  {stage === 'sending'
                    ? 'Sending…'
                    : `Send ${plural(rows.length, 'email', 'emails')}`}
                </button>
              )}
              <button
                type="button"
                className={pBtnQuiet}
                disabled={stage === 'sending'}
                onClick={() => setStage('idle')}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {stage === 'done' && (
          <div className="flex flex-col gap-2">
            <Status>
              {[
                results.length === 0
                  ? nothingToSend(doneJustMailed.length, doneNoEmail)
                  : `Sent ${plural(sent, 'email', 'emails')}.${failed.length ? ` ${failed.length} did not go out.` : ''}`,
                emailedJustNow(doneJustMailed.map((s) => `${s.name} (${REMIND_DOC[s.doc]})`)),
                results.length > 0 && doneNoEmail.length > 0
                  ? `No email on file, so not included: ${doneNoEmail.join(', ')}.`
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
            </Status>
            {results.length > 0 && (
              <ul className="divide-mortar flex flex-col divide-y text-[0.92rem]">
                {results.map((r, i) => (
                  <li key={`${r.doc}-${r.email}-${i}`} className="flex flex-wrap gap-x-3 py-1.5">
                    <span className="font-semibold">{r.name}</span>
                    <span>{REMIND_DOC[r.doc]}</span>
                    {r.ok ? (
                      <Badge tone="done">Sent to {r.email}</Badge>
                    ) : (
                      <span className="text-brick font-semibold">Not sent: {r.error}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {err && <ErrorStrip>{err}</ErrorStrip>}
      </div>
    </Card>
  );
}

/** "Primary duties, one per line", saved to the account and merged into both agreements. */
export function DutiesEditor({ userId, duties }: { userId: string; duties: string }) {
  const [text, setText] = useState(duties);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const id = `duties-${userId}`;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setNote('');
    try {
      await users.update(userId, { duties: text.trim() });
      setNote(
        text.trim() ? 'Duties saved.' : 'Duties cleared. The agreement will use a general list.',
      );
    } catch (e2) {
      setErr(msg(e2, 'Could not save the duties.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="flex flex-col gap-1" onSubmit={save}>
      <label htmlFor={id} className="text-[0.9rem] font-semibold">
        Primary duties, one per line
      </label>
      <span id={`${id}-hint`} className="text-ash text-[0.85rem]">
        Merged into their agreements. Left blank, a general list is used.
      </span>
      <textarea
        id={id}
        aria-describedby={`${id}-hint`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={4000}
        className={`${inputCls} py-1.5 text-[0.95rem]`}
      />
      <div>
        <button
          type="submit"
          className={pBtnQuiet}
          disabled={busy || text.trim() === duties.trim()}
        >
          Save duties
        </button>
      </div>
      {err && <ErrorStrip>{err}</ErrorStrip>}
      <Status>{note}</Status>
    </form>
  );
}
