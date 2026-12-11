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
  totalCents: integer('total_cents').notNull(),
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
