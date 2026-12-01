import { z } from 'astro/zod';
import { isEmail } from '@/lib/validate';
import { HttpError, badRequest } from './http';
import { sha256 } from './refs';
import { checkFormToken, formTokenMessage } from './spam';
import { verifyDirCookie } from './directory-cookie';
import type { Email } from './email/layout';
import type { SendResult } from './email/send';

/*
 * A directory visitor sends a tradesman a message through the site. The
 * server emails the tradesman at the address on file, with the visitor as
 * reply-to, so the tradesman's address stays private until they reply. Only
 * the abuse-limit facts are stored (directory_messages), never the message.
 *
 * Limits are race-safe: a row is reserved first, in one atomic step that also
 * checks every limit, then the email is sent. A failed send releases the row,
 * so it does not count.
 *
 * The route passes the database and mail functions in, so the rules here are
 * tested without either.
 */

export const MESSAGE_MAX = 1500;

/** Durable limits, per rolling day. */
export const MESSAGE_LIMITS = {
  /** From one visitor email. */
  perEmail: 3,
  /** From one address (hashed). */
  perIp: 10,
  /** To one tradesman, from everyone together. */
  perMember: 10,
  /** From one visitor email to the same tradesman. */
  perPair: 1,
  /** Everyone together, a ceiling against a flood. */
  total: 300,
} as const;

const oneLine = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    // A name or phone never needs a line break, and a subject must not get one.
    .transform((v) => v.replace(/[\r\n\t]+/g, ' '))
    .refine((v) => v.length > 0, msg);

export const directoryMessageSchema = z.object({
  memberId: z.string().uuid('Choose a tradesman or tradeswoman from the directory.'),
  name: oneLine(120, 'Your name.'),
  email: z
    .string()
    .trim()
    .max(200)
    .refine(isEmail, 'That email does not look right, like name@example.com.')
    .transform((v) => v.toLowerCase()),
  phone: z
    .string()
    .trim()
    .max(40, 'Keep this under 40 characters.')
    .transform((v) => v.replace(/[\r\n\t]+/g, ' '))
    .default(''),
  message: z
    .string()
    .trim()
    .min(1, 'Write a short message.')
    .max(MESSAGE_MAX, `Keep your message under ${MESSAGE_MAX} characters.`),
});
export type DirectoryMessageInput = z.output<typeof directoryMessageSchema>;

/** What the server knows about a tradesman who might receive a message. */
export type RecipientRow = {
  id: string;
  name: string;
  public: boolean;
  privateEmail: string | null;
  /** Emails of the portal logins linked to this entry, enabled ones first. */
  loginEmails: string[];
};

/**
 * Where a message goes: the linked login email, else the private email on
 * file. Null when the listing is not public or there is no email at all, and
 * then the site offers no form.
 */
export function messageAddress(r: RecipientRow | null | undefined): string | null {
  if (!r || !r.public) return null;
  const login = r.loginEmails.map((e) => e.trim()).find((e) => isEmail(e));
  if (login) return login;
  const priv = (r.privateEmail ?? '').trim();
  return isEmail(priv) ? priv : null;
}

export type MessageCounts = {
  email: number;
  ip: number | null;
  member: number;
  pair: number;
  total: number;
};

export type MessageBreach = 'email' | 'ip' | 'member' | 'pair' | 'total' | null;

/** Which limit, if any, the counts for the last day have reached. */
export function messageLimitBreach(c: MessageCounts, l = MESSAGE_LIMITS): MessageBreach {
  if (c.pair >= l.perPair) return 'pair';
  if (c.email >= l.perEmail) return 'email';
  if (c.ip !== null && c.ip >= l.perIp) return 'ip';
  if (c.member >= l.perMember) return 'member';
  if (c.total >= l.total) return 'total';
  return null;
}

export const LIMIT_MESSAGES: Record<Exclude<MessageBreach, null>, string> = {
  pair: 'You already sent this person a message today. Give them a day to reply.',
  email: 'You have sent several messages today. Please try again tomorrow.',
  ip: 'Several messages have come from this connection today. Please try again tomorrow.',
  member: 'They have had several messages today. Please try again tomorrow.',
  total:
    'The directory is sending a lot of messages right now. Please try again later, or email hello@sjwg.org.',
};

/** The visitor's email, hashed: enough to count, not enough to read. */
export function visitorEmailHash(email: string): string {
  return sha256(`sjwg-dir-msg:${email.trim().toLowerCase()}`);
}

export function messageSubject(visitorName: string): string {
  return `A message from the Guild directory: ${visitorName}`;
}

/** The subject written to email_log for a relayed message: no visitor name. */
export const MESSAGE_LOG_SUBJECT = 'Directory message';

export const NOT_AVAILABLE =
  'This person cannot receive messages through the site. Try another way listed on their entry.';

/** The outcome of trying to reserve a message slot. */
export type Reservation =
  { ok: true; id: string } | { ok: false; breach: Exclude<MessageBreach, null> };

export interface RelayDeps {
  findRecipient(memberId: string): Promise<RecipientRow | null>;
  /**
   * Atomically checks every limit for the window and, when none is reached,
   * inserts the directory_messages row. Concurrent calls must not both pass.
   */
  reserve(o: {
    memberId: string;
    emailHash: string;
    ipHash: string | null;
    since: Date;
  }): Promise<Reservation>;
  /** Deletes a reserved row, so a message that was not sent does not count. */
  release(id: string): Promise<void>;
  send(o: { to: string; replyTo: string; email: Email; memberId: string }): Promise<SendResult>;
  buildEmail(o: {
    tradesmanName: string;
    visitorName: string;
    visitorEmail: string;
    visitorPhone: string;
    message: string;
  }): Email;
  /** Signs the directory cookie; checked against the current terms version. */
  dirCookie: { value: string | undefined; termsVersion: string; secret: string };
  now?: number;
}

/**
 * The whole relay. Returns nothing the visitor should not see: the response is
 * always `{ ok: true }` or an error message, never an address.
 */
export async function relayDirectoryMessage(
  raw: Record<string, unknown>,
  ipHash: string | null,
  deps: RelayDeps,
): Promise<{ ok: true }> {
  const now = deps.now ?? Date.now();
  // Only visitors who affirmed the current directory terms.
  if (
    !verifyDirCookie(deps.dirCookie.value, deps.dirCookie.termsVersion, deps.dirCookie.secret, now)
  )
    throw new HttpError(403, 'Affirm the directory terms first, then send your message.');
  const tok = checkFormToken('message', raw.formToken, now);
  if (tok !== 'ok') throw badRequest(formTokenMessage(tok));
  const parsed = directoryMessageSchema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const k = i.path.join('.');
      if (!fields[k]) fields[k] = i.message;
    }
    throw badRequest(parsed.error.issues[0]?.message ?? 'Check the form and try again.', fields);
  }
  const data = parsed.data;
  const recipient = await deps.findRecipient(data.memberId);
  const to = messageAddress(recipient);
  if (!recipient || !to) throw new HttpError(404, NOT_AVAILABLE);

  const emailHash = visitorEmailHash(data.email);
  const slot = await deps.reserve({
    memberId: recipient.id,
    emailHash,
    ipHash,
    since: new Date(now - 86_400_000),
  });
  if (!slot.ok) throw new HttpError(429, LIMIT_MESSAGES[slot.breach]);

  let res: SendResult;
  try {
    res = await deps.send({
      to,
      replyTo: data.email,
      memberId: recipient.id,
      email: deps.buildEmail({
        tradesmanName: recipient.name,
        visitorName: data.name,
        visitorEmail: data.email,
        visitorPhone: data.phone,
        message: data.message,
      }),
    });
  } catch (err) {
    await deps.release(slot.id).catch(() => {});
    throw err;
  }
  if (res.status !== 'sent') {
    await deps.release(slot.id).catch((err) => {
      console.error('[directory-message] could not release a reserved row', err);
    });
    throw new HttpError(
      503,
      'Your message could not be sent just now. Please try again in a few minutes.',
    );
  }
  return { ok: true };
}
