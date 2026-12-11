import type { AdminBranding, AdminLogoFont } from './types.ts';

/** White-label defaults for a fresh install. */
export const DEFAULT_ADMIN_BRANDING: AdminBranding = {
  panelName: 'Studio Console',
  logoMode: 'text',
  logoText: 'FireGroom',
  logoImageUrl: '',
  logoFont: 'display',
  accentColor: '#0f172a',
  supportEmail: '',
  supportUrl: '',
  footerNote: '',
};

const FONT_VARS: Record<AdminLogoFont, string> = {
  display: 'var(--font-fraunces)',
  sans: 'var(--font-jakarta)',
  serif: 'var(--font-instrument)',
  mono: 'var(--font-mono)',
};

export function adminLogoFontStack(font: AdminLogoFont): string {
  return FONT_VARS[font] ?? FONT_VARS.display;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Accepts partial or legacy JSON and always returns a complete, safe object. */
export function normalizeAdminBranding(input: unknown): AdminBranding {
  const raw = (input ?? {}) as Partial<AdminBranding>;
  const text = (value: unknown, fallback: string, max = 120) =>
    typeof value === 'string' ? value.trim().slice(0, max) : fallback;

  return {
    panelName: text(raw.panelName, DEFAULT_ADMIN_BRANDING.panelName, 60) || DEFAULT_ADMIN_BRANDING.panelName,
    logoMode: raw.logoMode === 'image' ? 'image' : 'text',
    logoText: text(raw.logoText, DEFAULT_ADMIN_BRANDING.logoText, 40),
    logoImageUrl: text(raw.logoImageUrl, '', 500),
    logoFont: (['display', 'sans', 'serif', 'mono'] as const).includes(
      raw.logoFont as AdminLogoFont,
    )
      ? (raw.logoFont as AdminLogoFont)
      : 'display',
    accentColor: HEX.test(raw.accentColor ?? '')
      ? (raw.accentColor as string)
      : DEFAULT_ADMIN_BRANDING.accentColor,
    supportEmail: text(raw.supportEmail, '', 120),
    supportUrl: text(raw.supportUrl, '', 300),
    footerNote: text(raw.footerNote, '', 120),
  };
}
