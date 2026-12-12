# Payment smoke test

`scripts/payments-smoke.ts` checks one payment gateway with real keys before the
studio opens the booking page.

It reads keys the same way the app does: an environment variable first, then the
encrypted value saved in **Admin → System → API Keys & Secrets**. It calls the
same gateway code the app calls. A pass here means the keys work and the studio
account answers.

The script never prints a key. It prints the key names only, and says
`present` or `MISSING`.

It stops with **exit 2** when a key is missing or a live gateway was chosen
without `--live`. It stops with **exit 1** when a gateway refuses a call.

## Run it

```bash
npx tsx scripts/payments-smoke.ts --gateway stripe
```

| Flag | Meaning |
| --- | --- |
| `--gateway stripe\|paypal\|venmo\|cashapp\|authorize_net\|ach` | Which gateway to test. Default `stripe`. |
| `--amount 100` | Amount in whole cents. Default `100`, so 1.00 of the studio currency. |
| `--currency USD` | Three letter currency code. Default `USD`. |
| `--live` | Allow a call to a live account. The script refuses a live gateway without it. |

The script reads the gateway mode from the studio settings. When the mode
cannot be read (no database), it treats the run as sandbox and says so.

## What each gateway step really does

| Gateway | What the script makes | Money moved | Clean-up |
| --- | --- | --- | --- |
| Stripe (sandbox) | A test PaymentIntent, confirmed with the Stripe test card `pm_card_visa` | **Yes**, a test charge | A full refund, then it prints the refund id |
| Stripe (`--live`) | A Checkout Session, then it closes the session | No | The session is expired at once |
| PayPal and Venmo | A real order with the app's own checkout code | No | The order expires unpaid, so there is nothing to void |
| Authorize.net | A hosted form token with the app's own request body | No | The token expires in 15 minutes |
| Square (Cash App) | A payment link with the same `quick_pay` body the app sends, then a delete call, then one link from the app code that expires unpaid | No | The first link is deleted; the second is left unpaid |
| GoCardless (ACH) | A billing request with the app's own code | No | The billing request is cancelled by id from its URL |

## Keys each gateway needs

| Gateway | Keys |
| --- | --- |
| Stripe | `STRIPE_SECRET_KEY` |
| PayPal, Venmo | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` |
| Cash App | `SQUARE_ACCESS_TOKEN`, `SQUARE_LOCATION_ID` |
| Authorize.net | `AUTHORIZE_NET_API_LOGIN_ID`, `AUTHORIZE_NET_TRANSACTION_KEY` |
| ACH | `GOCARDLESS_ACCESS_TOKEN` |

Set `GOCARDLESS_ENVIRONMENT=sandbox` to call the GoCardless test host.

## What it cannot prove

- **A capture after a hold.** A hold needs a person to approve a card in the
  browser. The script stops before that.
- **A refund from a live account.** It only pays and refunds on the Stripe
  sandbox path.
- **A bank debit that settles.** GoCardless needs days and a real bank account.
- **A Cash App payment made by a person.** A person must open the link and pay.
- **A webhook.** Nothing calls `/api/webhooks/...` here. Send one test event from
  each provider dashboard, then check the booking shows the right payment state.
- **The receipt email.** That needs a mail key and a real booking.

## By hand before launch

1. Make one booking on the public site with each gateway the studio turned on.
   Use a small amount.
2. Pay it on the provider page, then return to the site.
3. Open **Admin → Today & Calendar** and check the payment state and the amount.
4. Send one test webhook from the provider dashboard. Check it changes nothing
   twice, and that the payment log shows one event.
5. Run **Refund** from the booking row and check the money arrives.
6. Test one hold: set the money rule to "hold the full total", book with a card,
   pick the dog up, and press **Charge now**.
7. Test one no-show: set a no-show fee, mark a booking as a no-show, and check
   the fee that was kept or taken.
8. Run `npx tsx scripts/payments-smoke.ts --gateway <name>` one more time, on
   the same keys the studio will keep.
