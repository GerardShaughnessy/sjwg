import { useEffect, useMemo, useRef, useState } from 'react';
import type { Member } from '@/lib/types';
import { slugify } from '@/lib/trades';
import MemberCard, { type MemberContact } from './MemberCard';

type Sort = 'trade' | 'name' | 'years';
type Filters = { trade: string; area: string; sort: Sort };
const DEFAULTS: Filters = { trade: '', area: '', sort: 'trade' };

interface Props {
  members: Member[];
  trades: string[];
  areas: string[];
  /**
   * Opted-in contact details, keyed by member id. Only the gated roster endpoint
   * (/api/directory/roster) supplies this; it never comes from the content collection.
   */
  contacts?: Record<string, MemberContact>;
  /** Ids of tradesmen with approved, unexpired proof of insurance. Only the yes or no. */
  insured?: string[];
  /** Ids of public tradesmen who can receive a message through the site. Only the yes or no. */
  messageable?: string[];
  /** Heading level for each card's name. 3 when the list sits under a section heading. */
  headingLevel?: 2 | 3;
}

function readUrl(trades: string[], areas: string[]): Filters {
  const p = new URLSearchParams(window.location.search);
  const tradeSlug = p.get('trade') ?? '';
  const trade = trades.find((t) => slugify(t) === tradeSlug) ?? '';
  const areaSlug = p.get('area') ?? '';
  const area = areas.find((a) => slugify(a) === areaSlug) ?? '';
  const sort = (['trade', 'name', 'years'] as Sort[]).includes(p.get('sort') as Sort)
    ? (p.get('sort') as Sort)
    : 'trade';
  return { trade, area, sort };
}

function writeUrl(f: Filters) {
  const p = new URLSearchParams();
  if (f.trade) p.set('trade', slugify(f.trade));
  if (f.area) p.set('area', slugify(f.area));
  if (f.sort !== DEFAULTS.sort) p.set('sort', f.sort);
  const qs = p.toString();
  const next = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    window.history.replaceState(null, '', next);
  }
}

/**
 * Client-side filter and sort. The full roster is server-rendered, then the
 * query string is applied after mount so hydration never mismatches.
 */
export default function DirectoryExplorer({
  members,
  trades,
  areas,
  contacts = {},
  insured = [],
  messageable = [],
  headingLevel = 2,
}: Props) {
  const insuredSet = new Set(insured);
  const messageSet = new Set(messageable);
  const [f, setF] = useState<Filters>(DEFAULTS);
  const [ready, setReady] = useState(false);
  /* Random order, shuffled on each visit after mount (Directory Policy: no ranking). */
  const [rank, setRank] = useState<Record<string, number> | null>(null);
  const headingRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    setF(readUrl(trades, areas));
    setReady(true);
    const r: Record<string, number> = {};
    for (const m of members) r[m.id] = Math.random();
    setRank(r);
    const onPop = () => setF(readUrl(trades, areas));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [trades, areas, members]);

  useEffect(() => {
    if (ready) writeUrl(f);
  }, [f, ready]);

  const results = useMemo(() => {
    const list = members.filter(
      (m) => (!f.trade || m.trade === f.trade) && (!f.area || m.areas.includes(f.area)),
    );
    if (rank) return list.sort((a, b) => rank[a.id] - rank[b.id]);
    return list;
  }, [members, f, rank]);

  const active = f.trade || f.area;
  const set = (patch: Partial<Filters>) => setF((prev) => ({ ...prev, ...patch }));
  const clear = () => setF({ ...DEFAULTS, sort: f.sort });

  const selectCls =
    'w-full border-2 border-charcoal bg-paper px-3 py-2.5 font-sans text-[1rem] leading-tight';
  const labelCls = 'block font-sans text-[0.9rem] font-semibold';

  return (
    <div>
      <form
        role="search"
        aria-label="Filter the tradesmen"
        className="border-mortar grid gap-4 border-y py-6 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end"
        onSubmit={(e) => e.preventDefault()}
      >
        <div>
          <label htmlFor="f-trade" className={labelCls}>
            Trade
          </label>
          <select
            id="f-trade"
            className={selectCls}
            value={f.trade}
            onChange={(e) => set({ trade: e.target.value })}
          >
            <option value="">All trades</option>
            {trades.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-area" className={labelCls}>
            Area served
          </label>
          <select
            id="f-area"
            className={selectCls}
            value={f.area}
            onChange={(e) => set({ area: e.target.value })}
          >
            <option value="">All areas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={clear}
          disabled={!active}
          className="border-charcoal border-2 px-4 py-2.5 font-sans leading-tight font-semibold disabled:cursor-not-allowed disabled:opacity-40"
        >
          Clear filters
        </button>
      </form>

      <p className="text-ash mt-5 font-sans text-[0.95rem]" aria-live="polite">
        {results.length === members.length
          ? `${members.length} tradesmen listed, in random order.`
          : `${results.length} of ${members.length} tradesmen match.`}
        {f.trade ? ` Trade: ${f.trade}.` : ''}
        {f.area ? ` Area: ${f.area}.` : ''}
      </p>

      {results.length > 0 ? (
        <div className="border-mortar mt-4 border-b">
          {results.map((m) => (
            <MemberCard
              key={m.id}
              member={m}
              headingLevel={headingLevel}
              contact={contacts[m.id] ?? null}
              insured={insuredSet.has(m.id)}
              canMessage={messageSet.has(m.id)}
            />
          ))}
        </div>
      ) : (
        <div className="border-brass bg-paper mt-6 border-t-4 p-6 md:p-8">
          <p ref={headingRef} tabIndex={-1} className="text-h3 font-serif">
            No {f.trade ? f.trade.toLowerCase() : 'tradesmen'} listed{f.area ? ` in ${f.area}` : ''}{' '}
            yet.
          </p>
          <p className="mt-3 max-w-[56ch] leading-relaxed">
            Get in touch with the Guild. We may know a Catholic tradesman who is not listed yet.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a
              href="/contact"
              className="bg-brick text-paper hover:bg-kiln inline-flex items-center px-5 py-3 font-sans leading-none font-semibold no-underline"
            >
              Contact the Guild
            </a>
            <button
              type="button"
              onClick={clear}
              className="decoration-brass font-sans font-medium underline decoration-2 underline-offset-4"
            >
              Clear filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
