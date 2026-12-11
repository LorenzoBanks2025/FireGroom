import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../src/lib/auth-server.ts';
import { saveUploadedImage, UploadError } from '../../../../src/lib/uploads.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: 'Send the image as multipart/form-data in the "file" field.' },
      { status: 400 },
    );
  }

  const file = form.get('file');
  if (!file || typeof file === 'string') {
    return NextResponse.json({ error: 'No file was received.' }, { status: 400 });
  }

  try {
    const saved = await saveUploadedImage(file);
    return NextResponse.json(saved, { status: 201 });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('Upload error:', error);
    return NextResponse.json({ error: 'Could not save the image.' }, { status: 500 });
  }
}
