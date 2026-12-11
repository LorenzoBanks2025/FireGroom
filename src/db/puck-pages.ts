import type { PuckPageData } from '../lib/types.ts';
import { puckNode } from '../lib/puck/data.ts';

/**
 * Default Puck pages shipped with a fresh install.
 * Keep in sync with src/lib/puck/config.tsx (component names and props).
 */

const home: PuckPageData = {
  root: { props: {} },
  content: [
    puckNode(
      'Hero',
      {
        eyebrow: 'Calm canine grooming · Portland',
        highlight: '10% multi-dog household discount',
        heading: 'Unhurried grooming tailored to your dog’s coat and temperament.',
        subheading:
          'Cage-free, one-on-one appointments in Portland. Book single or multi-dog visits online with instant SMS confirmation and clear breed-size pricing.',
        ctaLabel: 'Book an Appointment',
        ctaHref: '/booking',
        imageUrl: '/images/hero_grooming_salon_1797009465831.jpg',
        imageAlt: 'Groomer caring for a dog in a calm studio',
      },
      'home-hero',
    ),
    puckNode(
      'Marquee',
      {
        text: 'Book online · Calm handling · Multi-dog visits · Coat notes every visit',
        note: 'Same-week openings this week',
        ctaLabel: 'Reserve a slot',
        ctaHref: '/booking',
      },
      'home-marquee',
    ),
    puckNode(
      'Stats',
      {
        eyebrow: 'By the numbers',
        heading: 'A small studio with steady hands.',
        items: [
          { value: '1,400+', label: 'Grooming visits since 2021' },
          { value: '3', label: 'Dogs on the floor at once' },
          { value: '10%', label: 'Multi-dog household discount' },
          { value: '24h', label: 'Reminder window before arrival' },
        ],
      },
      'home-stats',
    ),
    puckNode(
      'FeatureGrid',
      {
        eyebrow: 'Studio standards',
        heading: 'Designed around calm handling and transparent care',
        subheading:
          'Every visit includes unhurried prep, botanical formulations, and direct groomer notes.',
        items: [
          {
            title: '01. Cage-Free Studio Flow',
            description:
              'Dogs stay with one dedicated stylist from check-in to pickup—no stacked drying cages or loud kennel rooms.',
            meta: '90-min dedicated slots',
          },
          {
            title: '02. Multi-Dog & Recurring Savings',
            description:
              'Book two or more dogs in one trip for an automatic 10% household discount, or set a 4-week recurring cadence.',
            meta: '10% multi-dog discount',
          },
          {
            title: '03. Instant SMS & Calendar Sync',
            description:
              'Receive live SMS arrival updates and sync appointments straight to Google Calendar or Outlook.',
            meta: '24h smart reminders',
          },
        ],
      },
      'home-features',
    ),
    puckNode(
      'PricingShowcase',
      {
        eyebrow: 'Packages',
        heading: 'Transparent packages by coat and weight',
        subheading: 'Select your dog’s size tier to preview exact rates before you book.',
        ctaLabel: 'View Full Pricing Matrix',
        ctaHref: '/pricing',
      },
      'home-pricing',
    ),
    puckNode(
      'Testimonials',
      {
        eyebrow: 'Reviews',
        heading: 'Trusted by 1,400+ Portland dog households',
        subheading: 'Verified reviews from recurring studio clients.',
        items: [
          {
            title: 'Hannah & Oliver Mercer — Pearl District',
            description:
              'Our anxious rescue Golden used to tremble at old salons. After switching to FireGroom’s morning solo slot, he trots straight to the oak table.',
            meta: 'Mini Goldendoodle · Every 4 Weeks',
          },
          {
            title: 'Marcus Vance — Laurelhurst',
            description:
              'Booking both our Bernese Mountain Dog and Corgi together online takes under two minutes, and the de-shedding coat therapy cut vacuuming in half.',
            meta: 'Multi-Dog Household · 18 visits',
          },
          {
            title: 'Priya Nair — Nob Hill',
            description:
              'Transparent pricing with zero surprise add-on charges at pickup, plus detailed coat notes saved for every visit.',
            meta: 'Bichon Frise · Signature Groom',
          },
        ],
      },
      'home-testimonials',
    ),
    puckNode(
      'ProcessSteps',
      {
        eyebrow: 'How it works',
        heading: 'Four calm steps, start to finish',
        subheading: 'No cages, no rush, and no surprise charges at pickup.',
        items: [
          {
            title: 'Pick your package',
            description:
              'Choose a grooming package, add-ons, and your dog’s weight tier online.',
            meta: 'Step one',
          },
          {
            title: 'Choose an open slot',
            description:
              'Live availability shows real open times, with recurring cadence if you want it.',
            meta: 'Step two',
          },
          {
            title: 'One stylist, one dog',
            description:
              'Your dog works with the same stylist from bath to final scissor work.',
            meta: 'Step three',
          },
          {
            title: 'Coat notes and pickup',
            description:
              'You leave with written coat notes, product advice, and your next visit booked.',
            meta: 'Step four',
          },
        ],
      },
      'home-process',
    ),
    puckNode(
      'CtaBanner',
      {
        eyebrow: 'Ready when you are',
        heading: 'Reserve your dog’s calm studio session today.',
        subheading:
          'New and returning clients can pick exact times, combine multiple dogs, and reschedule online anytime.',
        ctaLabel: 'Schedule Online Now',
        ctaHref: '/booking',
      },
      'home-cta',
    ),
  ],
};

const about: PuckPageData = {
  root: { props: {} },
  content: [
    puckNode(
      'SplitStory',
      {
        eyebrow: 'Our story',
        heading: 'A studio built for dogs who deserve quiet attention.',
        subheading: 'Founded in 2021 on NW Flanders Street',
        body: 'FireGroom began with a simple observation: most grooming shops prioritize volume over calm. We cap studio capacity at three dogs on floor at any hour, use low-decibel velocity dryers, and formulate our bath bar around oat, chamomile, and aloe botanicals free of sulfates or synthetic dyes.',
        ctaLabel: 'Meet Our Booking Calendar',
        ctaHref: '/booking',
        imageUrl: '/images/about_groomer_portrait_1797009465588.jpg',
        imageAlt: 'Portrait of a FireGroom stylist with a dog',
        imageSide: 'left',
      },
      'about-story',
    ),
    puckNode(
      'FeatureGrid',
      {
        eyebrow: 'Studio standards',
        heading: 'Our Studio Standards',
        subheading:
          'Safety, sanitation, and gentle handling benchmarks on every appointment.',
        items: [
          {
            title: '01. Fear-Free Certified Team',
            description:
              'Every stylist completes annual canine body-language and low-stress handling certification.',
            meta: '100% certified staff',
          },
          {
            title: '02. Hospital-Grade Tool Sterilization',
            description:
              'Blades, shears, and combs undergo ultrasonic and UV-C sanitization between each dog.',
            meta: 'Between every groom',
          },
          {
            title: '03. Breed Coat Journaling',
            description:
              'We log blade lengths, skin sensitivities, and temperament notes so every return visit feels seamless.',
            meta: 'Saved per dog profile',
          },
        ],
      },
      'about-standards',
    ),
    puckNode(
      'TeamGrid',
      {
        eyebrow: 'Meet the team',
        heading: 'The people your dog will know',
        subheading:
          'Every stylist is Fear-Free certified and works a single dog at a time.',
        items: [
          {
            title: 'Claire Sato',
            description:
              'Master groomer and studio founder. Specializes in hand-scissored doodle coats.',
            meta: 'Master groomer · Founder',
            imageUrl: '/images/about_groomer_portrait_1797009465588.jpg',
          },
          {
            title: 'Devon Brooks',
            description:
              'Fear-Free stylist who leads puppy introductions and calm first visits.',
            meta: 'Fear-Free stylist',
            imageUrl: '/images/service_bath_brush_1797009466146.jpg',
          },
          {
            title: 'Mira Okafor',
            description:
              'Coat health specialist for double coats and seasonal de-shedding.',
            meta: 'Coat care specialist',
            imageUrl: '/images/service_breed_cut_1797009465249.jpg',
          },
        ],
      },
      'about-team',
    ),
    puckNode(
      'Quote',
      {
        eyebrow: 'From the studio',
        quote:
          'We cap the floor at three dogs so nobody waits in a cage and every groom stays unhurried.',
        author: 'Claire Sato',
        role: 'Master groomer, FireGroom Atelier',
      },
      'about-quote',
    ),
  ],
};

const faq: PuckPageData = {
  root: { props: {} },
  content: [
    puckNode(
      'FaqList',
      {
        eyebrow: 'Good to know',
        heading: 'Questions before your visit',
        subheading:
          'Everything you need to know about bookings, vaccinations, and coat care.',
        items: [
          {
            title: 'What vaccinations are required before grooming?',
            description:
              'All dogs over 16 weeks must be current on Rabies, DHPP, and Bordetella. Puppies under 16 weeks may book our Puppy First Intro Groom with age-appropriate distemper series.',
          },
          {
            title: 'How does multi-dog appointment pricing work?',
            description:
              'You can add as many dogs as needed in a single booking. Each dog receives its own service selection by weight tier, and orders with 2 or more dogs automatically receive a 10% household discount.',
          },
          {
            title: 'Can I reschedule or cancel my appointment online?',
            description:
              'Yes. Use your booking confirmation code (for example FG-1042) and email on the Booking page under Manage Appointment to reschedule or cancel up to 24 hours in advance.',
          },
          {
            title: 'How do recurring grooming plans work?',
            description:
              'Select Weekly, Biweekly, Every 4 Weeks, or Monthly during checkout. We reserve your preferred cadence and send an automated SMS reminder 24 hours before each upcoming appointment.',
          },
          {
            title: 'Which payment methods do you accept online?',
            description:
              'We accept Stripe cards, PayPal, Venmo, Cash App, Authorize.net, and ACH/eCheck bank transfers.',
          },
        ],
      },
      'faq-main',
    ),
    puckNode(
      'VisitInfo',
      {
        eyebrow: 'Find the studio',
        heading: 'Address, contact, and studio hours',
        subheading:
          'Street parking on NW Flanders. Entry through the courtyard gate, ring the brass bell.',
      },
      'faq-visit',
    ),
  ],
};

const terms: PuckPageData = {
  root: { props: {} },
  content: [
    puckNode(
      'LegalProse',
      {
        eyebrow: 'Studio policy',
        heading: 'Terms of Service',
        subheading: 'Effective January 1, 2026',
        body: '1. Appointments & Cancellation Window\nAll appointments require a confirmed booking code. Rescheduling or cancelling at least 24 hours prior to your scheduled start time incurs no fee. Cancellations inside 24 hours or missed appointments may be subject to a 25% studio reservation fee.\n\n2. Coat Condition & Humane Dematting\nWe prioritize your dog’s comfort over aesthetic length. If a coat presents tight pelting or severe matting close to the skin, our stylist will consult with you on a safe, humane reset clip rather than painful brushing.\n\n3. Health & Safety Disclosures\nOwners confirm all pets are free of contagious parasites or infections and disclose any behavioral sensitivities, recent surgeries, or allergies in the dog profile notes.\n\n4. Payment & Recurring Bookings\nOnline totals reflect breed size and selected add-ons. Recurring grooming plans may be paused, rescheduled, or cancelled online anytime before the cancellation window.',
      },
      'terms-body',
    ),
  ],
};

const privacy: PuckPageData = {
  root: { props: {} },
  content: [
    puckNode(
      'LegalProse',
      {
        eyebrow: 'Your data',
        heading: 'Privacy Policy',
        subheading: 'Effective January 1, 2026',
        body: '1. Information We Collect\nWe collect owner contact details (name, email, phone), pet health and grooming notes, and appointment history solely to deliver grooming services, transactional confirmations, and requested SMS reminders.\n\n2. SMS & Email Communications\nWhen you opt in to transactional SMS notifications, we send appointment confirmations, 24-hour reminders, and pickup ready alerts. You may opt out or update preferences at any time.\n\n3. Payment Security\nPayment credentials are processed directly by PCI-compliant gateways (Stripe, PayPal, Authorize.net, ACH). FireGroom never stores raw card numbers on studio servers.\n\n4. Analytics & Cookies\nIf enabled by the studio administrator, anonymized analytics help us measure booking flow reliability without selling or sharing personal data with third parties.',
      },
      'privacy-body',
    ),
  ],
};

export const PUCK_SEED_PAGES: Record<
  string,
  {
    slug: string;
    title: string;
    seoTitle: string;
    seoDescription: string;
    blocks: PuckPageData;
  }
> = {
  home: {
    slug: 'home',
    title: 'Home',
    seoTitle: 'FireGroom Atelier | Calm Canine Grooming & Online Booking',
    seoDescription:
      'Quiet, cage-free dog grooming studio in Portland with transparent breed-size pricing and multi-dog online booking.',
    blocks: home,
  },
  about: {
    slug: 'about',
    title: 'About Us',
    seoTitle: 'About FireGroom Atelier | Our Stylists & Calm Philosophy',
    seoDescription:
      'Meet our Fear-Free certified master groomers and learn how our quiet Portland studio operates.',
    blocks: about,
  },
  faq: {
    slug: 'faq',
    title: 'Frequently Asked Questions',
    seoTitle: 'Grooming FAQ | FireGroom Atelier',
    seoDescription:
      'Answers on vaccination requirements, multi-dog bookings, matting policies, and online rescheduling.',
    blocks: faq,
  },
  terms: {
    slug: 'terms',
    title: 'Terms of Service',
    seoTitle: 'Terms of Service | FireGroom Atelier',
    seoDescription: 'Studio booking policies, cancellation windows, and coat safety terms.',
    blocks: terms,
  },
  privacy: {
    slug: 'privacy',
    title: 'Privacy Policy',
    seoTitle: 'Privacy Policy | FireGroom Atelier',
    seoDescription:
      'How FireGroom Atelier handles client contact details, pet profiles, and SMS reminders.',
    blocks: privacy,
  },
};

export const PUCK_SEED_PAGE_LIST = Object.values(PUCK_SEED_PAGES);
