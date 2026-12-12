import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../../src/lib/auth-server.ts';
import { recordAudit } from '../../../../../src/lib/audit.ts';
import { saveUploadedImage, UploadError } from '../../../../../src/lib/uploads.ts';
import {
  addPhoto,
  deletePhoto,
  dogNamesOnBooking,
  findPhoto,
  isPhotoKind,
  listPhotosForBooking,
  loadVisit,
  setShared,
} from '../../../../../src/lib/photos.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The photos of one visit, plus the dogs the studio may pick from. */
export async function GET(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const code = (new URL(req.url).searchParams.get('code') ?? '').trim();
    if (!code) {
      return NextResponse.json({ error: 'A booking code is required.' }, { status: 400 });
    }
    const visit = await loadVisit(code);
    if (!visit) {
      return NextResponse.json({ error: 'That booking does not exist.' }, { status: 404 });
    }
    return NextResponse.json({
      bookingCode: visit.bookingCode,
      date: visit.appointmentDate,
      time: visit.appointmentTime,
      dogs: dogNamesOnBooking(visit.items),
      photos: await listPhotosForBooking(visit.bookingCode),
    });
  } catch (error) {
    console.error('Booking photos read error:', error);
    return NextResponse.json({ error: 'Could not load the photos.' }, { status: 500 });
  }
}

/**
 * Saves a photo, or turns the client view on and off.
 * An image comes as multipart/form-data. A share change comes as JSON.
 */
export async function POST(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const type = (req.headers.get('content-type') ?? '').toLowerCase();

  try {
    if (type.includes('application/json')) {
      const body = (await req.json().catch(() => ({}))) as {
        action?: 'share';
        id?: number;
        code?: string;
        shared?: boolean;
      };
      if (body.action !== 'share' || !Number.isFinite(Number(body.id))) {
        return NextResponse.json({ error: 'Unknown photo action.' }, { status: 400 });
      }
      const code = (body.code ?? '').trim();
      const found = code ? await findPhoto(Number(body.id), code) : null;
      if (!found) {
        return NextResponse.json({ error: 'That photo is not on this visit.' }, { status: 404 });
      }
      const updated = await setShared(found.id, Boolean(body.shared));
      await recordAudit({
        actor: admin.email,
        action: updated?.shared ? 'photo.share' : 'photo.hide',
        target: found.bookingCode,
        detail: { id: found.id, dogName: found.dogName },
      });
      return NextResponse.json({ photo: updated });
    }

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return NextResponse.json(
        { error: 'Send the photo as multipart/form-data in the "file" field.' },
        { status: 400 },
      );
    }

    const code = String(form.get('code') ?? '').trim();
    const visit = await loadVisit(code);
    if (!visit) {
      return NextResponse.json({ error: 'That booking does not exist.' }, { status: 404 });
    }

    const dogs = dogNamesOnBooking(visit.items);
    const dogName = String(form.get('dogName') ?? '').trim();
    if (dogName && !dogs.some((name) => name.toLowerCase() === dogName.toLowerCase())) {
      return NextResponse.json(
        { error: 'That dog is not on this visit. Pick one of the booked dogs.' },
        { status: 400 },
      );
    }

    const kind = String(form.get('kind') ?? 'after').trim();
    if (!isPhotoKind(kind)) {
      return NextResponse.json({ error: 'Pick before or after.' }, { status: 400 });
    }

    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'No photo was received.' }, { status: 400 });
    }

    const saved = await saveUploadedImage(file);
    const photo = await addPhoto({
      bookingCode: visit.bookingCode,
      dogName: dogName || dogs[0] || 'Dog',
      kind,
      url: saved.url,
      note: String(form.get('note') ?? ''),
      shared: String(form.get('shared') ?? '') === 'true',
    });

    await recordAudit({
      actor: admin.email,
      action: 'photo.add',
      target: visit.bookingCode,
      detail: { id: photo.id, kind: photo.kind, dogName: photo.dogName },
    });

    return NextResponse.json({ photo }, { status: 201 });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('Booking photo save error:', error);
    return NextResponse.json({ error: 'Could not save the photo.' }, { status: 500 });
  }
}

/** Removes one photo and its image file. */
export async function DELETE(req: Request) {
  const admin = await verifyAdminRequest(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const params = new URL(req.url).searchParams;
    const id = Number(params.get('id'));
    const code = (params.get('code') ?? '').trim();
    if (!Number.isFinite(id) || !code) {
      return NextResponse.json({ error: 'A photo id and booking code are required.' }, { status: 400 });
    }

    const found = await findPhoto(id, code);
    if (!found) {
      return NextResponse.json({ error: 'That photo is not on this visit.' }, { status: 404 });
    }

    await deletePhoto(found);
    await recordAudit({
      actor: admin.email,
      action: 'photo.delete',
      target: found.bookingCode,
      detail: { id: found.id, dogName: found.dogName },
    });

    return NextResponse.json({ ok: true, deletedId: found.id });
  } catch (error) {
    console.error('Booking photo delete error:', error);
    return NextResponse.json({ error: 'Could not remove the photo.' }, { status: 500 });
  }
}
