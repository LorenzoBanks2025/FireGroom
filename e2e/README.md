# End-to-end tests

These tests open the real app in a browser. They cover the public pages, the
booking wizard and the admin panel. They are not unit tests: they need a
running studio with a database.

## Install once

```bash
npm install
npx playwright install chromium
```

## Run

Point the suite at a running install:

```bash
E2E_BASE_URL=http://localhost:3000 npx playwright test
```

Without `E2E_BASE_URL` the suite starts `npm run dev` on
http://127.0.0.1:3000 and stops it when the run ends.

The admin tests need an account:

```bash
export E2E_ADMIN_EMAIL=admin@example.com
export E2E_ADMIN_PASSWORD='your admin password'
npx playwright test e2e/admin.spec.ts
```

Useful flags:

```bash
npx playwright test --headed          # watch the browser
npx playwright test --ui              # step through the tests
npx playwright test --list            # list the tests without running them
npx playwright show-report            # open the last HTML report
```

## What each file proves

| File | What it checks |
| --- | --- |
| `public.spec.ts` | The home page, the booking page, the pricing page and the 404 page answer and show their content. |
| `booking.spec.ts` | A client fills the wizard, picks a free slot, chooses a payment method and gets a booking code in the `FG-0000` shape. A second test checks that a missing dog name stops the wizard. |
| `admin.spec.ts` | An admin signs in and opens Payment Gateways, No-Show & Client Page, Gift Cards & Credit, Reviews & Waitlist and Alerts & Client Data. |

## What a run changes

`booking.spec.ts` creates a real client, dog and booking. Run it against a test
install, not the live studio. To clean up, open **Clients & Dogs** in the admin
panel, find the client named `E2E Test Client` and delete them, or erase them
from **Alerts & Client Data**.

## The tests skip instead of failing when

- no free slot exists in the next 21 days,
- the booking is refused because the chosen gateway has no keys,
- the admin email or password is not set,
- admin two-factor sign-in is on.

Each skip carries the reason in the report. A skip is not a pass: read it.

## Limits

- The public booking test can hit the booking rate limit: 6 bookings per caller
  in 10 minutes. Wait, or restart the app, then run it again.
- The suite does not pay money. A real gateway checkout stays a manual job in a
  sandbox account.
