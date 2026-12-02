# Sponsor donations through Stripe (built, hidden)

Online sponsor donations are built but stay off while `DONATIONS_LIVE` is not `true`. While it is off, My listing shows no buttons, `POST /api/me/sponsor-checkout` answers 404, and the webhook records no sponsor donations. Until then, officers record check and cash gifts made through the parish in the portal.

Turn this on only after the 501(c)(3) letter arrives, Robin signs off on the sponsor model, and the Board has voted on the pledge and papers.

## 1. In Stripe (live mode, Gerard's account)

Create one product with two prices. Use these exact names, because donors see them on the checkout page and on their card statement.

| Product | Price | Type | Amount |
| --- | --- | --- | --- |
| Sponsor donation, monthly | monthly | Recurring, every 1 month | $25.00 USD |
| Sponsor donation, yearly | yearly | One time (or Recurring, every 1 year, if the Board wants it to renew) | $200.00 USD |

- Copy each **Price ID** (`price_...`).
- Statement descriptor: `SJWG DONATION`. Never use "fee", "payment", "dues" or "membership".
- Do not add Stripe Tax, shipping, or any "benefit" text to the product.

## 2. Webhook endpoint

Endpoint URL: `https://sjwg.org/api/webhooks/stripe` (the existing one). Make sure these events are enabled:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `invoice.paid` (records each month's donation and extends the sponsorship, the first and every renewal)
- `invoice.payment_failed`
- `customer.subscription.deleted` (notes a cancelled monthly donation; the sponsorship lapses after the last paid period)

Copy the endpoint's **signing secret** (`whsec_...`).

## 3. In Netlify (production context)

| Variable | Value |
| --- | --- |
| `STRIPE_SECRET_KEY` | live secret key (`sk_live_...`) or a restricted key with Checkout, Prices (read), Customers, Subscriptions (read) |
| `STRIPE_WEBHOOK_SECRET` | the signing secret from step 2 |
| `STRIPE_PRICE_SPONSOR_MONTHLY` | Price ID of "Sponsor donation, monthly" |
| `STRIPE_PRICE_SPONSOR_YEARLY` | Price ID of "Sponsor donation, yearly" |
| `DONATIONS_LIVE` | `true` (this also turns on the general give form on /donate) |

Then redeploy. The buttons "Give a $25 monthly donation" and "Give a $200 yearly donation" appear on My listing for signed-in tradesmen who have signed the Ethical Pledge.

## What happens

- A tradesman starts the donation from My listing. The checkout carries his member id, so the gift is linked to him.
- Each paid invoice (or a one-time yearly payment) is stored as a sponsor donation and extends `sponsor_until` by a month or a year, the same rule as an officer's entry. Below $25 a month or $200 a year it is recorded and nothing is extended.
- If he cancels, nothing is cut short: he stays a sponsor through the last day already paid for, then drops off the sponsors page.
- No email is sent automatically for sponsor donations. Card gifts show "Receipt pending review" on the Giving tab for the treasurer. After the IRS letter, the receipt wording is Draft B1 or B2 in the sponsorship review (Robin and the accountant to choose).

## Local testing

Set the four Stripe variables in `.env` with test-mode values, then:

```
stripe listen --events checkout.session.completed,invoice.paid,customer.subscription.deleted --forward-to localhost:8888/api/webhooks/stripe
```
