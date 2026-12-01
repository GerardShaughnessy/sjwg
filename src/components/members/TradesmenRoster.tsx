import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';
import { directory, type RosterResponse } from '@/lib/api-directory';
import { getAreas, getTrades } from '@/lib/trades';
import { useFormToken } from '@/lib/form-token';
import { FormStatus, PrimaryButton } from '@/components/forms/fields';
import DirectoryExplorer from './DirectoryExplorer';
import { SHOW_INSURED_BADGE } from '@/config/site';

interface Props {
  /** The one sentence the visitor affirms (ROSTER_AFFIRMATION). */
  affirmation: string;
  pledgeUrl: string;
}

type Open = Extract<RosterResponse, { affirmed: true }>;
type State =
  | { kind: 'loading' }
  | { kind: 'gate' }
  | { kind: 'open'; data: Open }
  | { kind: 'error'; message: string };

/**
 * The roster on /request#tradesmen. The page is static, so nothing about the
 * tradesmen is in its HTML: this island asks the server for the roster, which
 * answers only for a visitor with the roster cookie. Without it, the visitor
 * sees one box and a button; ticking it records the affirmation, sets the
 * cookie, and opens the list right here, without leaving the page.
 */
export default function TradesmenRoster({ affirmation, pledgeUrl }: Props) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [understood, setUnderstood] = useState(false);
  const [boxError, setBoxError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [pending, setPending] = useState(false);
  const [honey, setHoney] = useState('');
  const formToken = useFormToken('directory');
  const boxRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLParagraphElement>(null);
  const focusList = useRef(false);

  async function load() {
    try {
      const r = await directory.roster();
      setState(r.affirmed ? { kind: 'open', data: r } : { kind: 'gate' });
    } catch (err) {
      setState({
        kind: 'error',
        message: err instanceof Error ? err.message : 'The list could not be loaded.',
      });
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (state.kind === 'open' && focusList.current) {
      focusList.current = false;
      listRef.current?.focus();
    }
  }, [state]);

  async function onSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!understood) {
      setBoxError('Tick the box to see the tradesmen.');
      boxRef.current?.focus();
      return;
    }
    setBoxError('');
    setSubmitError('');
    setPending(true);
    try {
      await directory.affirm({
        understood: true,
        website: honey,
        formToken: await formToken.ensure(),
      });
      focusList.current = true;
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.fields.understood) setBoxError(err.fields.understood);
      setSubmitError(err instanceof Error ? err.message : 'Could not send. Try again.');
    } finally {
      setPending(false);
    }
  }

  const members = state.kind === 'open' ? state.data.members : [];
  const trades = useMemo(() => getTrades(members), [members]);
  const areas = useMemo(() => getAreas(members), [members]);

  if (state.kind === 'loading')
    return (
      <p className="text-ash font-sans" aria-busy="true">
        Loading the list of tradesmen.
      </p>
    );

  if (state.kind === 'error')
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="border-brick text-brick border-l-4 px-4 py-3 font-sans font-semibold">
          {state.message}
        </p>
        <button
          type="button"
          onClick={() => {
            setState({ kind: 'loading' });
            void load();
          }}
          className="font-sans font-semibold underline decoration-brass decoration-2 underline-offset-4"
        >
          Try again
        </button>
      </div>
    );

  if (state.kind === 'gate')
    return (
      <form
        noValidate
        onSubmit={onSubmit}
        aria-labelledby="roster-gate-title"
        className="border-brass bg-stone max-w-[72ch] border-t-4 p-5 md:p-7"
        data-roster-gate
      >
        <h3 id="roster-gate-title" className="text-h3">
          See the tradesmen
        </h3>
        <label htmlFor="roster-understood" className="mt-4 flex cursor-pointer items-start gap-4">
          <input
            ref={boxRef}
            type="checkbox"
            id="roster-understood"
            checked={understood}
            onChange={(e) => {
              setUnderstood(e.target.checked);
              if (e.target.checked) setBoxError('');
            }}
            aria-invalid={boxError ? true : undefined}
            aria-describedby={boxError ? 'roster-understood-error' : undefined}
            className="accent-brick mt-1 h-5 w-5 shrink-0"
          />
          <span className="font-sans text-[1.0625rem] leading-snug">{affirmation}</span>
        </label>
        {boxError && (
          <p
            id="roster-understood-error"
            role="alert"
            className="text-brick mt-2 pl-9 font-sans text-[0.95rem] font-semibold"
          >
            {boxError}
          </p>
        )}
        <div
          className="absolute top-auto -left-[9999px] h-px w-px overflow-hidden"
          aria-hidden="true"
        >
          <label htmlFor="roster-website">Leave this empty</label>
          <input
            id="roster-website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honey}
            onChange={(e) => setHoney(e.target.value)}
          />
        </div>
        {submitError && !pending && (
          <p
            role="alert"
            className="border-brick text-brick mt-4 border-l-4 px-4 py-3 font-sans font-semibold"
          >
            {submitError}
          </p>
        )}
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <PrimaryButton pending={pending} pendingLabel="Opening the list">
            Show the tradesmen
          </PrimaryButton>
          {pending && <FormStatus>Opening.</FormStatus>}
          <a
            href={pledgeUrl}
            target="_blank"
            rel="noopener"
            className="decoration-brass font-sans font-semibold underline decoration-2 underline-offset-4"
          >
            Read the Ethical Pledge
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
        <p className="text-ash mt-4 font-sans text-[0.85rem] leading-relaxed">
          No name or email needed. The Guild keeps a simple record that the box was ticked, and
          remembers it on this device for a year.
        </p>
      </form>
    );

  const { data } = state;
  const allSample = members.length > 0 && members.every((m) => m.sample);
  return (
    <div data-roster-open>
      <p
        ref={listRef}
        tabIndex={-1}
        className="text-ash font-sans text-[0.9rem] outline-none"
      >
        You affirmed that this is a roster, not a marketplace.
        {SHOW_INSURED_BADGE &&
          ' Listings marked Insured have shown the Guild proof of general liability insurance.'}
      </p>
      {data.error && (
        <p role="alert" className="border-brick text-brick mt-4 border-l-4 px-4 py-3 font-sans font-semibold">
          {data.error}
        </p>
      )}
      {allSample && (
        <p className="border-brass bg-stone mt-4 border-l-4 p-4 font-sans text-[0.95rem]">
          <strong>Sample entries.</strong> These names are placeholders.
        </p>
      )}
      {members.length === 0 && !data.error ? (
        <div className="border-brass bg-stone mt-6 max-w-[64ch] border-t-4 p-6">
          <p className="text-h3 font-serif">No one is listed here yet.</p>
          <p className="mt-3 leading-relaxed">
            Tradesmen appear here once they have signed the Ethical Pledge. If you need help now,
            apply above.
          </p>
          <p className="mt-4">
            <a
              href="#apply"
              className="decoration-brass font-sans font-semibold underline decoration-2 underline-offset-4"
            >
              Apply for help
            </a>
          </p>
        </div>
      ) : (
        <div className="mt-4">
          <DirectoryExplorer
            members={members}
            trades={trades}
            areas={areas}
            contacts={data.contacts}
            insured={data.insured}
            messageable={data.messageable}
            headingLevel={3}
          />
        </div>
      )}
    </div>
  );
}
