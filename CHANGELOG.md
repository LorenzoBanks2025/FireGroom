# Changelog

All notable changes to FireGroom are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). This file is written by semantic-release from Conventional Commit messages; do not edit released sections by hand.

## 1.0.0 - 2026-12-11

First sellable release.

### Added

- White-label admin console: panel name, text or image logo, logo font, accent colour, support links and footer note.
- Five-step setup installer at `/setup` that saves studio details and branding, creates the admin account and locks itself after first use.
- Real transactional email through Resend and SMS through Twilio, with true sent, failed and skipped status in the notification log.
- Stripe Checkout for card payments, a signed webhook that marks bookings paid, and honest pending status for manual gateways.
- Admin password reset with single-use, hashed, 60-minute tokens.
- Image uploads for logos and media, served from `/api/media`.
- Rate limits on public booking, lookup, manage and slot endpoints.
- SEO sitemap, robots rules and metadata driven by the saved SEO settings.
- CI pipeline with typecheck, lint, unit tests, production build and a secret scan.

### Changed

- New bookings start as `pending`, not `paid`.
- Public pages render from cached data and self-hosted fonts.
- Admin login and console follow the saved branding.
