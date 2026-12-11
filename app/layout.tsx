import type { Metadata } from 'next';
import {
  Archivo,
  Bricolage_Grotesque,
  Cormorant_Garamond,
  DM_Sans,
  Fraunces,
  JetBrains_Mono,
  Manrope,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Public_Sans,
} from 'next/font/google';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  weight: ['400', '600', '700'],
});
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['400', '500', '600', '700'],
});
const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  variable: '--font-cormorant',
  weight: ['500', '600', '700'],
});
const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  weight: ['400', '500', '600', '700'],
});
const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-bricolage',
  weight: ['500', '600', '700'],
});
const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
  weight: ['400', '500', '600', '700'],
});
const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  weight: ['500', '600', '700'],
});
const publicSans = Public_Sans({
  subsets: ['latin'],
  variable: '--font-public-sans',
  weight: ['400', '500', '600', '700'],
});
const archivo = Archivo({
  subsets: ['latin'],
  variable: '--font-archivo',
  weight: ['500', '600', '700'],
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: 'FireGroom | Online Dog Grooming Booking & Studio Management',
  description:
    'Online dog grooming booking, transparent breed-size pricing packages, multi-dog appointments, and full salon CMS.',
  openGraph: {
    title: 'FireGroom | Online Dog Grooming Booking & Studio Management',
    description:
      'Book single or multi-dog grooming appointments online with transparent breed-size pricing.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FireGroom | Online Dog Grooming Booking & Studio Management',
    description:
      'Book single or multi-dog grooming appointments online with transparent breed-size pricing.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={[
        fraunces.variable,
        jakarta.variable,
        cormorant.variable,
        manrope.variable,
        bricolage.variable,
        dmSans.variable,
        playfair.variable,
        publicSans.variable,
        archivo.variable,
        jetbrainsMono.variable,
      ].join(' ')}
    >
      <body suppressHydrationWarning className="antialiased">
        {children}
      </body>
    </html>
  );
}
