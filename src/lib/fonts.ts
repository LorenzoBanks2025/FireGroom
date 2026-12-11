import localFont from 'next/font/local';

// Self-hosted latin subsets: no build-time request to Google Fonts.
export const fraunces = localFont({
  src: [
    { path: '../fonts/fraunces-400.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/fraunces-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/fraunces-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-fraunces',
  display: 'swap',
  preload: true,
});

export const jakarta = localFont({
  src: [
    { path: '../fonts/jakarta-400.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/jakarta-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/jakarta-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/jakarta-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-jakarta',
  display: 'swap',
  preload: true,
});

export const cormorant = localFont({
  src: [
    { path: '../fonts/cormorant-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/cormorant-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/cormorant-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-cormorant',
  display: 'swap',
  preload: false,
});

export const manrope = localFont({
  src: [
    { path: '../fonts/manrope-400.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/manrope-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/manrope-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/manrope-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-manrope',
  display: 'swap',
  preload: false,
});

export const bricolage = localFont({
  src: [
    { path: '../fonts/bricolage-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/bricolage-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/bricolage-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-bricolage',
  display: 'swap',
  preload: false,
});

export const dmSans = localFont({
  src: [
    { path: '../fonts/dmSans-400.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/dmSans-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/dmSans-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/dmSans-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-dm-sans',
  display: 'swap',
  preload: false,
});

export const playfair = localFont({
  src: [
    { path: '../fonts/playfair-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/playfair-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/playfair-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-playfair',
  display: 'swap',
  preload: false,
});

export const publicSans = localFont({
  src: [
    { path: '../fonts/publicSans-400.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/publicSans-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/publicSans-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/publicSans-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-public-sans',
  display: 'swap',
  preload: false,
});

export const archivo = localFont({
  src: [
    { path: '../fonts/archivo-500.ttf', weight: '500', style: 'normal' },
    { path: '../fonts/archivo-600.ttf', weight: '600', style: 'normal' },
    { path: '../fonts/archivo-700.ttf', weight: '700', style: 'normal' },
  ],
  variable: '--font-archivo',
  display: 'swap',
  preload: false,
});

export const jetbrainsMono = localFont({
  src: [
    { path: '../fonts/jetbrainsMono-400.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/jetbrainsMono-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/jetbrainsMono-600.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-mono',
  display: 'swap',
  preload: false,
});

export const spaceGrotesk = localFont({
  src: [
    { path: '../fonts/spaceGrotesk-400.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/spaceGrotesk-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/spaceGrotesk-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/spaceGrotesk-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-space-grotesk',
  display: 'swap',
  preload: false,
});

export const baloo = localFont({
  src: [
    { path: '../fonts/baloo-500.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/baloo-600.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/baloo-700.woff2', weight: '700', style: 'normal' },
    { path: '../fonts/baloo-800.woff2', weight: '800', style: 'normal' },
  ],
  variable: '--font-baloo',
  display: 'swap',
  preload: false,
});

export const anton = localFont({
  src: [
    { path: '../fonts/anton-400.woff2', weight: '400', style: 'normal' },
  ],
  variable: '--font-anton',
  display: 'swap',
  preload: false,
});

export const instrumentSerif = localFont({
  src: [
    { path: '../fonts/instrumentSerif-400.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/instrumentSerif-400-italic.woff2', weight: '400', style: 'italic' },
  ],
  variable: '--font-instrument',
  display: 'swap',
  preload: false,
});
