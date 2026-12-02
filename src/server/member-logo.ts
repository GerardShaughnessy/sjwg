import type { members } from './db/schema';
import type { LogoStatus } from './db/schema';
import { memberLogoUrl } from '@/lib/sponsor';

export interface LogoView {
  status: LogoStatus;
  /** The latest upload, for the tradesman and officers only (a private route). */
  previewUrl: string | null;
  /** What the sponsors page shows, if anything. */
  approvedUrl: string | null;
  /** True when an approved logo shows while a newer upload waits for review. */
  replacing: boolean;
  note: string;
  /** The latest upload's storage key. An officer's review sends it back, so a newer upload is never approved unseen. */
  key: string | null;
}

/** A tradesman's logo state, for My listing and the officer's Tradesmen page. */
export function logoView(
  m: Pick<typeof members.$inferSelect, 'id' | 'logoKey' | 'logoStatus' | 'logoApprovedKey' | 'logoNote'>,
): LogoView {
  const hash = m.logoKey ? m.logoKey.split('/').pop() : '';
  return {
    status: m.logoKey ? (m.logoStatus as LogoStatus) : 'none',
    // The key's hash in the query string, so the browser never shows an older upload.
    previewUrl: m.logoKey ? `/api/members/${m.id}/logo?v=${encodeURIComponent(hash ?? '')}` : null,
    approvedUrl: memberLogoUrl(m.logoApprovedKey),
    replacing: Boolean(m.logoApprovedKey && m.logoKey && m.logoApprovedKey !== m.logoKey),
    note: m.logoNote,
    key: m.logoKey,
  };
}
