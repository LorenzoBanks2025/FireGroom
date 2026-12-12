import { isSafeUploadName, mediaContentType, readUpload } from '../../../../src/lib/uploads.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path: parts } = await params;
  if (!parts || parts.length !== 1) {
    return new Response('Not found', { status: 404 });
  }

  const fileName = parts[0];
  if (!isSafeUploadName(fileName)) {
    return new Response('Not found', { status: 404 });
  }

  const type = mediaContentType(fileName);
  if (!type) {
    return new Response('Not found', { status: 404 });
  }

  let bytes: Buffer | null;
  try {
    bytes = await readUpload(fileName);
  } catch (error) {
    console.error('Media read error:', error);
    return new Response('Not found', { status: 404 });
  }
  if (!bytes) {
    return new Response('Not found', { status: 404 });
  }

  const headers = new Headers({
    'Content-Type': type,
    'Content-Length': String(bytes.byteLength),
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  if (type === 'image/svg+xml') {
    // Uploaded SVG can carry script. Sandbox it so it cannot run as this site.
    headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  }

  return new Response(new Uint8Array(bytes), { status: 200, headers });
}
