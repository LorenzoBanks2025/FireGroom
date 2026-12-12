import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  busyBlocksFor,
  maskCalendarUrl,
  parseIcalEvents,
  slotClashesBusy,
  unescapeIcalText,
  unfoldIcal,
} from './busy-calendar.ts';

const HEADER = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\n';
const FOOTER = 'END:VCALENDAR\r\n';

function feed(...events: string[]): string {
  return HEADER + events.join('') + FOOTER;
}

test('a timed event keeps its own date and times', () => {
  const text = feed(
    'BEGIN:VEVENT\r\nSUMMARY:Vet run\r\nDTSTART:20261216T093000\r\nDTEND:20261216T110000\r\nEND:VEVENT\r\n',
  );
  const events = parseIcalEvents(text, 'America/New_York');
  assert.equal(events.length, 1);
  assert.deepEqual(
    { ...events[0], title: undefined },
    {
      date: '2026-12-16',
      startTime: '09:30',
      endTime: '11:00',
      allDay: false,
      title: undefined,
    },
  );
  assert.equal(events[0].title, 'Vet run');
});

test('a whole-day event blocks the whole day', () => {
  const text = feed(
    'BEGIN:VEVENT\r\nSUMMARY:Holiday\r\nDTSTART;VALUE=DATE:20261225\r\nDTEND;VALUE=DATE:20261226\r\nEND:VEVENT\r\n',
  );
  const [event] = parseIcalEvents(text);
  assert.equal(event.date, '2026-12-25');
  assert.equal(event.startTime, '00:00');
  assert.equal(event.endTime, '23:59');
  assert.equal(event.allDay, true);
});

test('a line folded by the sender is read as one line', () => {
  const lines = unfoldIcal(
    'SUMMARY:A very long\r\n name that wrapped\r\nDTSTART:20261216T093000\r\n',
  );
  assert.deepEqual(lines, [
    'SUMMARY:A very longname that wrapped',
    'DTSTART:20261216T093000',
  ]);
});

test('escaped text in the title is cleaned', () => {
  assert.equal(unescapeIcalText('Bath\\, brush and nail trim'), 'Bath, brush and nail trim');
  assert.equal(unescapeIcalText('Line one\\nLine two'), 'Line one Line two');
});

test('a cancelled event is ignored', () => {
  const text = feed(
    'BEGIN:VEVENT\r\nSUMMARY:Old booking\r\nDTSTART:20261216T093000\r\nDTEND:20261216T103000\r\nSTATUS:CANCELLED\r\nEND:VEVENT\r\n',
  );
  assert.equal(parseIcalEvents(text).length, 0);
});

test('garbage does not throw and gives no events', () => {
  assert.deepEqual(parseIcalEvents('not a calendar at all'), []);
  assert.deepEqual(parseIcalEvents(''), []);
  assert.deepEqual(
    parseIcalEvents(feed('BEGIN:VEVENT\r\nSUMMARY:Broken\r\nEND:VEVENT\r\n')),
    [],
  );
});

test('a UTC time is moved into the studio zone', () => {
  // 14:30 UTC is 09:30 in New York in December.
  const text = feed(
    'BEGIN:VEVENT\r\nDTSTART:20261216T143000Z\r\nDTEND:20261216T160000Z\r\nEND:VEVENT\r\n',
  );
  const [event] = parseIcalEvents(text, 'America/New_York');
  assert.equal(event.date, '2026-12-16');
  assert.equal(event.startTime, '09:30');
  assert.equal(event.endTime, '11:00');
});

test('an event with no end time takes one hour', () => {
  const text = feed('BEGIN:VEVENT\r\nDTSTART:20261216T170000\r\nEND:VEVENT\r\n');
  const [event] = parseIcalEvents(text);
  assert.equal(event.endTime, '18:00');
});

test('a visit that touches the edge of a busy window is free', () => {
  const text = feed(
    'BEGIN:VEVENT\r\nDTSTART:20261216T110000\r\nDTEND:20261216T120000\r\nEND:VEVENT\r\n',
  );
  const events = parseIcalEvents(text);
  assert.equal(
    slotClashesBusy({ date: '2026-12-16', time: '10:00', durationMinutes: 60, events }),
    false,
  );
  assert.equal(
    slotClashesBusy({ date: '2026-12-16', time: '10:30', durationMinutes: 60, events }),
    true,
  );
});

test('a busy day does not block the day after', () => {
  const text = feed(
    'BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261216\r\nEND:VEVENT\r\n',
  );
  const events = parseIcalEvents(text);
  assert.equal(busyBlocksFor(events, '2026-12-17').length, 0);
  assert.equal(
    slotClashesBusy({ date: '2026-12-17', time: '09:00', durationMinutes: 60, events }),
    false,
  );
});

test('a private address is masked before it leaves the server', () => {
  const masked = maskCalendarUrl(
    'https://calendar.google.com/calendar/ical/abc123/private-9f8e7d/basic.ics',
  );
  assert.equal(masked.includes('private-9f8e7d'), false);
  assert.equal(masked.startsWith('calendar.google.com/'), true);
  assert.equal(maskCalendarUrl('not a url'), 'a private address');
});
