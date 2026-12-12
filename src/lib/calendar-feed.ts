import crypto from 'node:crypto';

/**
 * Builds a private iCalendar feed for the studio. The owner adds the feed URL
 * to Google Calendar or Outlook, and both apps refresh it on their own.
 * No OAuth and no external service.
 */
export interface CalendarFeedSettings {
  feedToken: string;
  includeClientNotes: boolean;
}

export interface CalendarFeedItem {
  dogName: string;
  serviceName: string;
  clientName?: string;
}

export interface CalendarFeedBooking {
  bookingCode: string;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // HH:MM
  totalDurationMinutes: number;
  status: string;
  items: CalendarFeedItem[];
  notes?: string;
}

export interface CalendarFeedOptions {
  businessName: string;
  address: string;
  timezone: string;
  includeClientNotes: boolean;
}

/** Slots are one CRLF pair apart; a long line is split after 75 octets. */
const MAX_LINE_OCTETS = 75;

/** Escapes one text value. The result is not folded yet. */
export function escapeIcsValue(value: string): string {
  return (value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** Escapes text and folds it, so any calendar app reads the same content. */
export function escapeIcsText(value: string): string {
  return foldIcsLine(escapeIcsValue(value));
}

/** One full content line, folded together with its property name. */
function contentLine(name: string, value: string): string {
  return foldIcsLine(`${name}:${escapeIcsValue(value)}`);
}

/**
 * Splits one content line at 75 octets. A continuation line starts with one
 * space, so it may hold 74 octets of text. Multi-byte characters stay whole.
 */
export function foldIcsLine(line: string): string {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= MAX_LINE_OCTETS) return line;

  const parts: string[] = [];
  let start = 0;
  let width = MAX_LINE_OCTETS;

  while (start < bytes.length) {
    let end = Math.min(start + width, bytes.length);
    while (end > start && end < bytes.length && (bytes[end] & 0xc0) === 0x80) {
      end -= 1;
    }
    parts.push(bytes.subarray(start, end).toString('utf8'));
    start = end;
    width = MAX_LINE_OCTETS - 1;
  }

  return parts.join('\r\n ');
}

/** UTC stamp in the form 20260115T093000Z. */
export function utcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** Local stamp in the form 20260115T093000, with no zone suffix. */
function localStamp(dateStr: string, timeStr: string): string {
  const date = dateStr.replace(/-/g, '');
  const time = timeStr.replace(/:/g, '');
  return `${date}T${time}00`;
}

/** End time of a visit, moved to the next day when it runs past midnight. */
function endStamp(dateStr: string, timeStr: string, durationMinutes: number): string {
  const [hStr, mStr] = timeStr.split(':');
  const startMinutes = Number(hStr) * 60 + Number(mStr);
  const total = startMinutes + Math.max(0, Math.round(durationMinutes));
  const dayShift = Math.floor(total / 1440);
  const minutesOfDay = total % 1440;

  const day = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return localStamp(dateStr, timeStr);
  day.setUTCDate(day.getUTCDate() + dayShift);

  const hh = String(Math.floor(minutesOfDay / 60)).padStart(2, '0');
  const mm = String(minutesOfDay % 60).padStart(2, '0');
  return localStamp(day.toISOString().slice(0, 10), `${hh}:${mm}`);
}

/** True for statuses the whole studio treats as a firm appointment. */
function isConfirmed(status: string): boolean {
  return status === 'confirmed' || status === 'in_grooming' || status === 'completed';
}

/**
 * One VCALENDAR with one VEVENT per booking that is not cancelled.
 * Times are local to the studio, and X-WR-TIMEZONE names the zone.
 */
export function buildIcsForBookings(
  rows: CalendarFeedBooking[],
  options: CalendarFeedOptions,
): string {
  const stamp = utcStamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FireGroom//Studio Feed//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    contentLine('X-WR-CALNAME', options.businessName),
    contentLine('X-WR-TIMEZONE', options.timezone),
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
  ];

  for (const row of rows) {
    if (row.status === 'cancelled') continue;

    const dogNames = row.items.map((item) => item.dogName).join(' & ');
    const services = row.items.map((item) => item.serviceName).join(', ');
    const clientNames = [
      ...new Set(row.items.map((item) => item.clientName).filter(Boolean)),
    ].join(', ');

    const descriptionParts = [`Booking ${row.bookingCode}`, services];
    if (options.includeClientNotes) {
      if (clientNames) descriptionParts.push(`Client: ${clientNames}`);
      if (row.notes && row.notes.trim()) descriptionParts.push(row.notes.trim());
    }

    lines.push(
      'BEGIN:VEVENT',
      contentLine('UID', `booking-${row.bookingCode}@firegroom`),
      `DTSTAMP:${stamp}`,
      `DTSTART:${localStamp(row.appointmentDate, row.appointmentTime)}`,
      `DTEND:${endStamp(row.appointmentDate, row.appointmentTime, row.totalDurationMinutes)}`,
      contentLine('SUMMARY', `${options.businessName}: ${dogNames}`),
      contentLine('DESCRIPTION', descriptionParts.filter(Boolean).join(' - ')),
      contentLine('LOCATION', options.address),
      `STATUS:${isConfirmed(row.status) ? 'CONFIRMED' : 'TENTATIVE'}`,
      'SEQUENCE:0',
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/** True only when both values exist and match, in constant time. */
export function isFeedTokenValid(storedToken: string, provided: string): boolean {
  if (!storedToken || !provided) return false;
  const a = Buffer.from(storedToken);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
