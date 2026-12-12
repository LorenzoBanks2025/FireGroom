'use client';

import { useState } from 'react';
import { Loader2, Star } from 'lucide-react';

/** The star picker and the short comment. One link works once. */
export default function ReviewForm({
  token,
  studioName,
}: {
  token: string;
  studioName: string;
}) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<'public' | 'hidden' | null>(null);

  async function submit() {
    if (rating < 1) {
      setError('Choose a star rating from 1 to 5.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/public/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, rating, body, authorName }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        published?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'The review did not save. Please try again.');
        return;
      }
      setDone(data.published ? 'public' : 'hidden');
    } catch {
      setError('Could not reach the studio. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <h1 className="text-xl font-semibold">This link has no key</h1>
        <p className="mt-2 text-sm">Please open the link from your email or text message.</p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="rounded-xl border border-teal-200 bg-teal-50 p-6 text-teal-900">
        <h1 className="text-xl font-semibold">Thank you</h1>
        <p className="mt-2 text-sm">
          {done === 'public'
            ? `Your review is on the ${studioName} website.`
            : `Your review is saved. The ${studioName} team reads every one.`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {studioName}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">How did we do?</h1>
        <p className="mt-1 text-sm text-slate-500">
          One minute is enough. Your words help other dog owners.
        </p>
      </div>

      <div className="flex items-center gap-1.5" role="group" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setRating(star)}
            aria-label={`${star} star${star > 1 ? 's' : ''}`}
            aria-pressed={rating === star}
            className="p-1 rounded-md hover:bg-slate-50"
          >
            <Star
              className={`w-8 h-8 ${
                star <= rating ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
              }`}
            />
          </button>
        ))}
      </div>

      <div>
        <label htmlFor="review-name" className="block text-xs font-semibold text-slate-700 mb-1">
          Your name, as it should show
        </label>
        <input
          id="review-name"
          type="text"
          maxLength={80}
          value={authorName}
          onChange={(e) => setAuthorName(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
        />
      </div>

      <div>
        <label htmlFor="review-body" className="block text-xs font-semibold text-slate-700 mb-1">
          Your review
        </label>
        <textarea
          id="review-body"
          rows={4}
          maxLength={1000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="The groom, the welcome, how your dog came home."
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md disabled:opacity-50"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        Send my review
      </button>
    </div>
  );
}
