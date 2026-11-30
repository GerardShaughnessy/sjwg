/**
 * Getting a file ready to upload from the browser: shrink phone photos, and
 * check the size before sending so a too-big file gets a clear message
 * instead of a failed request.
 */

/** The most one uploaded file may be (DOC_MAX_BYTES and PHOTO_MAX_BYTES on the server). */
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

export const TOO_BIG_MESSAGE =
  'That file is over 4 MB. A phone photo or scanned PDF usually works; try a smaller one.';

/** The message to show when a file cannot be sent, or null when it is fine. */
export function uploadSizeProblem(file: Pick<File, 'size'>): string | null {
  if (file.size === 0) return 'That file is empty. Choose another one.';
  if (file.size > UPLOAD_MAX_BYTES) return TOO_BIG_MESSAGE;
  return null;
}

/**
 * Phone photos run 3 to 8 MB. Shrink to 2000px JPEG so they fit. PDFs and
 * anything the browser cannot draw go as they are.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  const MAX_EDGE = 2000;
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) return file;
  try {
    if (typeof createImageBitmap !== 'function') return file;
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    if (!out || out.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([out], name, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
