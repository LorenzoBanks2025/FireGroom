import type { ThemeId } from './types.ts';

export type HeroVariant =
  | 'split'
  | 'editorial-overlay'
  | 'centered-frame'
  | 'arched-split'
  | 'swiss-grid'
  | 'poster'
  | 'bubble-split'
  | 'press-columns';

export type PricingVariant =
  | 'editorial-rows'
  | 'dark-cards'
  | 'soft-grid'
  | 'botanical-columns'
  | 'tabular-matrix'
  | 'neon-cards'
  | 'sticker-cards'
  | 'press-table';

export type NavVariant =
  | 'clean-underline'
  | 'gold-hairline'
  | 'coastal-soft'
  | 'botanical-frame'
  | 'swiss-border'
  | 'neon-rule'
  | 'sunset-pill'
  | 'press-rules';

export type Motif =
  | 'none'
  | 'grid'
  | 'dots'
  | 'stripes'
  | 'noise'
  | 'blobs'
  | 'rules';

/**
 * Expressive design tokens. Blocks read these instead of hard-coded
 * classes, so the same block looks genuinely different in each theme.
 */
export interface ThemeStyle {
  /** Classes for section h1/h2 headings. */
  heading: string;
  /** Extra classes for the hero h1. */
  heroTitle: string;
  /** Classes for small kicker labels above headings. */
  eyebrow: string;
  /** Classes for lead/supporting paragraphs. */
  lead: string;
  /** Extra card classes: borders, shadows, hover lift. */
  card: string;
  /** Extra button classes: case, tracking, shadow. */
  button: string;
  /** Secondary (quiet) button classes. */
  buttonAlt: string;
  /** Image frame classes: radius, tilt, thickness. */
  image: string;
  /** Section padding. */
  section: string;
  /** Background color used by alternating bands. */
  sectionAlt: string;
  /** Tinted panel color for callouts. */
  accentSoft: string;
  /** Header background and bottom rule. */
  header: { background: string; borderBottom: string };
  /** Decorative background pattern. */
  motif: Motif;
  /** Small badge/pill classes. */
  badge: string;
  /** Pull-quote treatment. */
  quote: string;
}

export interface ThemeSpec {
  id: ThemeId;
  name: string;
  subtitle: string;
  description: string;
  isDark: boolean;
  displayFontVar: string;
  bodyFontVar: string;
  displayFontName: string;
  bodyFontName: string;
  /** Optional italic accent font, used by quotes and eyebrows. */
  accentFontVar?: string;
  accentFontName?: string;
  palette: {
    canvas: string;
    surface: string;
    surfaceAlt: string;
    ink: string;
    muted: string;
    accent: string;
    accentInk: string;
    border: string;
  };
  geometry: {
    cardClass: string;
    buttonClass: string;
    inputClass: string;
    heroLayout: HeroVariant;
    pricingLayout: PricingVariant;
    navStyle: NavVariant;
    radiusLabel: string;
  };
  style: ThemeStyle;
}

export const THEMES: Record<ThemeId, ThemeSpec> = {
  'nordic-linen': {
    id: 'nordic-linen',
    name: 'Nordic Linen Studio',
    subtitle: 'Warm architectural minimalism',
    description:
      'Editorial Fraunces serif headings paired with Plus Jakarta Sans on alabaster canvas and burnished forest moss accents.',
    isDark: false,
    displayFontVar: 'var(--font-fraunces)',
    bodyFontVar: 'var(--font-jakarta)',
    displayFontName: 'Fraunces',
    bodyFontName: 'Plus Jakarta Sans',
    palette: {
      canvas: '#FAF8F5',
      surface: '#FFFFFF',
      surfaceAlt: '#F1EDE6',
      ink: '#1C1917',
      muted: '#57534E',
      accent: '#2D5A43',
      accentInk: '#FFFFFF',
      border: '#E5DFD5',
    },
    geometry: {
      cardClass: 'rounded-lg border',
      buttonClass: 'rounded-md',
      inputClass: 'rounded-md border',
      heroLayout: 'split',
      pricingLayout: 'editorial-rows',
      navStyle: 'clean-underline',
      radiusLabel: '6px Crisp',
    },
    style: {
      heading: 'font-semibold tracking-tight',
      heroTitle: 'font-semibold tracking-tight leading-[1.1]',
      eyebrow:
        'text-[11px] font-semibold uppercase tracking-[0.24em] text-stone-500',
      lead: 'text-base sm:text-lg leading-relaxed',
      card: 'shadow-none hover:shadow-sm transition-shadow',
      button: 'font-semibold',
      buttonAlt: 'font-medium border',
      image: 'rounded-lg',
      section: 'py-16 lg:py-20',
      sectionAlt: '#F1EDE6',
      accentSoft: '#E7EFE9',
      header: {
        background: 'rgba(255,255,255,0.92)',
        borderBottom: '1px solid #E5DFD5',
      },
      motif: 'none',
      badge: 'rounded-full border',
      quote: 'font-normal italic',
    },
  },

  'atelier-noir': {
    id: 'atelier-noir',
    name: 'Atelier Noir',
    subtitle: 'High-contrast luxury boutique',
    description:
      'Deep obsidian surfaces, brushed champagne gold accents, and refined Cormorant Garamond editorial typography.',
    isDark: true,
    displayFontVar: 'var(--font-cormorant)',
    bodyFontVar: 'var(--font-manrope)',
    displayFontName: 'Cormorant Garamond',
    bodyFontName: 'Manrope',
    palette: {
      canvas: '#0B0C0E',
      surface: '#14161A',
      surfaceAlt: '#1C1F25',
      ink: '#F5F3EE',
      muted: '#A3A8B2',
      accent: '#D4A853',
      accentInk: '#0B0C0E',
      border: '#272A32',
    },
    geometry: {
      cardClass: 'rounded-sm border',
      buttonClass: 'rounded-sm',
      inputClass: 'rounded-sm border',
      heroLayout: 'editorial-overlay',
      pricingLayout: 'dark-cards',
      navStyle: 'gold-hairline',
      radiusLabel: '2px Atelier',
    },
    style: {
      heading: 'font-medium tracking-wide',
      heroTitle: 'font-medium tracking-wide leading-[1.05]',
      eyebrow:
        'text-[10px] font-semibold uppercase tracking-[0.4em] text-amber-200/80',
      lead: 'text-base sm:text-lg leading-relaxed',
      card: 'shadow-none hover:border-amber-200/40 transition-colors',
      button: 'uppercase text-xs font-semibold tracking-[0.22em]',
      buttonAlt: 'uppercase text-xs tracking-[0.2em] border',
      image: 'rounded-sm',
      section: 'py-20',
      sectionAlt: '#1C1F25',
      accentSoft: 'rgba(212,168,83,0.10)',
      header: {
        background: 'rgba(11,12,14,0.92)',
        borderBottom: '1px solid #272A32',
      },
      motif: 'none',
      badge: 'uppercase tracking-[0.3em] text-[10px] rounded-none border',
      quote: 'font-normal italic',
    },
  },

  'coastal-boardwalk': {
    id: 'coastal-boardwalk',
    name: 'Coastal Boardwalk',
    subtitle: 'Sunlit Pacific studio',
    description:
      'Breezy sea-salt whites, maritime navy typography, terracotta coral CTAs, and soft 16px rounded architecture.',
    isDark: false,
    displayFontVar: 'var(--font-bricolage)',
    bodyFontVar: 'var(--font-dm-sans)',
    displayFontName: 'Bricolage Grotesque',
    bodyFontName: 'DM Sans',
    palette: {
      canvas: '#F7FAFC',
      surface: '#FFFFFF',
      surfaceAlt: '#EBF3F7',
      ink: '#0F2942',
      muted: '#4B657E',
      accent: '#D95D39',
      accentInk: '#FFFFFF',
      border: '#D6E4EC',
    },
    geometry: {
      cardClass: 'rounded-2xl border',
      buttonClass: 'rounded-xl',
      inputClass: 'rounded-xl border',
      heroLayout: 'centered-frame',
      pricingLayout: 'soft-grid',
      navStyle: 'coastal-soft',
      radiusLabel: '16px Coastal',
    },
    style: {
      heading: 'font-bold tracking-tight',
      heroTitle: 'font-bold tracking-tight leading-[1.05]',
      eyebrow:
        'text-[11px] font-bold uppercase tracking-[0.2em] text-sky-700/80',
      lead: 'text-base sm:text-lg leading-relaxed',
      card: 'shadow-sm hover:shadow-md transition-shadow',
      button: 'font-bold',
      buttonAlt: 'font-semibold border',
      image: 'rounded-3xl',
      section: 'py-16 lg:py-24',
      sectionAlt: '#EBF3F7',
      accentSoft: '#FDEDE7',
      header: {
        background: 'rgba(255,255,255,0.9)',
        borderBottom: '1px solid #D6E4EC',
      },
      motif: 'dots',
      badge: 'rounded-full',
      quote: 'font-medium italic',
    },
  },

  'botanical-conservatory': {
    id: 'botanical-conservatory',
    name: 'Botanical Conservatory',
    subtitle: 'Organic apothecary spa',
    description:
      'Celadon mist surfaces, deep pine ink, warm marigold accents, and arched gallery frames set in Playfair Display.',
    isDark: false,
    displayFontVar: 'var(--font-playfair)',
    bodyFontVar: 'var(--font-public-sans)',
    displayFontName: 'Playfair Display',
    bodyFontName: 'Public Sans',
    accentFontVar: 'var(--font-playfair)',
    accentFontName: 'Playfair Display',
    palette: {
      canvas: '#F4F7F2',
      surface: '#FCFDFA',
      surfaceAlt: '#E5EDE2',
      ink: '#14281D',
      muted: '#4A5F52',
      accent: '#B4690E',
      accentInk: '#FFFFFF',
      border: '#CEDBC9',
    },
    geometry: {
      cardClass: 'rounded-xl border',
      buttonClass: 'rounded-lg',
      inputClass: 'rounded-lg border',
      heroLayout: 'arched-split',
      pricingLayout: 'botanical-columns',
      navStyle: 'botanical-frame',
      radiusLabel: '12px Botanical',
    },
    style: {
      heading: 'font-medium tracking-tight',
      heroTitle: 'font-medium tracking-tight leading-[1.12]',
      eyebrow:
        'text-[10px] font-semibold uppercase tracking-[0.32em] text-emerald-800/70',
      lead: 'text-base sm:text-lg leading-relaxed',
      card: 'border border-emerald-900/10 hover:border-emerald-900/25 transition-colors',
      button: 'font-semibold tracking-wide',
      buttonAlt: 'font-medium border',
      image: 'rounded-t-[999px] rounded-b-xl',
      section: 'py-16 lg:py-24',
      sectionAlt: '#E5EDE2',
      accentSoft: '#F3E7D2',
      header: {
        background: 'rgba(252,253,250,0.92)',
        borderBottom: '1px solid #CEDBC9',
      },
      motif: 'none',
      badge: 'rounded-full border',
      quote: 'font-medium italic',
    },
  },

  'metro-utility': {
    id: 'metro-utility',
    name: 'Metro Utility',
    subtitle: 'Swiss modernist grid',
    description:
      'Pure gallery white, zero-radius structural hairlines, bold Archivo condensed headlines, and high-clarity cobalt accents.',
    isDark: false,
    displayFontVar: 'var(--font-archivo)',
    bodyFontVar: 'var(--font-dm-sans)',
    displayFontName: 'Archivo',
    bodyFontName: 'DM Sans',
    palette: {
      canvas: '#FFFFFF',
      surface: '#FFFFFF',
      surfaceAlt: '#F4F4F5',
      ink: '#09090B',
      muted: '#52525B',
      accent: '#1D4ED8',
      accentInk: '#FFFFFF',
      border: '#D4D4D8',
    },
    geometry: {
      cardClass: 'rounded-none border',
      buttonClass: 'rounded-none',
      inputClass: 'rounded-none border',
      heroLayout: 'swiss-grid',
      pricingLayout: 'tabular-matrix',
      navStyle: 'swiss-border',
      radiusLabel: '0px Swiss Grid',
    },
    style: {
      heading: 'font-bold uppercase tracking-tight',
      heroTitle: 'font-bold uppercase tracking-tight leading-[0.95]',
      eyebrow:
        'text-[11px] font-bold uppercase tracking-[0.3em] text-blue-700',
      lead: 'text-base leading-relaxed',
      card: 'hover:bg-blue-50/40 transition-colors',
      button: 'uppercase text-xs font-bold tracking-[0.15em]',
      buttonAlt: 'uppercase text-xs font-bold tracking-[0.15em] border',
      image: 'rounded-none',
      section: 'py-14 lg:py-16',
      sectionAlt: '#F4F4F5',
      accentSoft: '#E6EDFD',
      header: {
        background: 'rgba(255,255,255,0.95)',
        borderBottom: '2px solid #09090B',
      },
      motif: 'rules',
      badge: 'rounded-none uppercase text-[10px] tracking-[0.2em] border',
      quote: 'font-semibold not-italic',
    },
  },

  'neon-lagoon': {
    id: 'neon-lagoon',
    name: 'Neon Lagoon',
    subtitle: 'Electric nightclub energy',
    description:
      'Ink-black lagoon water, electric lime and cyan light, condensed Space Grotesk capitals with glowing grid lines.',
    isDark: true,
    displayFontVar: 'var(--font-space-grotesk)',
    bodyFontVar: 'var(--font-manrope)',
    displayFontName: 'Space Grotesk',
    bodyFontName: 'Manrope',
    palette: {
      canvas: '#05090B',
      surface: '#0A1518',
      surfaceAlt: '#0D2024',
      ink: '#E9FFFA',
      muted: '#86A8A8',
      accent: '#B8FF3C',
      accentInk: '#05090B',
      border: '#17383E',
    },
    geometry: {
      cardClass: 'rounded-2xl border',
      buttonClass: 'rounded-full',
      inputClass: 'rounded-full border',
      heroLayout: 'poster',
      pricingLayout: 'neon-cards',
      navStyle: 'neon-rule',
      radiusLabel: '20px Neon',
    },
    style: {
      heading: 'font-black uppercase tracking-tight',
      heroTitle: 'font-black uppercase tracking-tighter leading-[0.86]',
      eyebrow:
        'text-[10px] font-bold uppercase tracking-[0.45em] text-lime-300',
      lead: 'text-base sm:text-lg leading-relaxed',
      card: 'shadow-[0_0_0_1px_rgba(184,255,60,0.18),0_18px_60px_-30px_rgba(184,255,60,0.55)] hover:shadow-[0_0_0_1px_rgba(184,255,60,0.45),0_22px_70px_-28px_rgba(184,255,60,0.8)] transition-shadow',
      button:
        'uppercase text-xs font-black tracking-[0.18em] shadow-[0_0_28px_-6px_rgba(184,255,60,0.8)]',
      buttonAlt: 'uppercase text-xs font-bold tracking-[0.18em] border',
      image: 'rounded-[26px] ring-1 ring-lime-300/30',
      section: 'py-16 lg:py-24',
      sectionAlt: '#0A1518',
      accentSoft: 'rgba(184,255,60,0.10)',
      header: {
        background: 'rgba(5,9,11,0.9)',
        borderBottom: '1px solid rgba(184,255,60,0.35)',
      },
      motif: 'grid',
      badge: 'rounded-full uppercase text-[10px] tracking-[0.24em] border border-lime-300/40',
      quote: 'font-bold not-italic uppercase tracking-tight',
    },
  },

  'desert-sunset': {
    id: 'desert-sunset',
    name: 'Desert Sunset',
    subtitle: 'Playful clay and cream',
    description:
      'Sun-baked cream, terracotta clay and soft peach blobs with chunky Baloo 2 letterforms and oversized pill controls.',
    isDark: false,
    displayFontVar: 'var(--font-baloo)',
    bodyFontVar: 'var(--font-dm-sans)',
    displayFontName: 'Baloo 2',
    bodyFontName: 'DM Sans',
    palette: {
      canvas: '#FFF7EE',
      surface: '#FFFFFF',
      surfaceAlt: '#FFE9D6',
      ink: '#3B1D12',
      muted: '#7A5A45',
      accent: '#E2571F',
      accentInk: '#FFF7EE',
      border: '#F2D3BB',
    },
    geometry: {
      cardClass: 'rounded-3xl border',
      buttonClass: 'rounded-full',
      inputClass: 'rounded-2xl border',
      heroLayout: 'bubble-split',
      pricingLayout: 'sticker-cards',
      navStyle: 'sunset-pill',
      radiusLabel: '28px Sunset',
    },
    style: {
      heading: 'font-extrabold tracking-tight',
      heroTitle: 'font-extrabold tracking-tight leading-[1.02]',
      eyebrow:
        'text-[11px] font-bold uppercase tracking-[0.18em] text-orange-700',
      lead: 'text-base sm:text-lg leading-relaxed',
      card: 'shadow-[0_14px_0_-6px_rgba(226,87,31,0.18)] hover:-translate-y-1 transition-transform',
      button:
        'font-extrabold shadow-[0_8px_0_-2px_rgba(59,29,18,0.22)] active:translate-y-px',
      buttonAlt: 'font-bold border-2',
      image: 'rounded-[36px] rotate-[-1.5deg]',
      section: 'py-16 lg:py-24',
      sectionAlt: '#FFE9D6',
      accentSoft: '#FFE1C6',
      header: {
        background: 'rgba(255,247,238,0.94)',
        borderBottom: '1px solid #F2D3BB',
      },
      motif: 'blobs',
      badge: 'rounded-full bg-orange-100',
      quote: 'font-bold not-italic',
    },
  },

  'paper-press': {
    id: 'paper-press',
    name: 'Paper Press',
    subtitle: 'Newsprint editorial',
    description:
      'Warm newsprint stock, ink black rules and press red, with Anton poster capitals and Instrument Serif italic pull quotes.',
    isDark: false,
    displayFontVar: 'var(--font-anton)',
    bodyFontVar: 'var(--font-public-sans)',
    displayFontName: 'Anton',
    bodyFontName: 'Public Sans',
    accentFontVar: 'var(--font-instrument)',
    accentFontName: 'Instrument Serif',
    palette: {
      canvas: '#F7F5EF',
      surface: '#FFFFFF',
      surfaceAlt: '#EFEBE0',
      ink: '#111111',
      muted: '#4A4A4A',
      accent: '#C21B17',
      accentInk: '#FFFFFF',
      border: '#111111',
    },
    geometry: {
      cardClass: 'rounded-none border-2',
      buttonClass: 'rounded-none',
      inputClass: 'rounded-none border-2',
      heroLayout: 'press-columns',
      pricingLayout: 'press-table',
      navStyle: 'press-rules',
      radiusLabel: '0px Newsprint',
    },
    style: {
      heading: 'font-normal uppercase tracking-tight',
      heroTitle: 'font-normal uppercase tracking-tighter leading-[0.88]',
      eyebrow:
        'text-[11px] font-bold uppercase tracking-[0.32em] text-red-800',
      lead: 'text-base leading-relaxed',
      card: 'hover:-translate-y-0.5 transition-transform',
      button: 'uppercase text-xs font-bold tracking-[0.18em]',
      buttonAlt: 'uppercase text-xs font-bold tracking-[0.18em] border-2',
      image: 'rounded-none border-2 shadow-[8px_8px_0_0_#111111]',
      section: 'py-14 lg:py-20',
      sectionAlt: '#EFEBE0',
      accentSoft: '#F3E4E2',
      header: {
        background: 'rgba(247,245,239,0.96)',
        borderBottom: '3px double #111111',
      },
      motif: 'rules',
      badge: 'rounded-none uppercase text-[10px] tracking-[0.24em] border-2',
      quote: 'font-normal italic',
    },
  },
};

export const THEME_LIST: ThemeSpec[] = Object.values(THEMES);
