'use client';

import React, { useCallback, useState } from 'react';
import { Camera, Check, Search, Trash2, Upload } from 'lucide-react';
import type { BookingPhotoItem, SiteSettingsData } from '../../lib/types.ts';
import { photoKindLabel } from '../../lib/photos-rules.ts';

interface VisitPhotos {
  bookingCode: string;
  date: string;
  time: string;
  dogs: string[];
  photos: BookingPhotoItem[];
}

interface PhotosTabProps {
  settings: SiteSettingsData;
  bearerToken: string;
  onSettingsUpdated: (next: SiteSettingsData) => void;
}

/** Before and after photos, kept with the visit they belong to. */
export default function PhotosTab({ bearerToken }: PhotosTabProps) {
  const [code, setCode] = useState('');
  const [visit, setVisit] = useState<VisitPhotos | null>(null);
  const [dogName, setDogName] = useState('');
  const [kind, setKind] = useState<'before' | 'after'>('after');
  const [note, setNote] = useState('');
  const [shared, setShared] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (lookup: string) => {
      const res = await fetch(
        `/api/admin/bookings/photos?code=${encodeURIComponent(lookup.trim())}`,
        { headers: { Authorization: `Bearer ${bearerToken}` }, cache: 'no-store' },
      );
      return { res, json: (await res.json()) as VisitPhotos & { error?: string } };
    },
    [bearerToken],
  );

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const lookup = code.trim();
    if (!lookup) {
      setError('Type the booking code first.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { res, json } = await load(lookup);
      if (!res.ok) {
        setVisit(null);
        setError(json.error ?? 'That booking was not found.');
        return;
      }
      setVisit(json);
      setDogName(json.dogs[0] ?? '');
    } catch {
      setError('Could not reach the studio. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!visit) return;
    if (!file) {
      setError('Choose a photo first.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const form = new FormData();
      form.set('code', visit.bookingCode);
      form.set('dogName', dogName);
      form.set('kind', kind);
      form.set('note', note);
      form.set('shared', shared ? 'true' : 'false');
      form.set('file', file);

      const res = await fetch('/api/admin/bookings/photos', {
        method: 'POST',
        headers: { Authorization: `Bearer ${bearerToken}` },
        body: form,
      });
      const json = (await res.json()) as { photo?: BookingPhotoItem; error?: string };
      if (!res.ok) {
        setError(json.error ?? 'The photo was not saved.');
        return;
      }
      setNotice(`${photoKindLabel(kind)} photo saved for ${dogName}.`);
      setFile(null);
      setNote('');
      const { json: refreshed } = await load(visit.bookingCode);
      setVisit(refreshed);
    } catch {
      setError('The upload failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleShared(photo: BookingPhotoItem) {
    if (!visit) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/bookings/photos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          action: 'share',
          id: photo.id,
          code: visit.bookingCode,
          shared: !photo.shared,
        }),
      });
      const json = (await res.json()) as { photo?: BookingPhotoItem; error?: string };
      if (!res.ok || !json.photo) {
        setError(json.error ?? 'That change was not saved.');
        return;
      }
      setVisit({
        ...visit,
        photos: visit.photos.map((item) => (item.id === json.photo!.id ? json.photo! : item)),
      });
      setNotice(
        json.photo.shared
          ? 'The client can see this photo now.'
          : 'The photo is hidden from the client again.',
      );
    } catch {
      setError('That change did not go through.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(photo: BookingPhotoItem) {
    if (!visit) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(
        `/api/admin/bookings/photos?id=${photo.id}&code=${encodeURIComponent(visit.bookingCode)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${bearerToken}` } },
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? 'The photo was not removed.');
        return;
      }
      setNotice('Photo removed.');
      setVisit({ ...visit, photos: visit.photos.filter((item) => item.id !== photo.id) });
    } catch {
      setError('The photo was not removed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Dog photos</h2>
        <p className="text-sm text-slate-500">
          Keep a before and an after photo for each dog on a visit. Share one with
          the client, and they see it on the link in their email.
        </p>
      </div>

      {notice && (
        <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
          {notice}
        </p>
      )}
      {error && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <form onSubmit={search} className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Booking code
            <input
              value={code}
              onChange={(e) => {
                const next = e.target.value;
                setCode(next);
                // A new code clears the old visit, so the screen never shows
                // the photos of one dog under another visit's code.
                if (visit && next.trim().toUpperCase() !== visit.bookingCode) {
                  setVisit(null);
                }
              }}
              placeholder="FG-1234"
              className="mt-1 w-40 px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5" /> Find visit
          </button>
        </form>

        {visit && (
          <p className="text-xs text-slate-500">
            {visit.bookingCode} · {visit.date} at {visit.time} ·{' '}
            {visit.dogs.length > 0 ? visit.dogs.join(' & ') : 'No dog on this visit'}
          </p>
        )}
      </section>

      {visit && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900">Add a photo</h3>
          </div>

          <form onSubmit={upload} className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600">
              Dog
              <select
                value={dogName}
                onChange={(e) => setDogName(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
              >
                {visit.dogs.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Before or after
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value === 'before' ? 'before' : 'after')}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
              >
                <option value="before">Before</option>
                <option value="after">After</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Photo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 w-full text-xs text-slate-600"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Note (optional)
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={200}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={shared}
                onChange={(e) => setShared(e.target.checked)}
              />
              Show this photo to the client
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={busy || visit.dogs.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" /> Save photo
              </button>
            </div>
          </form>
        </section>
      )}

      {visit && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Photos on this visit ({visit.photos.length})
          </h3>

          {visit.photos.length === 0 ? (
            <p className="text-xs text-slate-500">No photos saved for this visit yet.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visit.photos.map((photo) => (
                <div key={photo.id} className="border border-slate-200 rounded-md overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt={`${photoKindLabel(photo.kind)} photo of ${photo.dogName}`}
                    className="w-full h-40 object-cover bg-slate-50"
                  />
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">
                        {photoKindLabel(photo.kind)} · {photo.dogName}
                      </p>
                      <span
                        className={`text-[11px] font-semibold ${
                          photo.shared ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {photo.shared ? 'Shared' : 'Private'}
                      </span>
                    </div>
                    {photo.note && <p className="text-[11px] text-slate-500">{photo.note}</p>}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleShared(photo)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-slate-200 text-slate-700 rounded-md hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {photo.shared ? 'Hide from client' : 'Share with client'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void remove(photo)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-600 border border-red-200 rounded-md hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
