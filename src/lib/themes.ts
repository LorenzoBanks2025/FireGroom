import type { ThemeId } from './types.ts';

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
    heroLayout: 'split' | 'editorial-overlay' | 'centered-frame' | 'arched-split' | 'swiss-grid';
    pricingLayout: 'editorial-rows' | 'dark-cards' | 'soft-grid' | 'botanical-columns' | 'tabular-matrix';
    navStyle: 'clean-underline' | 'gold-hairline' | 'coastal-soft' | 'botanical-frame' | 'swiss-border';
    radiusLabel: string;
  };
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
  },
};

export const THEME_LIST: ThemeSpec[] = Object.values(THEMES);
