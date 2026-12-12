'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Download,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { THEMES } from '../../lib/themes.ts';
import { trackBookingEvent } from '../../lib/analytics-client.ts';
import BookingStepper, { type BookingStep } from './BookingStepper.tsx';
import {
  buildCalendarSyncLinks,
  calculateMultiDogBookingTotals,
  computeNextRecurrenceDate,
  formatCurrencyCents,
  formatTimeDisplay,
  getServicePriceForSize,
  getZonedNow,
} from '../../lib/booking-logic.ts';
import TurnstileWidget from './TurnstileWidget.tsx';
import { buildChargePlan } from '../../lib/payments/plan.ts';
import { computeTax, formatTaxRate } from '../../lib/tax.ts';
import type {
  BookingRecord,
  DogSize,
  PaymentGatewayId,
  PaymentTiming,
  RecurrenceCadence,
  ServiceItem,
  PublicSiteSettings,
  TaxConfig,
} from '../../lib/types.ts';

interface PublicGateway {
  id: string;
  label: string;
  instructions: string;
  accountHandle: string;
}

/** Used when the studio has no payment method turned on. */
const PAY_AT_STUDIO: PublicGateway = {
  id: 'pay_at_studio',
  label: 'Pay at the studio',
  instructions: 'Pay when you arrive. The studio marks the visit paid.',
  accountHandle: '',
};

interface BookingExperienceProps {
  settings: PublicSiteSettings;
  services: ServiceItem[];
  publicGateways: PublicGateway[];
  /** Money rule from the studio settings, when the page can pass it. */
  paymentTiming?: PaymentTiming;
  depositPercent?: number;
  /** Tax rule from the studio settings. Empty means no tax line. */
  taxConfig?: TaxConfig;
  initialTab?: string;
  initialServiceId?: number;
  initialSize?: DogSize;
}

interface DogDraft {
  uid: string;
  name: string;
  breed: string;
  size: DogSize;
  weightLbs: number;
  coatType: string;
  notes: string;
  serviceId: number;
  addonIds: number[];
}

const BOOKING_STEPS: readonly BookingStep[] = [
  { id: 'dogs', label: 'Dogs & packages', hint: 'Who is coming in' },
  { id: 'time', label: 'Date & time', hint: 'Pick a start time' },
  { id: 'contact', label: 'Contact & payment', hint: 'How we reach you' },
  { id: 'review', label: 'Review', hint: 'Confirm the visit' },
];

function getDefaultOpenDate(settings: PublicSiteSettings): string {
  // Use the studio's own calendar day, not the server's UTC day.
  const todayStr = getZonedNow(settings.timezone).date;
  for (let i = 1; i <= 14; i++) {
    const candidate = new Date(`${todayStr}T12:00:00Z`);
    candidate.setUTCDate(candidate.getUTCDate() + i);
    const day = candidate.getUTCDay();
    const hours = settings.operatingHours.find((h) => h.day === day);
    if (hours && !hours.closed) {
      return candidate.toISOString().slice(0, 10);
    }
  }
  return todayStr;
}

export default function BookingExperience({
  settings,
  services,
  publicGateways,
  paymentTiming,
  depositPercent = 0,
  taxConfig,
  initialTab = 'book',
  initialServiceId,
  initialSize = 'medium',
}: BookingExperienceProps) {
  const theme = THEMES[settings.activeThemeId] ?? THEMES['nordic-linen'];
  const packages = useMemo(
    () => services.filter((s) => s.category === 'package'),
    [services],
  );
  const addons = useMemo(
    () => services.filter((s) => s.category === 'addon'),
    [services],
  );

  const defaultPackageId =
    initialServiceId && packages.some((p) => p.id === initialServiceId)
      ? initialServiceId
      : packages[1]?.id ?? packages[0]?.id ?? 1;

  const [tab, setTab] = useState<'book' | 'manage'>(
    initialTab === 'manage' ? 'manage' : 'book',
  );

  // Booking form state
  const [dogs, setDogs] = useState<DogDraft[]>([
    {
      uid: 'dog-1',
      name: '',
      breed: '',
      size: initialSize,
      weightLbs: 30,
      coatType: 'Double Coat',
      notes: '',
      serviceId: defaultPackageId,
      addonIds: [],
    },
  ]);

  const [appointmentDate, setAppointmentDate] = useState<string>(() =>
    getDefaultOpenDate(settings),
  );
  const [slots, setSlots] = useState<
    Array<{ time: string; label: string; available: boolean }>
  >([]);
  const [loadedDate, setLoadedDate] = useState('');
  const loadingSlots = loadedDate !== appointmentDate;
  const [appointmentTime, setAppointmentTime] = useState<string>('');
  const [recurrence, setRecurrence] = useState<RecurrenceCadence>('none');

  // A promo code is checked on the server, so the client sees the real amount.
  const [promoInput, setPromoInput] = useState('');
  const [promo, setPromo] = useState<{
    code: string;
    label: string;
    discountCents: number;
  } | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoError, setPromoError] = useState('');

  // Closing minute for the chosen date, so the UI can dim slots that cannot fit.
  const closingMinute = useMemo(() => {
    const day = new Date(`${appointmentDate}T12:00:00Z`);
    if (Number.isNaN(day.getTime())) return null;
    const schedule = settings.operatingHours.find((h) => h.day === day.getUTCDay());
    if (!schedule || schedule.closed) return null;
    const [hours, minutes] = schedule.close.split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
    return hours * 60 + minutes;
  }, [appointmentDate, settings.operatingHours]);

  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [smsOptIn, setSmsOptIn] = useState(true);
  const [notes, setNotes] = useState('');
  const [paymentGateway, setPaymentGateway] = useState<PaymentGatewayId>(
    (publicGateways[0]?.id as PaymentGatewayId) ?? 'pay_at_studio',
  );

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  // Bot-check token from Turnstile, and a counter that clears it after a fail.
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaReset, setCaptchaReset] = useState(0);

  function resetCaptcha() {
    setCaptchaToken('');
    setCaptchaReset((n) => n + 1);
  }
  const [step, setStep] = useState(0);
  const [stepDirection, setStepDirection] = useState<'forward' | 'back'>('forward');
  const formTopRef = useRef<HTMLDivElement>(null);
  const [confirmation, setConfirmation] = useState<{
    booking: BookingRecord;
    calendarLinks: { googleUrl: string; outlookUrl: string; icsContent: string };
    notificationsDispatched: { sms: boolean; email: boolean };
    checkoutUrl: string | null;
    paymentPlan?: {
      timing?: PaymentTiming;
      mode?: 'none' | 'deposit' | 'full' | 'authorize';
      amountCents?: number;
      depositPercent?: number;
      note?: string;
      holdsFunds?: boolean;
      /** Older answers carry these two names. */
      chargeCents?: number;
      paymentKind?: string;
    };
  } | null>(null);

  // Manage / Reschedule / Cancel state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [managedBooking, setManagedBooking] = useState<BookingRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(() =>
    getDefaultOpenDate(settings),
  );
  const [rescheduleSlots, setRescheduleSlots] = useState<
    Array<{ time: string; label: string; available: boolean }>
  >([]);
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [manageMessage, setManageMessage] = useState('');

  // Load slots for booking date
  useEffect(() => {
    let active = true;
    fetch(`/api/public/slots?date=${encodeURIComponent(appointmentDate)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const fetched = (data.availableSlots ?? []) as Array<{
          time: string;
          label: string;
          available: boolean;
        }>;
        setSlots(fetched);
        const firstOpen = fetched.find((s) => s.available);
        setAppointmentTime((prev) =>
          fetched.some((s) => s.time === prev && s.available)
            ? prev
            : firstOpen?.time ?? '',
        );
      })
      .catch(() => {
        if (active) setSlots([]);
      })
      .finally(() => {
        if (active) setLoadedDate(appointmentDate);
      });
    return () => {
      active = false;
    };
  }, [appointmentDate]);

  // Load slots for reschedule date
  useEffect(() => {
    if (tab !== 'manage' || !managedBooking) return;
    let active = true;
    fetch(`/api/public/slots?date=${encodeURIComponent(rescheduleDate)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const fetched = (data.availableSlots ?? []) as Array<{
          time: string;
          label: string;
          available: boolean;
        }>;
        setRescheduleSlots(fetched);
        const firstOpen = fetched.find((s) => s.available);
        setRescheduleTime(firstOpen?.time ?? '');
      })
      .catch(() => {
        if (active) setRescheduleSlots([]);
      });
    return () => {
      active = false;
    };
  }, [tab, managedBooking, rescheduleDate]);

  const totals = useMemo(() => {
    try {
      return calculateMultiDogBookingTotals(
        dogs.map((d) => ({
          size: d.size,
          serviceId: d.serviceId,
          addonIds: d.addonIds,
        })),
        services,
      );
    } catch {
      return {
        lineSubtotals: [],
        rawTotalCents: 0,
        multiDogDiscountCents: 0,
        finalTotalCents: 0,
        totalDurationMinutes: 0,
      };
    }
  }, [dogs, services]);

  // The studio timing may arrive as a prop or inside the public settings.
  const studioTiming: PaymentTiming | undefined =
    paymentTiming ?? (settings as { paymentTiming?: PaymentTiming }).paymentTiming;

  // A code comes off before tax, so the studio never charges tax on money the
  // client does not pay. The cap stops a code taking more than the visit costs.
  const promoDiscountCents = promo
    ? Math.min(promo.discountCents, totals.finalTotalCents)
    : 0;
  const discountedTotalCents = Math.max(0, totals.finalTotalCents - promoDiscountCents);

  // Tax comes last, so the client sees the same total the server charges.
  const tax = useMemo(
    () => computeTax({ totalCents: discountedTotalCents, config: taxConfig ?? null }),
    [discountedTotalCents, taxConfig],
  );
  const visitTotalCents = tax.totalCents;
  const money = (cents: number) => formatCurrencyCents(cents, settings.currency);

  /** What the client does at booking with the current choice. */
  const chargePlan = useMemo(() => {
    if (!studioTiming) return null;
    return buildChargePlan({
      gateway: paymentGateway,
      timing: studioTiming,
      depositPercent,
      totalCents: visitTotalCents,
      currency: settings.currency,
    });
  }, [studioTiming, paymentGateway, depositPercent, visitTotalCents, settings.currency]);

  async function applyPromo() {
    const code = promoInput.trim();
    if (!code) {
      setPromoError('Type a code first.');
      return;
    }
    setPromoBusy(true);
    setPromoError('');
    try {
      const res = await fetch('/api/public/promos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          totalCents: totals.finalTotalCents,
          email: ownerEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromo(null);
        setPromoError(data.error ?? 'That code did not work.');
        return;
      }
      setPromo({
        code: String(data.code ?? code).toUpperCase(),
        label: String(data.label ?? ''),
        discountCents: Number(data.discountCents) || 0,
      });
    } catch {
      setPromoError('Could not check that code. Please try again.');
    } finally {
      setPromoBusy(false);
    }
  }

  function clearPromo() {
    setPromo(null);
    setPromoInput('');
    setPromoError('');
  }

  function addDog() {
    setDogs((prev) => [
      ...prev,
      {
        uid: `dog-${Date.now()}-${prev.length + 1}`,
        name: '',
        breed: '',
        size: 'medium',
        weightLbs: 30,
        coatType: 'Double Coat',
        notes: '',
        serviceId: defaultPackageId,
        addonIds: [],
      },
    ]);
  }

  function removeDog(uid: string) {
    setDogs((prev) => (prev.length > 1 ? prev.filter((d) => d.uid !== uid) : prev));
  }

  function updateDog(uid: string, patch: Partial<DogDraft>) {
    setDogs((prev) =>
      prev.map((d) => (d.uid === uid ? { ...d, ...patch } : d)),
    );
  }

  function toggleAddon(uid: string, addonId: number) {
    setDogs((prev) =>
      prev.map((d) => {
        if (d.uid !== uid) return d;
        const exists = d.addonIds.includes(addonId);
        return {
          ...d,
          addonIds: exists
            ? d.addonIds.filter((id) => id !== addonId)
            : [...d.addonIds, addonId],
        };
      }),
    );
  }

  function validateStep(index: number): string | null {
    if (index === 0) {
      for (let i = 0; i < dogs.length; i++) {
        if (!dogs[i].name.trim() || !dogs[i].breed.trim()) {
          return `Please enter a name and breed for Dog #${i + 1}.`;
        }
      }
      return null;
    }
    if (index === 1) {
      if (!appointmentDate) return 'Please choose an appointment date.';
      if (!appointmentTime) return 'Please pick an open start time.';
      return null;
    }
    if (index === 2) {
      if (!ownerName.trim() || !ownerEmail.trim() || !ownerPhone.trim()) {
        return 'Please fill in your name, email address, and mobile phone number.';
      }
      return null;
    }
    return null;
  }

  function goToStep(next: number) {
    const clamped = Math.max(0, Math.min(BOOKING_STEPS.length - 1, next));
    setStepDirection(clamped >= step ? 'forward' : 'back');
    setStep(clamped);
    setFormError('');
    requestAnimationFrame(() => {
      formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function handleContinue() {
    const error = validateStep(step);
    if (error) {
      setFormError(error);
      return;
    }
    goToStep(step + 1);
  }

  async function handleSubmitBooking(e: React.FormEvent) {
    e.preventDefault();
    if (step < BOOKING_STEPS.length - 1) {
      handleContinue();
      return;
    }
    setFormError('');

    if (!ownerName.trim() || !ownerEmail.trim() || !ownerPhone.trim()) {
      setFormError('Please fill in your name, email address, and mobile phone number.');
      return;
    }
    if (!appointmentDate || !appointmentTime) {
      setFormError('Please pick an open appointment date and time slot.');
      return;
    }
    for (let i = 0; i < dogs.length; i++) {
      if (!dogs[i].name.trim() || !dogs[i].breed.trim()) {
        setFormError(`Please enter a name and breed for Dog #${i + 1}.`);
        return;
      }
    }

    // The bot check runs only when the studio saved a Turnstile key.
    const needsCaptcha = Boolean(settings.turnstileSiteKey);
    if (needsCaptcha && !captchaToken) {
      setFormError('Please finish the quick bot check, then press Confirm.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName,
          ownerEmail,
          ownerPhone,
          smsOptIn,
          appointmentDate,
          appointmentTime,
          recurrence,
          paymentGateway,
          promoCode: promo?.code ?? undefined,
          notes,
          captchaToken: captchaToken || undefined,
          dogs: dogs.map((d) => ({
            name: d.name,
            breed: d.breed,
            size: d.size,
            weightLbs: d.weightLbs,
            coatType: d.coatType,
            notes: d.notes,
            serviceId: d.serviceId,
            addonIds: d.addonIds,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Unable to submit booking.');
        resetCaptcha();
        return;
      }
      setConfirmation({
        booking: data.booking,
        calendarLinks: data.calendarLinks,
        notificationsDispatched: data.notificationsDispatched,
        checkoutUrl: data.checkoutUrl ?? null,
        paymentPlan: data.paymentPlan,
      });
      trackBookingEvent(settings.analyticsConfig, 'schedule', {
        valueCents: data.booking.totalCents,
        currency: settings.currency,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setFormError('Network error submitting booking. Please try again.');
      resetCaptcha();
    } finally {
      setSubmitting(false);
    }
  }

  function downloadIcs(icsContent: string, code: string) {
    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `firegroom-${code}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleLookupBooking(e: React.FormEvent) {
    e.preventDefault();
    setLookupError('');
    setManageMessage('');
    if (!lookupCode.trim() || !lookupEmail.trim()) {
      setLookupError('Enter both your booking confirmation code and email.');
      return;
    }
    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/public/bookings?code=${encodeURIComponent(lookupCode)}&email=${encodeURIComponent(lookupEmail)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || 'Booking not found.');
        setManagedBooking(null);
        return;
      }
      setManagedBooking(data.booking);
    } catch {
      setLookupError('Unable to look up booking.');
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleRescheduleOrCancel(action: 'reschedule' | 'cancel') {
    if (!managedBooking) return;
    setLookupError('');
    setManageMessage('');
    setLookupLoading(true);
    try {
      const res = await fetch('/api/public/bookings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingCode: managedBooking.bookingCode,
          email: managedBooking.clientEmail,
          action,
          appointmentDate: rescheduleDate,
          appointmentTime: rescheduleTime,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLookupError(data.error || 'Unable to update booking.');
        return;
      }
      setManagedBooking(data.booking);
      setManageMessage(
        action === 'cancel'
          ? 'Your appointment has been cancelled and an SMS confirmation was sent.'
          : `Appointment rescheduled to ${data.booking.appointmentDate} at ${formatTimeDisplay(data.booking.appointmentTime)}.`,
      );
    } catch {
      setLookupError('Failed to update appointment.');
    } finally {
      setLookupLoading(false);
    }
  }

  const nextRecurrencePreview = computeNextRecurrenceDate(appointmentDate, recurrence);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16 space-y-10">
      {/* Header & Mode Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1
            className="text-3xl sm:text-4xl font-semibold tracking-tight"
            style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
          >
            Book or Manage Your Grooming Visit
          </h1>
          <p className="text-base" style={{ color: theme.palette.muted }}>
            Reserve single or multi-dog sessions, set recurring care plans, or reschedule online anytime.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Booking Actions"
          className={`inline-flex p-1 border shrink-0 ${theme.geometry.buttonClass}`}
          style={{
            backgroundColor: theme.palette.surfaceAlt,
            borderColor: theme.palette.border,
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'book'}
            onClick={() => setTab('book')}
            className={`px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${theme.geometry.buttonClass}`}
            style={{
              backgroundColor: tab === 'book' ? theme.palette.accent : 'transparent',
              color: tab === 'book' ? theme.palette.accentInk : theme.palette.muted,
            }}
          >
            Book Appointment
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'manage'}
            onClick={() => setTab('manage')}
            className={`px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${theme.geometry.buttonClass}`}
            style={{
              backgroundColor: tab === 'manage' ? theme.palette.accent : 'transparent',
              color: tab === 'manage' ? theme.palette.accentInk : theme.palette.muted,
            }}
          >
            Reschedule / Cancel
          </button>
        </div>
      </div>

      {/* TAB 1: BOOK APPOINTMENT */}
      {tab === 'book' && (
        <>
          {confirmation ? (
            <section
              className={`p-8 sm:p-10 space-y-8 ${theme.geometry.cardClass}`}
              style={{
                backgroundColor: theme.palette.surface,
                borderColor: theme.palette.border,
              }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b" style={{ borderColor: theme.palette.border }}>
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: theme.palette.accent }}>
                    <Check className="w-4 h-4" />
                    <span>Appointment Confirmed</span>
                  </div>
                  <h2
                    className="text-2xl sm:text-3xl font-semibold"
                    style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                  >
                    Confirmation Code: {confirmation.booking.bookingCode}
                  </h2>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs" style={{ color: theme.palette.muted }}>
                    Total Paid / Reserved
                  </p>
                  <p className="text-2xl font-bold tabular-nums" style={{ color: theme.palette.ink }}>
                    {formatCurrencyCents(confirmation.booking.totalCents, settings.currency)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
                <div className="space-y-1">
                  <p className="font-semibold" style={{ color: theme.palette.ink }}>
                    Date & Time
                  </p>
                  <p style={{ color: theme.palette.muted }}>
                    {confirmation.booking.appointmentDate} ·{' '}
                    {formatTimeDisplay(confirmation.booking.appointmentTime)}
                  </p>
                  <p className="text-xs" style={{ color: theme.palette.muted }}>
                    Estimated duration: {confirmation.booking.totalDurationMinutes} min
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="font-semibold" style={{ color: theme.palette.ink }}>
                    Notifications & Reminders
                  </p>
                  <p style={{ color: theme.palette.muted }}>
                    {confirmation.notificationsDispatched.sms
                      ? `SMS confirmation sent to ${confirmation.booking.clientPhone}`
                      : 'No SMS sent (SMS is off or not set up)'}
                  </p>
                  <p className="text-xs" style={{ color: theme.palette.muted }}>
                    {confirmation.booking.recurrence !== 'none'
                      ? `Recurring (${confirmation.booking.recurrence.replace(/_/g, ' ')}) · Next: ${confirmation.booking.nextOccurrenceDate}`
                      : 'One-time appointment'}
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="font-semibold" style={{ color: theme.palette.ink }}>
                    Payment Method
                  </p>
                  <p style={{ color: theme.palette.muted }}>
                    {publicGateways.find((g) => g.id === confirmation.booking.paymentGateway)
                      ?.label ??
                      (confirmation.booking.paymentGateway === 'pay_at_studio'
                        ? 'Pay at the studio'
                        : confirmation.booking.paymentGateway.replace(/_/g, ' '))}
                  </p>
                  <p className="text-xs capitalize" style={{ color: theme.palette.muted }}>
                    Status: {confirmation.booking.paymentStatus.replace(/_/g, ' ')}
                  </p>
                  {(() => {
                    const plan = confirmation.paymentPlan;
                    if (!plan) return null;
                    const mode =
                      plan.mode ??
                      (plan.paymentKind === 'deposit'
                        ? 'deposit'
                        : plan.paymentKind === 'full'
                          ? 'full'
                          : undefined);
                    const amount = plan.amountCents ?? plan.chargeCents ?? 0;
                    const total = confirmation.booking.totalCents;
                    const money = (cents: number) =>
                      formatCurrencyCents(cents, settings.currency);
                    const line =
                      mode === 'deposit'
                        ? `${money(amount)} deposit paid, ${money(Math.max(0, total - amount))} due at pickup.`
                        : mode === 'full'
                          ? `${money(amount)} paid in full.`
                          : mode === 'authorize'
                            ? `${money(amount)} held on your card, charged at pickup (not charged yet).`
                            : mode === 'none'
                              ? `Nothing paid now, ${money(total)} due at pickup.`
                              : plan.note;
                    if (!line) return null;
                    return (
                      <p className="text-xs" style={{ color: theme.palette.muted }}>
                        {line}
                      </p>
                    );
                  })()}
                  {confirmation.checkoutUrl ? (
                    <a
                      href={confirmation.checkoutUrl}
                      onClick={() =>
                        trackBookingEvent(
                          settings.analyticsConfig,
                          'begin_checkout',
                          {
                            valueCents: confirmation.booking.totalCents,
                            currency: settings.currency,
                          },
                        )
                      }
                      className={`inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white ${theme.geometry.buttonClass}`}
                      style={{ backgroundColor: theme.palette.ink }}
                    >
                      {confirmation.paymentPlan?.mode === 'authorize'
                        ? 'Hold the amount securely'
                        : 'Pay now securely'}
                    </a>
                  ) : (
                    <p className="text-xs" style={{ color: theme.palette.muted }}>
                      {(() => {
                        const gw = publicGateways.find(
                          (g) => g.id === confirmation.booking.paymentGateway,
                        );
                        if (
                          confirmation.booking.paymentStatus === 'paid' ||
                          confirmation.booking.paymentStatus === 'deposit_paid'
                        ) {
                          return 'Payment received. Thank you.';
                        }
                        if (!gw) return 'Pay at the studio when you arrive.';
                        return `${gw.accountHandle ? `${gw.accountHandle}. ` : ''}${gw.instructions}`;
                      })()}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                  Grooming Roster
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {confirmation.booking.items.map((item, idx) => (
                    <div
                      key={idx}
                      className={`p-4 flex items-center justify-between gap-4 border ${theme.geometry.cardClass}`}
                      style={{
                        backgroundColor: theme.palette.surfaceAlt,
                        borderColor: theme.palette.border,
                      }}
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-sm" style={{ color: theme.palette.ink }}>
                          {item.dogName} · {item.breed}
                        </p>
                        <p className="text-xs" style={{ color: theme.palette.muted }}>
                          {item.serviceName}
                          {item.addonNames.length > 0 ? ` + ${item.addonNames.join(', ')}` : ''}
                        </p>
                      </div>
                      <span className="font-semibold text-sm tabular-nums" style={{ color: theme.palette.ink }}>
                        {formatCurrencyCents(item.subtotalCents, settings.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Calendar Sync Actions (Google, Outlook, ICS) */}
              <div className="pt-4 border-t flex flex-wrap items-center gap-3" style={{ borderColor: theme.palette.border }}>
                <a
                  href={confirmation.calendarLinks.googleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border ${theme.geometry.buttonClass}`}
                  style={{ borderColor: theme.palette.border, color: theme.palette.ink }}
                >
                  <Calendar className="w-4 h-4" />
                  Add to Google Calendar
                </a>
                <a
                  href={confirmation.calendarLinks.outlookUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border ${theme.geometry.buttonClass}`}
                  style={{ borderColor: theme.palette.border, color: theme.palette.ink }}
                >
                  <Calendar className="w-4 h-4" />
                  Add to Outlook Calendar
                </a>
                <button
                  type="button"
                  onClick={() =>
                    downloadIcs(
                      confirmation.calendarLinks.icsContent,
                      confirmation.booking.bookingCode,
                    )
                  }
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border ${theme.geometry.buttonClass}`}
                  style={{ borderColor: theme.palette.border, color: theme.palette.ink }}
                >
                  <Download className="w-4 h-4" />
                  Download .ics File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLookupCode(confirmation.booking.bookingCode);
                    setLookupEmail(confirmation.booking.clientEmail);
                    setManagedBooking(confirmation.booking);
                    setTab('manage');
                  }}
                  className={`inline-flex items-center px-4 py-2.5 text-xs font-semibold ${theme.geometry.buttonClass}`}
                  style={{
                    backgroundColor: theme.palette.accent,
                    color: theme.palette.accentInk,
                  }}
                >
                  Reschedule or Manage Online
                </button>
              </div>
            </section>
          ) : (
            <form
              onSubmit={handleSubmitBooking}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
            >
              {/* Left Column: Multi-step controls */}
              <div ref={formTopRef} className="lg:col-span-8 space-y-6 scroll-mt-24">
                <BookingStepper
                  steps={BOOKING_STEPS}
                  current={step}
                  onSelect={goToStep}
                  theme={theme}
                />

                <div
                  key={step}
                  aria-live="polite"
                  className={
                    stepDirection === 'forward' ? 'fg-step-forward' : 'fg-step-back'
                  }
                >
                {/* 1. Dogs & Packages */}
                {step === 0 && (
                <section
                  className={`p-6 sm:p-8 space-y-6 ${theme.geometry.cardClass}`}
                  style={{
                    backgroundColor: theme.palette.surface,
                    borderColor: theme.palette.border,
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2
                        className="text-xl font-semibold"
                        style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                      >
                        1. Dogs & Grooming Packages
                      </h2>
                      <p className="text-sm" style={{ color: theme.palette.muted }}>
                        Add 2 or more dogs for an automatic 10% multi-dog household discount.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addDog}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border whitespace-nowrap shrink-0 ${theme.geometry.buttonClass}`}
                      style={{
                        borderColor: theme.palette.accent,
                        color: theme.palette.accent,
                      }}
                    >
                      <Plus className="w-4 h-4" />
                      Add Another Dog
                    </button>
                  </div>

                  <div className="space-y-6">
                    {dogs.map((dog, index) => (
                      <div
                        key={dog.uid}
                        className={`p-5 space-y-5 border ${theme.geometry.cardClass}`}
                        style={{
                          backgroundColor: theme.palette.surfaceAlt,
                          borderColor: theme.palette.border,
                        }}
                      >
                        <div className="flex items-center justify-between gap-4">
                          <h3 className="text-base font-semibold" style={{ color: theme.palette.ink }}>
                            Dog #{index + 1}
                          </h3>
                          {dogs.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove Dog ${index + 1}`}
                              onClick={() => removeDog(dog.uid)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remove
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label
                              htmlFor={`dog-name-${dog.uid}`}
                              className="block text-xs font-semibold mb-1.5"
                              style={{ color: theme.palette.ink }}
                            >
                              Dog’s Name *
                            </label>
                            <input
                              id={`dog-name-${dog.uid}`}
                              type="text"
                              required
                              placeholder="e.g. Barnaby"
                              value={dog.name}
                              onChange={(e) => updateDog(dog.uid, { name: e.target.value })}
                              className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                              style={{
                                backgroundColor: theme.palette.surface,
                                borderColor: theme.palette.border,
                                color: theme.palette.ink,
                              }}
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`dog-breed-${dog.uid}`}
                              className="block text-xs font-semibold mb-1.5"
                              style={{ color: theme.palette.ink }}
                            >
                              Breed *
                            </label>
                            <input
                              id={`dog-breed-${dog.uid}`}
                              type="text"
                              required
                              placeholder="e.g. Mini Goldendoodle"
                              value={dog.breed}
                              onChange={(e) => updateDog(dog.uid, { breed: e.target.value })}
                              className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                              style={{
                                backgroundColor: theme.palette.surface,
                                borderColor: theme.palette.border,
                                color: theme.palette.ink,
                              }}
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`dog-size-${dog.uid}`}
                              className="block text-xs font-semibold mb-1.5"
                              style={{ color: theme.palette.ink }}
                            >
                              Weight Tier
                            </label>
                            <select
                              id={`dog-size-${dog.uid}`}
                              value={dog.size}
                              onChange={(e) =>
                                updateDog(dog.uid, { size: e.target.value as DogSize })
                              }
                              className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                              style={{
                                backgroundColor: theme.palette.surface,
                                borderColor: theme.palette.border,
                                color: theme.palette.ink,
                              }}
                            >
                              <option value="small">Small (Under 20 lbs)</option>
                              <option value="medium">Medium (20–45 lbs)</option>
                              <option value="large">Large (46–75 lbs)</option>
                              <option value="xl">XL (76+ lbs)</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`dog-package-${dog.uid}`}
                              className="block text-xs font-semibold mb-1.5"
                              style={{ color: theme.palette.ink }}
                            >
                              Grooming Package
                            </label>
                            <select
                              id={`dog-package-${dog.uid}`}
                              value={dog.serviceId}
                              onChange={(e) =>
                                updateDog(dog.uid, { serviceId: Number(e.target.value) })
                              }
                              className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                              style={{
                                backgroundColor: theme.palette.surface,
                                borderColor: theme.palette.border,
                                color: theme.palette.ink,
                              }}
                            >
                              {packages.map((pkg) => (
                                <option key={pkg.id} value={pkg.id}>
                                  {pkg.name} —{' '}
                                  {formatCurrencyCents(
                                    getServicePriceForSize(pkg, dog.size),
                                    settings.currency,
                                  )}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {addons.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold" style={{ color: theme.palette.ink }}>
                              Optional Coat & Spa Add-Ons
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              {addons.map((addon) => {
                                const checked = dog.addonIds.includes(addon.id);
                                return (
                                  <label
                                    key={addon.id}
                                    className={`flex items-start gap-2.5 p-3 text-xs cursor-pointer border ${theme.geometry.buttonClass}`}
                                    style={{
                                      backgroundColor: theme.palette.surface,
                                      borderColor: checked
                                        ? theme.palette.accent
                                        : theme.palette.border,
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleAddon(dog.uid, addon.id)}
                                      className="mt-0.5"
                                    />
                                    <span>
                                      <span className="block font-semibold" style={{ color: theme.palette.ink }}>
                                        {addon.name}
                                      </span>
                                      <span className="tabular-nums" style={{ color: theme.palette.muted }}>
                                        +
                                        {formatCurrencyCents(
                                          getServicePriceForSize(addon, dog.size),
                                          settings.currency,
                                        )}
                                      </span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor={`dog-notes-${dog.uid}`}
                            className="block text-xs font-semibold mb-1.5"
                            style={{ color: theme.palette.ink }}
                          >
                            Coat or Temperament Notes
                          </label>
                          <input
                            id={`dog-notes-${dog.uid}`}
                            type="text"
                            placeholder="e.g. Sensitive ears, 1/2 inch trim all over"
                            value={dog.notes}
                            onChange={(e) => updateDog(dog.uid, { notes: e.target.value })}
                            className={`w-full px-3.5 py-2 text-sm ${theme.geometry.inputClass}`}
                            style={{
                              backgroundColor: theme.palette.surface,
                              borderColor: theme.palette.border,
                              color: theme.palette.ink,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                )}

                {/* 2. Date, Time & Recurrence */}
                {step === 1 && (
                <section
                  className={`p-6 sm:p-8 space-y-6 ${theme.geometry.cardClass}`}
                  style={{
                    backgroundColor: theme.palette.surface,
                    borderColor: theme.palette.border,
                  }}
                >
                  <h2
                    className="text-xl font-semibold"
                    style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                  >
                    2. Date, Time & Recurring Schedule
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="booking-date"
                        className="block text-xs font-semibold mb-1.5"
                        style={{ color: theme.palette.ink }}
                      >
                        Appointment Date *
                      </label>
                      <input
                        id="booking-date"
                        type="date"
                        required
                        value={appointmentDate}
                        onChange={(e) => setAppointmentDate(e.target.value)}
                        className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                        style={{
                          backgroundColor: theme.palette.surface,
                          borderColor: theme.palette.border,
                          color: theme.palette.ink,
                        }}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="booking-recurrence"
                        className="block text-xs font-semibold mb-1.5"
                        style={{ color: theme.palette.ink }}
                      >
                        Recurring Grooming Cadence
                      </label>
                      <div className="relative">
                        <select
                          id="booking-recurrence"
                          value={recurrence}
                          onChange={(e) =>
                            setRecurrence(e.target.value as RecurrenceCadence)
                          }
                          className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                          style={{
                            backgroundColor: theme.palette.surface,
                            borderColor: theme.palette.border,
                            color: theme.palette.ink,
                          }}
                        >
                          <option value="none">One-time appointment</option>
                          <option value="weekly">Weekly</option>
                          <option value="biweekly">Every 2 weeks</option>
                          <option value="every_4_weeks">Every 4 weeks (Recommended)</option>
                          <option value="monthly">Monthly</option>
                        </select>
                      </div>
                      {nextRecurrencePreview && (
                        <p className="mt-1.5 text-xs flex items-center gap-1.5" style={{ color: theme.palette.muted }}>
                          <Repeat className="w-3.5 h-3.5" />
                          Next visit auto-scheduled for {nextRecurrencePreview}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold" style={{ color: theme.palette.ink }}>
                      Available Start Times ({settings.timezone})
                    </p>
                    {loadingSlots ? (
                      <p className="text-sm" style={{ color: theme.palette.muted }}>
                        Checking open studio slots...
                      </p>
                    ) : slots.length === 0 ? (
                      <div className="space-y-2">
                        <p className="text-sm" style={{ color: theme.palette.muted }}>
                          The studio is closed on this day. Please pick another date.
                        </p>
                        <a
                          href={`/waitlist?service=${encodeURIComponent(
                            packages.find((p) => p.id === dogs[0]?.serviceId)?.name ?? '',
                          )}&date=${encodeURIComponent(appointmentDate)}`}
                          className="text-xs font-semibold underline underline-offset-2"
                          style={{ color: theme.palette.accent }}
                        >
                          Ask for an earlier opening
                        </a>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2.5">
                        {slots.map((slot) => {
                          const selected = appointmentTime === slot.time;
                          const [hh, mm] = slot.time.split(':').map(Number);
                          const tooLate =
                            closingMinute !== null &&
                            hh * 60 + mm + totals.totalDurationMinutes > closingMinute;
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={!slot.available || tooLate}
                              onClick={() => setAppointmentTime(slot.time)}
                              className={`px-4 py-2 text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${theme.geometry.buttonClass}`}
                              style={{
                                backgroundColor: selected
                                  ? theme.palette.accent
                                  : theme.palette.surfaceAlt,
                                borderColor: selected
                                  ? theme.palette.accent
                                  : theme.palette.border,
                                color: selected ? theme.palette.accentInk : theme.palette.ink,
                              }}
                            >
                              {slot.label}
                              {!slot.available ? ' (Booked)' : tooLate ? ' (Too late)' : ''}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {!loadingSlots && slots.length > 0 && slots.every((slot) => !slot.available) && (
                      <a
                        href={`/waitlist?service=${encodeURIComponent(
                          packages.find((p) => p.id === dogs[0]?.serviceId)?.name ?? '',
                        )}&date=${encodeURIComponent(appointmentDate)}`}
                        className="inline-block text-xs font-semibold underline underline-offset-2"
                        style={{ color: theme.palette.accent }}
                      >
                        Every time is booked. Ask for an earlier opening
                      </a>
                    )}
                  </div>
                </section>
                )}

                {/* 3. Owner Details & Payment Method */}
                {step === 2 && (
                <section
                  className={`p-6 sm:p-8 space-y-6 ${theme.geometry.cardClass}`}
                  style={{
                    backgroundColor: theme.palette.surface,
                    borderColor: theme.palette.border,
                  }}
                >
                  <h2
                    className="text-xl font-semibold"
                    style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                  >
                    3. Owner Contact & Payment Gateway
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label
                        htmlFor="owner-name"
                        className="block text-xs font-semibold mb-1.5"
                        style={{ color: theme.palette.ink }}
                      >
                        Full Name *
                      </label>
                      <input
                        id="owner-name"
                        type="text"
                        required
                        placeholder="Alex Morgan"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                        style={{
                          backgroundColor: theme.palette.surface,
                          borderColor: theme.palette.border,
                          color: theme.palette.ink,
                        }}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="owner-email"
                        className="block text-xs font-semibold mb-1.5"
                        style={{ color: theme.palette.ink }}
                      >
                        Email Address *
                      </label>
                      <input
                        id="owner-email"
                        type="email"
                        required
                        placeholder="alex@example.com"
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                        style={{
                          backgroundColor: theme.palette.surface,
                          borderColor: theme.palette.border,
                          color: theme.palette.ink,
                        }}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="owner-phone"
                        className="block text-xs font-semibold mb-1.5"
                        style={{ color: theme.palette.ink }}
                      >
                        Mobile Phone (for SMS) *
                      </label>
                      <input
                        id="owner-phone"
                        type="tel"
                        required
                        placeholder="(503) 555-0192"
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                        style={{
                          backgroundColor: theme.palette.surface,
                          borderColor: theme.palette.border,
                          color: theme.palette.ink,
                        }}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-sm cursor-pointer" style={{ color: theme.palette.ink }}>
                    <input
                      type="checkbox"
                      checked={smsOptIn}
                      onChange={(e) => setSmsOptIn(e.target.checked)}
                    />
                    <span>Send instant SMS booking confirmation and 24-hour reminder</span>
                  </label>

                  <div className="space-y-3">
                    <p className="text-xs font-semibold" style={{ color: theme.palette.ink }}>
                      Select Payment Gateway
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(publicGateways.length > 0 ? publicGateways : [PAY_AT_STUDIO]).map((gw) => {
                        const selected = paymentGateway === gw.id;
                        return (
                          <button
                            key={gw.id}
                            type="button"
                            onClick={() => setPaymentGateway(gw.id as PaymentGatewayId)}
                            className={`text-left p-3.5 border transition-colors ${theme.geometry.buttonClass}`}
                            style={{
                              backgroundColor: selected
                                ? theme.palette.surfaceAlt
                                : theme.palette.surface,
                              borderColor: selected
                                ? theme.palette.accent
                                : theme.palette.border,
                            }}
                          >
                            <p className="text-xs font-semibold" style={{ color: theme.palette.ink }}>
                              {gw.label}
                            </p>
                            <p className="text-[11px] mt-1" style={{ color: theme.palette.muted }}>
                              {gw.accountHandle ? `${gw.accountHandle} · ` : ''}
                              {gw.instructions}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                    {chargePlan ? (
                      <div className="space-y-1">
                        <p className="text-[11px]" style={{ color: theme.palette.muted }}>
                          {chargePlan.note}
                        </p>
                        {studioTiming === 'authorize' &&
                        !chargePlan.holdsFunds &&
                        paymentGateway !== 'pay_at_studio' ? (
                          <p className="text-[11px]" style={{ color: theme.palette.muted }}>
                            This method cannot hold money for pickup, so you pay at the
                            studio.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="booking-notes"
                      className="block text-xs font-semibold mb-1.5"
                      style={{ color: theme.palette.ink }}
                    >
                      Additional Arrival or Pickup Notes
                    </label>
                    <textarea
                      id="booking-notes"
                      rows={2}
                      placeholder="Gate code, pickup window, or allergy details..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                      style={{
                        backgroundColor: theme.palette.surface,
                        borderColor: theme.palette.border,
                        color: theme.palette.ink,
                      }}
                    />
                  </div>
                </section>
                )}

                {/* 4. Review & Confirm */}
                {step === 3 && (
                <section
                  className={`p-6 sm:p-8 space-y-6 ${theme.geometry.cardClass}`}
                  style={{
                    backgroundColor: theme.palette.surface,
                    borderColor: theme.palette.border,
                  }}
                >
                  <div className="space-y-1">
                    <h2
                      className="text-xl font-semibold"
                      style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                    >
                      Review & Confirm
                    </h2>
                    <p className="text-sm" style={{ color: theme.palette.muted }}>
                      Check the visit details, then confirm your appointment.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <p
                        className="text-xs font-semibold uppercase tracking-[0.14em]"
                        style={{ color: theme.palette.muted }}
                      >
                        Dogs
                      </p>
                      <button
                        type="button"
                        onClick={() => goToStep(0)}
                        className="text-xs font-semibold hover:underline"
                        style={{ color: theme.palette.accent }}
                      >
                        Edit
                      </button>
                    </div>
                    {dogs.map((dog, index) => {
                      const pkg = packages.find((p) => p.id === dog.serviceId);
                      const addonNames = dog.addonIds
                        .map((id) => addons.find((a) => a.id === id)?.name)
                        .filter(Boolean);
                      return (
                        <div
                          key={dog.uid}
                          className="flex items-start justify-between gap-3 pb-3 border-b"
                          style={{ borderColor: theme.palette.border }}
                        >
                          <div>
                            <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                              {dog.name} · {dog.breed}
                            </p>
                            <p className="text-xs" style={{ color: theme.palette.muted }}>
                              {pkg?.name ?? 'Package'} · {dog.size.toUpperCase()}
                              {addonNames.length > 0 ? ` + ${addonNames.join(', ')}` : ''}
                            </p>
                          </div>
                          <span
                            className="text-sm font-semibold tabular-nums shrink-0"
                            style={{ color: theme.palette.ink }}
                          >
                            {formatCurrencyCents(
                              totals.lineSubtotals[index] ?? 0,
                              settings.currency,
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-3">
                        <p
                          className="text-xs font-semibold uppercase tracking-[0.14em]"
                          style={{ color: theme.palette.muted }}
                        >
                          Date & time
                        </p>
                        <button
                          type="button"
                          onClick={() => goToStep(1)}
                          className="text-xs font-semibold hover:underline"
                          style={{ color: theme.palette.accent }}
                        >
                          Edit
                        </button>
                      </div>
                      <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                        {appointmentDate}
                        {appointmentTime ? ` · ${formatTimeDisplay(appointmentTime)}` : ''}
                      </p>
                      <p className="text-xs" style={{ color: theme.palette.muted }}>
                        {recurrence === 'none'
                          ? 'One-time appointment'
                          : `Repeats ${recurrence.replace(/_/g, ' ')}`}{' '}
                        · {totals.totalDurationMinutes} min
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-3">
                        <p
                          className="text-xs font-semibold uppercase tracking-[0.14em]"
                          style={{ color: theme.palette.muted }}
                        >
                          Contact
                        </p>
                        <button
                          type="button"
                          onClick={() => goToStep(2)}
                          className="text-xs font-semibold hover:underline"
                          style={{ color: theme.palette.accent }}
                        >
                          Edit
                        </button>
                      </div>
                      <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                        {ownerName}
                      </p>
                      <p className="text-xs" style={{ color: theme.palette.muted }}>
                        {ownerEmail} · {ownerPhone}
                      </p>
                      <p className="text-xs" style={{ color: theme.palette.muted }}>
                        {smsOptIn
                          ? 'SMS confirmation and reminder on'
                          : 'SMS updates off'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p
                      className="text-xs font-semibold uppercase tracking-[0.14em]"
                      style={{ color: theme.palette.muted }}
                    >
                      Promo code
                    </p>
                    {promo ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                          {promo.code} takes {money(promo.discountCents)} off
                        </p>
                        <button
                          type="button"
                          onClick={clearPromo}
                          className="text-xs font-semibold hover:underline"
                          style={{ color: theme.palette.accent }}
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          aria-label="Promo code"
                          placeholder="Have a code?"
                          maxLength={24}
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                          className={`px-3 py-2 text-sm uppercase ${theme.geometry.inputClass}`}
                          style={{
                            backgroundColor: theme.palette.surface,
                            borderColor: theme.palette.border,
                            color: theme.palette.ink,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => void applyPromo()}
                          disabled={promoBusy}
                          className="px-3 py-2 text-sm font-semibold border disabled:opacity-50"
                          style={{
                            borderColor: theme.palette.border,
                            color: theme.palette.ink,
                          }}
                        >
                          {promoBusy ? 'Checking...' : 'Apply'}
                        </button>
                      </div>
                    )}
                    {promoError && (
                      <p role="alert" className="text-xs font-medium text-red-600">
                        {promoError}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <p
                      className="text-xs font-semibold uppercase tracking-[0.14em]"
                      style={{ color: theme.palette.muted }}
                    >
                      Payment
                    </p>
                    <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                      {publicGateways.find((g) => g.id === paymentGateway)?.label ??
                        'Pay at the studio'}
                    </p>
                    {notes.trim() && (
                      <p className="text-xs" style={{ color: theme.palette.muted }}>
                        Notes: {notes.trim()}
                      </p>
                    )}
                  </div>

                  {promoDiscountCents > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold" style={{ color: theme.palette.accent }}>
                        Code {promo?.code}
                      </span>
                      <span className="font-semibold tabular-nums" style={{ color: theme.palette.accent }}>
                        -{money(promoDiscountCents)}
                      </span>
                    </div>
                  )}

                  <div
                    className="flex items-center justify-between gap-4 pt-4 border-t"
                    style={{ borderColor: theme.palette.border }}
                  >
                    <span className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                      Total estimate
                    </span>
                    <span
                      className="text-lg font-bold tabular-nums"
                      style={{ color: theme.palette.ink }}
                    >
                      {money(visitTotalCents)}
                    </span>
                  </div>
                  {tax.enabled && tax.taxCents > 0 && (
                    <p className="text-xs" style={{ color: theme.palette.muted }}>
                      {tax.pricesIncludeTax
                        ? `Includes ${tax.label} (${formatTaxRate(tax.ratePercent)}) of ${money(tax.taxCents)}`
                        : `${tax.label} (${formatTaxRate(tax.ratePercent)}) ${money(tax.taxCents)} added to the total`}
                    </p>
                  )}
                </section>
                )}

                {step === BOOKING_STEPS.length - 1 && settings.turnstileSiteKey ? (
                  <TurnstileWidget
                    siteKey={settings.turnstileSiteKey}
                    onToken={(token) => setCaptchaToken(token ?? '')}
                    resetSignal={captchaReset}
                  />
                ) : null}

                {formError && (
                  <p role="alert" className="text-sm font-medium text-red-600">
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => goToStep(step - 1)}
                    disabled={step === 0}
                    className={`px-4 py-2.5 text-sm font-semibold border whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${theme.geometry.buttonClass}`}
                    style={{
                      borderColor: theme.palette.border,
                      color: theme.palette.ink,
                    }}
                  >
                    Back
                  </button>

                  {step < BOOKING_STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={handleContinue}
                      className={`px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 ${theme.geometry.buttonClass}`}
                      style={{
                        backgroundColor: theme.palette.accent,
                        color: theme.palette.accentInk,
                      }}
                    >
                      Continue
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className={`px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 ${theme.geometry.buttonClass}`}
                      style={{
                        backgroundColor: theme.palette.accent,
                        color: theme.palette.accentInk,
                      }}
                    >
                      {submitting
                        ? 'Confirming Appointment...'
                        : chargePlan?.mode === 'authorize'
                          ? 'Authorize & Book Appointment'
                          : chargePlan?.mode === 'none'
                            ? 'Book without payment'
                            : 'Confirm & Book Appointment'}
                    </button>
                  )}
                </div>
                </div>
              </div>

              {/* Right Column: Live Summary */}
              <aside
                className={`lg:col-span-4 p-6 sm:p-7 space-y-6 lg:sticky lg:top-24 ${theme.geometry.cardClass}`}
                style={{
                  backgroundColor: theme.palette.surface,
                  borderColor: theme.palette.border,
                }}
              >
                <h2
                  className="text-xl font-semibold"
                  style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
                >
                  Appointment Summary
                </h2>

                <div className="space-y-3 text-sm">
                  {dogs.map((d, idx) => {
                    const pkg = packages.find((p) => p.id === d.serviceId);
                    const sub = totals.lineSubtotals[idx] ?? 0;
                    return (
                      <div
                        key={d.uid}
                        className="flex items-start justify-between gap-3 pb-3 border-b"
                        style={{ borderColor: theme.palette.border }}
                      >
                        <div>
                          <p className="font-semibold" style={{ color: theme.palette.ink }}>
                            {d.name.trim() || `Dog #${idx + 1}`}{' '}
                            <span className="font-normal text-xs" style={{ color: theme.palette.muted }}>
                              ({d.size.toUpperCase()})
                            </span>
                          </p>
                          <p className="text-xs" style={{ color: theme.palette.muted }}>
                            {pkg?.name ?? 'Package'}
                            {d.addonIds.length > 0 ? ` + ${d.addonIds.length} add-on(s)` : ''}
                          </p>
                        </div>
                        <span className="font-semibold tabular-nums" style={{ color: theme.palette.ink }}>
                          {formatCurrencyCents(sub, settings.currency)}
                        </span>
                      </div>
                    );
                  })}

                  {totals.multiDogDiscountCents > 0 && (
                    <div className="flex items-center justify-between text-xs font-semibold" style={{ color: theme.palette.accent }}>
                      <span>10% Multi-Dog Household Discount</span>
                      <span className="tabular-nums">
                        -{formatCurrencyCents(totals.multiDogDiscountCents, settings.currency)}
                      </span>
                    </div>
                  )}

                  {promoDiscountCents > 0 && (
                    <div className="flex items-center justify-between text-xs font-semibold" style={{ color: theme.palette.accent }}>
                      <span>Code {promo?.code}</span>
                      <span className="tabular-nums">-{money(promoDiscountCents)}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 text-base font-bold">
                    <span style={{ color: theme.palette.ink }}>Total Estimate</span>
                    <span className="tabular-nums" style={{ color: theme.palette.ink }}>
                      {money(visitTotalCents)}
                    </span>
                  </div>

                  {tax.enabled && tax.taxCents > 0 && (
                    <p className="text-xs leading-relaxed" style={{ color: theme.palette.muted }}>
                      {tax.pricesIncludeTax
                        ? `Includes ${tax.label} (${formatTaxRate(tax.ratePercent)}) of ${money(tax.taxCents)}.`
                        : `${tax.label} (${formatTaxRate(tax.ratePercent)}) ${money(tax.taxCents)} is added at checkout.`}
                    </p>
                  )}

                  <div className="flex items-center gap-2 text-xs pt-1" style={{ color: theme.palette.muted }}>
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>
                      {appointmentDate} {appointmentTime ? `at ${formatTimeDisplay(appointmentTime)}` : ''} ·{' '}
                      {totals.totalDurationMinutes} min total
                    </span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed" style={{ color: theme.palette.muted }}>
                  Free online rescheduling or cancellation up to {settings.cancellationWindowHours}{' '}
                  hours before arrival.
                </p>
              </aside>
            </form>
          )}
        </>
      )}

      {/* TAB 2: MANAGE / RESCHEDULE / CANCEL */}
      {tab === 'manage' && (
        <section
          className={`p-6 sm:p-10 max-w-3xl space-y-8 ${theme.geometry.cardClass}`}
          style={{
            backgroundColor: theme.palette.surface,
            borderColor: theme.palette.border,
          }}
        >
          <div className="space-y-1">
            <h2
              className="text-2xl font-semibold"
              style={{ fontFamily: theme.displayFontVar, color: theme.palette.ink }}
            >
              Reschedule or Cancel Online
            </h2>
            <p className="text-sm" style={{ color: theme.palette.muted }}>
              Enter your confirmation code (e.g., FG-1042) and the email used at checkout.
            </p>
          </div>

          <form onSubmit={handleLookupBooking} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div>
              <label
                htmlFor="lookup-code"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: theme.palette.ink }}
              >
                Booking Code
              </label>
              <input
                id="lookup-code"
                type="text"
                placeholder="FG-1042"
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                className={`w-full px-3.5 py-2.5 text-sm uppercase ${theme.geometry.inputClass}`}
                style={{
                  backgroundColor: theme.palette.surface,
                  borderColor: theme.palette.border,
                  color: theme.palette.ink,
                }}
              />
            </div>

            <div>
              <label
                htmlFor="lookup-email"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: theme.palette.ink }}
              >
                Owner Email
              </label>
              <input
                id="lookup-email"
                type="email"
                placeholder="marcus.vance@example.com"
                value={lookupEmail}
                onChange={(e) => setLookupEmail(e.target.value)}
                className={`w-full px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                style={{
                  backgroundColor: theme.palette.surface,
                  borderColor: theme.palette.border,
                  color: theme.palette.ink,
                }}
              />
            </div>

            <button
              type="submit"
              disabled={lookupLoading}
              className={`py-2.5 px-5 text-sm font-semibold ${theme.geometry.buttonClass}`}
              style={{
                backgroundColor: theme.palette.accent,
                color: theme.palette.accentInk,
              }}
            >
              {lookupLoading ? 'Searching...' : 'Find Appointment'}
            </button>
          </form>

          {lookupError && (
            <p role="alert" className="text-sm font-medium text-red-600">
              {lookupError}
            </p>
          )}
          {manageMessage && (
            <p className="text-sm font-semibold" style={{ color: theme.palette.accent }}>
              {manageMessage}
            </p>
          )}

          {managedBooking && (
            <div
              className={`p-6 space-y-6 border ${theme.geometry.cardClass}`}
              style={{
                backgroundColor: theme.palette.surfaceAlt,
                borderColor: theme.palette.border,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold" style={{ color: theme.palette.muted }}>
                    Code {managedBooking.bookingCode} · Status:{' '}
                    <span className="capitalize" style={{ color: theme.palette.ink }}>
                      {managedBooking.status.replace('_', ' ')}
                    </span>
                  </p>
                  <h3 className="text-lg font-semibold mt-1" style={{ color: theme.palette.ink }}>
                    {managedBooking.items.map((i) => i.dogName).join(' & ')} —{' '}
                    {managedBooking.appointmentDate} at{' '}
                    {formatTimeDisplay(managedBooking.appointmentTime)}
                  </h3>
                </div>
                <span className="font-bold text-lg tabular-nums" style={{ color: theme.palette.ink }}>
                  {formatCurrencyCents(managedBooking.totalCents, settings.currency)}
                </span>
              </div>

              {managedBooking.status !== 'cancelled' && (
                <div className="space-y-4 pt-4 border-t" style={{ borderColor: theme.palette.border }}>
                  <p className="text-sm font-semibold" style={{ color: theme.palette.ink }}>
                    Select a New Date & Time
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="date"
                      aria-label="New appointment date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className={`px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                      style={{
                        backgroundColor: theme.palette.surface,
                        borderColor: theme.palette.border,
                        color: theme.palette.ink,
                      }}
                    />
                    <select
                      aria-label="New appointment time"
                      value={rescheduleTime}
                      onChange={(e) => setRescheduleTime(e.target.value)}
                      className={`px-3.5 py-2.5 text-sm ${theme.geometry.inputClass}`}
                      style={{
                        backgroundColor: theme.palette.surface,
                        borderColor: theme.palette.border,
                        color: theme.palette.ink,
                      }}
                    >
                      {rescheduleSlots
                        .filter((s) => s.available)
                        .map((s) => (
                          <option key={s.time} value={s.time}>
                            {s.label}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={lookupLoading || !rescheduleTime}
                      onClick={() => handleRescheduleOrCancel('reschedule')}
                      className={`px-5 py-2.5 text-sm font-semibold ${theme.geometry.buttonClass}`}
                      style={{
                        backgroundColor: theme.palette.accent,
                        color: theme.palette.accentInk,
                      }}
                    >
                      Save New Time
                    </button>
                    <button
                      type="button"
                      disabled={lookupLoading}
                      onClick={() => handleRescheduleOrCancel('cancel')}
                      className={`px-5 py-2.5 text-sm font-semibold border text-red-600 ${theme.geometry.buttonClass}`}
                      style={{ borderColor: theme.palette.border }}
                    >
                      Cancel Appointment
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
