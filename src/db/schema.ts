import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  role: text('role').notNull().default('admin'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminCredentials = pgTable('admin_credentials', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  // Two-factor sign-in is off until the admin confirms a code from the app.
  totpSecret: text('totp_secret'),
  totpEnabledAt: timestamp('totp_enabled_at'),
  // A password reset raises this number, which ends every older session.
  sessionVersion: integer('session_version').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminPasswordResets = pgTable('admin_password_resets', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const uploadedFiles = pgTable('uploaded_files', {
  name: text('name').primaryKey(),
  contentType: text('content_type').notNull(),
  byteSize: integer('byte_size').notNull(),
  // The image bytes as base64 text. One studio sends few images, so the
  // database is a safe home and every backup already includes them.
  data: text('data').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const errorLogs = pgTable('error_logs', {
  id: serial('id').primaryKey(),
  level: text('level').notNull().default('error'),
  message: text('message').notNull(),
  stack: text('stack').notNull().default(''),
  route: text('route').notNull().default(''),
  method: text('method').notNull().default(''),
  digest: text('digest').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appSecrets = pgTable('app_secrets', {
  name: text('name').primaryKey(),
  ciphertext: text('ciphertext').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  businessName: text('business_name').notNull(),
  tagline: text('tagline').notNull(),
  logoUrl: text('logo_url').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  address: text('address').notNull(),
  timezone: text('timezone').notNull(),
  currency: text('currency').notNull().default('USD'),
  cancellationWindowHours: integer('cancellation_window_hours').notNull().default(24),
  slotIntervalMinutes: integer('slot_interval_minutes').notNull().default(60),
  activeThemeId: text('active_theme_id').notNull().default('nordic-linen'),
  operatingHours: jsonb('operating_hours').notNull(),
  seoConfig: jsonb('seo_config').notNull(),
  analyticsConfig: jsonb('analytics_config').notNull(),
  messagingConfig: jsonb('messaging_config').notNull(),
  paymentConfig: jsonb('payment_config').notNull(),
  calendarSyncConfig: jsonb('calendar_sync_config').notNull(),
  adminBranding: jsonb('admin_branding').notNull().default({}),
  // Money rules for a missed or late-cancelled visit.
  noShowConfig: jsonb('no_show_config').notNull().default({}),
  // Tax on prices and invoices.
  taxConfig: jsonb('tax_config').notNull().default({}),
  // Prepaid packs, gift cards and account credit.
  creditsConfig: jsonb('credits_config').notNull().default({}),
  // Review requests after a visit.
  reviewsConfig: jsonb('reviews_config').notNull().default({}),
  // Owner alerts for failed money moves and errors.
  alertConfig: jsonb('alert_config').notNull().default({}),
  // The client sign-in link and what it shows.
  clientAccountConfig: jsonb('client_account_config').notNull().default({}),
  // Offline licence check for the install.
  licenceConfig: jsonb('licence_config').notNull().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const services = pgTable('services', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(), // 'package' | 'addon'
  description: text('description').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  priceSmall: integer('price_small').notNull(),
  priceMedium: integer('price_medium').notNull(),
  priceLarge: integer('price_large').notNull(),
  priceXl: integer('price_xl').notNull(),
  features: jsonb('features').notNull(),
  imageUrl: text('image_url').notNull(),
  popular: boolean('popular').notNull().default(false),
  active: boolean('active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const cmsPages = pgTable('cms_pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  seoTitle: text('seo_title').notNull(),
  seoDescription: text('seo_description').notNull(),
  blocks: jsonb('blocks').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const blogPosts = pgTable('blog_posts', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  excerpt: text('excerpt').notNull(),
  content: text('content').notNull(),
  category: text('category').notNull(),
  author: text('author').notNull(),
  coverImage: text('cover_image').notNull(),
  readTimeMinutes: integer('read_time_minutes').notNull().default(4),
  published: boolean('published').notNull().default(true),
  publishedAt: timestamp('published_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const clients = pgTable('clients', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone').notNull(),
  notes: text('notes').notNull().default(''),
  smsOptIn: boolean('sms_opt_in').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const dogs = pgTable('dogs', {
  id: serial('id').primaryKey(),
  clientId: integer('client_id')
    .references(() => clients.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  breed: text('breed').notNull(),
  size: text('size').notNull(), // 'small' | 'medium' | 'large' | 'xl'
  weightLbs: integer('weight_lbs').notNull().default(25),
  coatType: text('coat_type').notNull().default('Double Coat'),
  vaccinated: boolean('vaccinated').notNull().default(true),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** A groomer who can take a visit. */
export const staff = pgTable('staff', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  // A colour for the calendar chip, as a hex string.
  colorHex: text('color_hex').notNull().default('#0f766e'),
  notes: text('notes').notNull().default(''),
  // Share of the visit total that goes to this groomer, in percent.
  commissionPercent: integer('commission_percent').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** Time the studio is shut: lunch, a vet run, a holiday. */
export const timeOffBlocks = pgTable('time_off_blocks', {
  id: serial('id').primaryKey(),
  // Empty means the whole studio is shut.
  staffId: integer('staff_id').references(() => staff.id, { onDelete: 'cascade' }),
  date: text('date').notNull(),
  startTime: text('start_time').notNull(),
  endTime: text('end_time').notNull(),
  reason: text('reason').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  bookingCode: text('booking_code').notNull().unique(),
  clientId: integer('client_id')
    .references(() => clients.id, { onDelete: 'cascade' })
    .notNull(),
  appointmentDate: text('appointment_date').notNull(),
  appointmentTime: text('appointment_time').notNull(),
  totalDurationMinutes: integer('total_duration_minutes').notNull(),
  status: text('status').notNull().default('confirmed'),
  recurrence: text('recurrence').notNull().default('none'),
  nextOccurrenceDate: text('next_occurrence_date').notNull().default(''),
  paymentGateway: text('payment_gateway').notNull(),
  paymentStatus: text('payment_status').notNull().default('paid'),
  // What the provider actually took. A smaller amount means a deposit.
  amountPaidCents: integer('amount_paid_cents').notNull().default(0),
  // The provider id used for a refund: intent, capture, transaction or payment id.
  paymentReference: text('payment_reference').notNull().default(''),
  // Money held but not yet taken from the card, charged at pickup.
  amountAuthorizedCents: integer('amount_authorized_cents').notNull().default(0),
  authorizedAt: timestamp('authorized_at'),
  refundedCents: integer('refunded_cents').notNull().default(0),
  refundReference: text('refund_reference').notNull().default(''),
  refundedAt: timestamp('refunded_at'),
  // Why and by whom a visit was cancelled: 'studio' or 'client'.
  cancelReason: text('cancel_reason').notNull().default(''),
  cancelledBy: text('cancelled_by').notNull().default(''),
  // Private key for the client link that cancels or moves the visit.
  manageToken: text('manage_token').notNull().default(''),
  totalCents: integer('total_cents').notNull(),
  // Tax part of totalCents. The total always includes it.
  taxCents: integer('tax_cents').notNull().default(0),
  // Prepaid credit spent on this visit.
  creditAppliedCents: integer('credit_applied_cents').notNull().default(0),
  // The groomer who takes the visit.
  staffId: integer('staff_id').references(() => staff.id, { onDelete: 'set null' }),
  // A promo code the client used, and the money it took off.
  promoCode: text('promo_code').notNull().default(''),
  discountCents: integer('discount_cents').notNull().default(0),
  // The client did not come, or cancelled too late.
  noShow: boolean('no_show').notNull().default(false),
  noShowAt: timestamp('no_show_at'),
  // Fee taken or kept for that missed visit.
  noShowFeeCents: integer('no_show_fee_cents').notNull().default(0),
  items: jsonb('items').notNull(),
  notes: text('notes').notNull().default(''),
  groomerNotes: text('groomer_notes').notNull().default(''),
  reminderSent: boolean('reminder_sent').notNull().default(false),
  smsConfirmationSent: boolean('sms_confirmation_sent').notNull().default(false),
  emailConfirmationSent: boolean('email_confirmation_sent').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notificationLogs = pgTable('notification_logs', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
  channel: text('channel').notNull(), // 'sms' | 'email'
  type: text('type').notNull(),
  recipient: text('recipient').notNull(),
  subjectOrPreview: text('subject_or_preview').notNull(),
  status: text('status').notNull().default('sent'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** Every provider event we accept, so a resend is handled only once. */
export const paymentEvents = pgTable('payment_events', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull(),
  eventId: text('event_id').notNull().unique(),
  type: text('type').notNull().default(''),
  bookingCode: text('booking_code').notNull().default(''),
  status: text('status').notNull().default(''),
  amountCents: integer('amount_cents').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** Who changed money, prices or keys, and when. */
export const adminAuditLogs = pgTable('admin_audit_logs', {
  id: serial('id').primaryKey(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull().default(''),
  detail: jsonb('detail').notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** One-use codes that unlock 2FA when the phone is lost. */
export const adminRecoveryCodes = pgTable('admin_recovery_codes', {
  id: serial('id').primaryKey(),
  credentialId: integer('credential_id')
    .references(() => adminCredentials.id, { onDelete: 'cascade' })
    .notNull(),
  codeHash: text('code_hash').notNull().unique(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * A calendar the owner already keeps, for example Google Calendar or Outlook.
 * The app reads its private iCal address and shuts the slots that clash.
 */
export const busyCalendars = pgTable('busy_calendars', {
  id: serial('id').primaryKey(),
  label: text('label').notNull().default('My calendar'),
  // The private iCal address. It is a secret: never show it in public JSON.
  url: text('url').notNull(),
  active: boolean('active').notNull().default(true),
  lastFetchedAt: timestamp('last_fetched_at'),
  // Events read from the last fetch. Kept, so a network fault does not open slots.
  events: jsonb('events').notNull().default([]),
  lastError: text('last_error').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** A code that takes money off a visit, for example FIRST10. */
export const promoCodes = pgTable('promo_codes', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  label: text('label').notNull().default(''),
  // 'percent' takes a share, 'amount' takes a fixed sum in cents.
  kind: text('kind').notNull().default('percent'),
  value: integer('value').notNull().default(0),
  minTotalCents: integer('min_total_cents').notNull().default(0),
  startsAt: timestamp('starts_at'),
  endsAt: timestamp('ends_at'),
  maxUses: integer('max_uses').notNull().default(0),
  uses: integer('uses').notNull().default(0),
  // 'all' or 'new_clients' (no finished visit yet).
  audience: text('audience').notNull().default('all'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** A before or after photo for one dog on one visit. */
export const bookingPhotos = pgTable('booking_photos', {
  id: serial('id').primaryKey(),
  bookingCode: text('booking_code').notNull(),
  dogName: text('dog_name').notNull().default(''),
  kind: text('kind').notNull().default('after'), // 'before' | 'after'
  url: text('url').notNull(),
  note: text('note').notNull().default(''),
  // True lets the client see it on their own visit page.
  shared: boolean('shared').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/**
 * A prepaid pack, a gift card or a credit the studio added by hand.
 * balanceCents is the money still to spend. sessionsTotal is 0 for gift cards.
 */
export const creditPurchases = pgTable('credit_purchases', {
  id: serial('id').primaryKey(),
  // Public code the client shows at the studio, for example FGGC-8HK2.
  code: text('code').notNull().unique(),
  kind: text('kind').notNull().default('gift_card'), // 'pack' | 'gift_card' | 'credit'
  label: text('label').notNull().default(''),
  // Empty for a gift card that anyone can spend.
  clientId: integer('client_id').references(() => clients.id, { onDelete: 'set null' }),
  buyerName: text('buyer_name').notNull().default(''),
  buyerEmail: text('buyer_email').notNull().default(''),
  recipientName: text('recipient_name').notNull().default(''),
  recipientEmail: text('recipient_email').notNull().default(''),
  message: text('message').notNull().default(''),
  amountCents: integer('amount_cents').notNull().default(0),
  balanceCents: integer('balance_cents').notNull().default(0),
  sessionsTotal: integer('sessions_total').notNull().default(0),
  sessionsUsed: integer('sessions_used').notNull().default(0),
  paymentGateway: text('payment_gateway').notNull().default(''),
  paymentStatus: text('payment_status').notNull().default('pending'),
  paymentReference: text('payment_reference').notNull().default(''),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** Every move on a credit, so the balance can always be explained. */
export const creditEntries = pgTable('credit_entries', {
  id: serial('id').primaryKey(),
  creditId: integer('credit_id')
    .references(() => creditPurchases.id, { onDelete: 'cascade' })
    .notNull(),
  bookingCode: text('booking_code').notNull().default(''),
  deltaCents: integer('delta_cents').notNull().default(0),
  reason: text('reason').notNull().default(''),
  actor: text('actor').notNull().default('system'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** One-use links that sign a client in to their own page. */
export const clientLoginTokens = pgTable('client_login_tokens', {
  id: serial('id').primaryKey(),
  clientId: integer('client_id')
    .references(() => clients.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** A signed-in client browser. */
export const clientSessions = pgTable('client_sessions', {
  id: serial('id').primaryKey(),
  clientId: integer('client_id')
    .references(() => clients.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** One review a client leaves after a visit. */
export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  bookingCode: text('booking_code').notNull().default(''),
  clientId: integer('client_id').references(() => clients.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull().default(''),
  dogName: text('dog_name').notNull().default(''),
  rating: integer('rating').notNull().default(5),
  body: text('body').notNull().default(''),
  // Private key for the review link in the request email or SMS.
  token: text('token').notNull().unique(),
  published: boolean('published').notNull().default(false),
  requestedAt: timestamp('requested_at'),
  submittedAt: timestamp('submitted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** A client who wants an earlier slot than the one the calendar shows. */
export const waitlistEntries = pgTable('waitlist_entries', {
  id: serial('id').primaryKey(),
  clientName: text('client_name').notNull(),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  serviceName: text('service_name').notNull().default(''),
  preferredDate: text('preferred_date').notNull().default(''),
  preferredTime: text('preferred_time').notNull().default(''),
  notes: text('notes').notNull().default(''),
  // 'waiting' | 'offered' | 'filled' | 'closed'
  status: text('status').notNull().default('waiting'),
  notifiedAt: timestamp('notified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const clientsRelations = relations(clients, ({ many }) => ({
  dogs: many(dogs),
  bookings: many(bookings),
}));

export const dogsRelations = relations(dogs, ({ one }) => ({
  client: one(clients, {
    fields: [dogs.clientId],
    references: [clients.id],
  }),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  client: one(clients, {
    fields: [bookings.clientId],
    references: [clients.id],
  }),
  notifications: many(notificationLogs),
}));

export const notificationLogsRelations = relations(notificationLogs, ({ one }) => ({
  booking: one(bookings, {
    fields: [notificationLogs.bookingId],
    references: [bookings.id],
  }),
}));
