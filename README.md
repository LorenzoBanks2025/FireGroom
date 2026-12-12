# FireGroom

FireGroom is a booking and studio management app for dog grooming studios.
Each install serves one studio. The studio gets a public website, online
booking, an admin panel, a CMS and card payments.

## What you get

- Public website: page builder, themes, blog, pricing and booking flow.
- Admin panel: calendar, clients and dogs, revenue, services, CMS and branding.
- Stripe, PayPal, Venmo, Cash App Pay (Square), Authorize.net and ACH
  (GoCardless) checkouts, each confirmed by a signed webhook.
- Refunds from the admin panel through the gateway that took the money.
- Three payment timings, set in the admin panel: take a deposit or the full
  total at booking, hold the full total and charge it at pickup, or take
  nothing at booking and charge at pickup. A hold becomes a charge with one
  button when the dog is picked up.
- A no-show and late-cancel rule. Keep the deposit, take a share of the visit,
  or take the card hold. A **No-show** button sits on each booking.
- Tax on prices and invoices, either inside the listed price or added on top.
  Receipts and invoices show the subtotal, the tax and the total.
- CSV exports for the accountant: bookings, payments and clients.
- Prepaid packs, gift cards and studio credit. The client shows a code such as
  `FGGC-8HK2`, and the credit pays part of a visit.
- A client page at `/client`. A client types an email, gets a one-use sign-in
  link, and sees visits, dogs and money paid or owed.
- Reviews and a waiting list. The reminder job asks for a review after a visit,
  and a client can ask for an earlier slot.
- Groomers and time off. A lunch break, a vet run or a holiday comes off the
  public calendar.
- Your own calendar. Paste the private iCal address of a Google or Outlook
  calendar and the booking page hides the slots that clash with an event.
- Resend email and Twilio SMS for confirmations, reminders and password resets.
- Admin sign-in with a password, optional two-factor codes, recovery codes and
  a password reset.
- A client link that cancels or moves a visit, with the studio's own window.
- An audit log of settings, keys (by name), services and refunds.
- Owner alerts by email when a payment move or a webhook fails, or when errors
  spike. Client data export and erase for privacy requests.
- Promo codes: a percent or a fixed sum off a visit, with a minimum spend, a
  date range, a use limit and a new-clients-only rule.
- Before and after photos for each dog, shared with the client when the studio
  chooses.
- The owner's own Google or Outlook calendar as busy time, through its private
  iCal address, so a vet run stops the same slot on the booking page.
- An offline licence key for the install. A bad key only shows a note.
- An optional Cloudflare Turnstile bot check on the booking form.
- A health check that names the gateways with keys and the last webhook time.
- White label: name, logo, colours and support links live in the admin panel.

## What you need

- Node.js 22.
- PostgreSQL 15 or newer. Version 16 is the tested target.
- Optional: Docker and Docker Compose for the container route.
- HTTPS in front of the app for production.

## Quick start with Docker

1. Copy the example file:

   ```bash
   cp .env.example .env
   ```

2. Make two secrets and paste them into `.env`:

   ```bash
   openssl rand -hex 32
   ```

   Run it twice. Use one value for `SESSION_SECRET` and one for
   `SECRET_ENCRYPTION_KEY`.

3. Start the stack:

   ```bash
   docker compose up -d --build
   ```

4. Open `http://localhost:3000/setup` and finish the wizard.

`docker compose up` stops when `SESSION_SECRET` or `SECRET_ENCRYPTION_KEY` is
empty. That is on purpose.

The stack has three services: `db` (PostgreSQL), `web` (the app) and `backup`
(a nightly database dump).

## Start without Docker

```bash
npm ci
npm run db:push
npm run build
npm start
```

`npm run db:push` reads `SQL_ADMIN_USER` and `SQL_ADMIN_PASSWORD`. The running
app reads `SQL_USER` and `SQL_PASSWORD`.

The build writes a standalone folder. To serve that folder, read section 3 of
[DEPLOYMENT.md](DEPLOYMENT.md).

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `SQL_HOST` | Yes | Database host name or socket path |
| `SQL_PORT` | Yes | Database port, usually `5432` |
| `SQL_USER` | Yes | Database user for the app |
| `SQL_PASSWORD` | Yes | Password of that user |
| `SQL_DB_NAME` | Yes | Database name |
| `SQL_SSL` | No | `true` adds TLS. Use it for hosted PostgreSQL |
| `SQL_POOL_MAX` | No | Database connections the app may open. Default `10` |
| `SESSION_SECRET` | Yes | 32+ random characters. Signs admin sessions |
| `SECRET_ENCRYPTION_KEY` | Yes | 32+ random characters. Encrypts keys saved in the admin panel. Falls back to `SESSION_SECRET` |
| `APP_URL` | No | Public address, for example `https://studio.example.com`. Used in reset links |
| `ADMIN_PASSCODE` | No | One shared passcode for the first admin sign-in, before an account is claimed |
| `TRUST_PROXY_HOPS` | No | How many proxies sit in front of the app. Default `1` |
| `CRON_SECRET` | No | Lets the automatic reminder job run. Leave it empty to keep the job off |
| `BACKUP_DIR` | No | Folder for `npm run backup`. Default `.data/backups` |
| `BACKUP_RETENTION_DAYS` | No | Days a backup file is kept. Default `14` |
| `UPLOAD_DIR` | No | Folder that holds images saved by older versions. New images go into the database |
| `LICENCE_PUBLIC_KEY` | No | Replaces the public key the app uses to check a licence. Leave it empty for the built-in key |

Email, SMS and payment keys are not needed at start. Add them in the admin
panel. The same names also work as environment variables:
`RESEND_API_KEY`, `EMAIL_FROM`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
`TWILIO_FROM_NUMBER`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`,
`PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `AUTHORIZE_NET_API_LOGIN_ID`,
`AUTHORIZE_NET_TRANSACTION_KEY`, `AUTHORIZE_NET_SIGNATURE_KEY`,
`SQUARE_ACCESS_TOKEN`, `SQUARE_LOCATION_ID`, `SQUARE_WEBHOOK_SIGNATURE_KEY`,
`GOCARDLESS_ACCESS_TOKEN`, `GOCARDLESS_WEBHOOK_SECRET`,
`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`. `GOCARDLESS_ENVIRONMENT=sandbox`
switches GoCardless to its test host.

## npm scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the app in development mode |
| `npm run build` | Make the production build |
| `npm start` | Serve the production build |
| `npm run db:push` | Create or update the database schema |
| `npm test` | Run the unit tests |
| `npm run e2e` | Run the browser tests. They need a running studio; read `e2e/README.md` |
| `npm run lint` | Check the code with ESLint |
| `npm run backup` | Write one backup file and remove old files |
| `npm run backup:restore -- <file> --yes` | Replace the studio data with a backup file |
| `npm run clean` | Remove the build output |

## First run

Open `/setup` one time. The wizard asks for the studio details, the branding,
and the admin email and password. It then locks itself: a second visit returns
`409` and asks you to sign in at `/admin`.

The app seeds the demo services, CMS pages, blog posts and themes on first
start, so the public site is never empty.

## API keys in the admin panel

Sign in at `/admin`, open **System -> API Keys & Secrets**, and paste the keys
for Resend, Twilio and Stripe. The app encrypts each key with AES-256-GCM
before it saves it, and uses it straight away.

- A value in the server environment wins over a saved value.
- Clear a saved value to fall back to the environment.
- **Test connection** sends a real test email or SMS, or reads the Stripe
  balance.
- The Stripe webhook endpoint is `https://your-domain/api/webhooks/stripe`.

## Two-factor sign-in

Open **System -> Sign-In Security** and turn on two-factor sign-in. The panel
shows a secret for Google Authenticator, 1Password, Authy or any TOTP app.
Type a code from the app to confirm.

A password reset turns two-factor off. This stops a lost phone from locking the
studio out. The reset link already needs the admin mailbox.

## Backups

There are three ways to make a backup:

1. **System -> Backups & Error Log** in the admin panel. The button downloads
   one `.json.gz` file with every table, including the uploaded images.
2. `npm run backup` writes the same file into `BACKUP_DIR` and deletes files
   older than `BACKUP_RETENTION_DAYS`.
3. The Docker `backup` service runs `pg_dump` once a day into the
   `firegroom_backups` volume and keeps 14 days by default.

Restore a `.json.gz` file with:

```bash
npm run backup:restore -- .data/backups/firegroom-backup-2026-01-31_03-00-00.json.gz --yes
```

The restore replaces all studio data. Without `--yes` it stops.

Test one restore before you hand the install to a studio.

## Uploads

Logo, service and blog images are stored in the database table
`uploaded_files`, not on the server disk. Any container can serve them, and
every backup carries them.

- Limit: 4 MB per image.
- Types: PNG, JPEG, WebP and SVG. The app checks the file content.
- SVG files are served with a strict content policy.
- Images saved by older versions stay readable in `.data/uploads` or
  `UPLOAD_DIR`.

## Versioning

The version follows [Semantic Versioning](https://semver.org) and comes from
the commit messages. Never edit `version` in `package.json` by hand.

- `semantic-release` runs on `main` only.
- `fix:` makes a patch release. `feat:` makes a minor release.
- `feat!:` or a `BREAKING CHANGE:` footer makes a major release.
- `chore:`, `docs:`, `ci:` and `test:` make no release.
- Each release writes `CHANGELOG.md`, creates the `vX.Y.Z` tag and pushes the
  image to GHCR with the tags `X.Y.Z`, `vX.Y.Z`, `X.Y`, `X` and `latest`.

Read [DEPLOYMENT.md](DEPLOYMENT.md) for the full release and upgrade steps.

## Licence

Proprietary. See [LICENSE](LICENSE). One licence covers one installation for
one studio.
