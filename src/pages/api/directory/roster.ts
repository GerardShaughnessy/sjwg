import type { APIRoute } from 'astro';
import { json, route } from '@/server/http';
import { DIRECTORY_TERMS_VERSION } from '@/config/directory-terms';
import { SHOW_INSURED_BADGE } from '@/config/site';
import { DIR_COOKIE, dirCookieSecret, verifyDirCookie } from '@/server/directory-cookie';
import type { RosterMember } from '@/server/db/queries/roster';
import type { DirectoryContact } from '@/server/db/queries/directory';

export const prerender = false;

export type RosterResponse =
  | { affirmed: false }
  | {
      affirmed: true;
      members: RosterMember[];
      /** Opted-in phone and email, keyed by member id. */
      contacts: Record<string, DirectoryContact>;
      /**
       * Ids only: the Insured badge is a yes or no, never the document. Left
       * out entirely while SHOW_INSURED_BADGE is off.
       */
      insured?: string[];
      /** Ids only: who can receive a message through the site, never their address. */
      messageable: string[];
      /** Set when the roster could not be read; the list is then empty. */
      error?: string;
    };

/**
 * The roster of pledged tradesmen for /request#tradesmen, read at request
 * time. Nothing at all (not even names) leaves the server without a valid
 * roster cookie, so the static page never carries a contact. Listed means
 * public AND a signed Ethical Pledge (see publicListingWhere).
 */
export const GET: APIRoute = route(async (ctx) => {
  const headers = { 'cache-control': 'private, no-store' };
  const affirmed = verifyDirCookie(
    ctx.cookies.get(DIR_COOKIE)?.value,
    DIRECTORY_TERMS_VERSION,
    dirCookieSecret(),
  );
  if (!affirmed) return json({ affirmed: false } satisfies RosterResponse, 200, headers);

  let members: RosterMember[] = [];
  try {
    const { listRosterMembers } = await import('@/server/db/queries/roster');
    members = await listRosterMembers();
  } catch (err) {
    console.warn('[roster] members unavailable', (err as Error).message);
    return json(
      {
        affirmed: true,
        members: [],
        contacts: {},
        messageable: [],
        error: 'The list of tradesmen could not be loaded. Try again in a minute.',
      } satisfies RosterResponse,
      200,
      headers,
    );
  }
  const q = await import('@/server/db/queries/directory');
  const soft = async <T,>(what: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      console.warn(`[roster] ${what} unavailable`, (err as Error).message);
      return fallback;
    }
  };
  const [contacts, insured, messageable] = await Promise.all([
    soft('contacts', () => q.listDirectoryContacts(), {} as Record<string, DirectoryContact>),
    SHOW_INSURED_BADGE
      ? soft('insurance status', () => q.listInsuredMemberIds(), [] as string[])
      : Promise.resolve(null),
    soft('message availability', () => q.listMessageableMemberIds(), [] as string[]),
  ]);
  return json(
    {
      affirmed: true,
      members,
      contacts,
      ...(insured ? { insured } : {}),
      messageable,
    } satisfies RosterResponse,
    200,
    headers,
  );
});
