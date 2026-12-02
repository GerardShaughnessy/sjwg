import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { ContactDisplay } from '../../lib/contact';

export type LogoStatus = 'none' | 'pending' | 'approved' | 'rejected';

/* ------------------------------------------------------------------ enums */
export const userRole = pgEnum('user_role', ['admin', 'member']);
export const availability = pgEnum('availability', ['available', 'limited', 'unavailable']);
export const requestStatus = pgEnum('request_status', ['open', 'claimed', 'referred', 'closed']);
export const urgency = pgEnum('urgency', ['can-wait', 'getting-worse', 'no-heat-or-water']);
export const requestSource = pgEnum('request_source', ['web', 'seed', 'manual']);
export const noteAuthor = pgEnum('note_author', ['requester', 'member']);
export const actorKind = pgEnum('actor_kind', ['requester', 'member', 'system']);
export const requestAction = pgEnum('request_action', [
  'created',
  'claimed',
  'referred',
  'closed',
  'reopened',
  'note_added',
  'photo_added',
  'email_sent',
]);
export const eventKind = pgEnum('event_kind', [
  'mass',
  'meeting',
  'retreat',
  'procession',
  'holy_hour',
  'workday',
  'party',
  'other',
]);
export const postStatus = pgEnum('post_status', ['draft', 'published']);
export const sponsorTier = pgEnum('sponsor_tier', ['partner', 'sponsor', 'supporter', 'in-kind']);
export const giftMethod = pgEnum('gift_method', ['card', 'check', 'cash', 'ach', 'other']);
export const ackStatus = pgEnum('ack_status', ['not_required', 'pending_review', 'sent', 'manual']);
export const formKind = pgEnum('form_kind', [
  'contact',
  'partner',
  'membership',
  'interest',
  'rsvp',
]);
export const emailStatus = pgEnum('email_status', ['sent', 'failed', 'skipped']);
export const taskStatus = pgEnum('task_status', ['todo', 'doing', 'waiting', 'done']);

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

/* ---------------------------------------------------------------- members */
export const members = pgTable(
  'members',
  {
    id: id(),
    legacyId: text('legacy_id'),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    trade: text('trade').notNull(),
    areas: text('areas')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    yearsInTrade: integer('years_in_trade').notNull().default(0),
    bio: text('bio').notNull().default(''),
    availability: availability('availability').notNull().default('available'),
    /** Unused: kept in the table, but nothing reads or writes it and it has no public effect. */
    featured: boolean('featured').notNull().default(false),
    /** Consent gate. Only public rows are prerendered into the directory. */
    public: boolean('public').notNull().default(false),
    photoKey: text('photo_key'),
    privatePhone: text('private_phone'),
    privateEmail: text('private_email'),
    /** Shown in the directory instead of the private email when set (and contact_display includes email). */
    publicEmail: text('public_email').notNull().default(''),
    /** Shown in the directory instead of the private phone when set (and contact_display includes phone). */
    publicPhone: text('public_phone').notNull().default(''),
    /**
     * Legacy yes or no for showing contact. Kept in sync with contact_display
     * (true unless 'none') so older readers keep working.
     */
    showContact: boolean('show_contact').notNull().default(false),
    /**
     * What the tradesman chose to show on his public listing, to visitors who
     * affirm the directory terms: 'phone', 'email', 'both', or 'none'
     * (visitors can still send a message through the site). Only he can change it. See src/lib/contact.ts.
     */
    contactDisplay: text('contact_display').$type<ContactDisplay>().notNull().default('none'),
    /** Shown on the sponsors page under the name, when set. */
    businessName: text('business_name').notNull().default(''),
    /**
     * Last day this tradesman counts as an active sponsor (Guild time). Set
     * from recorded sponsor donations (officer or Stripe) and by officers by
     * hand. See src/server/sponsors.ts and sponsorListingWhere.
     */
    sponsorUntil: date('sponsor_until'),
    /**
     * Grace for pledge signers who were listed before the sponsor model (Dec
     * 2026): set once by migration 0020 to 2027-01-31. Counts like sponsor_until.
     */
    sponsorGraceUntil: date('sponsor_grace_until'),
    /** Latest uploaded business logo (Blobs key under member-logos/). Private until approved. */
    logoKey: text('logo_key'),
    /** none, pending, approved, rejected: the review state of logo_key. */
    logoStatus: text('logo_status').$type<LogoStatus>().notNull().default('none'),
    /** The logo an officer approved: the only one the public file route serves. */
    logoApprovedKey: text('logo_approved_key'),
    /** The officer's reason when a logo is not accepted. */
    logoNote: text('logo_note').notNull().default(''),
    logoReviewedAt: timestamp('logo_reviewed_at', { withTimezone: true }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('members_slug_idx').on(t.slug),
    uniqueIndex('members_legacy_id_idx').on(t.legacyId),
    index('members_public_idx').on(t.public, t.featured),
    check(
      'members_contact_display_check',
      sql`${t.contactDisplay} in ('phone', 'email', 'both', 'none')`,
    ),
    check(
      'members_logo_status_check',
      sql`${t.logoStatus} in ('none', 'pending', 'approved', 'rejected')`,
    ),
  ],
);

/* -------------------------------------------------------------- app users */
export const appUsers = pgTable(
  'app_users',
  {
    id: id(),
    /** Better Auth user id in neon_auth.user. No FK: Neon owns that schema. */
    authUserId: text('auth_user_id').notNull(),
    email: text('email').notNull(),
    name: text('name'),
    role: userRole('role').notNull().default('member'),
    memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
    disabled: boolean('disabled').notNull().default(false),
    /** The Admin level on top of officer: makes and removes officers, sets titles, disables accounts. */
    siteAdmin: boolean('site_admin').notNull().default(false),
    /** Officer title shown in the portal header, e.g. "Vice President". Empty until set. */
    title: text('title').notNull().default(''),
    /** On the board of directors. Independent of officer access. */
    director: boolean('director').notNull().default(false),
    /** Board title, e.g. "Chair" or "Treasurer". Empty until set; cleared when they leave the board. */
    boardTitle: text('board_title').notNull().default(''),
    /** An outside person or business providing services to the Guild. Independent of officer and board status. */
    vendor: boolean('vendor').notNull().default(false),
    /** What a vendor provides, e.g. "Website, design, and photography". Cleared when they stop being a vendor. */
    vendorService: text('vendor_service').notNull().default(''),
    /** Primary duties, one per line. Merged into the officer and board agreements. */
    duties: text('duties').notNull().default(''),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('app_users_auth_user_id_idx').on(t.authUserId),
    uniqueIndex('app_users_email_idx').on(sql`lower(${t.email})`),
    index('app_users_member_id_idx').on(t.memberId),
  ],
);

export const invitations = pgTable(
  'invitations',
  {
    id: id(),
    email: text('email').notNull(),
    name: text('name'),
    role: userRole('role').notNull().default('member'),
    memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
    tokenHash: text('token_hash').notNull(),
    invitedBy: uuid('invited_by').references(() => appUsers.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    authUserId: text('auth_user_id'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('invitations_token_hash_idx').on(t.tokenHash),
    index('invitations_email_idx').on(sql`lower(${t.email})`),
  ],
);

/* --------------------------------------------------------------- requests */
export const requests = pgTable(
  'requests',
  {
    id: id(),
    ref: text('ref').notNull(),
    status: requestStatus('status').notNull().default('open'),
    trade: text('trade').notNull(),
    tradeSlug: text('trade_slug').notNull(),
    description: text('description').notNull(),
    urgency: urgency('urgency').notNull().default('can-wait'),
    zip: text('zip').notNull().default(''),
    neighborhood: text('neighborhood').notNull().default(''),
    contactName: text('contact_name').notNull(),
    contactPhone: text('contact_phone').notNull().default(''),
    contactEmail: text('contact_email').notNull().default(''),
    bestTime: text('best_time').notNull().default(''),
    trackingTokenHash: text('tracking_token_hash').notNull(),
    /** AES-GCM copy so later emails can carry the requester's link. */
    trackingTokenEnc: text('tracking_token_enc'),
    claimedBy: uuid('claimed_by').references(() => members.id, { onDelete: 'set null' }),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    referralNote: text('referral_note'),
    /** When an officer refers the request to a specific member. */
    referredTo: uuid('referred_to').references(() => members.id, { onDelete: 'set null' }),
    source: requestSource('source').notNull().default('web'),
    ipHash: text('ip_hash'),
    confirmationSentAt: timestamp('confirmation_sent_at', { withTimezone: true }),
    intakeNotifiedAt: timestamp('intake_notified_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('requests_ref_idx').on(t.ref),
    uniqueIndex('requests_tracking_idx').on(t.trackingTokenHash),
    index('requests_status_created_idx').on(t.status, t.createdAt),
  ],
);

export const requestPhotos = pgTable(
  'request_photos',
  {
    id: id(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => requests.id, { onDelete: 'cascade' }),
    blobKey: text('blob_key').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    originalName: text('original_name'),
    createdAt: createdAt(),
  },
  (t) => [index('request_photos_request_idx').on(t.requestId)],
);

export const requestNotes = pgTable(
  'request_notes',
  {
    id: id(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => requests.id, { onDelete: 'cascade' }),
    authorKind: noteAuthor('author_kind').notNull(),
    authorUserId: uuid('author_user_id').references(() => appUsers.id, { onDelete: 'set null' }),
    authorName: text('author_name'),
    body: text('body').notNull(),
    visibleToRequester: boolean('visible_to_requester').notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index('request_notes_request_idx').on(t.requestId, t.createdAt)],
);

export const requestEvents = pgTable(
  'request_events',
  {
    id: id(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => requests.id, { onDelete: 'cascade' }),
    actorKind: actorKind('actor_kind').notNull(),
    actorUserId: uuid('actor_user_id').references(() => appUsers.id, { onDelete: 'set null' }),
    actorName: text('actor_name'),
    action: requestAction('action').notNull(),
    fromStatus: requestStatus('from_status'),
    toStatus: requestStatus('to_status'),
    detail: jsonb('detail'),
    createdAt: createdAt(),
  },
  (t) => [index('request_events_request_idx').on(t.requestId, t.createdAt)],
);

/* ----------------------------------------------------------------- events */
export const events = pgTable(
  'events',
  {
    id: id(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    kind: eventKind('kind').notNull().default('other'),
    start: timestamp('start', { withTimezone: true }).notNull(),
    end: timestamp('end', { withTimezone: true }),
    location: text('location').notNull().default(''),
    summary: text('summary').notNull().default(''),
    body: text('body').notNull().default(''),
    membersOnly: boolean('members_only').notNull().default(false),
    published: boolean('published').notNull().default(true),
    tk: text('tk'),
    createdBy: uuid('created_by').references(() => appUsers.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('events_slug_idx').on(t.slug), index('events_start_idx').on(t.start)],
);

export const eventReminderPrefs = pgTable('event_reminder_prefs', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => appUsers.id, { onDelete: 'cascade' }),
  email: boolean('email').notNull().default(false),
  /** Stored now, sent in a later round once texting is registered. */
  sms: boolean('sms').notNull().default(false),
  phone: text('phone').notNull().default(''),
  updatedAt: updatedAt(),
});

export const eventRemindersSent = pgTable(
  'event_reminders_sent',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => appUsers.id, { onDelete: 'cascade' }),
    channel: text('channel').notNull().default('email'),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId, t.channel] })],
);

/* ------------------------------------------------------------------ posts */
export const posts = pgTable(
  'posts',
  {
    id: id(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    bodyMd: text('body_md').notNull().default(''),
    authorName: text('author_name').notNull().default(''),
    authorUserId: uuid('author_user_id').references(() => appUsers.id, { onDelete: 'set null' }),
    status: postStatus('status').notNull().default('draft'),
    pubDate: timestamp('pub_date', { withTimezone: true }),
    updatedDate: timestamp('updated_date', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('posts_slug_idx').on(t.slug),
    index('posts_status_idx').on(t.status, t.pubDate),
  ],
);

/* --------------------------------------------------------------- sponsors */
export const sponsors = pgTable(
  'sponsors',
  {
    id: id(),
    name: text('name').notNull(),
    url: text('url').notNull().default(''),
    tier: sponsorTier('tier').notNull().default('sponsor'),
    logoKey: text('logo_key'),
    logoAlt: text('logo_alt').notNull().default(''),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('sponsors_active_idx').on(t.active, t.sortOrder)],
);

/* -------------------------------------------------------------- donations */
export const donors = pgTable(
  'donors',
  {
    id: id(),
    name: text('name').notNull(),
    email: text('email'),
    stripeCustomerId: text('stripe_customer_id'),
    addressLine1: text('address_line1'),
    addressLine2: text('address_line2'),
    city: text('city'),
    state: text('state'),
    postalCode: text('postal_code'),
    phone: text('phone'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('donors_stripe_customer_idx').on(t.stripeCustomerId),
    uniqueIndex('donors_email_idx')
      .on(sql`lower(${t.email})`)
      .where(sql`${t.email} is not null`),
  ],
);

export const givingTiers = pgTable('giving_tiers', {
  key: text('key').primaryKey(),
  name: text('name').notNull(),
  minCents: integer('min_cents').notNull(),
  benefits: text('benefits')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  /** Fair market value of the benefits. NULL until an accountant sets it. */
  fmvCents: integer('fmv_cents'),
  fmvReviewedAt: timestamp('fmv_reviewed_at', { withTimezone: true }),
  fmvNote: text('fmv_note'),
  sort: integer('sort').notNull().default(0),
});

export const donations = pgTable(
  'donations',
  {
    id: id(),
    donorId: uuid('donor_id').references(() => donors.id, { onDelete: 'set null' }),
    donorName: text('donor_name').notNull(),
    donorEmail: text('donor_email'),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('usd'),
    method: giftMethod('method').notNull().default('card'),
    fund: text('fund').notNull().default('general'),
    tier: text('tier'),
    recurring: boolean('recurring').notNull().default(false),
    interval: text('interval'),
    receivedAt: date('received_at').notNull(),
    stripeCheckoutSessionId: text('stripe_checkout_session_id'),
    stripePaymentIntentId: text('stripe_payment_intent_id'),
    stripeInvoiceId: text('stripe_invoice_id'),
    stripeSubscriptionId: text('stripe_subscription_id'),
    fmvCents: integer('fmv_cents'),
    deductibleCents: integer('deductible_cents'),
    ackStatus: ackStatus('ack_status').notNull().default('pending_review'),
    ackSentAt: timestamp('ack_sent_at', { withTimezone: true }),
    enteredBy: uuid('entered_by').references(() => appUsers.id, { onDelete: 'set null' }),
    note: text('note'),
    /** The tradesman this gift came from, when known (sponsor donations). */
    memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
    /** A sponsor donation: counts toward members.sponsor_until. */
    isSponsorship: boolean('is_sponsorship').notNull().default(false),
    /** For a sponsor donation: 'month' or 'year', the period it covers. */
    period: text('period'),
    /** Who at the Guild or parish received a check or cash gift. */
    receivedBy: text('received_by'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('donations_payment_intent_idx').on(t.stripePaymentIntentId),
    index('donations_member_idx').on(t.memberId),
    check('donations_period_check', sql`${t.period} is null or ${t.period} in ('month', 'year')`),
    uniqueIndex('donations_invoice_idx').on(t.stripeInvoiceId),
    index('donations_received_idx').on(t.receivedAt),
    index('donations_donor_idx').on(t.donorId),
  ],
);

/**
 * Every change to a tradesman's sponsor dates, with who made it and why: a
 * recorded donation, an officer extending or ending it by hand, a Stripe
 * cancellation. The dated record the review asks for (Section 3).
 */
export const sponsorChanges = pgTable(
  'sponsor_changes',
  {
    id: id(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    /** donation, extend, end, stripe-cancel */
    kind: text('kind').notNull(),
    donationId: uuid('donation_id').references(() => donations.id, { onDelete: 'set null' }),
    previousUntil: date('previous_until'),
    newUntil: date('new_until'),
    note: text('note').notNull().default(''),
    byUser: uuid('by_user').references(() => appUsers.id, { onDelete: 'set null' }),
    byName: text('by_name').notNull().default(''),
    createdAt: createdAt(),
  },
  (t) => [index('sponsor_changes_member_idx').on(t.memberId, t.createdAt)],
);

export const stripeEvents = pgTable(
  'stripe_events',
  {
    id: text('id').primaryKey(),
    type: text('type').notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    error: text('error'),
    payload: jsonb('payload'),
  },
  (t) => [index('stripe_events_unprocessed_idx').on(t.processedAt)],
);

/* ------------------------------------------------------------------ forms */
export const formSubmissions = pgTable(
  'form_submissions',
  {
    id: id(),
    kind: formKind('kind').notNull(),
    payload: jsonb('payload').notNull(),
    email: text('email'),
    name: text('name'),
    ipHash: text('ip_hash'),
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('form_submissions_kind_idx').on(t.kind, t.createdAt)],
);

/* ------------------------------------------------------------ subscribers */
/** The public email list: popup, footer, and contact-page sign-ups. Emails are stored lowercased. */
export const subscribers = pgTable(
  'subscribers',
  {
    id: id(),
    email: text('email').notNull(),
    name: text('name'),
    /** Where he signed up: popup, footer, contact, donate. */
    source: text('source').notNull().default('site'),
    /**
     * When the person ticked a box asking for Guild news (the RSVP form's opt-in,
     * from 2026-11-30). Sign-ups from the popup, footer, contact, or donate forms
     * are opt-ins by nature and leave this null; see subscriberOptIn().
     */
    optedInAt: timestamp('opted_in_at', { withTimezone: true }),
    ipHash: text('ip_hash'),
    unsubscribedAt: timestamp('unsubscribed_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('subscribers_email_idx').on(t.email)],
);

/**
 * One row per "unsubscribe by email" form sent, for the abuse limits only: a
 * hash of the typed email, a hash of the address, and when. Nothing here says
 * whether the email was on the list.
 */
export const unsubscribeRequests = pgTable(
  'unsubscribe_requests',
  {
    id: id(),
    emailHash: text('email_hash').notNull(),
    ipHash: text('ip_hash'),
    createdAt: createdAt(),
  },
  (t) => [
    index('unsubscribe_requests_created_idx').on(t.createdAt),
    index('unsubscribe_requests_email_idx').on(t.emailHash, t.createdAt),
  ],
);

/* ------------------------------------------------------------------ tasks */
/** The officers' to-do board. `waitingOn` names an outside party (Greg, the IRS) when no login fits. */
export const tasks = pgTable(
  'tasks',
  {
    id: id(),
    title: text('title').notNull(),
    notes: text('notes').notNull().default(''),
    status: taskStatus('status').notNull().default('todo'),
    section: text('section').notNull().default('General'),
    assigneeId: uuid('assignee_id').references(() => appUsers.id, { onDelete: 'set null' }),
    waitingOn: text('waiting_on').notNull().default(''),
    dueDate: date('due_date'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdBy: uuid('created_by').references(() => appUsers.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('tasks_status_idx').on(t.status, t.sortOrder),
    index('tasks_assignee_idx').on(t.assigneeId),
  ],
);

/** Everyone on a task. tasks.assignee_id stays as the first assignee for older code paths. */
export const taskAssignees = pgTable(
  'task_assignees',
  {
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => appUsers.id, { onDelete: 'cascade' }),
    addedBy: uuid('added_by').references(() => appUsers.id, { onDelete: 'set null' }),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.taskId, t.userId] }),
    index('task_assignees_user_idx').on(t.userId),
  ],
);

/**
 * The task board's history, for the Dashboard feed: created, moved, assigned,
 * unassigned, finished, deleted. `meta.title` keeps the task's title, so a
 * deleted task (task_id null) still reads in the feed.
 */
export const taskEvents = pgTable(
  'task_events',
  {
    id: id(),
    /** Set null when the task is deleted, so its history stays in the feed (meta.title). */
    taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'set null' }),
    type: text('type').notNull(),
    actorId: uuid('actor_id').references(() => appUsers.id, { onDelete: 'set null' }),
    actorName: text('actor_name').notNull().default(''),
    fromStatus: text('from_status'),
    toStatus: text('to_status'),
    meta: jsonb('meta').notNull().default({}),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('task_events_at_idx').on(t.at),
    index('task_events_task_idx').on(t.taskId),
    /** A task is finished once: the hello@ email rides on this insert winning. */
    uniqueIndex('task_events_finished_once')
      .on(t.taskId)
      .where(sql`${t.type} = 'finished'`),
  ],
);

/** Time worked on a task. Stored in minutes. Anyone on the task logs their own; officers log on any. */
export const taskTime = pgTable(
  'task_time',
  {
    id: id(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => appUsers.id, { onDelete: 'set null' }),
    minutes: integer('minutes').notNull(),
    workedOn: date('worked_on')
      .notNull()
      .default(sql`current_date`),
    note: text('note').default(''),
    createdAt: createdAt(),
  },
  (t) => [
    index('task_time_task_idx').on(t.taskId),
    index('task_time_user_idx').on(t.userId, t.workedOn),
    check('task_time_minutes_positive', sql`${t.minutes} > 0`),
  ],
);

/**
 * "You were added to a task" emails, batched. A row per new assignment; the
 * scheduled task-digest function sends one email per person once their oldest
 * unsent row is 15 minutes old, then stamps sent_at.
 */
export const taskNotifications = pgTable(
  'task_notifications',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => appUsers.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    addedBy: uuid('added_by'),
    createdAt: createdAt(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    /** Times this row was claimed for an email. Failed sends retry up to 5 tries. */
    attempts: integer('attempts').notNull().default(0),
  },
  (t) => [
    uniqueIndex('task_notifications_pending_once')
      .on(t.userId, t.taskId)
      .where(sql`${t.sentAt} is null`),
    index('task_notifications_unsent_idx')
      .on(t.createdAt)
      .where(sql`${t.sentAt} is null`),
  ],
);

/* ---------------------------------------------------------- service hours */
/**
 * Volunteer time members choose to log (the pledge suggests about 4 hours a year; voluntary). Was: (16 hours, 6 for Guild
 * Builders). Private: never shown on the directory. Stored in minutes so
 * quarter hours add up exactly.
 */
export const serviceHours = pgTable(
  'service_hours',
  {
    id: id(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    workDate: date('work_date').notNull(),
    minutes: integer('minutes').notNull(),
    description: text('description').notNull().default(''),
    loggedBy: uuid('logged_by').references(() => appUsers.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('service_hours_member_date_idx').on(t.memberId, t.workDate)],
);

/* ------------------------------------------------------------ email + misc */
export const emailLog = pgTable(
  'email_log',
  {
    id: id(),
    toEmail: text('to_email').notNull(),
    template: text('template').notNull(),
    subject: text('subject').notNull(),
    providerId: text('provider_id'),
    status: emailStatus('status').notNull(),
    error: text('error'),
    relatedType: text('related_type'),
    relatedId: text('related_id'),
    createdAt: createdAt(),
  },
  (t) => [index('email_log_created_idx').on(t.createdAt)],
);

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value'),
  updatedAt: updatedAt(),
});

/* ------------------------------------------------- directory affirmations */
/** One row each time a visitor reads and affirms the directory terms. */
export const directoryAffirmations = pgTable(
  'directory_affirmations',
  {
    id: id(),
    /** Asked by the older eight-box gate only. Null from the one-box roster gate (2026-11-30) on. */
    fullName: text('full_name'),
    /** Asked by the older gate only. Null from the one-box roster gate on. */
    email: text('email'),
    /** The date the visitor typed on the older gate. Null from the one-box roster gate on. */
    signedDate: date('signed_date'),
    /** Asked on older versions of the gate only. Null from the 2026-11-30 terms on. */
    isCatholic: boolean('is_catholic'),
    /** Asked on older versions of the gate only: how a visitor's values align. Empty from then on. */
    alignmentNote: text('alignment_note').notNull().default(''),
    /** Hash of the exact terms text affirmed, so a wording change is traceable. */
    termsVersion: text('terms_version').notNull(),
    ipHash: text('ip_hash'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
  },
  (t) => [index('directory_affirmations_email_idx').on(sql`lower(${t.email})`)],
);

/* ------------------------------------------------------ directory messages */
/**
 * One row per message a directory visitor sent a tradesman through the site.
 * Only what the abuse limits need: who it went to, a hash of the visitor's
 * email, a hash of their address, and when. The message itself is never stored.
 */
export const directoryMessages = pgTable(
  'directory_messages',
  {
    id: id(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    visitorEmailHash: text('visitor_email_hash').notNull(),
    ipHash: text('ip_hash'),
    createdAt: createdAt(),
  },
  (t) => [
    index('directory_messages_created_idx').on(t.createdAt),
    index('directory_messages_member_idx').on(t.memberId, t.createdAt),
    index('directory_messages_email_idx').on(t.visitorEmailHash, t.createdAt),
  ],
);

/* ------------------------------------------------------- aid applications */
export const aidApplications = pgTable(
  'aid_applications',
  {
    id: id(),
    ref: text('ref').notNull(),
    /** family, tradesman-medical, parish, school, religious-house, business, organization */
    applicantType: text('applicant_type').notNull(),
    /** new, reviewing, approved, declined, closed */
    status: text('status').notNull().default('new'),
    contactName: text('contact_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull().default(''),
    orgName: text('org_name').notNull().default(''),
    urgency: text('urgency').notNull(),
    /** Every answer on the form, by field id. */
    answers: jsonb('answers').notNull().default({}),
    awardCents: integer('award_cents'),
    decisionNote: text('decision_note').notNull().default(''),
    decidedBy: uuid('decided_by').references(() => appUsers.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    ipHash: text('ip_hash'),
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('aid_applications_ref_idx').on(t.ref),
    index('aid_applications_status_idx').on(t.status, t.createdAt),
  ],
);

/* -------------------------------------------------------------- documents */
/**
 * Private files: a tradesman's baptism certificate, license, or insurance, or
 * supporting papers sent with an aid application. Only officers can open them.
 */
export const documents = pgTable(
  'documents',
  {
    id: id(),
    /** member or aid */
    ownerType: text('owner_type').notNull(),
    ownerId: uuid('owner_id').notNull(),
    /** baptism, confirmation, license, insurance, w9, other, supporting */
    kind: text('kind').notNull(),
    filename: text('filename').notNull(),
    blobKey: text('blob_key').notNull(),
    contentType: text('content_type').notNull(),
    byteSize: integer('byte_size').notNull(),
    /** pending, verified, rejected */
    status: text('status').notNull().default('pending'),
    expiresOn: date('expires_on'),
    note: text('note').notNull().default(''),
    uploadedBy: uuid('uploaded_by').references(() => appUsers.id, { onDelete: 'set null' }),
    reviewedBy: uuid('reviewed_by').references(() => appUsers.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('documents_owner_idx').on(t.ownerType, t.ownerId)],
);

/* ------------------------------------------------------------ e-signature */
/**
 * A document sent by email for signature. The HTML is frozen and hashed when
 * sent; the signer types a name after consenting to sign electronically. The
 * officer who sends it signs for the Guild by sending.
 */
export const signRequests = pgTable(
  'sign_requests',
  {
    id: id(),
    /** listing-packet, pledge, waiver, agreement */
    docKind: text('doc_kind').notNull(),
    title: text('title').notNull(),
    frozenHtml: text('frozen_html').notNull(),
    docSha256: text('doc_sha256').notNull(),
    signerName: text('signer_name').notNull(),
    signerEmail: text('signer_email').notNull(),
    memberId: uuid('member_id').references(() => members.id, { onDelete: 'set null' }),
    /** An account's own agreement (officer or board). Officers and directors may have no member row. */
    userId: uuid('user_id').references(() => appUsers.id, { onDelete: 'set null' }),
    tokenHash: text('token_hash').notNull(),
    /**
     * Hashes of links emailed before the latest resend (newest first, at most
     * a few). They keep working until tokenExpiresAt, so an older email still
     * opens the same request.
     */
    priorTokenHashes: text('prior_token_hashes')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    tokenExpiresAt: timestamp('token_expires_at', { withTimezone: true }).notNull(),
    /** sent, viewed, signed, voided */
    status: text('status').notNull().default('sent'),
    sentBy: uuid('sent_by').references(() => appUsers.id, { onDelete: 'set null' }),
    sentByName: text('sent_by_name').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
    viewedAt: timestamp('viewed_at', { withTimezone: true }),
    consentAt: timestamp('consent_at', { withTimezone: true }),
    consentSha256: text('consent_sha256'),
    signedName: text('signed_name'),
    signedAt: timestamp('signed_at', { withTimezone: true }),
    signedIp: text('signed_ip'),
    signedUserAgent: text('signed_user_agent'),
    signedPdfKey: text('signed_pdf_key'),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('sign_requests_token_idx').on(t.tokenHash),
    index('sign_requests_prior_tokens_idx').using('gin', t.priorTokenHashes),
    index('sign_requests_member_idx').on(t.memberId),
    index('sign_requests_user_idx').on(t.userId),
    /** One open request per account and agreement, so a double click cannot send two. */
    uniqueIndex('sign_requests_open_per_account')
      .on(t.userId, t.docKind)
      .where(sql`${t.signedAt} is null and ${t.voidedAt} is null and ${t.userId} is not null`),
  ],
);

export const signEvents = pgTable(
  'sign_events',
  {
    id: id(),
    signRequestId: uuid('sign_request_id')
      .notNull()
      .references(() => signRequests.id, { onDelete: 'cascade' }),
    /** sent, emailed, viewed, consented, signed, voided, resent */
    type: text('type').notNull(),
    actor: text('actor').notNull().default(''),
    ip: text('ip'),
    userAgent: text('user_agent'),
    meta: jsonb('meta').notNull().default({}),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sign_events_request_idx').on(t.signRequestId, t.at)],
);
