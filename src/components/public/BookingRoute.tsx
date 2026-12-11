'use client';

import React from 'react';
import { useSearchParams } from 'next/navigation';
import BookingExperience from './BookingExperience.tsx';
import type {
  DogSize,
  PublicSiteSettings,
  ServiceItem,
} from '../../lib/types.ts';

const VALID_SIZES: DogSize[] = ['small', 'medium', 'large', 'xl'];

/**
 * Reads the booking query string on the client so the page itself can stay
 * static. The UX is the same: ?tab=manage, ?service=3 and ?size=large work.
 */
export default function BookingRoute(props: {
  settings: PublicSiteSettings;
  services: ServiceItem[];
  publicGateways: Array<{
    id: string;
    label: string;
    instructions: string;
    accountHandle: string;
  }>;
}) {
  const params = useSearchParams();
  const serviceParam = params.get('service');
  const sizeParam = params.get('size');

  return (
    <BookingExperience
      settings={props.settings}
      services={props.services}
      publicGateways={props.publicGateways}
      initialTab={params.get('tab') ?? undefined}
      initialServiceId={serviceParam ? Number(serviceParam) : undefined}
      initialSize={
        VALID_SIZES.includes(sizeParam as DogSize) ? (sizeParam as DogSize) : 'medium'
      }
    />
  );
}
