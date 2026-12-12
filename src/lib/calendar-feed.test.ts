import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildIcsForBookings,
  escapeIcsText,
  foldIcsLine,
  isFeedTokenValid,
  utcStamp,
  type CalendarFeedBooking,
} from './calendar-feed.ts';

const options = {
  businessName: 'FireGroom Atelier',
  address: '12 NW Flanders St, Portland',
  timezone: 'America/Los_Angeles',
  includeClientNotes: false,
};

function booking(overrides: Partial<CalendarFeedBooking> = {}): CalendarFeedBooking {
  return {
    bookingCode: 'FG-1042',
    appointmentDate: '2026-01-15',
    appointmentTime: '09:30',
    totalDurationMinutes: 90,
    status: 'confirmed',
    notes: 'Nervous around dryers',
    items: [
      { dogName: 'Olive', serviceName: 'Signature Groom', clientName: 'Hannah Mercer' },
    ],
    ...overrides,
  };
}

/** Joins folded lines back into single lines. */
function unfold(ics: string): string {
  return ics.replace(/\r\n /g, '');
}

test('escapes semicolons, commas, newlines and backslashes', () => {
  assert.equal(escapeIcsText('a;b'), 'a\\;b');
  assert.equal(escapeIcsText('a,b'), 'a\\,b');
  assert.equal(escapeIcsText('line one\nline two'), 'line one\\nline two');
  assert.equal(escapeIcsText('back\\slash'), 'back\\\\slash');
  assert.equal(escapeIcsText('a;b,c\nd\\e'), 'a\\;b\\,c\\nd\\\\e');
});

test('folds a long line at 75 octets with CRLF and a space', () => {
  const folded = escapeIcsText('x'.repeat(200));
  assert.ok(folded.includes('\r\n '));

  for (const line of folded.split('\r\n')) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `line too long: ${line.length}`);
  }
  assert.equal(folded.replace(/\r\n /g, ''), 'x'.repeat(200));
});

test('folding keeps a multi-byte character whole', () => {
  const folded = foldIcsLine('é'.repeat(80));
  for (const line of folded.split('\r\n')) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75);
    assert.ok(!line.includes('\ufffd'));
  }
  assert.equal(folded.replace(/\r\n /g, ''), 'é'.repeat(80));
});

test('utcStamp uses the compact UTC form', () => {
  assert.equal(utcStamp(new Date('2026-01-15T09:30:00Z')), '20260115T093000Z');
});

test('writes one event per booking with local times and a duration end', () => {
  const ics = buildIcsForBookings(
    [booking(), booking({ bookingCode: 'FG-1043', appointmentTime: '14:00' })],
    options,
  );
  const flat = unfold(ics);

  assert.equal(flat.match(/BEGIN:VEVENT/g)?.length, 2);
  assert.ok(flat.includes('UID:booking-FG-1042@firegroom'));
  assert.ok(flat.includes('UID:booking-FG-1043@firegroom'));
  assert.ok(flat.includes('DTSTART:20260115T093000'));
  assert.ok(flat.includes('DTEND:20260115T110000'));
  assert.ok(flat.includes('SUMMARY:FireGroom Atelier: Olive'));
  assert.ok(flat.includes('LOCATION:12 NW Flanders St\\, Portland'));
  assert.ok(flat.includes('STATUS:CONFIRMED'));
  assert.ok(flat.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(flat.trimEnd().endsWith('END:VCALENDAR'));
  assert.ok(/DTSTAMP:\d{8}T\d{6}Z/.test(flat));
});

test('keeps a cancelled booking out of the feed', () => {
  const ics = buildIcsForBookings(
    [booking(), booking({ bookingCode: 'FG-9', status: 'cancelled' })],
    options,
  );
  assert.ok(ics.includes('booking-FG-1042@firegroom'));
  assert.ok(!ics.includes('booking-FG-9@firegroom'));
});

test('hides client names and notes unless the studio allows them', () => {
  const hidden = unfold(buildIcsForBookings([booking()], options));
  assert.ok(!hidden.includes('Hannah Mercer'));
  assert.ok(!hidden.includes('Nervous around dryers'));

  const shown = unfold(
    buildIcsForBookings([booking()], { ...options, includeClientNotes: true }),
  );
  assert.ok(shown.includes('Hannah Mercer'));
  assert.ok(shown.includes('Nervous around dryers'));
});

test('a pending booking is tentative', () => {
  const ics = buildIcsForBookings([booking({ status: 'pending' })], options);
  assert.ok(ics.includes('STATUS:TENTATIVE'));
});

test('the feed token compare needs a match and two values', () => {
  assert.equal(isFeedTokenValid('abc123', 'abc123'), true);
  assert.equal(isFeedTokenValid('abc123', 'abc124'), false);
  assert.equal(isFeedTokenValid('abc123', ''), false);
  assert.equal(isFeedTokenValid('', 'abc123'), false);
  assert.equal(isFeedTokenValid('', ''), false);
  assert.equal(isFeedTokenValid('abc123', 'abc12'), false);
});
