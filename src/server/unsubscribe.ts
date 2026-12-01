import { createHmac, timingSafeEqual } from 'node:crypto';
import { dirCookieSecret } from './directory-cookie';
import { siteUrl } from './env';
import { escapeHtml, type Email } from './email/layout';

/**
 * Signed one-click unsubscribe links: /unsubscribe?s=<subscriberId>&t=<HMAC>.
 * The HMAC uses the site's one signing secret (the directory cookie and form
 * tokens use it too) with its own prefix, so a token from one never works as
 * another. The link has no expiry: an old newsletter must still let someone leave.
 */
const mac = (subscriberId: string) =>
  createHmac('sha256', `unsub:${dirCookieSecret()}`).update(subscriberId).digest('base64url');

export function signUnsubscribe(subscriberId: string): string {
  return mac(subscriberId);
}

/** True only when `token` is the signature for exactly this subscriber id. */
export function verifyUnsubscribe(subscriberId: unknown, token: unknown): boolean {
  if (typeof subscriberId !== 'string' || typeof token !== 'string') return false;
  if (!subscriberId || !token) return false;
  const expected = Buffer.from(mac(subscriberId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** The signed link for one person on the email list. */
export function unsubscribeUrl(subscriber: { id: string }): string {
  const q = new URLSearchParams({ s: subscriber.id, t: signUnsubscribe(subscriber.id) });
  return `${siteUrl()}/unsubscribe?${q}`;
}

/** RFC 2369 and RFC 8058 headers for a newsletter, so mail apps show their own Unsubscribe. */
export function unsubscribeHeaders(url: string): Record<string, string> {
  return {
    'List-Unsubscribe': `<${url}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

export const UNSUBSCRIBE_FOOTER = 'Unsubscribe from Guild news:';

/**
 * Adds the unsubscribe line to an email for the newsletter list, in both the
 * text and HTML versions, and returns the headers to send with it. Use this
 * for every email sent to subscribers; transactional mail does not need it.
 */
export function withUnsubscribe(
  email: Email,
  subscriber: { id: string },
): { email: Email; headers: Record<string, string> } {
  const url = unsubscribeUrl(subscriber);
  const line = `<p style="margin:0;padding:12px 28px 24px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#6b6450;text-align:center">${UNSUBSCRIBE_FOOTER} <a href="${escapeHtml(url)}" style="color:#6b6450">${escapeHtml(url)}</a></p>`;
  const html = email.html.includes('</body>')
    ? email.html.replace('</body>', `${line}</body>`)
    : email.html + line;
  return {
    email: { ...email, text: `${email.text}\n\n${UNSUBSCRIBE_FOOTER} ${url}`, html },
    headers: unsubscribeHeaders(url),
  };
}

/** What the "type your email" form always says, whether or not the address was on the list. */
export const UNSUBSCRIBE_BY_EMAIL_MESSAGE =
  "If that address is on our list, it's now unsubscribed.";
export const UNSUBSCRIBED_MESSAGE =
  "You're unsubscribed. You won't get Guild news emails. You can sign up again anytime.";

/** An RFC 8058 one-click request: a POST whose form body is `List-Unsubscribe=One-Click`. */
export function isOneClickBody(body: string): boolean {
  return new URLSearchParams(body).get('List-Unsubscribe') === 'One-Click';
}
