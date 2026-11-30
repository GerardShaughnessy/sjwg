/**
 * Wording for "Send to everyone who hasn't signed" and the Remind preview.
 * Someone emailed in the last ten minutes is not emailed again, so "nothing
 * to send" does not always mean everyone has signed. Say which it is, and
 * name who was skipped so the Admin can see nothing was missed by mistake.
 */
export const NOTHING_TO_SEND_ALL_SIGNED = 'Everyone has signed. Nothing to send.';
export const NOTHING_TO_SEND_RECENT =
  'Everyone has signed or was emailed in the last 10 minutes. Nothing to send.';

/**
 * Nothing will be emailed. People who still need to sign but have no email
 * on file are named, so the Admin is never told everyone has signed when
 * they have not.
 */
export function nothingToSend(justMailedCount: number, noEmailNames: string[] = []): string {
  const names = [...new Set(noEmailNames.filter(Boolean))];
  if (!names.length)
    return justMailedCount > 0 ? NOTHING_TO_SEND_RECENT : NOTHING_TO_SEND_ALL_SIGNED;
  const rest =
    justMailedCount > 0
      ? 'Everyone else has signed or was emailed in the last 10 minutes.'
      : 'Everyone else has signed.';
  return `Nothing to send. Not signed, with no email on file: ${names.join(', ')}. ${rest}`;
}

/** "Emailed just now: Greg Miller, Kevin Richard." or empty when nobody was skipped. */
export function emailedJustNow(names: string[]): string {
  const unique = [...new Set(names.filter(Boolean))];
  return unique.length ? `Emailed just now: ${unique.join(', ')}.` : '';
}
