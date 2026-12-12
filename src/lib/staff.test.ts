import assert from 'node:assert/strict';
import test from 'node:test';
import { slotIsBlocked, staffForSlot, studioIsShut } from './staff.ts';
import type { TimeOffBlock } from './staff.ts';
import type { StaffMember } from './types.ts';

const DATE = '2026-03-10';

function block(overrides: Partial<TimeOffBlock> = {}): TimeOffBlock {
  return {
    staffId: null,
    date: DATE,
    startTime: '12:00',
    endTime: '13:00',
    ...overrides,
  };
}

function groomer(id: number, name: string): StaffMember {
  return {
    id,
    name,
    email: '',
    phone: '',
    colorHex: '#0f766e',
    notes: '',
    commissionPercent: 0,
    active: true,
  };
}

test('a block inside a visit stops the visit', () => {
  assert.equal(
    slotIsBlocked({
      date: DATE,
      time: '12:30',
      durationMinutes: 60,
      blocks: [block()],
    }),
    true,
  );
});

test('a visit that ends when the block starts still goes ahead', () => {
  assert.equal(
    slotIsBlocked({
      date: DATE,
      time: '11:00',
      durationMinutes: 60,
      blocks: [block()],
    }),
    false,
  );
});

test('a visit that starts when the block ends goes ahead', () => {
  assert.equal(
    slotIsBlocked({
      date: DATE,
      time: '13:00',
      durationMinutes: 60,
      blocks: [block()],
    }),
    false,
  );
});

test('a block on another day does not count', () => {
  assert.equal(
    slotIsBlocked({
      date: '2026-03-11',
      time: '12:30',
      durationMinutes: 60,
      blocks: [block()],
    }),
    false,
  );
});

test('a groomer block leaves the studio open', () => {
  const blocks = [block({ staffId: 2 })];
  assert.equal(
    slotIsBlocked({ date: DATE, time: '12:30', durationMinutes: 60, blocks }),
    false,
  );
  assert.equal(
    slotIsBlocked({
      date: DATE,
      time: '12:30',
      durationMinutes: 60,
      blocks,
      staffId: 2,
    }),
    true,
  );
  assert.equal(
    slotIsBlocked({
      date: DATE,
      time: '12:30',
      durationMinutes: 60,
      blocks,
      staffId: 1,
    }),
    false,
  );
});

test('a whole studio block shuts the diary for every groomer', () => {
  const blocks = [block()];
  const activeStaff = [groomer(1, 'Ada'), groomer(2, 'Ben')];
  assert.equal(
    studioIsShut({ date: DATE, time: '12:30', durationMinutes: 60, blocks, activeStaff }),
    true,
  );
});

test('two groomers blocked at once shut the diary', () => {
  const blocks = [block({ staffId: 1 }), block({ staffId: 2 })];
  const activeStaff = [groomer(1, 'Ada'), groomer(2, 'Ben')];
  assert.equal(
    studioIsShut({ date: DATE, time: '12:30', durationMinutes: 60, blocks, activeStaff }),
    true,
  );
});

test('one groomer free keeps the slot open, and that groomer takes it', () => {
  const blocks = [block({ staffId: 1 })];
  const activeStaff = [groomer(1, 'Ada'), groomer(2, 'Ben')];
  assert.equal(
    studioIsShut({ date: DATE, time: '12:30', durationMinutes: 60, blocks, activeStaff }),
    false,
  );
  assert.equal(
    staffForSlot({ date: DATE, time: '12:30', durationMinutes: 60, blocks, activeStaff })?.name,
    'Ben',
  );
});

test('no active groomer means only a studio block counts', () => {
  assert.equal(
    studioIsShut({
      date: DATE,
      time: '12:30',
      durationMinutes: 60,
      blocks: [block({ staffId: 3 })],
      activeStaff: [],
    }),
    false,
  );
  assert.equal(
    studioIsShut({
      date: DATE,
      time: '12:30',
      durationMinutes: 60,
      blocks: [block()],
      activeStaff: [],
    }),
    true,
  );
});

test('a broken block with no length never blocks', () => {
  assert.equal(
    slotIsBlocked({
      date: DATE,
      time: '12:30',
      durationMinutes: 60,
      blocks: [block({ startTime: '13:00', endTime: '13:00' })],
    }),
    false,
  );
});
