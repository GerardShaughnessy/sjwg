import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Stripe from 'stripe';
import type { APIContext } from 'astro';

process.env.STRIPE_SECRET_KEY = 'sk_test_unit';

/** Stripe events are claimed (insert) and finished (update); sponsor writes are spied on. */
vi.mock('./db/client', () => ({
  db: () => ({
    insert: () => ({
      values: () => ({ onConflictDoNothing: () => ({ returning: async () => [{ id: 'evt' }] }) }),
    }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  }),
}));
const spy = vi.hoisted(() => ({
  record: vi.fn(async () => ({ recorded: true })),
  cancel: vi.fn(async () => undefined),
  sent: vi.fn(),
}));
vi.mock('./sponsors', () => ({
  recordSponsorDonation: spy.record,
  noteSponsorCancellation: spy.cancel,
  memberForSubscription: async () => 'm-from-db',
}));
vi.mock('./email/send', () => ({ sendEmail: spy.sent }));

const { handleStripeEvent, sponsorMetaOf, sponsorMetadata } = await import('./stripe');
const { POST: checkoutPOST } = await import('../pages/api/me/sponsor-checkout');

const ev = (type: string, object: unknown, id = `evt_${Math.random()}`) =>
  ({ id, type, data: { object } }) as unknown as Stripe.Event;

const invoice = {
  id: 'in_1',
  amount_paid: 2500,
  created: 1796083200,
  status_transitions: { paid_at: 1796083200 },
  customer: 'cus_1',
  customer_email: 'john@example.com',
  customer_name: 'John Sampleton',
  parent: {
    subscription_details: { subscription: 'sub_1', metadata: sponsorMetadata('m1', 'month') },
  },
};

beforeEach(() => {
  spy.record.mockClear();
  spy.cancel.mockClear();
  spy.sent.mockClear();
});

describe('sponsor metadata', () => {
  it('round-trips and ignores anything else', () => {
    expect(sponsorMetaOf(sponsorMetadata('m1', 'year'))).toEqual({ memberId: 'm1', period: 'year' });
    expect(sponsorMetaOf({ tier: 'apprentice' })).toBeNull();
    expect(sponsorMetaOf({ kind: 'sponsor', memberId: 'm1', period: 'week' })).toBeNull();
  });
});

describe('while online giving is off (DONATIONS_LIVE not "true")', () => {
  beforeEach(() => {
    process.env.DONATIONS_LIVE = 'false';
  });
  it('a sponsor invoice records nothing and extends nothing', async () => {
    expect(await handleStripeEvent(ev('invoice.paid', invoice))).toBe('ignored');
    expect(spy.record).not.toHaveBeenCalled();
    expect(spy.sent).not.toHaveBeenCalled();
  });
  it('the sponsor checkout route answers 404', async () => {
    const res = await checkoutPOST({
      locals: { session: { userId: 'u1', memberId: 'm1', role: 'member' } },
      request: new Request('http://x/api/me/sponsor-checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ period: 'month' }),
      }),
    } as unknown as APIContext);
    expect(res.status).toBe(404);
  });
});

describe('once online giving is on', () => {
  beforeEach(() => {
    process.env.DONATIONS_LIVE = 'true';
  });
  it('each paid invoice (first and renewals) records a sponsor donation for the member', async () => {
    expect(await handleStripeEvent(ev('invoice.paid', invoice))).toBe('processed');
    expect(spy.record).toHaveBeenCalledWith(
      expect.objectContaining({
        memberId: 'm1',
        period: 'month',
        amountCents: 2500,
        method: 'card',
        stripe: { invoiceId: 'in_1', subscriptionId: 'sub_1' },
        recurring: true,
        ackStatus: 'pending_review',
        // Paid at midnight UTC on Dec 1: still Nov 30 in Guild (Central) time.
        receivedAt: '2026-11-30',
      }),
    );
    expect(spy.sent).not.toHaveBeenCalled();
  });
  it('a recurring checkout records nothing itself (its invoice does)', async () => {
    await handleStripeEvent(
      ev('checkout.session.completed', {
        id: 'cs_1',
        mode: 'subscription',
        payment_status: 'paid',
        metadata: sponsorMetadata('m1', 'month'),
      }),
    );
    expect(spy.record).not.toHaveBeenCalled();
  });
  it('a one-time yearly checkout records a yearly sponsor donation', async () => {
    await handleStripeEvent(
      ev('checkout.session.completed', {
        id: 'cs_2',
        mode: 'payment',
        payment_status: 'paid',
        amount_total: 20000,
        created: 1796083200,
        payment_intent: 'pi_2',
        customer_details: { email: 'john@example.com', name: 'John Sampleton' },
        metadata: sponsorMetadata('m1', 'year'),
      }),
    );
    expect(spy.record).toHaveBeenCalledWith(
      expect.objectContaining({ memberId: 'm1', period: 'year', amountCents: 20000, recurring: false }),
    );
  });
  it('a recurring yearly invoice is recorded as recurring', async () => {
    await handleStripeEvent(
      ev('invoice.paid', {
        ...invoice,
        id: 'in_y',
        amount_paid: 20000,
        parent: {
          subscription_details: { subscription: 'sub_y', metadata: sponsorMetadata('m1', 'year') },
        },
      }),
    );
    expect(spy.record).toHaveBeenCalledWith(
      expect.objectContaining({ period: 'year', recurring: true, amountCents: 20000 }),
    );
  });
  it('a cancelled monthly donation is noted and lapses at the end of the period', async () => {
    await handleStripeEvent(
      ev('customer.subscription.deleted', {
        id: 'sub_1',
        metadata: sponsorMetadata('m1', 'month'),
        items: { data: [{ current_period_end: 1798761600 }] },
      }),
    );
    // Midnight UTC on Jan 1 is Dec 31 in Guild time.
    expect(spy.cancel).toHaveBeenCalledWith('m1', '2026-12-31', 'sub_1');
    expect(spy.record).not.toHaveBeenCalled();
  });
});
