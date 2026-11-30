/**
 * The document versions frozen into a request: every
 * `data-doc="slug" data-version="v"` marker renderDocHtml writes, sorted.
 * Two requests with the same markers carry the same document text, whatever
 * names or duties were merged in.
 */
export function versionMarkers(html: string): string {
  return [...html.matchAll(/data-doc="([^"]+)" data-version="([^"]*)"/g)]
    .map((m) => `${m[1]}@${m[2]}`)
    .sort()
    .join('|');
}
