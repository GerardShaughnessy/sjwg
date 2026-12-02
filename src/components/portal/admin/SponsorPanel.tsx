import { useState } from 'react';
import {
  ApiError,
  memberLogo,
  sponsorship,
  type LogoView,
  type SponsorDonationInput,
  type SponsorDonationResult,
} from '@/lib/api';
import { useResource } from '@/lib/hooks';
import {
  dollars,
  formatSponsorDate,
  PERIOD_LABELS,
  SPONSOR_GRACE_UNTIL,
  SPONSOR_INVITE_LINE,
  sponsorStateLabel,
  sponsorThankYouNote,
  type SponsorPeriod,
  type SponsorState,
} from '@/lib/sponsor';
import { useSession } from '../session-context';
import { ErrorStrip, inputCls, Labeled, msg, Status } from '../ui';
import { Badge, pBtn, pBtnQuiet, pLink, type Tone } from '../layout';

/*
 * Officer tools for one tradesman's sponsorship: status, "Record a sponsor
 * donation" (check or cash through the parish), extend or end by hand with a
 * note, the dated history, and "Copy thank-you note" (Draft A from the
 * sponsorship review). Nothing here sends email.
 */

export function sponsorTone(s: SponsorState): Tone {
  return s.kind === 'sponsor' ? 'done' : s.kind === 'grace' ? 'waiting' : 'neutral';
}

export function SponsorBadge({ state }: { state: SponsorState }) {
  return <Badge tone={sponsorTone(state)}>{sponsorStateLabel(state)}</Badge>;
}

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

type Draft = Omit<SponsorDonationInput, 'amountCents'> & { amount: string };
const emptyDraft = (receivedBy = ''): Draft => ({
  amount: '25',
  receivedAt: todayIso(),
  method: 'check',
  period: 'month',
  receivedBy,
  note: '',
});

function parseCents(v: string): number {
  const n = Number(v.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

/** Copies text to the clipboard; falls back to selecting a textarea the officer can copy by hand. */
function CopyNote({ text, label = 'Copy thank-you note' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className={pBtnQuiet}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setState('copied');
          } catch {
            setState('manual');
          }
        }}
      >
        {state === 'copied' ? 'Copied. Check it, then send it yourself.' : label}
      </button>
      {state === 'manual' && (
        <textarea
          readOnly
          rows={12}
          className={`${inputCls} text-[0.85rem]`}
          value={text}
          aria-label="Thank-you note to copy"
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </div>
  );
}

/**
 * The form itself. Used on a tradesman (Tradesmen page) with the member
 * fixed, and on the Giving tab with a tradesman picker.
 */
export function RecordSponsorDonationForm({
  memberId,
  memberName,
  members,
  onSaved,
}: {
  memberId?: string;
  memberName?: string;
  /** Giving tab: the tradesmen to pick from. */
  members?: { id: string; name: string; trade: string }[];
  onSaved?: (r: SponsorDonationResult) => void;
}) {
  const session = useSession();
  const [pick, setPick] = useState(memberId ?? '');
  const [d, setD] = useState<Draft>(() => emptyDraft(session?.name ?? ''));
  const [err, setErr] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ r: SponsorDonationResult; input: SponsorDonationInput; name: string } | null>(
    null,
  );
  const who = memberId ?? pick;
  const whoName = memberName ?? members?.find((m) => m.id === pick)?.name ?? '';

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setFields({});
    if (!who) {
      setFields({ member: 'Pick the tradesman.' });
      setErr('Pick the tradesman.');
      return;
    }
    const amountCents = parseCents(d.amount);
    if (!Number.isFinite(amountCents) || amountCents < 100) {
      setFields({ amountCents: 'Enter the amount in dollars.' });
      setErr('Enter the amount in dollars.');
      return;
    }
    const input: SponsorDonationInput = {
      amountCents,
      receivedAt: d.receivedAt,
      method: d.method,
      period: d.period,
      receivedBy: d.receivedBy,
      note: d.note,
    };
    setBusy(true);
    try {
      const r = await sponsorship.record(who, input);
      setDone({ r, input, name: whoName });
      onSaved?.(r);
      setD(emptyDraft(d.receivedBy));
    } catch (e2) {
      setFields((e2 as { fields?: Record<string, string> }).fields ?? {});
      setErr(msg(e2, 'Could not record the donation.'));
    } finally {
      setBusy(false);
    }
  }

  const min = d.period === 'month' ? '$25' : '$200';
  return (
    <div className="flex flex-col gap-4">
      {done && (
        <div className="border-brass bg-stone flex flex-col gap-3 rounded-sm border-l-4 px-4 py-3 font-sans text-[0.95rem]">
          <p>
            Recorded {dollars(done.input.amountCents)} ({PERIOD_LABELS[done.input.period].toLowerCase()}
            ) from {done.name || 'the tradesman'}.{' '}
            {done.r.extended && done.r.sponsorUntil
              ? `Sponsor through ${formatSponsorDate(done.r.sponsorUntil)}.`
              : `Below the ${done.input.period === 'month' ? '$25 monthly' : '$200 yearly'} minimum, so the sponsorship was not extended.`}
          </p>
          <p className="text-ash text-[0.9rem]">
            The Guild sends a thank-you, never a tax receipt, while gifts go through the parish.
            Nothing was emailed.
          </p>
          <CopyNote
            text={sponsorThankYouNote({
              donorName: done.name,
              amountCents: done.input.amountCents,
              period: done.input.period,
              receivedAt: done.input.receivedAt,
              method: done.input.method,
              signerName: session?.name,
              signerOffice: session?.title || undefined,
            })}
          />
        </div>
      )}
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2" aria-label="Record a sponsor donation">
        {!memberId && (
          <div className="md:col-span-2">
            <Labeled label="Tradesman" error={fields.member}>
              <select value={pick} onChange={(e) => setPick(e.target.value)} className={inputCls}>
                <option value="">Pick a tradesman</option>
                {(members ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.trade ? ` (${m.trade})` : ''}
                  </option>
                ))}
              </select>
            </Labeled>
          </div>
        )}
        <Labeled label="Amount in dollars" error={fields.amountCents}>
          <input
            inputMode="decimal"
            value={d.amount}
            onChange={(e) => setD({ ...d, amount: e.target.value })}
            className={inputCls}
          />
        </Labeled>
        <Labeled label="Date received" error={fields.receivedAt}>
          <input
            type="date"
            value={d.receivedAt}
            onChange={(e) => setD({ ...d, receivedAt: e.target.value })}
            className={inputCls}
          />
        </Labeled>
        <fieldset className="flex flex-col gap-1 font-sans">
          <legend className="font-semibold">Method</legend>
          <div className="mt-1 flex flex-wrap gap-x-5 gap-y-2">
            {(['check', 'cash'] as const).map((m) => (
              <label key={m} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`method-${who || 'any'}`}
                  className="accent-brick h-5 w-5"
                  checked={d.method === m}
                  onChange={() => setD({ ...d, method: m })}
                />
                {m === 'check' ? 'Check' : 'Cash'}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-1 font-sans">
          <legend className="font-semibold">Frequency</legend>
          <div className="mt-1 flex flex-wrap gap-x-5 gap-y-2">
            {(['month', 'year'] as SponsorPeriod[]).map((p) => (
              <label key={p} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`period-${who || 'any'}`}
                  className="accent-brick h-5 w-5"
                  checked={d.period === p}
                  onChange={() =>
                    setD({
                      ...d,
                      period: p,
                      amount: d.amount === '25' && p === 'year' ? '200' : d.amount === '200' && p === 'month' ? '25' : d.amount,
                    })
                  }
                />
                {PERIOD_LABELS[p]}
              </label>
            ))}
          </div>
          <span className="text-ash text-[0.85rem]">
            {min} or more extends the sponsorship by one {d.period}.
          </span>
        </fieldset>
        <Labeled label="Received by" hint="Who took the check or cash." error={fields.receivedBy}>
          <input
            value={d.receivedBy}
            onChange={(e) => setD({ ...d, receivedBy: e.target.value })}
            className={inputCls}
          />
        </Labeled>
        <Labeled label="Note" hint="Check number, envelope, and so on." error={fields.note}>
          <input value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} className={inputCls} />
        </Labeled>
        {err && (
          <div className="md:col-span-2">
            <ErrorStrip>{err}</ErrorStrip>
          </div>
        )}
        <div className="md:col-span-2">
          <button type="submit" className={pBtn} disabled={busy}>
            {busy ? 'Saving' : 'Record the donation'}
          </button>
        </div>
      </form>
    </div>
  );
}

const KIND_WORD: Record<string, string> = {
  donation: 'Donation',
  extend: 'Extended by hand',
  end: 'Ended by hand',
  'stripe-cancel': 'Monthly donation cancelled',
};

/** Everything about one tradesman's sponsorship, for the Tradesmen page. */
export function SponsorPanel({
  memberId,
  memberName,
}: {
  memberId: string;
  memberName: string;
}) {
  const session = useSession();
  const { data, error } = useResource(() => sponsorship.get(memberId), [memberId]);
  const [mode, setMode] = useState<'none' | 'record' | 'extend' | 'end'>('none');
  const [until, setUntil] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function change(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const r = await sponsorship.change(
        memberId,
        mode === 'extend' ? { action: 'extend', until, note } : { action: 'end', note },
      );
      setStatus(`Saved. ${sponsorStateLabel(r.state)}.`);
      setMode('none');
      setNote('');
    } catch (e2) {
      setErr(msg(e2, 'Could not save that.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 font-sans">
      <div className="flex flex-wrap items-center gap-3">
        {data ? <SponsorBadge state={data.state} /> : !error && <span className="text-ash">Loading</span>}
        {data?.sponsorGraceUntil && data.state.kind !== 'grace' && (
          <span className="text-ash text-[0.85rem]">
            Grace date: {formatSponsorDate(data.sponsorGraceUntil)}
          </span>
        )}
      </div>
      {error && <ErrorStrip>{error}</ErrorStrip>}
      <p className="text-ash text-[0.9rem]">{SPONSOR_INVITE_LINE}</p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={mode === 'record' ? pBtnQuiet : pBtn}
          onClick={() => setMode(mode === 'record' ? 'none' : 'record')}
          aria-expanded={mode === 'record'}
        >
          {mode === 'record' ? 'Close the form' : 'Record a sponsor donation'}
        </button>
        <button
          type="button"
          className={pBtnQuiet}
          onClick={() => {
            setMode(mode === 'extend' ? 'none' : 'extend');
            setUntil(data?.sponsorUntil ?? '');
          }}
          aria-expanded={mode === 'extend'}
        >
          Extend
        </button>
        {data && data.state.kind !== 'none' && (
          <button
            type="button"
            className={pBtnQuiet}
            onClick={() => setMode(mode === 'end' ? 'none' : 'end')}
            aria-expanded={mode === 'end'}
          >
            End
          </button>
        )}
      </div>
      {status && <Status>{status}</Status>}
      {mode === 'record' && (
        <RecordSponsorDonationForm memberId={memberId} memberName={memberName} />
      )}
      {(mode === 'extend' || mode === 'end') && (
        <form onSubmit={change} className="border-mortar flex flex-col gap-3 border-l-4 pl-4">
          {mode === 'extend' ? (
            <Labeled label="Sponsor through" hint="The last day the sponsorship counts.">
              <input
                type="date"
                value={until}
                onChange={(e) => setUntil(e.target.value)}
                className={`${inputCls} w-52`}
                required
              />
            </Labeled>
          ) : (
            <p>
              {memberName} comes off the sponsors page today.
              {data?.sponsorGraceUntil
                ? ` This also ends the grace period (through ${formatSponsorDate(SPONSOR_GRACE_UNTIL)}).`
                : ''}
            </p>
          )}
          <Labeled label="Note" hint="Required. Why, for the record.">
            <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} required />
          </Labeled>
          {err && <ErrorStrip>{err}</ErrorStrip>}
          <div>
            <button type="submit" className={pBtn} disabled={busy}>
              {mode === 'extend' ? 'Save the new date' : 'End the sponsorship'}
            </button>
          </div>
        </form>
      )}
      {data && data.history.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">
            Sponsor record ({data.history.length})
          </summary>
          <ul className="divide-mortar mt-2 flex flex-col divide-y text-[0.9rem]">
            {data.history.map((h) => (
              <li key={h.id} className="flex flex-col gap-1 py-2">
                <span>
                  <strong>{KIND_WORD[h.kind] ?? h.kind}</strong>
                  {h.donation &&
                    `: ${dollars(h.donation.amountCents)} ${h.donation.period === 'year' ? 'yearly' : 'monthly'}, ${h.donation.method}, received ${formatSponsorDate(h.donation.receivedAt)}${h.donation.receivedBy ? ` by ${h.donation.receivedBy}` : ''}`}
                </span>
                <span className="text-ash">
                  {h.newUntil ? `Through ${formatSponsorDate(h.newUntil)}` : 'No end date'}
                  {h.previousUntil ? ` (was ${formatSponsorDate(h.previousUntil)})` : ''} ·{' '}
                  {h.byName || 'Someone'} · {formatSponsorDate(h.at.slice(0, 10))}
                </span>
                {h.note && <span className="text-ash italic">{h.note}</span>}
                {h.donation && (h.donation.method === 'check' || h.donation.method === 'cash') && (
                  <div className="mt-1 max-w-[22rem]">
                    <CopyNote
                      text={sponsorThankYouNote({
                        donorName: memberName,
                        amountCents: h.donation.amountCents,
                        period: h.donation.period === 'year' ? 'year' : 'month',
                        receivedAt: h.donation.receivedAt,
                        method: h.donation.method,
                        signerName: session?.name,
                        signerOffice: session?.title || undefined,
                      })}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Approve or decline a tradesman's business logo before it shows on the sponsors page. */
export function LogoReview({ memberId, logo }: { memberId: string; logo: LogoView }) {
  const [view, setView] = useState(logo);
  const [note, setNote] = useState('');
  const [declining, setDeclining] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function review(r: { action: 'approve' } | { action: 'reject'; note: string }) {
    if (!view.key) return;
    setErr('');
    setBusy(true);
    try {
      // Send the key of the logo on screen: if the tradesman uploaded a new
      // one since, the server answers 409 with it instead of approving it unseen.
      const out = await memberLogo.review(memberId, { ...r, logoKey: view.key });
      setView(out.logo);
      setDeclining(false);
      setNote('');
    } catch (e) {
      const current = e instanceof ApiError && e.status === 409 ? (e.data.logo as LogoView | null) : null;
      if (current) {
        setView(current);
        setDeclining(false);
      }
      setErr(msg(e, 'Could not save that.'));
    } finally {
      setBusy(false);
    }
  }

  if (view.status === 'none')
    return <p className="text-ash font-sans">No logo uploaded.</p>;
  const word =
    view.status === 'pending'
      ? view.replacing
        ? 'New logo waiting for review (the approved one still shows)'
        : 'Waiting for review'
      : view.status === 'approved'
        ? 'Approved: shows on the sponsors page'
        : `Not accepted${view.note ? `: ${view.note}` : ''}`;
  return (
    <div className="flex flex-col gap-3 font-sans">
      <div className="flex flex-wrap items-center gap-4">
        {view.previewUrl && (
          <span className="border-mortar flex h-20 w-44 items-center justify-center border bg-white p-2">
            <img src={view.previewUrl} alt="Uploaded business logo" className="max-h-16 max-w-full object-contain" />
          </span>
        )}
        <Badge tone={view.status === 'approved' ? 'done' : view.status === 'pending' ? 'waiting' : 'attention'}>
          {word}
        </Badge>
      </div>
      {(view.status === 'pending' || view.status === 'rejected') && (
        <div className="flex flex-wrap gap-3">
          <button type="button" className={pBtn} disabled={busy} onClick={() => review({ action: 'approve' })}>
            Approve logo
          </button>
          {view.status === 'pending' && (
            <button type="button" className={pBtnQuiet} disabled={busy} onClick={() => setDeclining((x) => !x)}>
              Not accepted
            </button>
          )}
        </div>
      )}
      {declining && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void review({ action: 'reject', note });
          }}
        >
          <Labeled label="Reason" hint="They see this on My listing.">
            <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} required />
          </Labeled>
          <div>
            <button type="submit" className={pBtnQuiet} disabled={busy}>
              Save
            </button>
          </div>
        </form>
      )}
      <p className="text-ash text-[0.85rem]">
        Approve the logo the business already uses. Decline one made for this page with praise, prices, or offers.{' '}
        <a className={pLink} href="/sponsors" target="_blank" rel="noopener">
          See the sponsors page
        </a>
      </p>
      {err && <ErrorStrip>{err}</ErrorStrip>}
    </div>
  );
}
