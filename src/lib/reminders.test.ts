import test from 'node:test';
import assert from 'node:assert/strict';
import { addDaysToDateString, buildReminderText, shouldRemind } from './reminders.ts';

test('a visit inside the lead window is due for a reminder', () => {
  assert.equal(shouldRemind({ hoursUntil: 24, leadHours: 24 }), true);
  assert.equal(shouldRemind({ hoursUntil: 23.5, leadHours: 24 }), true);
  assert.equal(shouldRemind({ hoursUntil: 0, leadHours: 24 }), true);
});

test('a visit outside the window is not due', () => {
  assert.equal(shouldRemind({ hoursUntil: 25, leadHours: 24 }), false);
  assert.equal(shouldRemind({ hoursUntil: -1, leadHours: 24 }), false);
  assert.equal(shouldRemind({ hoursUntil: 12, leadHours: 0 }), false);
  assert.equal(shouldRemind({ hoursUntil: Number.NaN, leadHours: 24 }), false);
});

test('the reminder text fills the template', () => {
  const text = buildReminderText({
    template: 'Reminder: {{dogs}} on {{date}} at {{time}}. Code {{code}}.',
    dogs: 'Barnaby & Nori',
    date: '2026-12-14',
    time: '09:30',
    code: 'FG-1041',
  });
  assert.equal(text, 'Reminder: Barnaby & Nori on 2026-12-14 at 09:30. Code FG-1041.');
});

test('an empty template still gives a usable message', () => {
  const text = buildReminderText({
    template: '   ',
    dogs: 'Barnaby',
    date: '2026-12-14',
    time: '09:30',
    code: 'FG-1041',
  });
  assert.match(text, /Barnaby/);
  assert.match(text, /FG-1041/);
});

test('date strings move by whole days', () => {
  assert.equal(addDaysToDateString('2026-12-14', 1), '2026-12-15');
  assert.equal(addDaysToDateString('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysToDateString('2026-03-01', -1), '2026-02-28');
  assert.equal(addDaysToDateString('not-a-date', 1), 'not-a-date');
});
