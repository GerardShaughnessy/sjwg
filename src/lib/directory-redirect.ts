/**
 * Where an old /directory, /directory/ or /hire link goes: the sponsors page.
 * Old trade, area and sort filters are dropped (the sponsors page has none).
 * Used by src/pages/directory.ts.
 */
export function directoryRedirectTarget(_search = ''): string {
  return '/sponsors';
}
