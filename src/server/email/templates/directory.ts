import { escapeHtml, paragraphs, shell, type Email } from '../layout';
import { messageSubject } from '../../directory-message';

export const DIRECTORY_MESSAGE_FOOTER =
  'Sent through the St. Joseph the Worker Guild directory. Your email address was not shown to them. Reply only if you wish.';

/**
 * A visitor's message to a tradesman, sent from the directory. Reply-to is the
 * visitor, so the tradesman simply replies.
 */
export function directoryMessage(o: {
  tradesmanName: string;
  visitorName: string;
  visitorEmail: string;
  visitorPhone: string;
  message: string;
}): Email {
  const first = o.tradesmanName.trim().split(/\s+/)[0] || 'Hello';
  const intro = `${o.visitorName} found you in the Guild directory and sent you this message.`;
  const details = [
    ['Name', o.visitorName],
    ['Email', o.visitorEmail],
    ...(o.visitorPhone ? [['Phone', o.visitorPhone]] : []),
  ] as [string, string][];
  const text = `${first},

${intro}

${o.message}

${details.map(([k, v]) => `${k}: ${v}`).join('\n')}

To answer, reply to this email. It goes straight to ${o.visitorName}.

${DIRECTORY_MESSAGE_FOOTER}`;
  const detailRows = details
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;font-size:15px;color:#6b6450;vertical-align:top">${escapeHtml(k)}</td><td style="padding:4px 0;font-size:15px;color:#43402a">${escapeHtml(v)}</td></tr>`,
    )
    .join('');
  const html = shell({
    title: 'A message from the Guild directory',
    bodyHtml: `${paragraphs(`${first},\n\n${intro}`)}
<div style="margin:0 0 20px 0;padding:16px 18px;border-left:4px solid #a37820;background:#f3ead5">${paragraphs(o.message)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px 0">${detailRows}</table>
${paragraphs(`To answer, reply to this email. It goes straight to ${o.visitorName}.`)}`,
    footerNote: DIRECTORY_MESSAGE_FOOTER,
  });
  return { subject: messageSubject(o.visitorName), text, html };
}
