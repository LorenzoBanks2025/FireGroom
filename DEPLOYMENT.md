# Deployment Guide (one studio per install)

This app runs one grooming studio per deployment. Each customer gets their own
database and their own `/setup` run.

## Requirements

- Node.js 22 (Node 20 also builds, 22 is the tested target)
- PostgreSQL 15 or newer
- A place to run one Node process with a persistent disk (uploads live on disk)

## 1. Configure environment

Copy `.env.example` to `.env` and fill it in. The important ones:

| Variable | Purpose |
| --- | --- |
| `SQL_HOST`, `SQL_PORT`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | Runtime database |
| `SQL_SSL` | `true` for hosted Postgres with TLS |
| `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` | Only for the schema push |
| `SESSION_SECRET` | Signs admin sessions. Use 32+ random characters |
| `RESEND_API_KEY`, `EMAIL_FROM` | Real email sending |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Real SMS sending |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Card checkout and its webhook |

Missing email, SMS or Stripe keys do not crash the app. Notification log rows
show `skipped` and manual payment methods stay available.

## 2. Create the schema

```bash
npm run db:push
```

This uses `src/db/drizzle.config.ts` and `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD`.
Run it once per install and after each upgrade.

## 3. Build and start

```bash
npm ci || npm install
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

## 6. Backups

Nightly logical backup:

```bash
pg_dump --format=custom --no-owner "$DATABASE_URL" > "backup-$(date +%F).dump"
```

Restore with `pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" file.dump`.
Keep the uploads folder (`.data/uploads`) in the same backup schedule, and copy
`.env` separately in your password manager.

## 7. Upgrades

1. Back up the database and `.data/uploads`.
2. Pull the new code, then run `npm ci || npm install`.
3. Run `npm run db:push` to apply schema changes.
4. Run `npm run build` and restart the server.

The app also applies small forward-only schema steps and index creation on
startup, but `db:push` is the source of truth for the schema.

## 8. Operational checklist

Before you hand the install to a customer:

- [ ] `SESSION_SECRET` is set to a random value and is unique per install.
- [ ] HTTPS is terminated in front of the app; admin cookies assume TLS.
- [ ] Admin password is strong and stored for the customer; reset emails need a
      working `RESEND_API_KEY`.
- [ ] Database is not reachable from the public internet.
- [ ] Backups are scheduled and one restore was tested.
- [ ] `/api/health` is monitored.
- [ ] `STRIPE_WEBHOOK_SECRET` matches the endpoint the dashboard calls.
- [ ] Uploads folder is on a persistent disk and included in backups.

## CI

`.github/workflows/ci.yml` runs typecheck, lint, unit tests and a production
build on every push and pull request, using placeholder SQL values. It does not
need a database. The older `ci-cd.yml` deploy workflow is unchanged and separate.

## Keys and secrets in the app

You do not have to edit files to connect services. Sign in at `/admin`, open
**System → API Keys & Secrets**, and paste the keys for Resend, Twilio and
Stripe. The app encrypts them with AES-256-GCM before saving.

- Set `SECRET_ENCRYPTION_KEY` (32+ random characters) in the environment
  first. Without it, saved keys are refused. `SESSION_SECRET` works as a
  fallback, but use a separate key when you can.
- Values in the server environment always win over saved values. Clear a
  saved value to fall back to the environment.
- Use **Test connection** to send a real test email or SMS, or to check the
  Stripe key against the Stripe API.
- The Stripe webhook endpoint is `https://your-domain/api/webhooks/stripe`.
