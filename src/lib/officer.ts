/**
 * Who counts as an officer. Pure, so the portal and the server share it.
 *
 * Officer access is role 'admin'. The site Admin level sits on top of that:
 * an Admin with an officer title (Greg, the Executive Director) is an officer;
 * an Admin with no title, or one who serves the Guild as a vendor (the person
 * who runs the site), is not, and is kept off the Officers list and the
 * officer agreement.
 */
export interface OfficerLike {
  role: 'admin' | 'member';
  siteAdmin: boolean;
  title: string | null | undefined;
  /** A vendor serves the Guild; an Admin who is a vendor is not an officer. */
  vendor: boolean;
  disabled?: boolean | null;
}

export function isOfficer(u: OfficerLike): boolean {
  if (u.role !== 'admin' || u.disabled) return false;
  if (!u.siteAdmin) return true;
  return !u.vendor && (u.title ?? '').trim() !== '';
}
