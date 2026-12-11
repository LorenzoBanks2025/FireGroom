'use client';

import React from 'react';
import type { Config } from '@puckeditor/core';
import {
  CtaBanner,
  FaqList,
  FeatureGrid,
  Hero,
  LegalProse,
  PricingShowcase,
  SplitStory,
  Testimonials,
  type CtaBannerProps,
  type FaqListProps,
  type FeatureGridProps,
  type HeroProps,
  type LegalProseProps,
  type PricingShowcaseProps,
  type SplitStoryProps,
  type TestimonialsProps,
} from './blocks.tsx';
import {
  BadgeRow,
  Gallery,
  Marquee,
  ProcessSteps,
  Quote,
  Stats,
  TeamGrid,
  VisitInfo,
  type BadgeRowProps,
  type GalleryProps,
  type MarqueeProps,
  type ProcessStepsProps,
  type QuoteProps,
  type StatsProps,
  type TeamGridProps,
  type VisitInfoProps,
} from './extra-blocks.tsx';

export type PuckProps = {
  Hero: HeroProps;
  FeatureGrid: FeatureGridProps;
  SplitStory: SplitStoryProps;
  PricingShowcase: PricingShowcaseProps;
  Testimonials: TestimonialsProps;
  FaqList: FaqListProps;
  CtaBanner: CtaBannerProps;
  LegalProse: LegalProseProps;
  Stats: StatsProps;
  ProcessSteps: ProcessStepsProps;
  TeamGrid: TeamGridProps;
  Gallery: GalleryProps;
  Quote: QuoteProps;
  Marquee: MarqueeProps;
  VisitInfo: VisitInfoProps;
  BadgeRow: BadgeRowProps;
};

const itemFields = {
  title: { type: 'text' as const, label: 'Title' },
  description: { type: 'textarea' as const, label: 'Description' },
  meta: { type: 'text' as const, label: 'Small label (optional)' },
};

const cardFields = {
  type: 'array' as const,
  label: 'Cards',
  arrayFields: {
    title: itemFields.title,
    description: itemFields.description,
    meta: itemFields.meta,
  },
  defaultItemProps: {
    title: 'New item',
    description: 'Describe this item.',
    meta: '',
  },
  getItemSummary: (item: { title?: string }) => item.title || 'Item',
};

export const puckConfig: Config<PuckProps> = {
  categories: {
    hero: {
      title: 'Hero & Story',
      components: ['Hero', 'SplitStory', 'CtaBanner', 'Marquee'],
      defaultExpanded: true,
    },
    offerings: {
      title: 'Offerings & Proof',
      components: ['PricingShowcase', 'FeatureGrid', 'ProcessSteps', 'Stats'],
    },
    trust: {
      title: 'Trust & Answers',
      components: ['Testimonials', 'Quote', 'FaqList', 'BadgeRow'],
    },
    media: {
      title: 'People & Gallery',
      components: ['TeamGrid', 'Gallery'],
    },
    content: {
      title: 'Text & Contact',
      components: ['LegalProse', 'VisitInfo'],
    },
  },
  components: {
    Hero: {
      label: 'Hero Banner',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Headline' },
        subheading: { type: 'textarea', label: 'Supporting text' },
        highlight: { type: 'text', label: 'Highlight note' },
        ctaLabel: { type: 'text', label: 'Button label' },
        ctaHref: { type: 'text', label: 'Button link' },
        imageUrl: { type: 'text', label: 'Image URL' },
        imageAlt: { type: 'text', label: 'Image alt text' },
      },
      defaultProps: {
        eyebrow: 'Calm canine grooming',
        heading: 'Calm, coat-focused grooming for every dog.',
        subheading:
          'Book online in under two minutes with transparent size-based pricing.',
        highlight: '10% multi-dog discount',
        ctaLabel: 'Book an Appointment',
        ctaHref: '/booking',
        imageUrl: '/images/hero_grooming_salon_1797009465831.jpg',
        imageAlt: '',
      },
      render: ({
        eyebrow,
        heading,
        subheading,
        highlight,
        ctaLabel,
        ctaHref,
        imageUrl,
        imageAlt,
      }) => (
        <Hero
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          highlight={highlight}
          ctaLabel={ctaLabel}
          ctaHref={ctaHref}
          imageUrl={imageUrl}
          imageAlt={imageAlt}
        />
      ),
    },
    FeatureGrid: {
      label: 'Feature Grid',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        subheading: { type: 'textarea', label: 'Section intro' },
        items: cardFields,
      },
      defaultProps: {
        eyebrow: 'Studio standards',
        heading: 'Designed around calm handling',
        subheading: 'Every visit includes unhurried prep and clear groomer notes.',
        items: [
          {
            title: 'Cage-free studio flow',
            description: 'One dedicated stylist from check-in to pickup.',
            meta: '90-min dedicated slots',
          },
        ],
      },
      render: ({ eyebrow, heading, subheading, items }) => (
        <FeatureGrid
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          items={items.map((item) => ({
            title: item.title ?? '',
            description: item.description ?? '',
            meta: item.meta ?? '',
          }))}
        />
      ),
    },
    SplitStory: {
      label: 'Split Story + Image',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Headline' },
        subheading: { type: 'text', label: 'Small subline' },
        body: { type: 'textarea', label: 'Body copy' },
        ctaLabel: { type: 'text', label: 'Button label' },
        ctaHref: { type: 'text', label: 'Button link' },
        imageUrl: { type: 'text', label: 'Image URL' },
        imageAlt: { type: 'text', label: 'Image alt text' },
        imageSide: {
          type: 'radio',
          label: 'Image position',
          options: [
            { label: 'Left', value: 'left' },
            { label: 'Right', value: 'right' },
          ],
        },
      },
      defaultProps: {
        eyebrow: 'Our story',
        heading: 'A studio built for dogs who deserve quiet attention.',
        subheading: 'Founded in 2021',
        body: 'Tell the story of your studio, your team, and your handling philosophy.',
        ctaLabel: 'Book a Visit',
        ctaHref: '/booking',
        imageUrl: '/images/about_groomer_portrait_1797009465588.jpg',
        imageAlt: '',
        imageSide: 'left',
      },
      render: ({
        eyebrow,
        heading,
        subheading,
        body,
        ctaLabel,
        ctaHref,
        imageUrl,
        imageAlt,
        imageSide,
      }) => (
        <SplitStory
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          body={body}
          ctaLabel={ctaLabel}
          ctaHref={ctaHref}
          imageUrl={imageUrl}
          imageAlt={imageAlt}
          imageSide={imageSide === 'right' ? 'right' : 'left'}
        />
      ),
    },
    PricingShowcase: {
      label: 'Live Pricing Showcase',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        subheading: { type: 'textarea', label: 'Section intro' },
        ctaLabel: { type: 'text', label: 'Link label' },
        ctaHref: { type: 'text', label: 'Link target' },
      },
      defaultProps: {
        eyebrow: 'Packages',
        heading: 'Transparent packages by coat and weight',
        subheading: 'Pick a size tier to preview exact rates before you book.',
        ctaLabel: 'View Full Pricing Matrix',
        ctaHref: '/pricing',
      },
      render: ({ eyebrow, heading, subheading, ctaLabel, ctaHref }) => (
        <PricingShowcase
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          ctaLabel={ctaLabel}
          ctaHref={ctaHref}
        />
      ),
    },
    Testimonials: {
      label: 'Client Testimonials',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        subheading: { type: 'textarea', label: 'Section intro' },
        items: cardFields,
      },
      defaultProps: {
        eyebrow: 'Reviews',
        heading: 'Trusted by local dog households',
        subheading: 'Verified reviews from recurring studio clients.',
        items: [
          {
            title: 'Client name',
            description: 'Add a real quote from a happy owner.',
            meta: 'Breed · Visit cadence',
          },
        ],
      },
      render: ({ eyebrow, heading, subheading, items }) => (
        <Testimonials
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          items={items.map((item) => ({
            title: item.title ?? '',
            description: item.description ?? '',
            meta: item.meta ?? '',
          }))}
        />
      ),
    },
    FaqList: {
      label: 'FAQ Accordion',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        subheading: { type: 'textarea', label: 'Section intro' },
        items: {
          type: 'array',
          label: 'Questions',
          arrayFields: {
            title: itemFields.title,
            description: itemFields.description,
          },
          defaultItemProps: {
            title: 'New question',
            description: 'Write the answer here.',
          },
          getItemSummary: (item: { title?: string }) => item.title || 'Question',
        },
      },
      defaultProps: {
        eyebrow: 'Good to know',
        heading: 'Questions before your visit',
        subheading: 'Everything you need to know about bookings and coat care.',
        items: [
          {
            title: 'What vaccinations are required?',
            description: 'All dogs must be current on Rabies, DHPP, and Bordetella.',
          },
        ],
      },
      render: ({ eyebrow, heading, subheading, items }) => (
        <FaqList
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          items={items.map((item) => ({
            title: item.title ?? '',
            description: item.description ?? '',
          }))}
        />
      ),
    },
    CtaBanner: {
      label: 'CTA Banner',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Headline' },
        subheading: { type: 'textarea', label: 'Supporting text' },
        ctaLabel: { type: 'text', label: 'Button label' },
        ctaHref: { type: 'text', label: 'Button link' },
      },
      defaultProps: {
        eyebrow: 'Ready when you are',
        heading: 'Reserve your dog’s calm studio session today.',
        subheading:
          'Pick exact times, combine multiple dogs, and reschedule online anytime.',
        ctaLabel: 'Schedule Online Now',
        ctaHref: '/booking',
      },
      render: ({ eyebrow, heading, subheading, ctaLabel, ctaHref }) => (
        <CtaBanner
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          ctaLabel={ctaLabel}
          ctaHref={ctaHref}
        />
      ),
    },
    LegalProse: {
      label: 'Legal / Long-Form Text',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Page title' },
        subheading: { type: 'text', label: 'Effective date' },
        body: { type: 'textarea', label: 'Body text' },
      },
      defaultProps: {
        eyebrow: 'Policy',
        heading: 'Page title',
        subheading: '',
        body: 'Write your policy or long-form text here. Blank lines start a new paragraph.',
      },
      render: ({ eyebrow, heading, subheading, body }) => (
        <LegalProse
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          body={body}
        />
      ),
    },
    Stats: {
      label: 'Stats Band',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        items: {
          type: 'array',
          label: 'Stats',
          arrayFields: {
            value: { type: 'text', label: 'Big value' },
            label: { type: 'text', label: 'Caption' },
          },
          defaultItemProps: { value: '1,400+', label: 'Happy dogs' },
          getItemSummary: (item: { label?: string }) => item.label || 'Stat',
        },
      },
      defaultProps: {
        eyebrow: 'By the numbers',
        heading: 'Small studio, steady care.',
        items: [
          { value: '1,400+', label: 'Grooming visits' },
          { value: '10%', label: 'Multi-dog discount' },
          { value: '5★', label: 'Average review' },
          { value: '24h', label: 'Reminder window' },
        ],
      },
      render: ({ eyebrow, heading, items }) => (
        <Stats
          eyebrow={eyebrow}
          heading={heading}
          items={items.map((item) => ({
            value: item.value ?? '',
            label: item.label ?? '',
          }))}
        />
      ),
    },
    ProcessSteps: {
      label: 'Process Steps',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        subheading: { type: 'textarea', label: 'Section intro' },
        items: cardFields,
      },
      defaultProps: {
        eyebrow: 'How it works',
        heading: 'Four calm steps, start to finish',
        subheading: 'No cages, no rush, no surprise charges at pickup.',
        items: [
          { title: 'Book online', description: 'Choose a package, dog size, and open slot.', meta: 'Step one' },
          { title: 'Meet the stylist', description: 'A short check-in covers coat and temperament.', meta: 'Step two' },
          { title: 'One-on-one groom', description: 'Your dog works with one stylist the whole visit.', meta: 'Step three' },
          { title: 'Notes and pickup', description: 'Take home coat notes and a next-visit plan.', meta: 'Step four' },
        ],
      },
      render: ({ eyebrow, heading, subheading, items }) => (
        <ProcessSteps
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          items={items.map((item) => ({
            title: item.title ?? '',
            description: item.description ?? '',
            meta: item.meta ?? '',
          }))}
        />
      ),
    },
    TeamGrid: {
      label: 'Team Grid',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        subheading: { type: 'textarea', label: 'Section intro' },
        items: {
          type: 'array',
          label: 'Team members',
          arrayFields: {
            title: itemFields.title,
            description: itemFields.description,
            meta: itemFields.meta,
            imageUrl: { type: 'text' as const, label: 'Portrait URL' },
          },
          defaultItemProps: {
            title: 'Stylist name',
            description: 'Short bio.',
            meta: 'Master groomer',
            imageUrl: '/images/about_groomer_portrait_1797009465588.jpg',
          },
          getItemSummary: (item: { title?: string }) => item.title || 'Member',
        },
      },
      defaultProps: {
        eyebrow: 'Meet the team',
        heading: 'The people your dog will know',
        subheading: 'Certified, gentle, and consistent visit to visit.',
        items: [
          {
            title: 'Claire Sato',
            description: 'Fear-free certified master groomer with ten years on the table.',
            meta: 'Master groomer',
            imageUrl: '/images/about_groomer_portrait_1797009465588.jpg',
          },
        ],
      },
      render: ({ eyebrow, heading, subheading, items }) => (
        <TeamGrid
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          items={items.map((item) => ({
            title: item.title ?? '',
            description: item.description ?? '',
            meta: item.meta ?? '',
            imageUrl: item.imageUrl ?? '',
          }))}
        />
      ),
    },
    Gallery: {
      label: 'Photo Gallery',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        subheading: { type: 'textarea', label: 'Section intro' },
        items: {
          type: 'array',
          label: 'Photos',
          arrayFields: {
            title: { type: 'text' as const, label: 'Caption' },
            imageUrl: { type: 'text' as const, label: 'Image URL' },
          },
          defaultItemProps: {
            title: 'Fresh groom',
            imageUrl: '/images/service_breed_cut_1797009465249.jpg',
          },
          getItemSummary: (item: { title?: string }) => item.title || 'Photo',
        },
      },
      defaultProps: {
        eyebrow: 'Studio gallery',
        heading: 'Recent coats and calm faces',
        subheading: 'A few dogs from the last month of appointments.',
        items: [
          { title: 'Teddy trim', imageUrl: '/images/service_breed_cut_1797009465249.jpg' },
          { title: 'Bath and brush', imageUrl: '/images/service_bath_brush_1797009466146.jpg' },
          { title: 'At the table', imageUrl: '/images/hero_grooming_salon_1797009465831.jpg' },
          { title: 'Coat care', imageUrl: '/images/blog_coat_care_1797009465546.jpg' },
          { title: 'Puppy intro', imageUrl: '/images/about_groomer_portrait_1797009465588.jpg' },
        ],
      },
      render: ({ eyebrow, heading, subheading, items }) => (
        <Gallery
          eyebrow={eyebrow}
          heading={heading}
          subheading={subheading}
          items={items.map((item) => ({
            title: item.title ?? '',
            imageUrl: item.imageUrl ?? '',
          }))}
        />
      ),
    },
    Quote: {
      label: 'Pull Quote',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        quote: { type: 'textarea', label: 'Quote' },
        author: { type: 'text', label: 'Author' },
        role: { type: 'text', label: 'Role or detail' },
      },
      defaultProps: {
        eyebrow: 'From the studio',
        quote: 'We cap the floor at three dogs so nobody waits in a cage.',
        author: 'Claire Sato',
        role: 'Master groomer, FireGroom',
      },
      render: ({ eyebrow, quote, author, role }) => (
        <Quote eyebrow={eyebrow} quote={quote} author={author} role={role} />
      ),
    },
    Marquee: {
      label: 'Marquee Band',
      fields: {
        text: { type: 'text', label: 'Repeating text' },
        note: { type: 'text', label: 'Small note' },
        ctaLabel: { type: 'text', label: 'Link label' },
        ctaHref: { type: 'text', label: 'Link target' },
      },
      defaultProps: {
        text: 'Book online · Calm handling · Multi-dog visits',
        note: 'Same-week openings',
        ctaLabel: 'Reserve a slot',
        ctaHref: '/booking',
      },
      render: ({ text, note, ctaLabel, ctaHref }) => (
        <Marquee text={text} note={note} ctaLabel={ctaLabel} ctaHref={ctaHref} />
      ),
    },
    VisitInfo: {
      label: 'Visit Info + Hours',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        subheading: { type: 'textarea', label: 'Section intro' },
      },
      defaultProps: {
        eyebrow: 'Find us',
        heading: 'Studio address and hours',
        subheading: 'Street parking on NW Flanders, entry through the courtyard gate.',
      },
      render: ({ eyebrow, heading, subheading }) => (
        <VisitInfo eyebrow={eyebrow} heading={heading} subheading={subheading} />
      ),
    },
    BadgeRow: {
      label: 'Badge Row',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow label' },
        heading: { type: 'text', label: 'Section title' },
        items: {
          type: 'array',
          label: 'Badges',
          arrayFields: {
            title: { type: 'text' as const, label: 'Badge text' },
          },
          defaultItemProps: { title: 'Fear-free certified' },
          getItemSummary: (item: { title?: string }) => item.title || 'Badge',
        },
      },
      defaultProps: {
        eyebrow: 'Certified care',
        heading: 'Certified, insured, and gentle',
        items: [
          { title: 'Fear-free certified' },
          { title: 'Insured studio' },
          { title: 'Fear-free handling' },
          { title: 'Ultrasonic sanitizing' },
        ],
      },
      render: ({ eyebrow, heading, items }) => (
        <BadgeRow
          eyebrow={eyebrow}
          heading={heading}
          items={items.map((item) => ({ title: item.title ?? '' }))}
        />
      ),
    },
  },
};
