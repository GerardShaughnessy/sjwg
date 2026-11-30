import { TK } from '@/config/site';
import { INBOX } from '@/config/contact-routing';
import { siteUrl } from '../../env';
import { button, escapeHtml, paragraphs, shell, textFooter, type Email } from '../layout';

export const URGENCY_LABEL: Record<string, string> = {
  'can-wait': 'It can wait a little',
  'getting-worse': 'It is getting worse',
  'no-heat-or-water': 'No heat, no water, or not safe',
};

export interface RequestSummary {
  ref: string;
  trade: string;
  description: string;
  urgency: string;
  zip: string;
  neighborhood: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  bestTime: string;
  photoCount: number;
}

export function requestConfirmation(r: RequestSummary, trackingToken: string): Email {
  const link = `${siteUrl()}/request/track/${trackingToken}`;
  const whatNext = TK.responseCommitment.sample;
  const text = `Your request reached the Guild.

Reference number: ${r.ref}

What happens next
${whatNext}

Check on it, or add a note, any time at this private link:
${link}

What you sent
Help with: ${r.trade}
How urgent: ${URGENCY_LABEL[r.urgency] ?? r.urgency}
Where: ${[r.zip, r.neighborhood].filter(Boolean).join(', ')}
${r.description}

Keep this email. The link is the only way to see your request, so do not forward it to anyone you would not want reading it.${textFooter()}`;
  const html = shell({
    title: 'Your request reached the Guild',
    bodyHtml: `
      <p style="margin:0 0 6px 0;font-size:14px;color:#6b6450;text-transform:uppercase;letter-spacing:0.06em">Reference number</p>
      <p style="margin:0 0 24px 0;font-family:Georgia,serif;font-size:30px;color:#43402a">${escapeHtml(r.ref)}</p>
      <h2 style="margin:0 0 8px 0;font-size:18px;color:#43402a">What happens next</h2>
      ${paragraphs(whatNext)}
      ${button(link, 'Check on your request')}
      <h2 style="margin:8px 0 8px 0;font-size:18px;color:#43402a">What you sent</h2>
      <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:16px;line-height:1.5;color:#43402a">
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">Help with</td><td>${escapeHtml(r.trade)}</td></tr>
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">How urgent</td><td>${escapeHtml(URGENCY_LABEL[r.urgency] ?? r.urgency)}</td></tr>
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">Where</td><td>${escapeHtml([r.zip, r.neighborhood].filter(Boolean).join(', '))}</td></tr>
      </table>
      <div style="margin:12px 0 20px 0;padding:12px 16px;border-left:4px solid #a37820;background:#f3ead5">${paragraphs(r.description)}</div>
      <p style="margin:0;font-size:14px;line-height:1.5;color:#6b6450">Keep this email. The link is the only way to see your request, so do not forward it to anyone you would not want reading it.</p>`,
  });
  return { subject: `Your request to the Guild, ${r.ref}`, text, html };
}

const urgentPrefix = (urgency: string) => (urgency === 'no-heat-or-water' ? 'Urgent: ' : '');

/**
 * How to reach the requester, for an email whose reply-to is their address
 * when they gave one. Trade requests have no page in the portal, so the
 * email itself carries everything needed.
 */
function reachRequester(r: { contactName: string; contactPhone: string; contactEmail: string }) {
  if (r.contactEmail)
    return `Reply to this email to reach ${r.contactName}, or use the contact details above.`;
  if (r.contactPhone) return `Call ${r.contactName} at ${r.contactPhone}.`;
  return '';
}

// requestId is kept for callers; trade requests have no portal page to link to.
export function intakeAlert(r: RequestSummary, _requestId: string): Email {
  const urgent = r.urgency === 'no-heat-or-water';
  const reach = reachRequester(r) || 'No phone or email was given.';
  const where = [r.zip, r.neighborhood].filter(Boolean).join(', ') || 'not given';
  const contact = [
    r.contactName,
    r.contactPhone,
    r.contactEmail,
    r.bestTime && `best time: ${r.bestTime}`,
  ]
    .filter(Boolean)
    .join(' / ');
  const text = `${urgent ? 'URGENT. ' : ''}New help request ${r.ref}

Help with: ${r.trade}
How urgent: ${URGENCY_LABEL[r.urgency] ?? r.urgency}
Where: ${where}
Contact: ${contact}
Photos: ${r.photoCount}

${r.description}

${reach}${textFooter()}`;
  const html = shell({
    title: `${urgent ? 'Urgent: ' : ''}New help request ${r.ref}`,
    bodyHtml: `
      <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:16px;line-height:1.5;color:#43402a">
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">Help with</td><td>${escapeHtml(r.trade)}</td></tr>
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">How urgent</td><td style="${urgent ? 'color:#483223;font-weight:700' : ''}">${escapeHtml(URGENCY_LABEL[r.urgency] ?? r.urgency)}</td></tr>
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">Where</td><td>${escapeHtml(where)}</td></tr>
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">Contact</td><td>${escapeHtml(contact)}</td></tr>
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">Photos</td><td>${r.photoCount}</td></tr>
      </table>
      <div style="margin:16px 0;padding:12px 16px;border-left:4px solid #a37820;background:#f3ead5">${paragraphs(r.description)}</div>
      ${paragraphs(reach)}`,
  });
  return { subject: `${urgent ? 'Urgent: ' : ''}New request ${r.ref}: ${r.trade}`, text, html };
}

export function requesterNote(
  r: { ref: string },
  note: string,
  trackingToken: string | null,
): Email {
  const link = trackingToken ? `${siteUrl()}/request/track/${trackingToken}` : null;
  const replyLine = link
    ? `Reply on the tracking page: ${link}`
    : 'To reply, open the private link from your confirmation email.';
  const text = `A Guild member added a note to your request ${r.ref}:

${note}

${replyLine}${textFooter()}`;
  const html = shell({
    title: `A note on your request ${r.ref}`,
    bodyHtml: `<div style="margin:0 0 16px 0;padding:12px 16px;border-left:4px solid #a37820;background:#f3ead5">${paragraphs(note)}</div>${link ? button(link, 'Reply on the tracking page') : paragraphs(replyLine)}`,
  });
  return { subject: `A note on your request ${r.ref}`, text, html };
}

/** A requester's note, to the tradesman the request went to (or the intake inbox). */
export function memberNoteAlert(
  r: { ref: string; contactName: string; contactPhone?: string; contactEmail?: string },
  note: string,
): Email {
  const reach = r.contactEmail
    ? `Reply to this email to answer ${r.contactName}.`
    : r.contactPhone
      ? `To answer, call ${r.contactName} at ${r.contactPhone}.`
      : '';
  const text = `${r.contactName} added a note to request ${r.ref}:

${note}${reach ? `\n\n${reach}` : ''}${textFooter()}`;
  const html = shell({
    title: `New note on ${r.ref}`,
    bodyHtml: `<p style="margin:0 0 12px 0;font-size:16px;color:#43402a">From ${escapeHtml(r.contactName)}:</p><div style="margin:0 0 16px 0;padding:12px 16px;border-left:4px solid #a37820;background:#f3ead5">${paragraphs(note)}</div>${reach ? paragraphs(reach) : ''}`,
  });
  return { subject: `New note on ${r.ref} from ${r.contactName}`, text, html };
}

/**
 * To the member an officer referred a request to, or (with `direct`) the member
 * the requester picked from the directory.
 */
export function referralNotice(o: {
  memberName: string;
  referredBy: string;
  note: string;
  direct?: boolean;
  request: {
    id: string;
    ref: string;
    trade: string;
    urgency: string;
    zip: string;
    neighborhood: string;
    description: string;
    contactName: string;
    contactPhone: string;
    contactEmail: string;
    bestTime: string;
  };
}): Email {
  const r = o.request;
  const where = [r.zip, r.neighborhood].filter(Boolean).join(', ') || 'not given';
  const contact = [
    r.contactName,
    r.contactPhone,
    r.contactEmail,
    r.bestTime && `best time: ${r.bestTime}`,
  ]
    .filter(Boolean)
    .join(' / ');
  const intro = o.direct
    ? `${r.contactName} asked for you by name on the Guild website.`
    : `${o.referredBy} referred a help request to you${o.note ? `: ${o.note}` : '.'}`;
  // Tradesmen do not see requests in the portal, so the email says what to do next.
  const hasContact = Boolean(r.contactPhone || r.contactEmail);
  const nextStep = hasContact
    ? `If you can take it, contact ${r.contactName} directly using the details above. If you cannot, let the Guild know at ${INBOX.hello} so an officer can find someone else.`
    : `A Guild officer will be in touch with the details. If you cannot take it, let the Guild know at ${INBOX.hello}.`;
  const text = `${o.memberName},

${intro}

Reference: ${r.ref}
Help with: ${r.trade}
How urgent: ${URGENCY_LABEL[r.urgency] ?? r.urgency}
Where: ${where}
Contact: ${contact}

${r.description}

${nextStep}${textFooter()}`;
  const html = shell({
    title: o.direct ? `Someone asked for you: ${r.ref}` : `A request was referred to you: ${r.ref}`,
    bodyHtml: `${paragraphs(`${o.memberName},\n\n${intro}`)}
      <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:16px;line-height:1.5;color:#43402a">
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">Help with</td><td>${escapeHtml(r.trade)}</td></tr>
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">How urgent</td><td>${escapeHtml(URGENCY_LABEL[r.urgency] ?? r.urgency)}</td></tr>
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">Where</td><td>${escapeHtml(where)}</td></tr>
        <tr><td style="padding:2px 16px 2px 0;color:#6b6450">Contact</td><td>${escapeHtml(contact)}</td></tr>
      </table>
      <div style="margin:16px 0;padding:12px 16px;border-left:4px solid #a37820;background:#f3ead5">${paragraphs(r.description)}</div>
      ${paragraphs(nextStep)}`,
  });
  const subject = o.direct
    ? `${urgentPrefix(r.urgency)}Asked for you by name: ${r.ref}, ${r.trade}`
    : `Referred to you: ${r.ref}, ${r.trade}`;
  return { subject, text, html };
}

/** Officer announcement to every member with an account. */
export function announcement(o: { subject: string; body: string; from: string }): Email {
  const text = `${o.body}

Sent by ${o.from} through the Guild portal.${textFooter()}`;
  const html = shell({
    title: o.subject,
    bodyHtml: `${paragraphs(o.body)}<p style="margin:16px 0 0 0;font-size:13px;color:#6b6450">Sent by ${escapeHtml(o.from)} through the Guild portal.</p>`,
  });
  return { subject: o.subject, text, html };
}
