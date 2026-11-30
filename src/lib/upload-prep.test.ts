import { describe, expect, it } from 'vitest';
import { TOO_BIG_MESSAGE, UPLOAD_MAX_BYTES, uploadSizeProblem } from './upload-prep';

describe('uploadSizeProblem', () => {
  it('lets a file up to 4 MB through', () => {
    expect(uploadSizeProblem({ size: 1 })).toBeNull();
    expect(uploadSizeProblem({ size: UPLOAD_MAX_BYTES })).toBeNull();
  });
  it('explains a file over 4 MB', () => {
    expect(uploadSizeProblem({ size: UPLOAD_MAX_BYTES + 1 })).toBe(TOO_BIG_MESSAGE);
    expect(TOO_BIG_MESSAGE).toContain('over 4 MB');
  });
  it('refuses an empty file', () => {
    expect(uploadSizeProblem({ size: 0 })).toMatch(/empty/);
  });
});

describe('docsErrorMessage', async () => {
  const { docsErrorMessage } = await import('./api-docs');
  it('turns a 413 into the 4 MB message, whatever the body says', () => {
    expect(docsErrorMessage(413)).toBe(TOO_BIG_MESSAGE);
    expect(docsErrorMessage(413, 'Payload Too Large')).toBe(TOO_BIG_MESSAGE);
  });
  it('never shows a bare status code', () => {
    for (const s of [500, 502, 504]) expect(docsErrorMessage(s)).not.toMatch(/\d{3}/);
  });
  it('keeps our own server message', () => {
    expect(docsErrorMessage(400, 'Choose a file to upload.')).toBe('Choose a file to upload.');
    expect(docsErrorMessage(500, 'Something went wrong on our end. Try again in a minute.')).toBe(
      'Something went wrong on our end. Try again in a minute.',
    );
  });
});
