export type ThemeId =
  | 'nordic-linen'
  | 'atelier-noir'
  | 'coastal-boardwalk'
  | 'botanical-conservatory'
  | 'metro-utility'
  | 'neon-lagoon'
  | 'desert-sunset'
  | 'paper-press';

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
  | 'ach'
  // Always offered: the client pays at the studio, and the staff marks it paid.
  | 'pay_at_studio';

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
  // Only the providers the app can really call. Resend for email, Twilio for SMS.
  emailProvider: 'resend';
  fromEmail: string;
  fromName: string;
  smsProvider: 'twilio';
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

/**
 * When the studio takes the money.
 * - pay_now: take a deposit or the full total at booking.
 * - authorize: hold the full total at booking and charge it at pickup.
 * - pay_at_pickup: take nothing at booking, charge the full total at pickup.
 */
export type PaymentTiming = 'pay_now' | 'authorize' | 'pay_at_pickup';

export interface PaymentConfig {
  /** Share taken at booking when paymentTiming is 'pay_now'. 0 means full. */
  depositPercent: number;
  paymentTiming: PaymentTiming;
  gateways: Record<PaymentGatewayId, GatewaySetting>;
}

/** What the client does at booking, worked out from the studio settings. */
export interface ChargePlan {
  timing: PaymentTiming;
  mode: 'none' | 'deposit' | 'full' | 'authorize';
  /** Money taken now, or held when mode is 'authorize'. */
  amountCents: number;
  depositPercent: number;
  /** One sentence the client can read. */
  note: string;
  /** False when the chosen method cannot hold money for pickup. */
  holdsFunds: boolean;
}

/**
 * The studio subscribes to a private calendar feed in Google Calendar or
 * Outlook. feedToken is the unguessable part of the feed address.
 */
export interface CalendarSyncConfig {
  feedToken: string;
  includeClientNotes: boolean;
}

/**
 * The slim settings object sent to public pages. Internal configuration
 * (payments, messaging, calendar sync) never leaves the server.
 */
export type PublicSiteSettings = Pick<
  SiteSettingsData,
  | 'id'
  | 'businessName'
  | 'tagline'
  | 'logoUrl'
  | 'phone'
  | 'email'
  | 'address'
  | 'timezone'
  | 'currency'
  | 'cancellationWindowHours'
  | 'slotIntervalMinutes'
  | 'activeThemeId'
  | 'operatingHours'
  | 'analyticsConfig'
  | 'calendarSyncConfig'
> & {
  /** Public Turnstile key. Empty when the studio has no bot check. */
  turnstileSiteKey?: string;
};

export type AdminLogoFont = 'display' | 'sans' | 'serif' | 'mono';

/** White-label settings for the admin console. */
export interface AdminBranding {
  panelName: string;
  logoMode: 'text' | 'image';
  logoText: string;
  logoImageUrl: string;
  logoFont: AdminLogoFont;
  accentColor: string;
  supportEmail: string;
  supportUrl: string;
  footerNote: string;
}

/**
 * What the studio does when a client does not come, or cancels too late.
 * - keep_deposit: the deposit already taken stays with the studio.
 * - charge_percent: take this share of the visit total, up to any hold.
 * - charge_hold: capture the hold that is already on the card.
 */
export interface NoShowConfig {
  enabled: boolean;
  feeMode: 'keep_deposit' | 'charge_percent' | 'charge_hold';
  feePercent: number;
  lateCancelKeepsDeposit: boolean;
  policyNote: string;
}

/** Tax on prices and invoices. The booking total always includes tax. */
export interface TaxConfig {
  enabled: boolean;
  label: string;
  ratePercent: number;
  /** True: the listed price already holds tax. False: tax is added at booking. */
  pricesIncludeTax: boolean;
  taxNumber: string;
}

/** Prepaid packs, gift cards and studio credit. */
export interface CreditsConfig {
  enabled: boolean;
  allowGiftCards: boolean;
  expiryMonths: number;
}

/** Asking the client for a review after the visit. */
export interface ReviewsConfig {
  enabled: boolean;
  delayHours: number;
  askByEmail: boolean;
  askBySms: boolean;
  autoPublish: boolean;
  /** A review below this star count waits for the studio to publish it. */
  minRatingToPublish: number;
}

/** Owner alerts, sent by email. */
export interface AlertConfig {
  enabled: boolean;
  email: string;
  onPaymentFailure: boolean;
  onWebhookFailure: boolean;
  onErrorSpike: boolean;
  errorThresholdPerHour: number;
  dailyDigest: boolean;
}

/** The client page with every visit, receipt and dog. */
export interface ClientAccountConfig {
  enabled: boolean;
  /** Minutes a sign-in link stays valid. */
  linkExpiryMinutes: number;
  allowRebook: boolean;
}

/** The licence for this install. Checked offline against a signed key. */
export interface LicenceConfig {
  key: string;
  status: 'unlicensed' | 'valid' | 'invalid' | 'expired';
  /** The studio name and plan written in the key. */
  licensee: string;
  plan: string;
  expiresAt: string | null;
  checkedAt: string | null;
  updateUrl: string;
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
  adminBranding: AdminBranding;
  noShowConfig: NoShowConfig;
  taxConfig: TaxConfig;
  creditsConfig: CreditsConfig;
  reviewsConfig: ReviewsConfig;
  alertConfig: AlertConfig;
  clientAccountConfig: ClientAccountConfig;
  licenceConfig: LicenceConfig;
}

/** A prepaid pack, a gift card or hand-added credit. */
export interface CreditPurchase {
  id: number;
  code: string;
  kind: 'pack' | 'gift_card' | 'credit';
  label: string;
  clientId: number | null;
  buyerName: string;
  buyerEmail: string;
  recipientName: string;
  recipientEmail: string;
  message: string;
  amountCents: number;
  balanceCents: number;
  sessionsTotal: number;
  sessionsUsed: number;
  paymentGateway: string;
  paymentStatus: string;
  expiresAt: string | null;
  createdAt: string;
}

/** A review left after a visit. */
export interface ReviewItem {
  id: number;
  bookingCode: string;
  authorName: string;
  dogName: string;
  rating: number;
  body: string;
  published: boolean;
  submittedAt: string | null;
  createdAt: string;
}

/** A client waiting for an earlier slot. */
export interface WaitlistEntry {
  id: number;
  clientName: string;
  email: string;
  phone: string;
  serviceName: string;
  preferredDate: string;
  preferredTime: string;
  notes: string;
  status: 'waiting' | 'offered' | 'filled' | 'closed';
  createdAt: string;
}

/** A calendar the owner already keeps, read as a private iCal address. */
export interface BusyCalendar {
  id: number;
  label: string;
  active: boolean;
  lastFetchedAt: string | null;
  lastError: string;
  eventCount: number;
}

/** A code that takes money off a visit. */
export interface PromoCodeItem {
  id: number;
  code: string;
  label: string;
  kind: 'percent' | 'amount';
  value: number;
  minTotalCents: number;
  startsAt: string | null;
  endsAt: string | null;
  maxUses: number;
  uses: number;
  audience: 'all' | 'new_clients';
  active: boolean;
}

/** A before or after photo for one dog on one visit. */
export interface BookingPhotoItem {
  id: number;
  bookingCode: string;
  dogName: string;
  kind: 'before' | 'after';
  url: string;
  note: string;
  shared: boolean;
  createdAt: string;
}

/** A groomer. */
export interface StaffMember {
  id: number;
  name: string;
  email: string;
  phone: string;
  colorHex: string;
  notes: string;
  commissionPercent: number;
  active: boolean;
}

// Puck page data, stored as JSON in the cms_pages.blocks column.
export interface PuckNode {
  type: string;
  props: Record<string, unknown> & { id: string };
}

export interface PuckPageData {
  root: { props?: Record<string, unknown> };
  content: PuckNode[];
  zones?: Record<string, PuckNode[]>;
}

// Legacy block format, kept only to migrate pages saved before the Puck switch.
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
  blocks: PuckPageData;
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
  amountPaidCents: number;
  amountAuthorizedCents: number;
  refundedCents: number;
  paymentReference: string;
  cancelReason: string;
  cancelledBy: string;
  taxCents: number;
  creditAppliedCents: number;
  promoCode: string;
  discountCents: number;
  staffId: number | null;
  noShow: boolean;
  noShowFeeCents: number;
  items: BookingDogLineItem[];
  notes: string;
  groomerNotes: string;
  reminderSent: boolean;
  smsConfirmationSent: boolean;
  createdAt: string;
}
