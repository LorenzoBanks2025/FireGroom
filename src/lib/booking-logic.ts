import type {
  DogSize,
  OperatingDay,
  RecurrenceCadence,
  ServiceItem,
} from './types.ts';

export function getServicePriceForSize(service: ServiceItem, size: DogSize): number {
  switch (size) {
    case 'small':
      return service.priceSmall;
    case 'medium':
      return service.priceMedium;
    case 'large':
      return service.priceLarge;
    case 'xl':
      return service.priceXl;
  }
}

export interface DogSelectionInput {
  size: DogSize;
  serviceId: number;
  addonIds: number[];
}

export interface PricingCalculationResult {
  lineSubtotals: number[];
  rawTotalCents: number;
  multiDogDiscountCents: number;
  finalTotalCents: number;
  totalDurationMinutes: number;
}

/**
 * Computes itemized multi-dog pricing and duration.
 * Applies a 10% multi-dog household discount when booking 2+ dogs in a single visit.
 */
export function calculateMultiDogBookingTotals(
  dogs: DogSelectionInput[],
  catalog: ServiceItem[],
): PricingCalculationResult {
  const byId = new Map(catalog.map((s) => [s.id, s]));
  const lineSubtotals: number[] = [];
  let rawTotalCents = 0;
  let totalDurationMinutes = 0;

  for (const dog of dogs) {
    const mainService = byId.get(dog.serviceId);
    if (!mainService) {
      throw new Error(`Unknown service id: ${dog.serviceId}`);
    }
    let lineCents = getServicePriceForSize(mainService, dog.size);
    let lineMinutes = mainService.durationMinutes;

    for (const addonId of dog.addonIds) {
      const addon = byId.get(addonId);
      if (addon) {
        lineCents += getServicePriceForSize(addon, dog.size);
        lineMinutes += addon.durationMinutes;
      }
    }

    lineSubtotals.push(lineCents);
    rawTotalCents += lineCents;
    totalDurationMinutes += lineMinutes;
  }

  const multiDogDiscountCents =
    dogs.length >= 2 ? Math.round(rawTotalCents * 0.1) : 0;
  const finalTotalCents = Math.max(0, rawTotalCents - multiDogDiscountCents);

  return {
    lineSubtotals,
    rawTotalCents,
    multiDogDiscountCents,
    finalTotalCents,
    totalDurationMinutes,
  };
}

export function formatCurrencyCents(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTimeDisplay(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function generateAvailableTimeSlots(
  dateStr: string,
  operatingHours: OperatingDay[],
  intervalMinutes: number,
  bookedTimes: string[],
): Array<{ time: string; label: string; available: boolean }> {
  const parsed = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return [];
  const dayOfWeek = parsed.getUTCDay();
  const schedule = operatingHours.find((d) => d.day === dayOfWeek);
  if (!schedule || schedule.closed) return [];

  const startMin = parseTimeToMinutes(schedule.open);
  const endMin = parseTimeToMinutes(schedule.close);
  const step = Math.max(30, intervalMinutes || 60);
  const bookedSet = new Set(bookedTimes);

  const slots: Array<{ time: string; label: string; available: boolean }> = [];
  for (let m = startMin; m + step <= endMin; m += step) {
    const hhmm = formatMinutesToHHMM(m);
    slots.push({
      time: hhmm,
      label: formatTimeDisplay(hhmm),
      available: !bookedSet.has(hhmm),
    });
  }
  return slots;
}

export function computeNextRecurrenceDate(
  dateStr: string,
  recurrence: RecurrenceCadence,
): string {
  if (recurrence === 'none') return '';
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';

  switch (recurrence) {
    case 'weekly':
      d.setUTCDate(d.getUTCDate() + 7);
      break;
    case 'biweekly':
      d.setUTCDate(d.getUTCDate() + 14);
      break;
    case 'every_4_weeks':
      d.setUTCDate(d.getUTCDate() + 28);
      break;
    case 'monthly':
      d.setUTCMonth(d.getUTCMonth() + 1);
      break;
  }
  return d.toISOString().slice(0, 10);
}

export function renderTemplateString(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? '');
}

export function buildCalendarSyncLinks(params: {
  title: string;
  description: string;
  location: string;
  date: string;
  time: string;
  durationMinutes: number;
}) {
  const start = new Date(`${params.date}T${params.time}:00`);
  const end = new Date(start.getTime() + params.durationMinutes * 60000);

  const toUtcStamp = (dt: Date) =>
    dt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const startUtc = toUtcStamp(start);
  const endUtc = toUtcStamp(end);

  const googleUrl = new URL('https://calendar.google.com/calendar/render');
  googleUrl.searchParams.set('action', 'TEMPLATE');
  googleUrl.searchParams.set('text', params.title);
  googleUrl.searchParams.set('dates', `${startUtc}/${endUtc}`);
  googleUrl.searchParams.set('details', params.description);
  googleUrl.searchParams.set('location', params.location);

  const outlookUrl = new URL(
    'https://outlook.live.com/calendar/0/deeplink/compose',
  );
  outlookUrl.searchParams.set('path', '/calendar/action/compose');
  outlookUrl.searchParams.set('rru', 'addevent');
  outlookUrl.searchParams.set('subject', params.title);
  outlookUrl.searchParams.set('startdt', start.toISOString());
  outlookUrl.searchParams.set('enddt', end.toISOString());
  outlookUrl.searchParams.set('body', params.description);
  outlookUrl.searchParams.set('location', params.location);

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FireGroom//Booking Calendar//EN',
    'BEGIN:VEVENT',
    `UID:${startUtc}-${Math.random().toString(36).slice(2, 8)}@firegroom`,
    `DTSTAMP:${toUtcStamp(new Date())}`,
    `DTSTART:${startUtc}`,
    `DTEND:${endUtc}`,
    `SUMMARY:${params.title.replace(/\n/g, ' ')}`,
    `DESCRIPTION:${params.description.replace(/\n/g, '\\n')}`,
    `LOCATION:${params.location.replace(/\n/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  return {
    googleUrl: googleUrl.toString(),
    outlookUrl: outlookUrl.toString(),
    icsContent,
  };
}
