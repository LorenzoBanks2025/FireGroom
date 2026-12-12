import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { bookingPhotos, bookings, uploadedFiles } from '../db/schema.ts';
import { isPhotoKind, publicPhotos, uploadedNameFromUrl } from './photos-rules.ts';
import type { PhotoKind } from './photos-rules.ts';
import type { BookingPhotoItem } from './types.ts';

export {
  PHOTO_KINDS,
  dogNamesOnBooking,
  isPhotoKind,
  photoKindLabel,
  publicPhotos,
  uploadedNameFromUrl,
} from './photos-rules.ts';
export type { PhotoKind } from './photos-rules.ts';

function toItem(row: typeof bookingPhotos.$inferSelect): BookingPhotoItem {
  return {
    id: row.id,
    bookingCode: row.bookingCode,
    dogName: row.dogName,
    kind: isPhotoKind(row.kind) ? row.kind : 'after',
    url: row.url,
    note: row.note,
    shared: row.shared,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Loads one visit so the caller can check the code and the dog names. */
export async function loadVisit(code: string) {
  const clean = code.trim().toUpperCase().slice(0, 32);
  if (!clean) return null;
  const [row] = await db.select().from(bookings).where(eq(bookings.bookingCode, clean)).limit(1);
  return row ?? null;
}

/** Adds one photo row for a visit. */
export async function addPhoto(params: {
  bookingCode: string;
  dogName: string;
  kind: PhotoKind;
  url: string;
  note?: string;
  shared?: boolean;
}): Promise<BookingPhotoItem> {
  const [row] = await db
    .insert(bookingPhotos)
    .values({
      bookingCode: params.bookingCode.trim().toUpperCase(),
      dogName: params.dogName.trim().slice(0, 80),
      kind: params.kind,
      url: params.url,
      note: (params.note ?? '').trim().slice(0, 200),
      shared: Boolean(params.shared),
    })
    .returning();
  return toItem(row);
}

/** Every photo for a visit, newest first. */
export async function listPhotosForBooking(bookingCode: string): Promise<BookingPhotoItem[]> {
  const rows = await db
    .select()
    .from(bookingPhotos)
    .where(eq(bookingPhotos.bookingCode, bookingCode.trim().toUpperCase()))
    .orderBy(desc(bookingPhotos.createdAt), desc(bookingPhotos.id));
  return rows.map(toItem);
}

/** The photos a client may see for their visit. */
export async function listSharedPhotos(bookingCode: string): Promise<BookingPhotoItem[]> {
  return publicPhotos(await listPhotosForBooking(bookingCode));
}

/** Turns the client view on or off for one photo. */
export async function setShared(id: number, shared: boolean): Promise<BookingPhotoItem | null> {
  const [row] = await db
    .update(bookingPhotos)
    .set({ shared })
    .where(eq(bookingPhotos.id, id))
    .returning();
  return row ? toItem(row) : null;
}

/** Finds one photo of one visit, so an id from another visit cannot be used. */
export async function findPhoto(
  id: number,
  bookingCode: string,
): Promise<BookingPhotoItem | null> {
  const [row] = await db
    .select()
    .from(bookingPhotos)
    .where(
      and(eq(bookingPhotos.id, id), eq(bookingPhotos.bookingCode, bookingCode.trim().toUpperCase())),
    )
    .limit(1);
  return row ? toItem(row) : null;
}

/** Removes one photo row and the image file that goes with it. */
export async function deletePhoto(photo: BookingPhotoItem): Promise<void> {
  await db.delete(bookingPhotos).where(eq(bookingPhotos.id, photo.id));
  const name = uploadedNameFromUrl(photo.url);
  if (name) {
    await db.delete(uploadedFiles).where(eq(uploadedFiles.name, name));
  }
}
