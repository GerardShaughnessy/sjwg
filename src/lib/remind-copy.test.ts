import { describe, expect, it } from 'vitest';
import {
  emailedJustNow,
  nothingToSend,
  NOTHING_TO_SEND_ALL_SIGNED,
  NOTHING_TO_SEND_RECENT,
} from './remind-copy';

describe('reminder wording', () => {
  it('does not claim everyone signed when some were just emailed', () => {
    expect(nothingToSend(0)).toBe(NOTHING_TO_SEND_ALL_SIGNED);
    expect(nothingToSend(2)).toBe(NOTHING_TO_SEND_RECENT);
    expect(NOTHING_TO_SEND_RECENT).toContain('emailed in the last 10 minutes');
  });
  it('names who was emailed just now', () => {
    expect(emailedJustNow(['Greg Miller', 'Kevin Richard'])).toBe(
      'Emailed just now: Greg Miller, Kevin Richard.',
    );
    expect(emailedJustNow([])).toBe('');
    expect(emailedJustNow(['Greg Miller', 'Greg Miller'])).toBe('Emailed just now: Greg Miller.');
  });
});
