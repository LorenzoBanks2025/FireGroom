import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { uploadedFiles } from '../db/schema.ts';

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/**
 * Uploads live in the database, not on the server disk. The studio can run
 * on a container that is replaced at any time, and every backup already
 * carries the images.
 */
export const LEGACY_UPLOAD_DIR =
  process.env['UPLOAD_DIR'] ?? path.join(process.cwd(), '.data', 'uploads');

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

const SAFE_NAME = /^[a-z0-9][a-z0-9.-]*\.(png|jpg|webp|svg)$/i;

export class UploadError extends Error {}

export interface SavedUpload {
  fileName: string;
  url: string;
  size: number;
  type: string;
}

/** Cheap signature check so a renamed file cannot slip past its claimed type. */
function looksLikeType(buffer: Buffer, mime: string): boolean {
  if (mime === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mime === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8;
  }
  if (mime === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'image/svg+xml') {
    const head = buffer.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
    return head.startsWith('<svg') || head.startsWith('<?xml');
  }
  return false;
}

/** Saves one uploaded image and returns its public URL. */
export async function saveUploadedImage(file: File): Promise<SavedUpload> {
  const mime = (file.type || '').toLowerCase();
  const ext = MIME_TO_EXT[mime];
  if (!ext) {
    throw new UploadError('Use a PNG, JPEG, WebP or SVG image.');
  }
  if (file.size === 0) {
    throw new UploadError('The file is empty.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadError('Images must be 4 MB or smaller.');
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!looksLikeType(buffer, mime)) {
    throw new UploadError('The file content does not match its image type.');
  }

  const fileName = `${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  await db.insert(uploadedFiles).values({
    name: fileName,
    contentType: mime,
    byteSize: buffer.byteLength,
    data: buffer.toString('base64'),
  });

  return {
    fileName,
    url: `/api/media/${fileName}`,
    size: buffer.byteLength,
    type: mime,
  };
}

export function mediaContentType(fileName: string): string | null {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  return EXT_TO_MIME[ext] ?? null;
}

/** True only for a plain file name with an image extension. */
export function isSafeUploadName(name: string): boolean {
  if (!name || name !== path.basename(name)) return false;
  return SAFE_NAME.test(name);
}

/**
 * Reads one stored image. Files saved before uploads moved into the database
 * are still read from the old folder, so an upgraded install keeps working.
 */
export async function readUpload(fileName: string): Promise<Buffer | null> {
  if (!isSafeUploadName(fileName)) return null;

  const [row] = await db
    .select({ data: uploadedFiles.data })
    .from(uploadedFiles)
    .where(eq(uploadedFiles.name, fileName))
    .limit(1);
  if (row) return Buffer.from(row.data, 'base64');

  try {
    return await readFile(path.join(LEGACY_UPLOAD_DIR, fileName));
  } catch {
    return null;
  }
}
