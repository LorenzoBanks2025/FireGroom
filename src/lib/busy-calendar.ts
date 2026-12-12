/**
 * Reads the busy time out of the calendar the owner already keeps.
 *
 * A studio owner copies the private iCal address of a Google or Outlook
 * calendar. Google sends UTC times with a trailing Z, or plain dates for a
 * whole-day entry. This reader turns each event into one window in studio time,
 * so the booking page can hide the slots that clash.
 *
 * Limits, on purpose: no repeating rule is expanded (an event that repeats
 * carries its first start only), and a time without a zone is read as studio
 * time. Both are safe: a missing block can be added by hand as time off.
 */

/** One busy window, in studio time, on one date. */
export interface BusyEvent {
  /** YYYY-MM-DD in studio time. */
  date: string;
  /** HH:MM in studio time. */
  startTime: string;
  /** HH:MM in studio time. 23:59 for a whole-day event. */
  endTime: string;
  allDay: boolean;
  title: string;
}

/** A line that starts with a space continues the line above it. */
export function unfoldIcal(text: string): string[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if (/^[ \t]/.test(line) && out.length > 0) {
      out[out.length - 1] += line.slice(1);
    } else {
      out.push(line);
    }
  }
  // A feed usually ends with a newline, which adds one empty line.
  while (out.length > 0 && out[out.length - 1].trim() === '') out.pop();
  return out;
}

/** Backslash escapes inside an iCal text value. */
export function unescapeIcalText(value: string): string {
  return value
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

/** Splits `DTSTART;TZID=X:20261216T093000` into the name and the value. */
function splitProperty(line: string): { name: string; params: string; value: string } {
  const colon = line.indexOf(':');
  if (colon < 0) return { name: line.toUpperCase(), params: '', value: '' };
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const semi = head.indexOf(';');
  return {
    name: (semi < 0 ? head : head.slice(0, semi)).toUpperCase(),
    params: semi < 0 ? '' : head.slice(semi + 1),
    value,
  };
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** The date and time parts of one instant, seen in the studio zone. */
export function zonedParts(
  instant: Date,
  timezone: string,
): { date: string; time: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(instant);
    const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const hour = pick('hour') === '24' ? '00' : pick('hour');
    return {
      date: `${pick('year')}-${pick('month')}-${pick('day')}`,
      time: `${hour}:${pick('minute')}`,
    };
  } catch {
    return {
      date: instant.toISOString().slice(0, 10),
      time: instant.toISOString().slice(11, 16),
    };
  }
}

/** Reads one iCal date value. Returns null when it cannot be understood. */
function readDateValue(
  value: string,
  params: string,
  timezone: string,
): { date: string; time: string; allDay: boolean } | null {
  const text = value.trim();
  if (/^\d{8}$/.test(text)) {
    return {
      date: `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`,
      time: '00:00',
      allDay: true,
    };
  }

  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(text);
  if (!match) return null;

  const [, year, month, day, hour, minute, , isUtc] = match;
  if (isUtc) {
    const instant = new Date(
      Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
      ),
    );
    const seen = zonedParts(instant, timezone);
    return { date: seen.date, time: seen.time, allDay: false };
  }

  // A time with a zone id or no zone at all is read as studio time.
  const zone = /TZID=([^;:]+)/.exec(params ?? '')?.[1];
  if (zone && zone !== timezone) {
    // Only UTC can be moved without a full zone database lookup, so a foreign
    // zone id keeps its wall clock time. A wrong block never opens a slot.
    return { date: `${year}-${month}-${day}`, time: `${hour}:${minute}`, allDay: false };
  }
  return { date: `${year}-${month}-${day}`, time: `${hour}:${minute}`, allDay: false };
}

/**
 * Reads every event in an iCal feed. A malformed block is skipped, so one bad
 * entry never hides the rest of the calendar.
 */
export function parseIcalEvents(text: string, timezone = 'UTC'): BusyEvent[] {
  const events: BusyEvent[] = [];
  let current: Record<string, { params: string; value: string }> | null = null;

  for (const line of unfoldIcal(text)) {
    const upper = line.toUpperCase();
    if (upper.startsWith('BEGIN:VEVENT')) {
      current = {};
      continue;
    }
    if (upper.startsWith('END:VEVENT')) {
      if (current) {
        const event = buildEvent(current, timezone);
        if (event) events.push(event);
      }
      current = null;
      continue;
    }
    if (!current) continue;

    const { name, params, value } = splitProperty(line);
    if (!name) continue;
    current[name] = { params, value };
  }

  return events.sort((a, b) =>
    a.date === b.date ? a.startTime.localeCompare(b.startTime) : a.date.localeCompare(b.date),
  );
}

function buildEvent(
  props: Record<string, { params: string; value: string }>,
  timezone: string,
): BusyEvent | null {
  const status = (props['STATUS']?.value ?? '').toUpperCase();
  if (status === 'CANCELLED') return null;

  const startRaw = props['DTSTART'];
  if (!startRaw) return null;
  const start = readDateValue(startRaw.value, startRaw.params, timezone);
  if (!start) return null;

  const endRaw = props['DTEND'];
  const end = endRaw ? readDateValue(endRaw.value, endRaw.params, timezone) : null;

  let endTime: string;
  if (start.allDay) {
    endTime = '23:59';
  } else if (!end) {
    // No end time: take one hour. A visit that runs into it still moves.
    const [hour, minute] = start.time.split(':').map(Number);
    const total = hour * 60 + minute + 60;
    endTime = `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
  } else if (end.date !== start.date) {
    // An event that runs past midnight blocks the rest of the start day.
    endTime = '23:59';
  } else {
    endTime = end.time;
  }

  return {
    date: start.date,
    startTime: start.allDay ? '00:00' : start.time,
    endTime,
    allDay: start.allDay,
    title: unescapeIcalText(props['SUMMARY']?.value ?? '').slice(0, 120),
  };
}

/** The busy windows on one date. */
export function busyBlocksFor(events: BusyEvent[], date: string): BusyEvent[] {
  return events.filter((event) => event.date === date);
}

function minutesOf(time: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * True when a visit of this length would run into busy time. The check is the
 * same as for time off: each window starts before the other one ends.
 */
export function slotClashesBusy(params: {
  date: string;
  time: string;
  durationMinutes: number;
  events: BusyEvent[];
}): boolean {
  const start = minutesOf(params.time);
  const end = start + Math.max(1, Math.round(params.durationMinutes));

  return busyBlocksFor(params.events, params.date).some((event) => {
    const blockStart = minutesOf(event.startTime);
    const blockEnd = minutesOf(event.endTime);
    if (blockEnd <= blockStart) return false;
    return start < blockEnd && blockStart < end;
  });
}

/**
 * A private address must never reach a browser. Keep the host and enough of
 * the tail to recognise the feed, and hide the key in the middle.
 */
export function maskCalendarUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const tail = parsed.pathname.slice(-4);
    return `${parsed.host}/…${tail}`;
  } catch {
    return 'a private address';
  }
}
