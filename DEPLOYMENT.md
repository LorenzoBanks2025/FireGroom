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
- `webhooks.lastReceivedAt`: the newest provider webhook the app accepted.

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
