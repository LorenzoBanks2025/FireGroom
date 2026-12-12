'use client';

import { useEffect, useState } from 'react';
import type { BookingPhotoItem } from '../../lib/types.ts';
import { photoKindLabel } from '../../lib/photos-rules.ts';

interface GalleryPayload {
  bookingCode: string;
  dogs: string;
  date: string;
  photos: BookingPhotoItem[];
}

/** The dog photos the studio shared with this visit. */
export default function GalleryView({
  token,
  studioName,
}: {
  token: string;
  studioName: string;
}) {
  const [data, setData] = useState<GalleryPayload | null>(null);
  const [error, setError] = useState(
    token ? '' : 'This link has no key. Please use the link in your email.',
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`/api/public/gallery?t=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as GalleryPayload & {
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? 'This link is not valid.');
          return;
        }
        setData(json);
      })
      .catch(() => {
        if (active) setError('Could not load the photos. Please try again.');
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <h1 className="text-xl font-semibold">We cannot open these photos</h1>
        <p className="mt-2 text-sm">{error}</p>
      </div>
    );
  }

  if (!data) {
    return <p className="text-sm text-slate-500">Loading the photos…</p>;
  }

  const before = data.photos.filter((photo) => photo.kind === 'before');
  const after = data.photos.filter((photo) => photo.kind === 'after');

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {studioName}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Your dog&apos;s photos</h1>
        <p className="mt-1 text-sm text-slate-600">
          Visit {data.bookingCode} · {data.dogs}
          {data.date ? ` · ${data.date}` : ''}
        </p>
      </div>

      {data.photos.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600">
          No photos are shared for this visit yet. The studio will add them after the
          groom.
        </div>
      ) : (
        <>
          {[
            { label: 'Before', list: before },
            { label: 'After', list: after },
          ].map((group) =>
            group.list.length > 0 ? (
              <section key={group.label} className="space-y-3">
                <h2 className="text-sm font-semibold text-slate-900">{group.label}</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  {group.list.map((photo) => (
                    <figure
                      key={photo.id}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={`${photoKindLabel(photo.kind)} photo of ${photo.dogName}`}
                        className="w-full h-56 object-cover bg-slate-50"
                      />
                      <figcaption className="p-3 text-xs text-slate-600">
                        <span className="font-semibold text-slate-900">{photo.dogName}</span>
                        {photo.note ? ` · ${photo.note}` : ''}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            ) : null,
          )}
        </>
      )}

      <p className="border-t border-slate-200 pt-4 text-xs text-slate-500">
        Keep this link private. It opens the photos of this visit and nothing else.
      </p>
    </div>
  );
}
