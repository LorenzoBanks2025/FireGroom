import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  blogPosts,
  bookings,
  clients,
  cmsPages,
  dogs,
  notificationLogs,
  services,
  siteSettings,
} from './schema.ts';
import { PUCK_SEED_PAGE_LIST } from './puck-pages.ts';
import { DEFAULT_ADMIN_BRANDING } from '../lib/branding.ts';
import { ensureIndexes } from './indexes.ts';

let seedPromise: Promise<void> | null = null;

function isoDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = ensureIndexes()
    .then(runSeed)
    .catch((err) => {
      seedPromise = null;
      throw err;
    });
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const [{ value }] = await db.select({ value: count() }).from(siteSettings);
  if (value > 0) return;

  // 1. Site Settings
  await db.insert(siteSettings).values({
    businessName: 'FireGroom Atelier',
    tagline: 'Calm, breed-specific canine grooming in Portland.',
    logoUrl: '',
    phone: '(503) 555-0194',
    email: 'hello@firegroom.studio',
    address: '1428 NW Flanders St, Portland, OR 97209',
    timezone: 'America/Los_Angeles',
    currency: 'USD',
    cancellationWindowHours: 24,
    slotIntervalMinutes: 60,
    activeThemeId: 'nordic-linen',
    adminBranding: DEFAULT_ADMIN_BRANDING,
    operatingHours: [
      { day: 0, label: 'Sunday', open: '10:00', close: '16:00', closed: true },
      { day: 1, label: 'Monday', open: '08:30', close: '17:30', closed: false },
      { day: 2, label: 'Tuesday', open: '08:30', close: '18:00', closed: false },
      { day: 3, label: 'Wednesday', open: '08:30', close: '18:00', closed: false },
      { day: 4, label: 'Thursday', open: '08:30', close: '18:30', closed: false },
      { day: 5, label: 'Friday', open: '08:30', close: '18:00', closed: false },
      { day: 6, label: 'Saturday', open: '09:00', close: '17:00', closed: false },
    ],
    seoConfig: {
      titleTemplate: '%s | FireGroom Atelier',
      defaultDescription:
        'Low-stress, one-on-one canine grooming studio offering breed cuts, botanical baths, and online multi-dog booking.',
      ogTitle: 'FireGroom Atelier — Calm Canine Grooming Studio',
      ogDescription:
        'Book single or multi-dog grooming appointments online with transparent breed-size pricing.',
      ogImage: '/images/hero_grooming_salon_1797009465831.jpg',
      canonicalUrl: 'https://firegroom.studio',
      robotsIndex: true,
    },
    analyticsConfig: {
      // Empty until the studio adds its own tag IDs.
      gaMeasurementId: '',
      gaEnabled: false,
      gaAnonymizeIp: true,
      fbPixelId: '',
      fbPixelEnabled: false,
      trackPageView: true,
      trackInitiateCheckout: true,
      trackSchedule: true,
    },
    messagingConfig: {
      emailProvider: 'resend',
      fromEmail: 'concierge@firegroom.studio',
      fromName: 'FireGroom Atelier',
      smsProvider: 'twilio',
      smsFromNumber: '+15035550100',
      sendSmsOnBookingConfirm: true,
      sendEmailOnBookingConfirm: true,
      autoReminderEnabled: true,
      reminderLeadHours: 24,
      confirmSmsTemplate:
        'FireGroom confirmed for {{dogs}} on {{date}} at {{time}}. Code: {{code}}. Manage online anytime.',
      reminderSmsTemplate:
        'Reminder: {{dogs}} visits FireGroom tomorrow ({{date}}) at {{time}}. Reply HELP or manage with code {{code}}.',
      confirmEmailSubject: 'Your FireGroom Appointment Is Confirmed ({{code}})',
    },
    paymentConfig: {
      // When the money is taken: 'pay_now' (deposit or full), 'authorize'
      // (hold the full total and charge it at pickup) or 'pay_at_pickup'.
      paymentTiming: 'pay_now',
      // 0 charges the full total at booking. 1-99 takes that share now.
      depositPercent: 0,
      gateways: {
        stripe: {
          enabled: true,
          label: 'Credit / Debit Card (Stripe)',
          mode: 'live',
          accountHandle: '',
          instructions: 'Pay now by card. Apple Pay and Google Pay appear in checkout.',
        },
        // Every method below is a hosted checkout: the client pays on the
        // provider page at booking. Turn on only the ones the studio uses and
        // save the provider keys under API Keys & Secrets.
        paypal: {
          enabled: false,
          label: 'PayPal',
          mode: 'live',
          accountHandle: '',
          instructions: 'Pay now with PayPal. The booking is held while you pay.',
        },
        venmo: {
          enabled: false,
          label: 'Venmo',
          mode: 'live',
          accountHandle: '',
          instructions: 'Pay now with Venmo. Venmo runs inside the PayPal checkout.',
        },
        cashapp: {
          enabled: false,
          label: 'Cash App Pay',
          mode: 'live',
          accountHandle: '',
          instructions: 'Pay now with Cash App. Card also shows on the Square page.',
        },
        authorize_net: {
          enabled: false,
          label: 'Card (Authorize.net)',
          mode: 'live',
          accountHandle: '',
          instructions: 'Pay now by card on the secure Authorize.net page.',
        },
        ach: {
          enabled: false,
          label: 'Bank transfer (ACH)',
          mode: 'live',
          accountHandle: '',
          instructions: 'Pay now from your bank account. Approval is instant.',
        },
      },
    },
    calendarSyncConfig: {
      // The studio creates the feed link in the admin panel when it wants one.
      feedToken: '',
      includeClientNotes: false,
    },
    // A missed visit keeps the deposit the client already paid.
    noShowConfig: {
      enabled: false,
      feeMode: 'keep_deposit',
      feePercent: 50,
      lateCancelKeepsDeposit: true,
      policyNote: '',
    },
    taxConfig: {
      enabled: false,
      label: 'Sales tax',
      ratePercent: 0,
      pricesIncludeTax: true,
      taxNumber: '',
    },
    creditsConfig: { enabled: false, allowGiftCards: false, expiryMonths: 12 },
    reviewsConfig: {
      enabled: false,
      delayHours: 24,
      askByEmail: true,
      askBySms: false,
      autoPublish: true,
      minRatingToPublish: 4,
    },
    alertConfig: {
      enabled: false,
      email: '',
      onPaymentFailure: true,
      onWebhookFailure: true,
      onErrorSpike: true,
      errorThresholdPerHour: 10,
      dailyDigest: false,
    },
    clientAccountConfig: { enabled: true, linkExpiryMinutes: 30, allowRebook: true },
    licenceConfig: {
      key: '',
      status: 'unlicensed',
      licensee: '',
      plan: '',
      expiresAt: null,
      checkedAt: null,
      updateUrl: '',
    },
  });

  // 2. Services & Add-ons
  const insertedServices = await db
    .insert(services)
    .values([
      {
        slug: 'botanical-bath-brush',
        name: 'Botanical Bath & Brush',
        category: 'package',
        description:
          'Deep-clean hydro-massage bath with oat & chamomile shampoo, velocity blow-dry, nail trim, ear cleanse, and 20-minute brush-out.',
        durationMinutes: 60,
        priceSmall: 6500,
        priceMedium: 8000,
        priceLarge: 9500,
        priceXl: 11500,
        features: [
          'Double oat & aloe botanical wash',
          'Fluff blow-dry & undercoat brush-out',
          'Rotary nail trim & paw pad balm',
          'Gentle botanical ear cleaning',
        ],
        imageUrl: '/images/service_bath_brush_1797009466146.jpg',
        popular: false,
        active: true,
        sortOrder: 1,
      },
      {
        slug: 'signature-full-groom',
        name: 'Signature Full Groom',
        category: 'package',
        description:
          'Our flagship one-on-one grooming session including full bath, conditioning mask, custom breed or teddy-bear hand scissoring, and sanitary tidy.',
        durationMinutes: 90,
        priceSmall: 9500,
        priceMedium: 11500,
        priceLarge: 14000,
        priceXl: 16500,
        features: [
          'Everything in Botanical Bath & Brush',
          'Custom breed-standard or hand-scissored cut',
          'Face, feet & sanitary precision tidy',
          'Blueberry facial & shea paw butter',
        ],
        imageUrl: '/images/service_breed_cut_1797009465249.jpg',
        popular: true,
        active: true,
        sortOrder: 2,
      },
      {
        slug: 'deshedding-coat-therapy',
        name: 'De-Shedding Coat Therapy',
        category: 'package',
        description:
          'Targeted undercoat release for Huskies, Shepherds, Retrievers, and Corgis that reduces seasonal shedding by up to 80%.',
        durationMinutes: 90,
        priceSmall: 8500,
        priceMedium: 10500,
        priceLarge: 13000,
        priceXl: 15500,
        features: [
          'Omega-3 coat-release conditioner soak',
          'High-velocity warm air blowout',
          'Carding & fine undercoat rake',
          'Nail buffing & paw tidy',
        ],
        imageUrl: '/images/hero_grooming_salon_1797009465831.jpg',
        popular: false,
        active: true,
        sortOrder: 3,
      },
      {
        slug: 'puppy-first-groom',
        name: 'Puppy First Intro Groom',
        category: 'package',
        description:
          'Confidence-building 45-minute session for puppies under 6 months introducing warm water, dryer hum, clippers, and gentle face trim.',
        durationMinutes: 45,
        priceSmall: 5000,
        priceMedium: 5500,
        priceLarge: 6500,
        priceXl: 7500,
        features: [
          'Fear-free bath & quiet towel dry',
          'Eye corner, paw & sanitary neatening',
          'Nail tip buffing & positive reinforcement',
          'Take-home brushing guide for owners',
        ],
        imageUrl: '/images/about_groomer_portrait_1797009465588.jpg',
        popular: false,
        active: true,
        sortOrder: 4,
      },
      {
        slug: 'blueberry-facial-teeth',
        name: 'Blueberry Facial & Enzymatic Brushing',
        category: 'addon',
        description:
          'Tear-stain brightening blueberry massage paired with veterinary enzymatic mint gel toothbrushing.',
        durationMinutes: 15,
        priceSmall: 2200,
        priceMedium: 2200,
        priceLarge: 2500,
        priceXl: 2500,
        features: ['Enzymatic breath gel', 'Tear-stain soothing massage'],
        imageUrl: '/images/blog_coat_care_1797009465546.jpg',
        popular: false,
        active: true,
        sortOrder: 5,
      },
      {
        slug: 'dematting-silk-wrap',
        name: 'Dematting & Silk Coat Mask',
        category: 'addon',
        description:
          'Extended gentle detangling with silk-protein conditioner for curly or doodle coats.',
        durationMinutes: 30,
        priceSmall: 3000,
        priceMedium: 3500,
        priceLarge: 4500,
        priceXl: 5500,
        features: ['Silk-protein slip mist', 'Zero-rush knot release'],
        imageUrl: '/images/blog_coat_care_1797009465546.jpg',
        popular: false,
        active: true,
        sortOrder: 6,
      },
      {
        slug: 'paw-nose-spa',
        name: 'Organic Paw & Nose Balm Ritual',
        category: 'addon',
        description:
          'Warm towel paw soak and beeswax-calendula balm massage for cracked pads.',
        durationMinutes: 15,
        priceSmall: 1800,
        priceMedium: 1800,
        priceLarge: 1800,
        priceXl: 2000,
        features: ['Warm chamomile soak', 'Calendula pad salve'],
        imageUrl: '/images/blog_coat_care_1797009465546.jpg',
        popular: false,
        active: true,
        sortOrder: 7,
      },
    ])
    .returning();

  // 3. CMS Pages (Puck data)
  await db.insert(cmsPages).values(PUCK_SEED_PAGE_LIST);

  // 4. Blog Posts
  await db.insert(blogPosts).values([
    {
      slug: 'winter-coat-care-between-grooms',
      title: 'How to Prevent Friction Matting on Double Coats and Doodles',
      excerpt:
        'A 5-minute weekly line-brushing routine keeps harness friction zones tangle-free between four-week studio appointments.',
      content:
        '### Why Harness Areas Mat First\n\nFriction from winter raincoats and daily harnesses compresses loose undercoat fibers right behind the ears, collar line, and front elbows. Once moisture hits compressed fur, tangles tighten within 48 hours.\n\n### The 3-Step Line-Brushing Method\n\n1. **Mist lightly** with a conditioning detangling spray before touching the coat.\n2. **Part the hair** horizontally with your non-dominant hand so you can see the skin.\n3. **Brush outward** from skin to tip with a long-pin slicker, then confirm zero snags with a stainless greyhound comb.\n\n### When to Book a Coat Therapy Add-On\n\nIf a comb catches near the skin, avoid bathing at home—water shrinks knots further. Book our **Dematting & Silk Coat Mask** so we can slip the tangles out gently with silk-protein conditioner.',
      category: 'Coat Care',
      author: 'Claire Sato, Master Groomer',
      coverImage: '/images/blog_coat_care_1797009465546.jpg',
      readTimeMinutes: 4,
      published: true,
    },
    {
      slug: 'preparing-puppies-for-their-first-groom',
      title: 'Preparing Your Puppy for a Calm First Salon Visit',
      excerpt:
        'Three gentle exercises you can practice at home at 12 weeks so baths, nail trims, and dryers feel completely routine.',
      content:
        '### Start Before the First Full Haircut\n\nWaiting until six months for a full haircut often means a puppy’s first salon memory involves two hours of unfamiliar dryers and clippers. Instead, schedule a short **Puppy First Intro Groom** around 14–16 weeks.\n\n### Three Home Habits That Help\n\n- **Paw & Toe Handling**: Hold each paw gently for three seconds while offering high-value treats.\n- **Spoon-to-Face Desensitizing**: Lightly touch the bridge of the muzzle with a cool metal spoon to mimic scissor safety.\n- **Warm Dryer Hum**: Run a hairdryer on low across the room while playing calmly.',
      category: 'Puppy Training',
      author: 'Devon Brooks, Fear-Free Stylist',
      coverImage: '/images/about_groomer_portrait_1797009465588.jpg',
      readTimeMinutes: 3,
      published: true,
    },
    {
      slug: 'seasonal-deshedding-guide-double-coats',
      title: 'Why You Should Never Shave a Double-Coated Dog in Summer',
      excerpt:
        'Double coats act as natural thermal insulation. Here is how velocity blowouts cool your dog without damaging regrowth.',
      content:
        '### How Guard Hairs and Undercoat Work\n\nGolden Retrievers, Huskies, and Australian Shepherds rely on airy guard hairs to reflect UV rays and trap a cool pocket of air near the skin. Shaving removes that protective barrier and can cause permanent "clipper alopecia" where patchy undercoat outgrows guard hair.\n\n### The Healthy Alternative\n\nOur **De-Shedding Coat Therapy** uses warm omega-rich soaking and high-velocity air to release trapped dead undercoat safely, restoring full airflow across the skin.',
      category: 'Coat Science',
      author: 'Claire Sato, Master Groomer',
      coverImage: '/images/service_bath_brush_1797009466146.jpg',
      readTimeMinutes: 5,
      published: true,
    },
  ]);

  // 5. Clients & Dogs
  const insertedClients = await db
    .insert(clients)
    .values([
      {
        fullName: 'Hannah Mercer',
        email: 'hannah.mercer@example.com',
        phone: '(503) 555-0142',
        notes: 'Prefers morning slots before 11am; pays via Stripe.',
        smsOptIn: true,
      },
      {
        fullName: 'Marcus Vance',
        email: 'marcus.vance@example.com',
        phone: '(503) 555-0188',
        notes: 'Multi-dog household. Always books Atlas and Pip together.',
        smsOptIn: true,
      },
      {
        fullName: 'Priya Nair',
        email: 'priya.nair@example.com',
        phone: '(503) 555-0167',
        notes: 'Sensitive skin formula only; unscented oat shampoo.',
        smsOptIn: true,
      },
      {
        fullName: 'Elena Rostova',
        email: 'elena.rostova@example.com',
        phone: '(503) 555-0123',
        notes: 'Recurring every 4 weeks on Thursdays.',
        smsOptIn: true,
      },
      {
        fullName: 'Liam O’Connor',
        email: 'liam.oconnor@example.com',
        phone: '(503) 555-0199',
        notes: 'New puppy client; gentle transition.',
        smsOptIn: true,
      },
    ])
    .returning();

  const insertedDogs = await db
    .insert(dogs)
    .values([
      {
        clientId: insertedClients[0].id,
        name: 'Barnaby',
        breed: 'Mini Goldendoodle',
        size: 'medium',
        weightLbs: 32,
        coatType: 'Curly Fleece',
        vaccinated: true,
        notes: '1/2 inch teddy bear trim on body, round muzzle.',
      },
      {
        clientId: insertedClients[1].id,
        name: 'Atlas',
        breed: 'Bernese Mountain Dog',
        size: 'xl',
        weightLbs: 98,
        coatType: 'Heavy Double Coat',
        vaccinated: true,
        notes: 'Needs extra conditioning on feathering; loves belly rubs.',
      },
      {
        clientId: insertedClients[1].id,
        name: 'Pip',
        breed: 'Pembroke Welsh Corgi',
        size: 'medium',
        weightLbs: 27,
        coatType: 'Double Coat',
        vaccinated: true,
        notes: 'Neat peach-pant trim only; shy around rotary dremel.',
      },
      {
        clientId: insertedClients[2].id,
        name: 'Mochi',
        breed: 'Bichon Frise',
        size: 'small',
        weightLbs: 14,
        coatType: 'Curly Plush',
        vaccinated: true,
        notes: 'Round Bichon head, hand-scissored legs.',
      },
      {
        clientId: insertedClients[3].id,
        name: 'Soren',
        breed: 'Australian Shepherd',
        size: 'large',
        weightLbs: 54,
        coatType: 'Double Coat',
        vaccinated: true,
        notes: 'Sanitary trim + paw pads neatened.',
      },
      {
        clientId: insertedClients[4].id,
        name: 'Clover',
        breed: 'Cavalier King Charles',
        size: 'small',
        weightLbs: 12,
        coatType: 'Silky',
        vaccinated: true,
        notes: 'Puppy intro — extra treats during blow dry.',
      },
    ])
    .returning();

  // 6. Bookings (past, today, and upcoming for rich Revenue & Calendar views)
  const svcBath = insertedServices[0];
  const svcFull = insertedServices[1];
  const svcDeshed = insertedServices[2];
  const svcPuppy = insertedServices[3];

  const today = isoDateOffset(0);
  const tomorrow = isoDateOffset(1);

  const insertedBookings = await db
    .insert(bookings)
    .values([
      {
        bookingCode: 'FG-1041',
        clientId: insertedClients[0].id,
        appointmentDate: today,
        appointmentTime: '09:30',
        totalDurationMinutes: 90,
        status: 'completed',
        recurrence: 'every_4_weeks',
        nextOccurrenceDate: isoDateOffset(28),
        paymentGateway: 'stripe',
        paymentStatus: 'paid',
        totalCents: 11500,
        items: [
          {
            dogId: insertedDogs[0].id,
            dogName: 'Barnaby',
            breed: 'Mini Goldendoodle',
            size: 'medium',
            weightLbs: 32,
            coatType: 'Curly Fleece',
            notes: '1/2 inch teddy trim',
            serviceId: svcFull.id,
            serviceName: svcFull.name,
            addonIds: [],
            addonNames: [],
            durationMinutes: 90,
            subtotalCents: 11500,
          },
        ],
        notes: 'Use quiet dryer nozzle around ears.',
        groomerNotes: 'Coat looked great; minimal tangles behind harness.',
        reminderSent: true,
        smsConfirmationSent: true,
      },
      {
        bookingCode: 'FG-1042',
        clientId: insertedClients[1].id,
        appointmentDate: today,
        appointmentTime: '11:30',
        totalDurationMinutes: 180,
        status: 'confirmed',
        recurrence: 'monthly',
        nextOccurrenceDate: isoDateOffset(30),
        paymentGateway: 'venmo',
        paymentStatus: 'paid',
        totalCents: 23400, // (15500 + 10500) * 0.90 = 23400
        items: [
          {
            dogId: insertedDogs[1].id,
            dogName: 'Atlas',
            breed: 'Bernese Mountain Dog',
            size: 'xl',
            weightLbs: 98,
            coatType: 'Heavy Double Coat',
            notes: 'Full deshed blowout',
            serviceId: svcDeshed.id,
            serviceName: svcDeshed.name,
            addonIds: [],
            addonNames: [],
            durationMinutes: 90,
            subtotalCents: 15500,
          },
          {
            dogId: insertedDogs[2].id,
            dogName: 'Pip',
            breed: 'Pembroke Welsh Corgi',
            size: 'medium',
            weightLbs: 27,
            coatType: 'Double Coat',
            notes: 'Clipper nails instead of rotary',
            serviceId: svcDeshed.id,
            serviceName: svcDeshed.name,
            addonIds: [],
            addonNames: [],
            durationMinutes: 90,
            subtotalCents: 10500,
          },
        ],
        notes: 'Both dogs arriving together at 11:30am.',
        groomerNotes: 'Assigned two hydraulic tables side-by-side.',
        reminderSent: true,
        smsConfirmationSent: true,
      },
      {
        bookingCode: 'FG-1043',
        clientId: insertedClients[2].id,
        appointmentDate: today,
        appointmentTime: '14:30',
        totalDurationMinutes: 105,
        status: 'in_grooming',
        recurrence: 'biweekly',
        nextOccurrenceDate: isoDateOffset(14),
        paymentGateway: 'paypal',
        paymentStatus: 'paid',
        totalCents: 11700,
        items: [
          {
            dogId: insertedDogs[3].id,
            dogName: 'Mochi',
            breed: 'Bichon Frise',
            size: 'small',
            weightLbs: 14,
            coatType: 'Curly Plush',
            notes: 'Unscented oat wash',
            serviceId: svcFull.id,
            serviceName: svcFull.name,
            addonIds: [insertedServices[4].id],
            addonNames: [insertedServices[4].name],
            durationMinutes: 105,
            subtotalCents: 11700,
          },
        ],
        notes: 'Owner picking up at 4:15pm.',
        groomerNotes: 'Blueberry facial completed, currently scissoring legs.',
        reminderSent: true,
        smsConfirmationSent: true,
      },
      {
        bookingCode: 'FG-1044',
        clientId: insertedClients[3].id,
        appointmentDate: tomorrow,
        appointmentTime: '10:30',
        totalDurationMinutes: 60,
        status: 'confirmed',
        recurrence: 'every_4_weeks',
        nextOccurrenceDate: isoDateOffset(29),
        paymentGateway: 'stripe',
        paymentStatus: 'paid',
        totalCents: 9500,
        items: [
          {
            dogId: insertedDogs[4].id,
            dogName: 'Soren',
            breed: 'Australian Shepherd',
            size: 'large',
            weightLbs: 54,
            coatType: 'Double Coat',
            notes: 'Trim feathering lightly',
            serviceId: svcBath.id,
            serviceName: svcBath.name,
            addonIds: [],
            addonNames: [],
            durationMinutes: 60,
            subtotalCents: 9500,
          },
        ],
        notes: '',
        groomerNotes: 'Reminder scheduled 24h before arrival.',
        reminderSent: false,
        smsConfirmationSent: true,
      },
      {
        bookingCode: 'FG-1045',
        clientId: insertedClients[4].id,
        appointmentDate: isoDateOffset(3),
        appointmentTime: '13:30',
        totalDurationMinutes: 45,
        status: 'confirmed',
        recurrence: 'none',
        nextOccurrenceDate: '',
        paymentGateway: 'cashapp',
        paymentStatus: 'deposit_paid',
        totalCents: 5000,
        items: [
          {
            dogId: insertedDogs[5].id,
            dogName: 'Clover',
            breed: 'Cavalier King Charles',
            size: 'small',
            weightLbs: 12,
            coatType: 'Silky',
            notes: 'First salon visit',
            serviceId: svcPuppy.id,
            serviceName: svcPuppy.name,
            addonIds: [],
            addonNames: [],
            durationMinutes: 45,
            subtotalCents: 5000,
          },
        ],
        notes: 'Bringing turkey training treats.',
        groomerNotes: '',
        reminderSent: false,
        smsConfirmationSent: true,
      },
      {
        bookingCode: 'FG-1038',
        clientId: insertedClients[0].id,
        appointmentDate: isoDateOffset(-7),
        appointmentTime: '09:30',
        totalDurationMinutes: 90,
        status: 'completed',
        recurrence: 'every_4_weeks',
        nextOccurrenceDate: today,
        paymentGateway: 'stripe',
        paymentStatus: 'paid',
        totalCents: 11500,
        items: [
          {
            dogId: insertedDogs[0].id,
            dogName: 'Barnaby',
            breed: 'Mini Goldendoodle',
            size: 'medium',
            weightLbs: 32,
            coatType: 'Curly Fleece',
            notes: '',
            serviceId: svcFull.id,
            serviceName: svcFull.name,
            addonIds: [],
            addonNames: [],
            durationMinutes: 90,
            subtotalCents: 11500,
          },
        ],
        notes: '',
        groomerNotes: 'Very relaxed on table.',
        reminderSent: true,
        smsConfirmationSent: true,
      },
      {
        bookingCode: 'FG-1035',
        clientId: insertedClients[3].id,
        appointmentDate: isoDateOffset(-14),
        appointmentTime: '14:30',
        totalDurationMinutes: 90,
        status: 'completed',
        recurrence: 'none',
        nextOccurrenceDate: '',
        paymentGateway: 'ach',
        paymentStatus: 'paid',
        totalCents: 14000,
        items: [
          {
            dogId: insertedDogs[4].id,
            dogName: 'Soren',
            breed: 'Australian Shepherd',
            size: 'large',
            weightLbs: 54,
            coatType: 'Double Coat',
            notes: '',
            serviceId: svcFull.id,
            serviceName: svcFull.name,
            addonIds: [],
            addonNames: [],
            durationMinutes: 90,
            subtotalCents: 14000,
          },
        ],
        notes: '',
        groomerNotes: 'Completed full coat tidy.',
        reminderSent: true,
        smsConfirmationSent: true,
      },
    ])
    .returning();

  // 7. Initial Notification Logs
  await db.insert(notificationLogs).values([
    {
      bookingId: insertedBookings[0].id,
      channel: 'sms',
      type: 'booking_confirmation',
      recipient: '(503) 555-0142',
      subjectOrPreview:
        'FireGroom confirmed for Barnaby on today at 09:30. Code: FG-1041.',
      status: 'sent',
    },
    {
      bookingId: insertedBookings[1].id,
      channel: 'sms',
      type: 'reminder',
      recipient: '(503) 555-0188',
      subjectOrPreview:
        'Reminder: Atlas & Pip visit FireGroom today at 11:30. Code: FG-1042.',
      status: 'sent',
    },
    {
      bookingId: insertedBookings[2].id,
      channel: 'email',
      type: 'booking_confirmation',
      recipient: 'priya.nair@example.com',
      subjectOrPreview: 'Your FireGroom Appointment Is Confirmed (FG-1043)',
      status: 'sent',
    },
  ]);
}
