/**
 * Who counts as an officer. Pure, so the portal and the server share it.
 *
 * Officer access is role 'admin'. The site Admin level sits on top of that:
 * an Admin with an officer title (Greg, the Executive Director) is an officer;
 * an Admin with no title (the person who runs the site) is not, and is kept
 * off the Officers list and the officer agreement.
 */
export interface OfficerLike {
  role: 'admin' | 'member';
  siteAdmin: boolean;
  title: string | null | undefined;
  disabled?: boolean | null;
}

export function isOfficer(u: OfficerLike): boolean {
  if (u.role !== 'admin' || u.disabled) return false;
  return !u.siteAdmin || (u.title ?? '').trim() !== '';
}
