'use client';

import React, { createContext, useContext, useMemo } from 'react';
import { THEMES, type ThemeSpec } from '../themes.ts';
import type { PublicSiteSettings, ServiceItem } from '../types.ts';

export interface StudioContextValue {
  settings: PublicSiteSettings;
  services: ServiceItem[];
  theme: ThemeSpec;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({
  settings,
  services,
  children,
}: {
  settings: PublicSiteSettings;
  services: ServiceItem[];
  children: React.ReactNode;
}) {
  const value = useMemo<StudioContextValue>(
    () => ({
      settings,
      services,
      theme: THEMES[settings.activeThemeId] ?? THEMES['nordic-linen'],
    }),
    [settings, services],
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioContextValue {
  const value = useContext(StudioContext);
  if (!value) {
    throw new Error('Puck blocks must render inside <StudioProvider>.');
  }
  return value;
}
