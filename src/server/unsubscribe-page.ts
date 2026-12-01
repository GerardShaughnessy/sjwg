import { isOneClickBody, verifyUnsubscribe } from './unsubscribe';

export type UnsubscribeView =
  /** No link: the "type your email" form. */
  | { kind: 'form' }
  /** A good link on GET: ask first, so link scanners never unsubscribe anyone. */
  | { kind: 'confirm'; email: string }
  /** Done (or already done). */
  | { kind: 'done'; oneClick: boolean }
  /** A tampered, cut-off, or unknown link. */
  | { kind: 'invalid' };

export interface UnsubscribeDeps {
  getSubscriber: (
    id: string,
  ) => Promise<{ id: string; email: string; unsubscribedAt: Date | null } | null>;
  unsubscribeById: (id: string) => Promise<void>;
}

/**
 * What /unsubscribe shows. GET never changes anything. A POST to a correctly
 * signed link unsubscribes: the page's own button, or an RFC 8058 one-click
 * request (body `List-Unsubscribe=One-Click`) from a mail app.
 */
export async function unsubscribePage(
  req: { method: string; url: URL; body?: string },
  deps: UnsubscribeDeps,
): Promise<UnsubscribeView> {
  const s = req.url.searchParams.get('s');
  const t = req.url.searchParams.get('t');
  if (!s && !t) return { kind: 'form' };
  if (!verifyUnsubscribe(s, t)) return { kind: 'invalid' };
  const sub = await deps.getSubscriber(s!);
  if (!sub) return { kind: 'invalid' };
  if (req.method === 'POST') {
    await deps.unsubscribeById(sub.id);
    return { kind: 'done', oneClick: isOneClickBody(req.body ?? '') };
  }
  if (sub.unsubscribedAt) return { kind: 'done', oneClick: false };
  return { kind: 'confirm', email: sub.email };
}
