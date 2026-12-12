import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dogNamesOnBooking,
  isPhotoKind,
  photoKindLabel,
  publicPhotos,
  uploadedNameFromUrl,
} from './photos-rules.ts';
import type { BookingPhotoItem } from './types.ts';

function photo(overrides: Partial<BookingPhotoItem> = {}): BookingPhotoItem {
  return {
    id: 1,
    bookingCode: 'FG-1234',
    dogName: 'Biscuit',
    kind: 'after',
    url: '/api/media/abc.png',
    note: '',
    shared: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('only the two real kinds pass', () => {
  assert.equal(isPhotoKind('before'), true);
  assert.equal(isPhotoKind('after'), true);
  assert.equal(isPhotoKind('during'), false);
  assert.equal(isPhotoKind(null), false);
});

test('kind labels are simple', () => {
  assert.equal(photoKindLabel('before'), 'Before');
  assert.equal(photoKindLabel('after'), 'After');
  assert.equal(photoKindLabel('other'), 'After');
});

test('the client list drops every photo the studio has not shared', () => {
  const list = [photo({ id: 1, shared: true }), photo({ id: 2, shared: false })];
  const shown = publicPhotos(list);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].id, 1);
});

test('dog names come from the booked items and skip empty ones', () => {
  const names = dogNamesOnBooking([
    { dogName: 'Biscuit' },
    { dogName: '  ' },
    { dogName: 'Mabel' },
  ]);
  assert.deepEqual(names, ['Biscuit', 'Mabel']);
});

test('a broken items value gives no names', () => {
  assert.deepEqual(dogNamesOnBooking(null), []);
  assert.deepEqual(dogNamesOnBooking('Biscuit'), []);
});

test('only a local media URL gives back a stored file name', () => {
  assert.equal(uploadedNameFromUrl('/api/media/123-abc.png'), '123-abc.png');
  assert.equal(uploadedNameFromUrl('https://example.com/dog.png'), null);
  assert.equal(uploadedNameFromUrl('/api/media/../secret'), null);
  assert.equal(uploadedNameFromUrl('/api/media/'), null);
});
