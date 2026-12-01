import type { APIRoute } from 'astro';
import { badRequest, clientIp, json, rateLimit, readJson, route } from '@/server/http';
import { hashIp } from '@/server/refs';
import { DIRECTORY_TERMS_VERSION } from '@/config/directory-terms';
import { DIR_COOKIE, dirCookieSecret } from '@/server/directory-cookie';
import { relayDirectoryMessage } from '@/server/directory-message';
import {
  countRecentMessages,
  findMessageRecipient,
  recordDirectoryMessage,
} from '@/server/db/queries/directory';
import { sendEmail } from '@/server/email/send';
import { directoryMessage } from '@/server/email/templates/directory';

export const prerender = false;

/**
 * A directory visitor sends a tradesman a message. The tradesman's address
 * never leaves the server: the reply is `{ ok: true }` or an error message.
 */
export const POST: APIRoute = route(async (ctx) => {
  const raw = (await readJson<Record<string, unknown>>(ctx)) ?? {};
  // Honeypot: pretend it worked, send nothing.
  if (typeof raw.website === 'string' && raw.website.trim()) return json({ ok: true }, 201);
  const ip = clientIp(ctx);
  if (!rateLimit(`dir-message:${ip ?? 'none'}`, 5, 10 * 60 * 1000))
    throw badRequest('Too many messages in a row. Wait a few minutes and try again.');
  const result = await relayDirectoryMessage(raw, hashIp(ip), {
    findRecipient: findMessageRecipient,
    countRecent: countRecentMessages,
    record: recordDirectoryMessage,
    buildEmail: directoryMessage,
    send: ({ to, replyTo, email, memberId }) =>
      sendEmail({
        to,
        replyTo,
        email,
        template: 'directory-message',
        related: { type: 'member', id: memberId },
      }),
    dirCookie: {
      value: ctx.cookies.get(DIR_COOKIE)?.value,
      termsVersion: DIRECTORY_TERMS_VERSION,
      secret: dirCookieSecret(),
    },
  });
  return json(result, 201);
});
