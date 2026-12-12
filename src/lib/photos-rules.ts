import type { BookingDogLineItem, BookingPhotoItem } from './types.ts';

/**
 * The pure rules for before and after photos. No database import, so a
 * browser component can use the same rules the server uses.
 */

/** The two kinds of photo the studio keeps for a visit. */
export const PHOTO_KINDS = ['before', 'after'] as const;

export type PhotoKind = (typeof PHOTO_KINDS)[number];

/** True only for the two kinds the app stores. */
export function isPhotoKind(value: unknown): value is PhotoKind {
  return value === 'before' || value === 'after';
}

/** A short name for a screen. */
export function photoKindLabel(kind: string): string {
  return kind === 'before' ? 'Before' : 'After';
}

/** The list a client may see: shared photos only. */
export function publicPhotos(list: BookingPhotoItem[]): BookingPhotoItem[] {
  return list.filter((photo) => photo.shared);
}

/** The dog names on one visit, in the order the client booked them. */
export function dogNamesOnBooking(items: unknown): string[] {
  const list = Array.isArray(items) ? (items as BookingDogLineItem[]) : [];
  return list
    .map((item) => (item.dogName ?? '').trim())
    .filter((name): name is string => name.length > 0);
}

const SAFE_UPLOAD_NAME = /^[a-z0-9][a-z0-9.-]*\.(png|jpg|webp|svg)$/i;

/** The stored image name behind a public URL, or null for an outside link. */
export function uploadedNameFromUrl(url: string): string | null {
  const match = /^\/api\/media\/([A-Za-z0-9][A-Za-z0-9.-]*)$/.exec(url.trim());
  if (!match || !SAFE_UPLOAD_NAME.test(match[1])) return null;
  return match[1];
}
