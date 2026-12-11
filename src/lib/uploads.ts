import crypto from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export const UPLOAD_DIR = path.join(process.cwd(), '.data', 'uploads');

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

  await mkdir(UPLOAD_DIR, { recursive: true });
  const fileName = `${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, fileName), buffer, { flag: 'wx' });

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

/**
 * Maps URL parts to a file inside UPLOAD_DIR.
 * Returns null for traversal attempts, nested paths and unknown extensions.
 */
export function resolveUploadFile(parts: string[]): string | null {
  if (parts.length !== 1) return null;
  const fileName = parts[0];
  if (!fileName || fileName !== path.basename(fileName)) return null;
  if (!/^[a-z0-9][a-z0-9.-]*\.(png|jpg|webp|svg)$/i.test(fileName)) return null;
  const fullPath = path.join(UPLOAD_DIR, fileName);
  const relative = path.relative(UPLOAD_DIR, fullPath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return fullPath;
}

export async function readUpload(fileName: string): Promise<Buffer | null> {
  const filePath = resolveUploadFile([fileName]);
  if (!filePath) return null;
  try {
    return await readFile(filePath);
  } catch {
    return null;
  }
}
