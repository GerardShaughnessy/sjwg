/** Filters the old directory understood; anything else in the query is dropped. */
const KEEP = ['trade', 'area', 'sort'] as const;

/**
 * Where an old /directory link goes: /request#tradesmen, keeping only the old
 * trade, area, and sort filters (the roster applies them). Used by
 * src/pages/directory.ts.
 */
export function directoryRedirectTarget(search: string): string {
  const from = new URLSearchParams(search);
  const to = new URLSearchParams();
  for (const k of KEEP) {
    const v = from.get(k);
    if (v && /^[a-z0-9-]{1,60}$/.test(v)) to.set(k, v);
  }
  const qs = to.toString();
  return `/request${qs ? `?${qs}` : ''}#tradesmen`;
}
