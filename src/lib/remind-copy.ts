/**
 * Wording for "Send to everyone who hasn't signed" and the Remind preview.
 * Someone emailed in the last ten minutes is not emailed again, so "nothing
 * to send" does not always mean everyone has signed. Say which it is, and
 * name who was skipped so the Admin can see nothing was missed by mistake.
 */
export const NOTHING_TO_SEND_ALL_SIGNED = 'Everyone has signed. Nothing to send.';
export const NOTHING_TO_SEND_RECENT =
  'Everyone has signed or was emailed in the last 10 minutes. Nothing to send.';

export function nothingToSend(justMailedCount: number): string {
  return justMailedCount > 0 ? NOTHING_TO_SEND_RECENT : NOTHING_TO_SEND_ALL_SIGNED;
}

/** "Emailed just now: Greg Miller, Kevin Richard." or empty when nobody was skipped. */
export function emailedJustNow(names: string[]): string {
  const unique = [...new Set(names.filter(Boolean))];
  return unique.length ? `Emailed just now: ${unique.join(', ')}.` : '';
}
