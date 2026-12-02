/**
 * The browser's view of the server. Same namespaces and function names the
 * mockup's store had, so portal components change as little as possible.
 * Every function throws an ApiError whose message says what to fix.
 */
import type { FormKind, GuildEvent, Member, RequestAnswers, RequestStatus, Urgency } from './types';
import { emit } from './storage';
import type { ContactDisplay } from './contact';
import type { SponsorPeriod, SponsorState } from './sponsor';
import type { LogoView } from '@/server/member-logo';
import type { SponsorDonationResult, SponsorHistoryItem } from '@/server/sponsors';
export type { LogoView, SponsorDonationResult, SponsorHistoryItem };
export { subscribe, getVersion } from './storage';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields: Record<string, string> = {},
    /** The whole error body, for routes that send back the current state (a 409). */
    public data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { credentials: 'same-origin', ...init });
  } catch {
    throw new ApiError(0, 'Could not reach the Guild. Check your connection and try again.');
  }
  const text = await res.text();
  let body: { error?: string; fields?: Record<string, string> } & Record<string, unknown> = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = {};
  }
  if (!res.ok) {
    // Only a confirmed logout (401) goes to /login. A 503 (sign-in service
    // unreachable) or 403 (account turned off) is shown where it happened.
    if (res.status === 401 && typeof window !== 'undefined') {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.assign(`/login?next=${next}`);
    }
    throw new ApiError(
      res.status,
      body.error ?? `Something went wrong (${res.status}).`,
      body.fields ?? {},
      body,
    );
  }
  return body as T;
}

const json = (method: string, data: unknown): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(data),
});

/** Writes bump the change bus so `useResource` consumers refetch. */
async function mutate<T>(path: string, init: RequestInit): Promise<T> {
  const out = await call<T>(path, init);
  emit();
  return out;
}

export type Rebuild = 'triggered' | 'coalesced' | 'no-hook' | null;

/* --------------------------------------------------------------- requests */
export interface CreatedRequest {
  id: string;
  ref: string;
  status: string;
  createdAt: string;
  trackingUrl: string;
  confirmationSent: boolean;
  photoCount: number;
}

export interface RequestView {
  id: string;
  ref: string;
  createdAt: string;
  status: RequestStatus;
  trade: string;
  tradeSlug: string;
  description: string;
  urgency: Urgency;
  zip: string;
  neighborhood: string;
  contact: { name: string; phone: string; email: string; bestTime: string };
  claimedBy: string | null;
  claimedByName: string | null;
  claimedAt: string | null;
  notes: string | null;
  photos: { id: string; url: string }[];
  noteCount: number;
  source: string;
}

export interface RequestNote {
  id: string;
  authorKind: 'requester' | 'member';
  authorName: string | null;
  body: string;
  visibleToRequester: boolean;
  createdAt: string;
}

export interface RequestEvent {
  id: string;
  actorKind: 'requester' | 'member' | 'system';
  actorName: string | null;
  action: string;
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus | null;
  detail: Record<string, unknown> | null;
  createdAt: string;
}

export const requests = {
  /**
   * Public. The photo is downsized in the browser and sent as base64 JSON.
   * `formToken` comes from useFormToken('request'); the server refuses a
   * submission without one.
   */
  async create(
    answers: RequestAnswers,
    photo: File | null,
    formToken: string,
  ): Promise<CreatedRequest> {
    const { photoName: _drop, ...rest } = answers;
    const encoded = photo ? await encodePhoto(photo) : null;
    return call<CreatedRequest>(
      '/api/requests',
      json('POST', { answers: rest, photo: encoded, formToken }),
    );
  },
  list: (status: RequestStatus | 'active' | 'all' = 'active') =>
    call<{ requests: RequestView[] }>(
      `/api/requests?status=${status === 'all' ? '' : status}`,
    ).then((r) => r.requests),
  claim: (id: string) =>
    mutate<{ id: string; status: RequestStatus }>(`/api/requests/${id}/claim`, json('POST', {})),
  refer: (id: string, input: { memberId?: string | null; note?: string }) =>
    mutate<{ id: string; status: RequestStatus; emailed: boolean; hasEmail: boolean | null }>(
      `/api/requests/${id}/refer`,
      json('POST', input),
    ),
  close: (id: string) =>
    mutate<{ id: string; status: RequestStatus }>(`/api/requests/${id}/close`, json('POST', {})),
  reopen: (id: string) =>
    mutate<{ id: string; status: RequestStatus }>(`/api/requests/${id}/reopen`, json('POST', {})),
  history: (id: string) =>
    call<{ notes: RequestNote[]; events: RequestEvent[] }>(`/api/requests/${id}/notes`),
  addNote: (id: string, body: string, visibleToRequester: boolean) =>
    mutate<{ note: RequestNote; emailed: boolean }>(
      `/api/requests/${id}/notes`,
      json('POST', { body, visibleToRequester }),
    ),
};

/** Phones produce 3 to 8 MB photos. Downsize to 1600px JPEG so the upload is small and quick. */
export async function encodePhoto(file: File): Promise<{ name: string; dataBase64: string }> {
  const MAX_EDGE = 1600;
  let blob: Blob = file;
  try {
    if (
      typeof createImageBitmap === 'function' &&
      /^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)
    ) {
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
      if (out && out.size < file.size) blob = out;
    }
  } catch {
    /* HEIC or an odd file: send as is, the server checks size and type */
  }
  return { name: file.name, dataBase64: await toBase64(blob) };
}

export async function toBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000)
    bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/* ------------------------------------------------------------------ track */
export interface TrackedNote {
  id: string;
  by: string;
  body: string;
  at: string;
}
export interface TrackedRequest {
  ref: string;
  status: RequestStatus;
  trade: string;
  description: string;
  urgency: string;
  zip: string;
  neighborhood: string;
  firstName: string;
  createdAt: string;
  claimedAt: string | null;
  closedAt: string | null;
  notes: TrackedNote[];
  photos: { id: string; url: string }[];
}

export const track = {
  get: (token: string) => call<TrackedRequest>(`/api/track/${encodeURIComponent(token)}`),
  addNote: (token: string, body: string) =>
    call<{ note: TrackedNote }>(
      `/api/track/${encodeURIComponent(token)}/notes`,
      json('POST', { body }),
    ),
};

/* ------------------------------------------------------------------ forms */
export const forms = {
  submit: (kind: Exclude<FormKind, 'rsvp'>, payload: Record<string, string | boolean>) =>
    call<{ id: string }>(`/api/forms/${kind}`, json('POST', payload)),
};

/* ------------------------------------------------------------------- rsvp */
export interface RsvpStatus {
  yes: number;
  capacity: number;
  left: number;
  closed: boolean;
}
export const rsvp = {
  status: () => call<RsvpStatus>('/api/rsvp/christmas'),
  submit: (payload: Record<string, string | number | boolean>) =>
    call<RsvpStatus>('/api/rsvp/christmas', json('POST', payload)),
  csvUrl: '/api/rsvp/export.csv',
};

/* --------------------------------------------------------------------- me */
export interface ReminderPrefs {
  email: boolean;
  sms: boolean;
  phone: string;
}

export const me = {
  get: () =>
    call<{
      session: unknown;
      member: Member | null;
      insured?: boolean;
      pledgeSigned?: boolean;
      canPublish?: boolean;
      sponsor?: SponsorState | null;
      logo?: LogoView | null;
      onlineGiving?: boolean;
    }>('/api/me'),
  updateProfile: (
    patch: Omit<Member, 'id' | 'photo'> & {
      public: boolean;
      publicEmail: string;
      publicPhone: string;
      /** What the public listing shows: phone, email, both, or none. */
      contactDisplay?: ContactDisplay;
      businessName?: string;
    },
  ) => mutate<{ member: Member; rebuild: Rebuild }>('/api/me/profile', json('PUT', patch)),
};

export const reminders = {
  get: () => call<{ prefs: ReminderPrefs }>('/api/me/reminders').then((r) => r.prefs),
  save: (prefs: ReminderPrefs) =>
    mutate<{ prefs: ReminderPrefs }>('/api/me/reminders', json('PUT', prefs)).then((r) => r.prefs),
};

/* ------------------------------------------------------------------ posts */
export interface PostView {
  id: string;
  slug: string;
  title: string;
  description: string;
  body: string;
  authorName: string;
  authorUserId: string | null;
  status: 'draft' | 'published';
  pubDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export const posts = {
  list: () => call<{ posts: PostView[] }>('/api/posts').then((r) => r.posts),
  save: (draft: {
    id?: string;
    title: string;
    description?: string;
    body: string;
    byline?: 'author' | 'guild';
  }) =>
    mutate<{ post: PostView; rebuild?: Rebuild }>(
      draft.id ? `/api/posts/${draft.id}` : '/api/posts',
      json(draft.id ? 'PUT' : 'POST', {
        title: draft.title,
        description: draft.description ?? '',
        bodyMd: draft.body,
        byline: draft.byline,
      }),
    ).then((r) => r.post),
  remove: (id: string) => mutate<{ ok: true }>(`/api/posts/${id}`, { method: 'DELETE' }),
  publish: (id: string, publish = true) =>
    mutate<{ post: PostView; rebuild: Rebuild }>(
      `/api/posts/${id}/publish`,
      json('POST', { publish }),
    ),
};

/* ----------------------------------------------------------------- events */
export type EventInput = Omit<GuildEvent, 'id' | 'slug'> & { published: boolean };

export const events = {
  list: () =>
    call<{ events: (GuildEvent & { published: boolean })[] }>('/api/events').then((r) => r.events),
  create: (input: EventInput) =>
    mutate<{ event: GuildEvent; rebuild: Rebuild }>('/api/events', json('POST', input)),
  update: (id: string, input: EventInput) =>
    mutate<{ event: GuildEvent; rebuild: Rebuild }>(`/api/events/${id}`, json('PUT', input)),
  remove: (id: string) =>
    mutate<{ ok: true; rebuild: Rebuild }>(`/api/events/${id}`, { method: 'DELETE' }),
};

/* --------------------------------------------------------------- sponsors */
export interface Sponsor {
  id: string;
  name: string;
  url: string;
  tier: 'partner' | 'sponsor' | 'supporter' | 'in-kind';
  logo: string | null;
  logoAlt: string;
  active: boolean;
  sortOrder: number;
}
export type SponsorInput = Omit<Sponsor, 'id' | 'logo'>;

export const sponsors = {
  list: () => call<{ sponsors: Sponsor[] }>('/api/sponsors').then((r) => r.sponsors),
  create: (input: SponsorInput) =>
    mutate<{ sponsor: Sponsor; rebuild: Rebuild }>('/api/sponsors', json('POST', input)),
  update: (id: string, input: SponsorInput) =>
    mutate<{ sponsor: Sponsor; rebuild: Rebuild }>(`/api/sponsors/${id}`, json('PUT', input)),
  remove: (id: string) =>
    mutate<{ ok: true; rebuild: Rebuild }>(`/api/sponsors/${id}`, { method: 'DELETE' }),
  async uploadLogo(id: string, file: File) {
    return mutate<{ sponsor: Sponsor; rebuild: Rebuild }>(
      `/api/sponsors/${id}/logo`,
      json('POST', { name: file.name, dataBase64: await toBase64(file) }),
    );
  },
};

/* -------------------------------------------------------------- donations */
export interface DonationView {
  id: string;
  date: string;
  donorName: string;
  donorEmail: string;
  amount: number;
  amountCents: number;
  method: 'card' | 'check' | 'cash' | 'ach' | 'other';
  fund: string;
  tier: string;
  recurring: boolean;
  ackStatus: 'not_required' | 'pending_review' | 'sent' | 'manual';
  note: string;
  stripe: boolean;
  memberId: string | null;
  isSponsorship: boolean;
  period: 'month' | 'year' | null;
  receivedBy: string;
}
export interface ManualDonation {
  donorName: string;
  donorEmail: string;
  amountCents: number;
  method: DonationView['method'];
  fund: string;
  tier: string;
  recurring: boolean;
  receivedAt: string;
  note: string;
}

export const donations = {
  list: () => call<{ donations: DonationView[] }>('/api/donations').then((r) => r.donations),
  add: (input: ManualDonation) =>
    mutate<{ donation: DonationView }>('/api/donations', json('POST', input)),
  patch: (id: string, patch: { ackStatus?: DonationView['ackStatus']; note?: string }) =>
    mutate<{ donation: DonationView }>(`/api/donations/${id}`, json('PUT', patch)),
  remove: (id: string) => mutate<{ ok: true }>(`/api/donations/${id}`, { method: 'DELETE' }),
  csvUrl: '/api/donations/export.csv',
};

/* ------------------------------------------------------------ invitations */
export interface InvitationView {
  id: string;
  email: string;
  name: string | null;
  role: 'admin' | 'member';
  memberId: string | null;
  memberName: string | null;
  invitedBy: string | null;
  expiresAt: string;
  openedAt: string | null;
  acceptedAt: string | null;
  createdAt: string;
  /** When the newest email went out (a resend moves it). */
  sentAt: string;
  state: 'pending' | 'accepted' | 'expired';
}
export interface InvitationResult {
  id: string;
  email: string;
  emailed: boolean;
  mailError: string | null;
  link: string;
}

export const invitations = {
  list: () =>
    call<{ invitations: InvitationView[] }>('/api/invitations').then((r) => r.invitations),
  create: (input: {
    email: string;
    name: string;
    role: 'admin' | 'member';
    memberId?: string | null;
  }) => mutate<InvitationResult>('/api/invitations', json('POST', input)),
  resend: (id: string) =>
    mutate<InvitationResult>(`/api/invitations/${id}/resend`, json('POST', {})),
  revoke: (id: string) => mutate<{ ok: true }>(`/api/invitations/${id}`, { method: 'DELETE' }),
  complete: (token: string, setup: { trade: string; phone: string }) =>
    call<{ ok: true; role: string }>(
      '/api/invitations/complete',
      json('POST', { token, ...setup }),
    ),
};

/* -------------------------------------------------------------- app users */
export interface UserView {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'member';
  title: string;
  disabled: boolean;
  siteAdmin: boolean;
  /** On the board of directors. Independent of officer access. */
  director: boolean;
  boardTitle: string;
  /** An outside person or business providing services. Independent of officer and board status. */
  vendor: boolean;
  vendorService: string;
  duties: string;
  lastLoginAt: string | null;
  member: { id: string; name: string; trade: string; privatePhone: string } | null;
}
export interface UserPatch {
  role?: 'admin' | 'member';
  title?: string;
  disabled?: boolean;
  siteAdmin?: boolean;
  director?: boolean;
  boardTitle?: string;
  vendor?: boolean;
  vendorService?: string;
  duties?: string;
}
/** One vendor on the Vendors page. */
export interface Vendor {
  id: string;
  name: string;
  email: string;
  vendorService: string;
  lastLoginAt: string | null;
}
/** One director on the Board page. */
export interface BoardMember {
  id: string;
  name: string;
  email: string;
  boardTitle: string;
  officer: boolean;
  officerTitle: string;
  phone: string;
  lastLoginAt: string | null;
  duties: string;
}

export const users = {
  /** Every account. Admin only. */
  list: () => call<{ users: UserView[] }>('/api/users').then((r) => r.users),
  /** Every active officer. Any officer. */
  officers: () => call<{ officers: UserView[] }>('/api/users/officers').then((r) => r.officers),
  /** Every enabled director. Officers and directors. */
  board: () => call<{ board: BoardMember[] }>('/api/users/board').then((r) => r.board),
  /** Every enabled vendor. Officers and the Admin. */
  vendors: () => call<{ vendors: Vendor[] }>('/api/users/vendors').then((r) => r.vendors),
  update: (id: string, patch: UserPatch) =>
    mutate<{ user: UserView }>(`/api/users/${id}`, json('PATCH', patch)).then((r) => r.user),
};

/* ------------------------------------------------- officer + board agreements */
export type AgreementKind = 'officer-agreement' | 'board-agreement';
export type { AgreementStatus } from '@/server/agreement-rules';
import type { AgreementStatus } from '@/server/agreement-rules';

export const agreements = {
  /** Every officer's and director's status. Admin only. */
  list: () => call<{ statuses: AgreementStatus[] }>('/api/agreements').then((r) => r.statuses),
  /** Your own required agreements. */
  mine: () =>
    call<{ agreements: AgreementStatus[] }>('/api/agreements/mine').then((r) => r.agreements),
  send: (kind: AgreementKind, userId: string) =>
    mutate<{ emailed: boolean; mailError: string | null; existing: boolean }>(
      '/api/agreements',
      json('POST', { kind, userId }),
    ),
  sendAll: (kind: AgreementKind) =>
    mutate<{
      sent: string[];
      resent: string[];
      replaced: string[];
      failed: string[];
      /** Emailed in the last ten minutes, so not sent again. */
      justMailed?: string[];
    }>('/api/agreements/send-all', json('POST', { kind })),
  resend: (requestId: string) =>
    mutate<{ emailed: boolean; replaced: boolean; message: string | null }>(
      `/api/sign/requests/${requestId}/resend`,
      json('POST', {}),
    ),
  void: (requestId: string) =>
    mutate<{ ok?: true }>(`/api/sign/requests/${requestId}/void`, json('POST', {})),
  pdfUrl: (requestId: string) => `/api/sign/requests/${requestId}/pdf`,
  signUrl: (requestId: string) => `/sign/request/${requestId}`,
  /** Who "Remind everyone who hasn't signed" would email. Admin only. */
  remindPreview: () => call<RemindPreview>('/api/agreements/remind-preview'),
  /** Recomputes the list on the server and sends it. Admin only. */
  remindAll: () =>
    mutate<{
      results: RemindResult[];
      noEmail: RemindPreview['noEmail'];
      justMailed?: RemindPreview['justMailed'];
    }>('/api/agreements/remind-all', json('POST', {})),
};

export type { RemindDoc, RemindAction } from '@/server/remind-plan';
import type { RemindDoc, RemindAction } from '@/server/remind-plan';
export interface RemindPreview {
  rows: { name: string; email: string; doc: RemindDoc; action: RemindAction }[];
  /** Emailed in the last ten minutes, so left out (ISO time). */
  justMailed?: { name: string; doc: RemindDoc; mailedAt: string }[];
  noEmail: { memberId: string; name: string }[];
}
export interface RemindResult {
  doc: RemindDoc;
  action: RemindAction;
  name: string;
  email: string;
  ok: boolean;
  error: string | null;
}

/* ---------------------------------------------------------------- members */
export interface MemberAdmin extends Member {
  public: boolean;
  businessName: string;
  sortOrder: number;
  privatePhone: string;
  privateEmail: string;
  publicPhone: string;
  publicEmail: string;
  sample: boolean;
  accountEmail: string | null;
}
export type MemberInput = Omit<MemberAdmin, 'id' | 'photo' | 'sample' | 'accountEmail'>;
export interface MemberBrief {
  id: string;
  name: string;
  trade: string;
  public: boolean;
}

export const members = {
  /** Officers get MemberAdmin rows; members get MemberBrief rows. */
  list: () =>
    call<{ members: (MemberAdmin | MemberBrief)[] }>('/api/members').then((r) => r.members),
  create: (input: MemberInput) =>
    mutate<{ member: MemberAdmin; rebuild: Rebuild }>('/api/members', json('POST', input)),
  update: (id: string, input: MemberInput) =>
    mutate<{ member: MemberAdmin; rebuild: Rebuild }>(`/api/members/${id}`, json('PUT', input)),
  remove: (id: string) =>
    mutate<{ ok: true; rebuild: Rebuild }>(`/api/members/${id}`, { method: 'DELETE' }),
  async uploadPhoto(id: string, file: File) {
    const encoded = await encodePhoto(file);
    return mutate<{ member: MemberAdmin; rebuild: Rebuild }>(
      `/api/members/${id}/photo`,
      json('POST', encoded),
    );
  },
  removePhoto: (id: string) =>
    mutate<{ member: MemberAdmin; rebuild: Rebuild }>(`/api/members/${id}/photo`, {
      method: 'DELETE',
    }),
};

/* --------------------------------------------------------------- sponsors */
export interface SponsorDonationInput {
  amountCents: number;
  receivedAt: string;
  method: 'check' | 'cash';
  period: SponsorPeriod;
  receivedBy: string;
  note: string;
}
export interface SponsorshipView {
  sponsorUntil: string | null;
  sponsorGraceUntil: string | null;
  state: SponsorState;
  history: SponsorHistoryItem[];
}

export const sponsorship = {
  get: (memberId: string) => call<SponsorshipView>(`/api/members/${memberId}/sponsorship`),
  /** Officers: a check or cash sponsor donation received through the parish. */
  record: (memberId: string, input: SponsorDonationInput) =>
    mutate<SponsorDonationResult>(
      `/api/members/${memberId}/sponsor-donations`,
      json('POST', input),
    ),
  /** Officers: extend to a given last day, or end it. A note is required. */
  change: (
    memberId: string,
    change: { action: 'extend'; until: string; note: string } | { action: 'end'; note: string },
  ) =>
    mutate<{ sponsorUntil: string | null; sponsorGraceUntil: string | null; state: SponsorState }>(
      `/api/members/${memberId}/sponsorship`,
      json('PUT', change),
    ),
  /** A signed-in tradesman starts an online sponsor donation (only while online giving is on). */
  checkout: (period: SponsorPeriod) =>
    call<{ url: string }>('/api/me/sponsor-checkout', json('POST', { period })),
};

export const memberLogo = {
  /** The logo file as is (no resizing: SVG and transparent PNGs must stay intact). */
  async upload(memberId: string, file: File) {
    return mutate<{ logo: LogoView }>(
      `/api/members/${memberId}/logo`,
      json('POST', { name: file.name, dataBase64: await toBase64(file) }),
    );
  },
  remove: (memberId: string) =>
    mutate<{ logo: LogoView }>(`/api/members/${memberId}/logo`, { method: 'DELETE' }),
  /** logoKey: the upload the officer reviewed. A newer one answers 409 with the current logo. */
  review: (
    memberId: string,
    r: { action: 'approve'; logoKey: string } | { action: 'reject'; note: string; logoKey: string },
  ) =>
    mutate<{ logo: LogoView }>(`/api/members/${memberId}/logo`, json('PUT', r)),
};

/* ---------------------------------------------------------- service hours */
export interface HoursEntry {
  id: string;
  memberId: string;
  workDate: string;
  hours: number;
  description: string;
  loggedByName: string | null;
  createdAt: string;
}
export interface HoursInput {
  memberId?: string;
  workDate: string;
  hours: number;
  description: string;
}

export const hours = {
  /** Without a member id, the caller's own entry. */
  list: (year: number, memberId?: string) =>
    call<{ hours: HoursEntry[] }>(
      `/api/hours?year=${year}${memberId ? `&member=${memberId}` : ''}`,
    ).then((r) => r.hours),
  add: (input: HoursInput) =>
    mutate<{ entry: HoursEntry }>('/api/hours', json('POST', input)).then((r) => r.entry),
  remove: (id: string) => mutate<{ ok: true }>(`/api/hours/${id}`, { method: 'DELETE' }),
  totals: (year: number) =>
    call<{ totals: Record<string, number> }>(`/api/hours/totals?year=${year}`).then(
      (r) => r.totals,
    ),
};

/* ---------------------------------------------------------- announcements */
export const announcements = {
  send: (input: { subject: string; body: string }) =>
    call<{ recipients: number; sent: number; failed: string[] }>(
      '/api/announcements',
      json('POST', input),
    ),
};

/* ------------------------------------------------------------------ tasks */
export type TaskStatus = 'todo' | 'doing' | 'waiting' | 'done';
export interface Task {
  id: string;
  title: string;
  notes: string;
  status: TaskStatus;
  section: string;
  /** First of assigneeIds, kept for older code. */
  assigneeId: string | null;
  assigneeIds: string[];
  waitingOn: string;
  dueDate: string;
  sortOrder: number;
  createdBy: string | null;
  updatedAt: string;
  /** Total minutes logged on the task. */
  minutes: number;
  /** When a Done task was finished (ISO); null for anything not Done. */
  finishedAt?: string | null;
}
export type TaskInput = Omit<
  Task,
  'id' | 'createdBy' | 'updatedAt' | 'assigneeId' | 'minutes' | 'finishedAt'
>;
export interface ArchiveFilters {
  q?: string;
  section?: string;
  person?: string;
  view?: string;
  offset?: number;
}
export interface ArchivePage {
  tasks: Task[];
  assignees: Assignee[];
  canManage: boolean;
  /** Offset of the next page, or null on the last one. */
  next: number | null;
  /** Everyone on an archived task you can see. */
  people: string[];
}
export type AccountGroup = 'officers' | 'board' | 'tradesmen' | 'vendors';
export interface Assignee {
  id: string;
  name: string | null;
  /** Empty for anyone who is not an officer. */
  email: string;
  groups: AccountGroup[];
  /** "Admin", an officer or board title, "Tradesman", or a vendor's service. */
  detail: string;
  disabled: boolean;
}
type SendStatus = 'sent' | 'failed' | 'skipped';
export interface TaskSaved {
  task: Task;
  /** People queued for the batched "new task" email, about 15 minutes out. */
  queued: string[];
  /** The hello@ email, when the task was finished for the first time. */
  finished: SendStatus | null;
}
export interface TimeEntry {
  id: string;
  taskId: string;
  taskTitle?: string;
  userId: string | null;
  name: string;
  minutes: number;
  workedOn: string;
  note: string;
  createdAt: string;
}
export interface TimeSummary {
  monthStart: string;
  people: { userId: string | null; name: string; monthMinutes: number; totalMinutes: number }[];
  recent: TimeEntry[];
}

export const tasks = {
  /** The board. `archived` counts Done tasks finished more than 7 days ago. */
  list: () =>
    call<{ tasks: Task[]; assignees: Assignee[]; canManage: boolean; archived: number }>(
      '/api/tasks',
    ),
  /** Done tasks finished more than 7 days ago, newest first, 50 at a time. */
  archive: (f: ArchiveFilters = {}) => {
    const p = new URLSearchParams({ archive: '1' });
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, String(v));
    return call<ArchivePage>(`/api/tasks?${p}`);
  },
  create: (input: TaskInput) => mutate<TaskSaved>('/api/tasks', json('POST', input)),
  update: (id: string, patch: Partial<TaskInput> & { addNote?: string }) =>
    mutate<TaskSaved>(`/api/tasks/${id}`, json('PATCH', patch)),
  /** `force` deletes a task that has logged time (and its time entries). */
  remove: (id: string, o: { force?: boolean } = {}) =>
    mutate<{ ok: true }>(`/api/tasks/${id}`, json('DELETE', { force: Boolean(o.force) })),
  time: (id: string) =>
    call<{ entries: TimeEntry[] }>(`/api/tasks/${id}/time`).then((r) => r.entries),
  logTime: (
    id: string,
    input: { hours: number; minutes: number; workedOn: string; note: string },
  ) =>
    mutate<{ entry: { id: string; minutes: number } }>(
      `/api/tasks/${id}/time`,
      json('POST', input),
    ),
  deleteTime: (entryId: string) =>
    mutate<{ ok: true }>(`/api/tasks/time/${entryId}`, { method: 'DELETE' }),
  timeSummary: (person?: string) =>
    call<TimeSummary>(`/api/tasks/time${person ? `?person=${encodeURIComponent(person)}` : ''}`),
};

export type SubscriberView = {
  id: string;
  email: string;
  name: string | null;
  source: string;
  optedInAt: string | null;
  unsubscribedAt: string | null;
  createdAt: string;
};

export const emailList = {
  subscribe: (input: {
    email: string;
    name?: string;
    source: string;
    website?: string;
    formToken?: string;
  }) => mutate<{ ok: true }>('/api/subscribe', json('POST', input)),
  list: () => call<SubscriberView[]>('/api/subscribers'),
  csvUrl: '/api/subscribers/export.csv',
  csvAllUrl: '/api/subscribers/export.csv?all=1',
  /** "Type your email" unsubscribe. Always answers the same, on or off the list. */
  unsubscribe: (input: { email: string; website?: string; formToken?: string }) =>
    mutate<{ ok: true; message: string }>('/api/unsubscribe', json('POST', input)),
};
