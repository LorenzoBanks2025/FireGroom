import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCalendarSyncLinks,
  calculateMultiDogBookingTotals,
  computeNextRecurrenceDate,
  fitsBeforeClose,
  formatCurrencyCents,
  generateAvailableTimeSlots,
  getZonedNow,
  hoursUntilAppointment,
  isBookableStart,
  renderTemplateString,
  timesOverlap,
} from './booking-logic';
import type { OperatingDay, ServiceItem } from './types';

const mockCatalog: ServiceItem[] = [
  {
    id: 1,
    slug: 'bath',
    name: 'Botanical Bath',
    category: 'package',
    description: 'Bath',
    durationMinutes: 60,
    priceSmall: 6500,
    priceMedium: 8000,
    priceLarge: 9500,
    priceXl: 11500,
    features: [],
    imageUrl: '/images/test.jpg',
    popular: false,
    active: true,
    sortOrder: 1,
  },
  {
    id: 2,
    slug: 'full',
    name: 'Full Groom',
    category: 'package',
    description: 'Full',
    durationMinutes: 90,
    priceSmall: 9500,
    priceMedium: 11500,
    priceLarge: 14000,
    priceXl: 16500,
    features: [],
    imageUrl: '/images/test.jpg',
    popular: true,
    active: true,
    sortOrder: 2,
  },
  {
    id: 3,
    slug: 'facial',
    name: 'Blueberry Facial',
    category: 'addon',
    description: 'Facial',
    durationMinutes: 15,
    priceSmall: 2000,
    priceMedium: 2000,
    priceLarge: 2500,
    priceXl: 2500,
    features: [],
    imageUrl: '/images/test.jpg',
    popular: false,
    active: true,
    sortOrder: 3,
  },
];

const mockHours: OperatingDay[] = [
  { day: 0, label: 'Sunday', open: '10:00', close: '16:00', closed: true },
  { day: 1, label: 'Monday', open: '09:00', close: '12:00', closed: false },
];

test('single dog pricing applies no multi-dog discount', () => {
  const result = calculateMultiDogBookingTotals(
    [{ size: 'medium', serviceId: 2, addonIds: [3] }],
    mockCatalog,
  );
  assert.equal(result.rawTotalCents, 13500);
  assert.equal(result.multiDogDiscountCents, 0);
  assert.equal(result.finalTotalCents, 13500);
  assert.equal(result.totalDurationMinutes, 105);
});

test('multi-dog booking applies 10% household discount and sums duration', () => {
  const result = calculateMultiDogBookingTotals(
    [
      { size: 'small', serviceId: 1, addonIds: [] },
      { size: 'xl', serviceId: 2, addonIds: [3] },
    ],
    mockCatalog,
  );
  // 6500 + (16500 + 2500) = 25500; 10% discount = 2550; final = 22950
  assert.equal(result.rawTotalCents, 25500);
  assert.equal(result.multiDogDiscountCents, 2550);
  assert.equal(result.finalTotalCents, 22950);
  assert.equal(result.totalDurationMinutes, 165);
});

test('available time slots respect closed days and booked times', () => {
  // 2026-12-13 is a Sunday (day 0, closed)
  const sundaySlots = generateAvailableTimeSlots('2026-12-13', mockHours, 60, []);
  assert.equal(sundaySlots.length, 0);

  // 2026-12-14 is a Monday (day 1, 09:00-12:00 -> 09:00, 10:00, 11:00)
  const mondaySlots = generateAvailableTimeSlots('2026-12-14', mockHours, 60, ['10:00']);
  assert.equal(mondaySlots.length, 3);
  assert.equal(mondaySlots[0].available, true);
  assert.equal(mondaySlots[1].available, false);
  assert.equal(mondaySlots[2].available, true);
});

test('recurring date computation calculates cadence offsets', () => {
  assert.equal(computeNextRecurrenceDate('2026-12-14', 'none'), '');
  assert.equal(computeNextRecurrenceDate('2026-12-14', 'weekly'), '2026-12-21');
  assert.equal(computeNextRecurrenceDate('2026-12-14', 'biweekly'), '2026-12-28');
  assert.equal(computeNextRecurrenceDate('2026-12-14', 'every_4_weeks'), '2027-01-11');
  assert.equal(computeNextRecurrenceDate('2026-12-14', 'monthly'), '2027-01-14');
});

test('template rendering, currency formatting, and calendar links', () => {
  assert.equal(formatCurrencyCents(11500), '$115');
  assert.equal(formatCurrencyCents(11550), '$115.50');
  assert.equal(
    renderTemplateString('Code {{code}} for {{dogs}}', { code: 'FG-1041', dogs: 'Barnaby' }),
    'Code FG-1041 for Barnaby',
  );
  const links = buildCalendarSyncLinks({
    title: 'FireGroom: Barnaby',
    description: 'Signature Groom',
    location: '1428 NW Flanders St',
    date: '2026-12-14',
    time: '09:30',
    durationMinutes: 90,
  });
  assert.ok(links.googleUrl.includes('calendar.google.com'));
  assert.ok(links.outlookUrl.includes('outlook.live.com'));
  assert.ok(links.icsContent.includes('BEGIN:VCALENDAR'));
});

test('overlap detection covers shared time windows', () => {
  assert.equal(timesOverlap('09:00', 60, '09:30', 60), true);
  assert.equal(timesOverlap('09:00', 60, '10:00', 60), false);
  assert.equal(timesOverlap('09:00', 90, '10:00', 60), true);
});

test('studio clock and lead time use the studio calendar day', () => {
  const now = getZonedNow('UTC', new Date('2026-12-13T18:45:00Z'));
  assert.equal(now.date, '2026-12-13');
  assert.equal(now.minutes, 18 * 60 + 45);

  const morning = { date: '2026-12-13', minutes: 10 * 60 };
  assert.equal(hoursUntilAppointment('2026-12-14', '10:00', morning), 24);
  assert.equal(hoursUntilAppointment('2026-12-13', '09:00', morning), -1);
});

test('slots hide started times and overlapping appointments', () => {
  const started = generateAvailableTimeSlots('2026-12-14', mockHours, 60, [], {
    blockedBeforeMinutes: 10 * 60,
  });
  assert.equal(started[0].available, false);
  assert.equal(started[1].available, true);

  const overlapped = generateAvailableTimeSlots('2026-12-14', mockHours, 60, [], {
    bookedRanges: [{ time: '09:30', durationMinutes: 60 }],
  });
  assert.equal(overlapped[0].available, false);
  assert.equal(overlapped[1].available, false);
  assert.equal(overlapped[2].available, true);
});

test('bookable starts must sit inside opening hours', () => {
  assert.equal(isBookableStart('2026-12-14', '10:00', mockHours, 60), true);
  assert.equal(isBookableStart('2026-12-14', '12:30', mockHours, 60), false);
  assert.equal(isBookableStart('2026-12-13', '10:00', mockHours, 60), false);
});

test('a visit must end before closing time', () => {
  assert.equal(fitsBeforeClose('2026-12-14', '09:00', 120, mockHours), true);
  assert.equal(fitsBeforeClose('2026-12-14', '11:00', 90, mockHours), false);
  assert.equal(fitsBeforeClose('2026-12-14', '08:00', 60, mockHours), false);
  assert.equal(fitsBeforeClose('2026-12-13', '10:00', 60, mockHours), false);
});
