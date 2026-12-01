import { describe, expect, it } from 'vitest';
import { intakeAlert, referralNotice, requestConfirmation } from './templates/request';
import { formNotification, memberInvitation } from './templates/account';

const r = {
  ref: 'SJWG-ABC234',
  trade: 'Plumbing',
  description: 'Leak <under> the sink & floor is wet.',
  urgency: 'no-heat-or-water',
  zip: '63118',
  neighborhood: '',
  contactName: 'Sam',
  contactPhone: '(314) 555-0147',
  contactEmail: '',
  bestTime: 'Evenings',
  photoCount: 1,
};

describe('email templates', () => {
  it('confirmation carries the reference, the tracking link, and no em dashes', () => {
    const e = requestConfirmation(r, 'tok123');
    expect(e.subject).toContain('SJWG-ABC234');
    expect(e.text).toContain('/request/track/tok123');
    expect(e.html).toContain('/request/track/tok123');
    expect(e.html).toContain('&lt;under&gt;');
    expect(e.text + e.html).not.toMatch(/—/);
  });
  it('intake alert flags urgency in the subject', () => {
    const e = intakeAlert(r, 'req-1');
    expect(e.subject).toMatch(/^Urgent:/);
    expect(intakeAlert({ ...r, urgency: 'can-wait' }, 'req-1').subject).not.toMatch(/Urgent/);
    expect(e.text + e.html).not.toMatch(/job board|tab=jobs/i);
    expect(e.text).toContain('Call Sam at (314) 555-0147.');
  });
  it('a direct request names the requester, not a referrer', () => {
    const request = { ...r, id: 'req-1' };
    const e = referralNotice({
      memberName: 'Joe',
      referredBy: 'Sam',
      note: '',
      direct: true,
      request,
    });
    expect(e.subject).toBe('Urgent: Asked for you by name: SJWG-ABC234, Plumbing');
    expect(e.text).toContain('Sam asked for you by name');
    expect(e.text).not.toContain('referred');
    // Tradesmen cannot see requests in the portal: no job board, no portal link.
    expect(e.text + e.html).not.toMatch(/job board|tab=jobs/i);
    expect(e.text).toContain('contact Sam directly');
    const noContact = referralNotice({
      memberName: 'Joe',
      referredBy: 'Greg',
      note: '',
      request: { ...request, contactPhone: '', contactEmail: '' },
    });
    expect(noContact.text).toContain('A Guild officer will be in touch with the details.');
    const ref = referralNotice({ memberName: 'Joe', referredBy: 'Greg', note: '', request });
    expect(ref.subject).toBe('Referred to you: SJWG-ABC234, Plumbing');
  });
  it('invitation links to the invite page', () => {
    const e = memberInvitation({ name: 'Pat', invitedBy: 'Gerard', role: 'member', token: 'abc' });
    expect(e.text).toContain('/invite/abc');
  });
  it('form notification skips the honeypot and empty fields', () => {
    const e = formNotification('contact', {
      name: 'A',
      email: 'a@b.co',
      phone: '',
      message: 'hi',
      website: '',
    });
    expect(e.text).not.toContain('Website');
    expect(e.text).not.toContain('Phone');
    expect(e.text).toContain('Message: hi');
  });
  it('Get Involved notification shows the chosen topic', () => {
    const e = formNotification('membership', {
      topic: 'Volunteering at Guild events',
      name: 'Pat',
      trade: 'Carpentry',
      email: 'pat@example.com',
    });
    expect(e.subject).toBe('Get Involved question (Volunteering at Guild events): Pat');
    expect(e.text).toContain('Topic: Volunteering at Guild events');
    expect(e.html).toContain('Volunteering at Guild events');
  });
});

describe('donation receipt tax wording', async () => {
  const { donationAcknowledgment } = await import('./templates/donation');
  const { TAX_STATUS } = await import('@/config/site');
  const gift = {
    donorName: 'A',
    amountCents: 10_000,
    receivedAt: new Date('2026-09-22T12:00:00Z'),
    recurring: false,
    fmvCents: 0,
    deductibleCents: 10_000,
    benefits: [],
    tierName: null,
  };
  it('uses the site tax status (fiscal agent, not yet applied) until ORG_TAX_STATUS is determined', () => {
    delete process.env.ORG_TAX_STATUS;
    const e = donationAcknowledgment(gift);
    expect(e.text).toContain(TAX_STATUS);
    expect(e.text).toMatch(/Saint Mary of Victories/);
    expect(e.text).not.toMatch(/has applied|application is pending/);
    expect(e.text).not.toMatch(/is a 501\(c\)\(3\) nonprofit organization/);
    process.env.ORG_TAX_STATUS = 'determined';
    expect(donationAcknowledgment(gift).text).toMatch(/is a 501\(c\)\(3\) nonprofit organization/);
    delete process.env.ORG_TAX_STATUS;
  });
});

describe('donation thank-you', async () => {
  const { donationThankYou } = await import('./templates/donation');
  it("never mentions work done at the donor's home", () => {
    const e = donationThankYou({
      donorName: 'Pat',
      amountCents: 500_000,
      recurring: false,
      tierName: 'Foreman',
    });
    expect(e.text).not.toMatch(/at your home|repair|labor/i);
    expect(e.text).toMatch(/formal tax receipt will state its value/);
  });
});
