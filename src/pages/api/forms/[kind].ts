import type { APIRoute } from 'astro';
import { db } from '@/server/db/client';
import { formSubmissions } from '@/server/db/schema';
import { sendEmail } from '@/server/email/send';
import { formNotification } from '@/server/email/templates/account';
import { recipientsFor } from '@/config/contact-routing';
import { badRequest, clientIp, json, notFound, rateLimit, readJson, route } from '@/server/http';
import { enforceDurableLimits, requireFormToken } from '@/server/form-guard';
import { hashIp } from '@/server/refs';
import { formSchemas, parseOrThrow, type FormKind } from '@/server/schemas';
import { addSubscriber } from '@/server/db/queries/subscribers';
import { eq } from 'drizzle-orm';

export const prerender = false;

/** Contact, partnership, and membership-interest forms. Stored, then emailed to the Guild. */
export const POST: APIRoute = route(async (ctx) => {
  const kind = ctx.params.kind as FormKind;
  // RSVPs have their own endpoint with the head-count cap.
  const schema = kind === 'rsvp' ? undefined : formSchemas[kind];
  if (!schema) throw notFound();
  const raw = (await readJson<Record<string, unknown>>(ctx)) ?? {};
  // Honeypot: bots fill every field. Pretend it worked and drop it.
  if (typeof raw.website === 'string' && raw.website.trim()) return json({ id: 'ok' }, 201);
  const ip = clientIp(ctx);
  if (!rateLimit(`form:${kind}:${ip ?? 'none'}`, 5, 10 * 60 * 1000))
    throw badRequest('Too many messages in a row. Wait a few minutes and try again.');
  requireFormToken(kind, raw);
  const data = parseOrThrow(schema, raw) as Record<string, string>;
  const ipHash = hashIp(ip);
  await enforceDurableLimits({
    table: formSubmissions,
    createdAt: formSubmissions.createdAt,
    ipHashCol: formSubmissions.ipHash,
    ipHash,
    emailCol: formSubmissions.email,
    email: data.email,
    scope: eq(formSubmissions.kind, kind),
    limits: { perIp: 5, perEmail: 3, total: 100 },
    messages: {
      ip: 'We already have several messages from you today. Email hello@sjwg.org if you need to add something.',
      email:
        'We already have several messages from this email today. Email hello@sjwg.org if you need to add something.',
      total:
        "We're receiving a lot of messages right now. Please email hello@sjwg.org and we will get back to you.",
    },
  });
  const [row] = await db()
    .insert(formSubmissions)
    .values({
      kind,
      payload: data,
      email: data.email ?? null,
      name: data.name ?? null,
      ipHash,
    })
    .returning({ id: formSubmissions.id });
  // The home page pop-up also puts him on the monthly email list.
  if (kind === 'interest' && data.email)
    await addSubscriber({
      email: data.email.toLowerCase(),
      name: data.name,
      source: 'popup',
      ipHash,
    });
  {
    const to = recipientsFor(kind, data.topic);
    const res = await sendEmail({
      to,
      email: formNotification(kind, data),
      template: `form-${kind}`,
      replyTo: data.email,
      related: { type: 'form', id: row.id },
    });
    if (res.status === 'sent')
      await db()
        .update(formSubmissions)
        .set({ notifiedAt: new Date() })
        .where(eq(formSubmissions.id, row.id));
  }
  return json({ id: row.id }, 201);
});
