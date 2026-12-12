# Deployment Guide (one studio per install)

This app runs one grooming studio per deployment. Each customer gets their own
database and their own `/setup` run.

## Requirements

- Node.js 22 (Node 20 also builds, 22 is the tested target)
- PostgreSQL 15 or newer
- One Node process with an HTTPS proxy in front. Uploaded images live in the
  database, so the process can run in a container that is replaced at any time
- A disk for backup files if you want them on the host (optional)

## 1. Configure environment

Copy `.env.example` to `.env` and fill it in. The important ones:

| Variable | Purpose |
| --- | --- |
| `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | Runtime database |
| `SQL_SSL` | `true` for hosted Postgres with TLS |
| `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` | Only for the schema push |
| `SESSION_SECRET` | Signs admin sessions. Use 32+ random characters |
| `SECRET_ENCRYPTION_KEY` | Encrypts keys saved in the admin panel |
| `APP_URL` | Public address, used in password reset links |
| `ADMIN_PASSCODE` | Optional shared passcode for the first admin sign-in |
| `TRUST_PROXY_HOPS` | How many proxies sit in front of the app. Default `1` |
| `BACKUP_DIR` | Folder for `npm run backup`. Default `.data/backups` |
| `BACKUP_RETENTION_DAYS` | Days a backup file is kept. Default `14` |
| `UPLOAD_DIR` | Only for images saved by older versions |
| `RESEND_API_KEY`, `EMAIL_FROM` | Real email sending |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Real SMS sending |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Card checkout and its webhook |

Missing email, SMS or Stripe keys do not crash the app. Notification log rows
show `skipped` and manual payment methods stay available. You can also set the
email, SMS and Stripe keys in the admin panel instead of the environment.

Make both secrets with:

```bash
openssl rand -hex 32
```

### Proxy hop count

The rate limiter counts requests per client address. It reads
`X-Forwarded-For`, which a client can fake, so it trusts only the entry added by
the proxy closest to the app.

- `TRUST_PROXY_HOPS=1` for one reverse proxy (nginx, Caddy, Traefik, Render).
- `TRUST_PROXY_HOPS=2` for a CDN in front of a proxy (Cloudflare plus nginx).
- `TRUST_PROXY_HOPS=0` when the app is exposed directly. The header is then
  ignored and every caller shares one bucket.

Set it one value too high and a client can pick its own address. Set it one
value too low and real visitors share a bucket with a proxy.

## 2. Create the schema

```bash
npm run db:push
```

This uses `src/db/drizzle.config.ts` and `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD`.
Run it once per install and after each upgrade.

## 3. Build and start

```bash
npm ci
npm run build
```

The build uses the standalone output. Copy the static assets in, then start the
server:

```bash
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public
cd .next/standalone
PORT=3000 HOSTNAME=0.0.0.0 node server.js
```

Set the environment variables for that process (a process manager, systemd unit
or container env). `next start` warns under standalone output, so use
`server.js` as shown.

## 4. First run

Open `https://your-domain/setup`. The wizard asks for studio details, branding,
and the admin email and password. It then locks itself: a second run returns 409.

Sign in at `/admin` with those credentials. Accounts, bookings, services, CMS
pages and demo content are seeded automatically on first start.

## 5. Health check

`GET /api/health` returns `{"status":"ok"}` with HTTP 200 when the database
answers, and HTTP 503 when it does not. Point your uptime monitor at it.

## 6. Uploads

Logo, service and blog images are stored in the database table
`uploaded_files`. Any container can serve them, and every backup includes them.

- Limit: 4 MB per image.
- Types: PNG, JPEG, WebP and SVG. The app checks the file content.
- Uploaded SVG is served with a strict `Content-Security-Policy`.
- Images saved by versions before uploads moved into the database are still
  read from `/app/.data/uploads` (or `UPLOAD_DIR`). Keep that folder if the
  install has older images.

The `.data` volume in `docker-compose.yml` now holds backup files and those
older images. It is no longer needed for new uploads.

## 7. Backups

There are three backup routes. Use at least one.

### In the admin panel

Open **System → Backups & Error Log** and press **Download backup**. The app
writes one gzipped JSON file with every table, including the uploaded images.

### With the CLI

```bash
npm run backup
```

This writes `firegroom-backup-YYYY-MM-DD_HH-MM-SS.json.gz` into `BACKUP_DIR`
and deletes files older than `BACKUP_RETENTION_DAYS`. Put it in cron:

```bash
0 3 * * * cd /srv/firegroom && npm run backup
```

### With Docker Compose

The `backup` service runs `pg_dump` once a day into the `firegroom_backups`
volume, keeps `BACKUP_RETENTION_DAYS` days, and needs no extra tooling:

```bash
docker compose logs -f backup
```

### Restore

From a `.json.gz` file made by the app:

```bash
npm run backup:restore -- .data/backups/firegroom-backup-2026-01-31_03-00-00.json.gz --yes
```

The command replaces all studio data in one transaction. Without `--yes` it
stops before it changes anything.

From a `.sql.gz` file made by the Compose service:

```bash
gunzip -c firegroom-2026-01-31-030000.sql.gz \
  | docker compose exec -T db psql -U firegroom -d firegroom
```

Keep `.env` in your password manager, apart from the backups. A restore needs
the same `SECRET_ENCRYPTION_KEY` to read the saved API keys.

Test one restore before you hand the install to a customer.

### Automatic reminders

The studio can send an SMS reminder before each visit. Turn it on in
**Admin → SMS, Email & Sync** with **Automated appointment reminders** and set
the lead time in hours.

Nothing runs on its own until you schedule the job. The app has one endpoint
for it:

`POST /api/cron/reminders`

The endpoint needs a password. Set `CRON_SECRET` in the server environment
first. Without it the endpoint answers 503 and never runs. With a wrong value
it answers 401.

Call it every 15 minutes from cron on the host:

```bash
*/15 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" \
  http://127.0.0.1:3000/api/cron/reminders
```

A scheduled job on a hosting platform works too: use the same URL, method and
header.

The reply is JSON, for example:

```json
{ "ok": true, "scanned": 4, "sent": 2, "skipped": 0, "failed": 0, "dueCodes": ["FG-2041"] }
```

How it behaves:

- It only sends when auto reminders are on. Otherwise it sends nothing.
- It only looks at visits today and tomorrow. Each visit is reminded once,
  inside the lead window.
- A client without SMS opt-in or without a phone gets no message and the visit
  stays unreminded.
- One run sends at most 50 messages.
- A failed send is logged and tried again on the next run.
- Each attempt appears in the outbound log with the real provider status.

Test it by hand once:

```bash
curl -sS -X POST -H "Authorization: Bearer $CRON_SECRET" \
  http://127.0.0.1:3000/api/cron/reminders
```

## 8. Sign-in security

- Admin sign-in allows 20 attempts per address in 10 minutes, and the reset
  request shares that limit.
- Two-factor sign-in lives in **System → Sign-In Security**. The panel shows a
  secret for any TOTP app (Google Authenticator, 1Password, Authy) and turns on
  after the admin types one valid code.
- A password reset turns two-factor off, so a lost phone cannot lock the studio
  out. The reset link already needs the admin mailbox.
- Two-factor needs the admin account from `/setup`. A session opened with
  `ADMIN_PASSCODE` cannot turn it on.
- Sessions last 12 hours and end when `SESSION_SECRET` changes.

## 9. Error log

Next.js sends every uncaught error in a route handler, server component or
server action to `instrumentation.ts`. The app saves the error, the route and
the stack in the table `error_logs`.

Read it in **System → Backups & Error Log**. The list keeps the newest 100
entries, rows older than 90 days are deleted automatically, and **Clear** empties
the table.

## 10. Upgrades

1. Back up the database, or the whole install with `npm run backup`.
2. Pull the new code, then run `npm ci`.
3. Run `npm run db:push` to apply schema changes.
4. Run `npm run build` and restart the server.

The app also applies small forward-only schema steps and index creation on
startup, but `db:push` is the source of truth for the schema.

### Upgrading from 1.0.0

- Google sign-in is gone. The admin signs in with the email and password from
  `/setup`. If the deployment never claimed an admin account, open `/admin` and
  claim one before you update, or run the setup wizard again.
- Uploaded images now live in the database. The app still serves files in
  `/app/.data/uploads`, so keep that volume mounted. New uploads go to the
  database and appear in every backup.
- Two-factor sign-in is new in `System` → `Sign-In Security`. It needs
  `SECRET_ENCRYPTION_KEY`, because the app encrypts the shared secret.
- No manual schema work is needed: the app adds the new tables and columns
  when it starts.

## 11. Operational checklist

Before you hand the install to a customer:

- [ ] `SESSION_SECRET` and `SECRET_ENCRYPTION_KEY` are each a random value,
      unique per install, and saved in the buyer's password manager.
- [ ] HTTPS is terminated in front of the app; admin sign-in assumes TLS.
- [ ] Admin password is strong and stored for the customer; reset emails need a
      working `RESEND_API_KEY`.
- [ ] Two-factor sign-in is turned on, or the customer was told how to turn it
      on.
- [ ] Database is not reachable from the public internet.
- [ ] `TRUST_PROXY_HOPS` matches the real proxy chain.
- [ ] A backup job runs on a schedule and one restore was tested.
- [ ] `/api/health` is monitored.
- [ ] Admin sign-in allows 20 attempts per address in 10 minutes.
- [ ] `STRIPE_WEBHOOK_SECRET` matches the endpoint the dashboard calls.
- [ ] One sandbox payment and one refund were made through each gateway that
      is switched on.
- [ ] One booking was made for each payment timing: charge at booking with a
      deposit, hold the full total, and no payment at booking.
- [ ] One cancel and one move were made through the client link
      `/booking/manage?t=<token>`.
- [ ] One restore drill was run (see the Restore drill section) and the date is
      written down.
- [ ] The no-show rule was set, and the note the client reads was checked.
- [ ] Tax was set, one invoice shows the tax line, and the tax number is right.
- [ ] One CSV export of bookings opens in a spreadsheet with the right money.
- [ ] One gift card was made, spent on a visit and checked on the invoice.
- [ ] The client page `/client` sent one sign-in link to a real address.
- [ ] One test alert arrived at the owner address.
- [ ] One groomer and one time-off block were added, and the slot disappeared
      from the booking page.
- [ ] A licence key was made and saved, and the Licence tab shows **Valid**.
- [ ] Two-factor sign-in and one recovery code were tested.
- [ ] The error log is empty, or the entries are known.

## CI and releases

Three workflows run on GitHub Actions:

| Workflow | Trigger | What it does |
| --- | --- | --- |
| `ci.yml` | Pull request or topic branch | Secret scan, typecheck, lint, unit tests, production build |
| `release.yml` | Push to `main` | Runs the same checks, then semantic-release bumps the version, then the image is built and pushed to GHCR |
| `publish.yml` | Manual run | Rebuilds and pushes the image for a tag that already exists |

All checks use placeholder SQL values, so they do not need a database.

`RELEASE_TOKEN` is optional. Set it to a fine-grained token with `contents: write`
to push the release commit and tag as your account instead of `github-actions`.
The image is built in the same run as the release, so a token is not needed for
the image job.

The image is public under `ghcr.io/<owner>/<repo>` with the tags `1.2.3`,
`v1.2.3`, `1.2`, `1` and `latest`.

## Versioning

FireGroom uses [Semantic Versioning](https://semver.org) and the version comes
from the commit messages. Never edit `version` in `package.json` by hand.

| Commit message | Version change | Example |
| --- | --- | --- |
| `fix: ...` | Patch | `1.0.0` -> `1.0.1` |
| `feat: ...` | Minor | `1.0.0` -> `1.1.0` |
| `feat!: ...` or a `BREAKING CHANGE:` footer | Major | `1.0.0` -> `2.0.0` |
| `chore:`, `ci:`, `docs:`, `test:`, `refactor:` | No release | none |

semantic-release writes `CHANGELOG.md`, updates `package.json` and
`package-lock.json`, commits them as `chore(release): x.y.z [skip ci]`, creates
the `vX.Y.Z` tag and the GitHub release. Check the next version without
releasing:

```bash
GITHUB_TOKEN=<token> npx semantic-release --dry-run --no-ci
```

## Keys and secrets in the app

You do not have to edit files to connect services. Sign in at `/admin`, open
**System → API Keys & Secrets**, and paste the keys for Resend, Twilio, Stripe
and the other payment providers. The app encrypts them with AES-256-GCM before
saving.

- Set `SECRET_ENCRYPTION_KEY` (32+ random characters) in the environment
  first. Without it, saved keys are refused. `SESSION_SECRET` works as a
  fallback, but use a separate key when you can.
- Values in the server environment always win over saved values. Clear a
  saved value to fall back to the environment.
- Use **Test connection** to send a real test email or SMS, or to check the
  Stripe key against the Stripe API.
- The Stripe webhook endpoint is `https://your-domain/api/webhooks/stripe`.

## Payment gateways

Every online method sends the client to a hosted page from the provider. The
deposit, the card and the bank details never pass through this app. Each
gateway has a **Mode** switch in **Messaging & Payments** (Live or Sandbox).
The switch picks the provider's test host, so one set of test keys is enough.

| Gateway | Keys in the Secrets tab | Webhook endpoint |
| --- | --- | --- |
| Stripe (card) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | `/api/webhooks/stripe` |
| PayPal | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | none, the payment is captured on return |
| Venmo | same keys as PayPal | none |
| Authorize.net (card) | `AUTHORIZE_NET_API_LOGIN_ID`, `AUTHORIZE_NET_TRANSACTION_KEY`, `AUTHORIZE_NET_SIGNATURE_KEY` | `/api/webhooks/authorize-net` |
| Cash App Pay (Square) | `SQUARE_ACCESS_TOKEN`, `SQUARE_LOCATION_ID`, `SQUARE_WEBHOOK_SIGNATURE_KEY` | `/api/webhooks/square` |
| ACH (GoCardless) | `GOCARDLESS_ACCESS_TOKEN`, `GOCARDLESS_WEBHOOK_SECRET` | `/api/webhooks/gocardless` |

- Set `APP_URL=https://your-domain` in the server environment. The return
  links and the Square webhook signature use it.
- **Authorize.net**: create a **Signature Key** in the Merchant Interface
  (Account → API Credentials & Keys) and save it as
  `AUTHORIZE_NET_SIGNATURE_KEY`. Add a webhook for
  `net.authorize.payment.authcapture.created` that points at
  `/api/webhooks/authorize-net`. The hosted form token is requested when the
  client clicks Pay, because the token expires after 15 minutes.
- **PayPal / Venmo**: Venmo has no merchant API of its own. The buyer picks
  Venmo inside the PayPal checkout and the money settles in the PayPal
  account. A captured order must come back `COMPLETED` with the booking code
  in `custom_id`, or the booking stays unpaid.
- **Square / Cash App Pay**: the Cash App Pay Partner API is only for payment
  providers, so a studio takes Cash App through Square. The payment link
  enables only `cash_app_pay`. Square always shows card as well.
- **GoCardless / ACH**: the app makes a one-off US ACH billing request. A
  payment with status `confirmed` or `paid_out` marks the booking paid. Set
  `GOCARDLESS_ENVIRONMENT=sandbox` to call the sandbox host.
- Every webhook refuses an unsigned or wrongly signed body, so an attacker
  cannot mark a booking paid.
- **Deposits**: a part payment (1-99%) applies when the timing is **pay at
  booking**. The provider takes the deposit share and the app marks the
  booking **Deposit paid**. See **Payment timing** below.

## Payment timing

One switch in **Messaging & Payments** decides when the money is taken. It
applies to every gateway and to every new booking.

1. **Charge at booking** (`pay_now`): the client pays now. A deposit share of
   1-99% takes part now and the rest at the visit. A share of 0 takes the full
   total now.
2. **Hold the full total, charge at pickup** (`authorize`): the client approves
   the full total and the provider holds it on the card. No money moves. The
   studio presses **Charge now** on the booking when the dog is picked up.
3. **Charge nothing now, take the full total at pickup** (`pay_at_pickup`): the
   client books without a payment step. The studio takes the money at the desk,
   or sends a **Payment link** from the booking.

- Only Stripe, PayPal, Venmo and Authorize.net can hold money. Cash App (via
  Square) and ACH (via GoCardless) cannot, so a booking with one of those two
  methods becomes "nothing now": the app refuses a hold instead of pretending.
- The deposit % is ignored when the timing is not **Charge at booking**.
- The client sees one short sentence at booking, for example "Pay a 30% deposit
  now ($30.00). The rest is due at pickup ($70.00).", "We hold $100.00 on your
  card now and charge it when you pick up your dog.", or "Nothing to pay now."
- **Charge now** appears on a booking that holds money. It captures the hold
  and marks the booking **Paid in full**. A failed capture keeps the hold and
  shows the provider's reason.
- A booking with no hold shows **Payment link** instead. It makes a checkout
  link for the money still owed, so you can send it by text or email.
- A cancelled visit releases a hold: the client cancel link, or the studio
  pressing **Refund**, sends the hold back to the card. No money was taken, so
  the booking shows **Refunded** and no amount.
- Authorize.net holds expire after about 30 days. Charge or release a hold
  before then.

## Refunds

1. Open a booking in the admin panel and press **Refund**.
2. Enter the amount, or keep the amount the app fills in.
3. The app sends the money back through the gateway that took it and saves the
   refund id on the booking.

- Stripe, PayPal, Square and GoCardless refund from the app.
- An Authorize.net charge is voided while it is still unsettled. After it
  settles, refund it in the Authorize.net portal. The app tells you this in the
  error text, because a card refund needs the card digits that this app never
  stores.
- A refund needs the provider payment id. The webhook or the return page saves
  it when the client pays. A booking paid outside the app has no id, so use the
  provider's own dashboard.

## No-show and late-cancel fees

The studio can charge for a missed visit. Open **Admin → No-Show & Client Page**.

The panel has three fee rules:

1. **Keep the deposit.** The studio keeps the money the client already paid.
   Nothing new is charged.
2. **Take a share of the visit total.** The fee is a percent of the total.
   Money already paid comes first, then the card hold. The rest is collected
   in person.
3. **Take the whole card hold.** The studio charges the full amount held on the
   card at booking. The rest of the hold goes back to the client.

A switch controls a late cancellation. When it is on, a cancel inside the
cancellation window keeps the deposit. When it is off, the client gets the
money back.

The **Note shown to the client** appears on the client's own booking page.

To record a missed visit, press **No-show** on the booking row. The app marks
the visit, then keeps or takes the fee the rule allows. It never sends money
back on this path. A visit that is already finished cannot be marked.

The setting is `noShowConfig`.

## Tax on prices and invoices

Open **Admin → Revenue & PDF Reports** and find the **Tax on visits** card.

1. Turn tax on and give it a name, for example `Sales tax`.
2. Set the rate. Decimals work, for example `7.25`.
3. Choose how the price is read:
   - **Inside the price**: the listed price already holds the tax. The tax is
     taken out of the total.
   - **Added on top**: the tax is added at booking, so the client pays more
     than the listed price.
4. Add the tax number when the studio has one. It shows on the invoice.

The booking total always equals what the client pays. The tax part is saved on
the booking, so a later report can explain it. The receipt and the invoice show
the subtotal, the tax label and rate, the tax amount and the total.

The public booking page shows the same numbers, so the estimate and the charge
never differ.

### CSV export

The same tab has three download buttons:

- **Bookings**: one row per visit, with money, tax, refunds and status.
- **Payments**: one row per visit, with the money taken, the refunds and the balance.
- **Clients**: one row per client, with contact details.

Money is written as a decimal amount, not cents. Dates are ISO dates. The file
opens in a spreadsheet.

The setting is `taxConfig`. The export route is `GET /api/admin/export`.

## Prepaid packs, gift cards and credit

Open **Admin → Gift Cards & Credit**.

1. Turn credit on. Turn gift cards on if the studio offers them.
2. Set the expiry in months. `0` means the credit never expires.
3. Make a credit: pick pack, gift card or plain credit, then set the money, the
   number of visits and the client or buyer.
4. The app makes a code such as `FGGC-8HK2`. The client shows it at the desk.
5. When the recipient email is set, the app emails the code and the message to
   the recipient. The reply says whether the email went out.

To spend credit on a visit, type the credit code and the booking code in the
**Use credit** form. The app takes the smaller of the balance and what the
visit still owes. It writes a line in the credit history and lowers the money
left on the visit.

Credit is never charged again. A payment link, a hold charge and a no-show fee
all stop at the money still owed, so a credit-paid visit cannot be billed
twice.

**Void** returns nothing to the client. Use it only for a code the studio made
by mistake.

The setting is `creditsConfig`.

## Client page

A client can see their own visits without a password.

1. The client opens `/client` and types their email address.
2. The app sends a one-use sign-in link. The link life is set in
   **Admin → No-Show & Client Page**; 30 minutes is the default.
3. The page lists every visit, with the money paid, held and owed. It also
   lists the dogs and a link to each private visit page.
4. **Book again** appears when the studio allows it.

The page answers the same way for every email address, so it cannot be used to
find out who is a client. The app sends the link only when the address exists
and email is set up. The session lasts 60 days and is stored in an HttpOnly
cookie.

The setting is `clientAccountConfig`.

## Owner alerts

Open **Admin → Alerts & Client Data**.

1. Turn alerts on and set the email address that should get them.
2. Choose what raises an alert:
   - a payment move that fails, such as a missing key or a provider refusal;
   - a webhook that fails to save;
   - an error spike, when the error count in the last hour passes the limit.
3. Press **Send test alert** to check the address.

One alert key sends at most one email every 10 minutes, so a repeated fault does
not fill the inbox. Alerts are sent only when alerts are on, the address is set
and email is set up. An alert never stops the request that caused it.

The setting is `alertConfig`.

## Client data export and erase

Privacy law gives a client the right to a copy of their data and to have it
erased. Open **Admin → Alerts & Client Data**, pick the client, then:

- **Download JSON** gives one file with the client, the dogs, the visits, the
  messages, the reviews and the credit.
- **Download CSV** gives the same records in a flat file.
- **Erase** needs the client name typed exactly. The app then removes the
  client, the dogs, the visits, the messages, the reviews, the credit and the
  sign-in sessions, and writes an audit line with the counts.

Erase is refused when a card hold is still live or a visit still owes money.
Settle those first, or cancel the visit.

## Reviews

Open **Admin → Reviews & Waitlist**.

1. Turn reviews on and choose the delay in hours after a visit.
2. Choose email, SMS or both.
3. Choose whether a review appears at once. When it does not, a review below
   the star limit waits for the studio.

The existing reminder job sends the review request. There is no second job to
schedule. A visit must be finished and the delay must have passed. A message
that fails keeps its place, so the next run tries again.

The client opens `/review?t=<token>`. Each link works one time. The admin can
publish or hide any review.

The setting is `reviewsConfig`.

## Waiting list

A client who wants an earlier slot opens `/waitlist` and gives a name, an email
or phone number, and the groom and day they want. The booking page links to
this page when a day has no free slot.

Open **Admin → Reviews & Waitlist** to see the list. Each entry has a state:
`waiting`, `offered`, `filled` or `closed`. **Send offer** sends a real email or
SMS with a link to the booking page. A failed send leaves the state alone.

When a day is full, the public slot list also reports how many clients wait for
that day.

## Groomers and time off

Open **Admin → Groomers & Time Off**.

1. Add each groomer with a name, a colour for the calendar and a commission
   share. The share is a percent of the visit total.
2. Turn a groomer off when they leave. Past visits keep their record.
3. Add time off: a date, a start time, an end time and a reason. Choose one
   groomer, or leave the groomer empty to shut the whole studio.

The public slot list drops any slot that runs into a closed window. A block for
one groomer only removes that groomer, so the studio can still take the visit.

## Your own calendar

Open **Admin → My Calendar**. The owner keeps a Google or Outlook calendar and
pastes its private iCal address, so the appointment the owner already wrote
blocks the same time on the booking page.

1. In Google Calendar open **Other calendars**, then **Settings**, then copy the
   **Secret address in iCal format**.
2. In Outlook open **Share**, then **Publish a calendar**, then copy the ICS
   link.
3. Paste the address in the admin panel and press **Add calendar**.

The address is a secret. The app keeps it on this server, never shows it in
full again, and never writes it to the audit log.

- A calendar is read when it is added, when the owner presses **Refresh**, and
  every 15 minutes by the reminder job.
- A failed read keeps the last good events. The booking page never opens a slot
  by mistake.
- A whole-day event in the calendar closes the whole day.
- Pause a calendar to stop using it without removing it.

The reader handles single events, whole-day events and cancelled events. A
repeating event is read at its first start only, and a time with an unknown
zone id keeps its clock time. Add anything else as time off by hand.

## Promo codes

Open **Admin → Promo Codes** and press **New code**.

A code takes money off a visit. The client types it in the last step of the
booking flow and sees the new total before paying.

- A **percent** code takes a share. A **fixed amount** code takes a sum.
- Set a minimum spend, a start date, an end date and a use limit. Zero in the
  limit means no limit.
- **New clients only** refuses the code to any email that already has a visit.
- The code is stored on the booking and the discount shows on the invoice and
  in the CSV export.
- A code never takes the total below zero, and a code that runs out during a
  booking is refused, so a limit can never be overspent.
- Press **Stop** to end a code. Past bookings keep their discount.

## Before and after photos

Open **Admin → Before & After Photos**.

1. Type or paste a booking code and pick one of its dogs.
2. Choose **Before** or **After**, add a short note, and choose the image.
   The limit is the same 4 MB, and the app checks the file is a real image.
3. Press **Share with client** to show the photo on the client's own page.

A shared photo appears on `/gallery` when the client opens the link from their
visit page. A photo that is not shared never leaves the server. Deleting a
photo removes the stored image too.

## Licence

Open **Admin → Licence**.

The licence is a text key in the form `FG1.<payload>.<signature>`. The app
checks the signature with the public key in `src/lib/licence-verify.ts`. Set
`LICENCE_PUBLIC_KEY` in the server environment to use a different key.

Make a key for a customer:

```bash
LICENCE_PRIVATE_KEY="$(cat vendor-private-key.txt)" \
  npx tsx scripts/make-licence.ts --licensee "Studio Name" --plan studio --months 12
```

The command prints one key. Send it to the customer and keep the private key
off the server.

A bad, missing or expired key never locks the studio. The admin panel shows a
note, and the groomer can keep working. The health check reports the licence
state and the licensee name.

Set an update address in the same tab to let the app ask for the newest
version. The app makes no network call when the address is empty.

The setting is `licenceConfig`.

## Browser tests

`npm run e2e` runs the Playwright suite in `e2e/`.

The suite needs:

- a running studio at `E2E_BASE_URL` (default `http://127.0.0.1:3000`);
- `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` for the admin tests;
- the browser once: `npx playwright install chromium`.

Without the two admin values the admin tests skip with a reason. Without a free
slot the booking test skips with a reason. Nothing fails because the studio is
not set up.

A booking test writes one real client, one dog and one visit. Run it on a test
install, or erase the client from the admin panel afterwards. Read `e2e/README.md`
for the exact steps.

## Client self-service link

1. The confirmation email carries a private link:
   `/booking/manage?t=<token>`.
2. The client can cancel or move the visit while it is still outside the
   cancellation window in **Services & Hours**.
3. A cancel outside the window sends back the money the app holds, through the
   same gateway, and mails the client and the studio.
4. A cancel inside the window keeps the money. The studio decides what to do.
5. The token is random, and anyone with the link can act on that one booking.
   Do not publish it.

## Settings names

These settings live in the row `site_settings.id = 1`. The admin panel is the
normal way to change them.

| Name | Tab |
| --- | --- |
| `paymentConfig` | Payment Gateways |
| `noShowConfig` | No-Show & Client Page |
| `clientAccountConfig` | No-Show & Client Page |
| `taxConfig` | Revenue & PDF Reports |
| `creditsConfig` | Gift Cards & Credit |
| `reviewsConfig` | Reviews & Waitlist |
| `alertConfig` | Alerts & Client Data |
| `licenceConfig` | Licence |
| `messagingConfig` | SMS, Email & Sync |
| `calendarSyncConfig` | SMS, Email & Sync |

## Audit log

The app records these admin actions with the admin email and the time:

- settings and service changes, with the field names only;
- key saves and deletes, with the key name only;
- refunds, with the amount and the provider reference;
- new recovery codes.

Read it at **Admin → System → Audit log**. Key values and passwords are never
stored.

## Recovery codes

1. Turn on two-factor sign-in first.
2. Open **Admin → System → Sign-In Security** and press **Make new codes**.
3. Copy the 8 codes. They are shown once.
4. At sign-in, a recovery code works in the 6-digit code field. Each code works
   one time.
5. Make a new set after you use the last one.

## Bot check

1. Make a Turnstile widget in the Cloudflare dashboard.
2. Save `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` in **API Keys &
   Secrets**.
3. The booking form then shows the check. Without the keys the form works as
   before.
4. A wrong or missing token gets `400` and no booking is written. A failed
   Cloudflare call does not block a booking, because the rate limit still
   applies.

## Security headers

The app sends a `Content-Security-Policy` on every response. It allows the
studio's own files plus these hosts:

- `https://www.googletagmanager.com` and `https://www.google-analytics.com`
  for Google Analytics 4;
- `https://connect.facebook.net` and `https://www.facebook.com` for the Meta
  Pixel;
- `https://fonts.googleapis.com` and `https://fonts.gstatic.com` for the
  fonts;
- `https://challenges.cloudflare.com` for the Turnstile bot check.

Add a host to the policy in `next.config.ts` before you add a third-party
script, or the browser blocks it.

## Health check

`GET /api/health` answers without a sign-in:

- `database`: `ok` when a query runs;
- `payments`: one true or false per gateway, true when its keys are saved;
- `webhooks.lastReceivedAt`: the newest provider webhook the app accepted;
- `licence`: the licence state and the licensee name, with no key value.

A red gateway row in **Admin → System → Backups & Error Log** means the switch
is on but the keys are missing. The same page shows the webhook time; `none yet`
after a test payment means the webhook URL or the signing key is wrong.

## Restore drill

Run this once before you sell an install, and write the date in the checklist:

1. Stop the app.
2. Run `npm run backup` and keep the file name.
3. Make an empty copy database.
4. Point a shell at the copy and run `npm run backup:restore -- <file> --yes`.
5. Start the app on a spare port against the copy.
6. Sign in, open one booking, open one uploaded image, and send one test email.
7. Stop the copy and keep the backup file.
