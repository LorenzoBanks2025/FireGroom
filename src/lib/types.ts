export type ThemeId =
  | 'nordic-linen'
  | 'atelier-noir'
  | 'coastal-boardwalk'
  | 'botanical-conservatory'
  | 'metro-utility';

export type DogSize = 'small' | 'medium' | 'large' | 'xl';

export type RecurrenceCadence =
  | 'none'
  | 'weekly'
  | 'biweekly'
  | 'every_4_weeks'
  | 'monthly';

export type PaymentGatewayId =
  | 'stripe'
  | 'paypal'
  | 'venmo'
  | 'cashapp'
  | 'authorize_net'
  | 'ach';

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'in_grooming'
  | 'completed'
  | 'rescheduled'
  | 'cancelled';

export interface OperatingDay {
  day: number; // 0 Sun .. 6 Sat
  label: string;
  open: string; // "08:30"
  close: string; // "18:00"
  closed: boolean;
}

export interface SeoConfig {
  titleTemplate: string;
  defaultDescription: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  canonicalUrl: string;
  robotsIndex: boolean;
}

export interface AnalyticsConfig {
  gaMeasurementId: string;
  gaEnabled: boolean;
  gaAnonymizeIp: boolean;
  fbPixelId: string;
  fbPixelEnabled: boolean;
  trackPageView: boolean;
  trackInitiateCheckout: boolean;
  trackSchedule: boolean;
}

export interface MessagingConfig {
  emailProvider: 'smtp' | 'resend' | 'sendgrid';
  fromEmail: string;
  fromName: string;
  smsProvider: 'twilio' | 'messagebird';
  smsFromNumber: string;
  sendSmsOnBookingConfirm: boolean;
  sendEmailOnBookingConfirm: boolean;
  autoReminderEnabled: boolean;
  reminderLeadHours: number;
  confirmSmsTemplate: string;
  reminderSmsTemplate: string;
  confirmEmailSubject: string;
}

export interface GatewaySetting {
  enabled: boolean;
  label: string;
  mode: 'live' | 'sandbox';
  accountHandle: string;
  instructions: string;
}

export interface PaymentConfig {
  depositPercent: number;
  gateways: Record<PaymentGatewayId, GatewaySetting>;
}

export interface CalendarSyncConfig {
  googleEnabled: boolean;
  googleCalendarId: string;
  outlookEnabled: boolean;
  outlookCalendarEmail: string;
  includeClientNotes: boolean;
}

export interface SiteSettingsData {
  id: number;
  businessName: string;
  tagline: string;
  logoUrl: string;
  phone: string;
  email: string;
  address: string;
  timezone: string;
  currency: string;
  cancellationWindowHours: number;
  slotIntervalMinutes: number;
  activeThemeId: ThemeId;
  operatingHours: OperatingDay[];
  seoConfig: SeoConfig;
  analyticsConfig: AnalyticsConfig;
  messagingConfig: MessagingConfig;
  paymentConfig: PaymentConfig;
  calendarSyncConfig: CalendarSyncConfig;
}

export type CmsBlockType =
  | 'hero'
  | 'feature_grid'
  | 'split_story'
  | 'pricing_showcase'
  | 'testimonials'
  | 'faq_list'
  | 'cta_banner'
  | 'legal_prose';

export interface CmsBlock {
  id: string;
  type: CmsBlockType;
  heading: string;
  subheading?: string;
  body?: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
  items?: Array<{
    title: string;
    description: string;
    meta?: string;
  }>;
}

export interface CmsPageData {
  id: number;
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  blocks: CmsBlock[];
  updatedAt: string;
}

export interface ServiceItem {
  id: number;
  slug: string;
  name: string;
  category: 'package' | 'addon';
  description: string;
  durationMinutes: number;
  priceSmall: number;
  priceMedium: number;
  priceLarge: number;
  priceXl: number;
  features: string[];
  imageUrl: string;
  popular: boolean;
  active: boolean;
  sortOrder: number;
}

export interface BlogPostItem {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  author: string;
  coverImage: string;
  readTimeMinutes: number;
  published: boolean;
  publishedAt: string;
}

export interface BookingDogLineItem {
  dogId?: number;
  dogName: string;
  breed: string;
  size: DogSize;
  weightLbs: number;
  coatType: string;
  notes: string;
  serviceId: number;
  serviceName: string;
  addonIds: number[];
  addonNames: string[];
  durationMinutes: number;
  subtotalCents: number;
}

export interface BookingRecord {
  id: number;
  bookingCode: string;
  clientId: number;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  appointmentDate: string;
  appointmentTime: string;
  totalDurationMinutes: number;
  status: BookingStatus;
  recurrence: RecurrenceCadence;
  nextOccurrenceDate: string;
  paymentGateway: PaymentGatewayId;
  paymentStatus: string;
  totalCents: number;
  items: BookingDogLineItem[];
  notes: string;
  groomerNotes: string;
  reminderSent: boolean;
  smsConfirmationSent: boolean;
  createdAt: string;
}
