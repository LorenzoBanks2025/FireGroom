'use client';

import React from 'react';
import { useSearchParams } from 'next/navigation';
import BookingExperience from './BookingExperience.tsx';
import type {
  DogSize,
  PaymentTiming,
  PublicSiteSettings,
  ServiceItem,
  TaxConfig,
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
  /** Money rule from the studio settings. */
  paymentTiming?: PaymentTiming;
  depositPercent?: number;
  /** Tax rule, so the page and the server show the same total. */
  taxConfig?: TaxConfig;
}) {
  const params = useSearchParams();
  const serviceParam = params.get('service');
  const sizeParam = params.get('size');

  return (
    <BookingExperience
      settings={props.settings}
      services={props.services}
      publicGateways={props.publicGateways}
      paymentTiming={props.paymentTiming}
      depositPercent={props.depositPercent}
      taxConfig={props.taxConfig}
      initialTab={params.get('tab') ?? undefined}
      initialServiceId={serviceParam ? Number(serviceParam) : undefined}
      initialSize={
        VALID_SIZES.includes(sizeParam as DogSize) ? (sizeParam as DogSize) : 'medium'
      }
    />
  );
}
