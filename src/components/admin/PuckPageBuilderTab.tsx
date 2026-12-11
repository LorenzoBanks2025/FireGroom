'use client';

import React, { useState } from 'react';
import { Check, ExternalLink } from 'lucide-react';
import { Puck, type Data } from '@puckeditor/core';
import { puckConfig } from '../../lib/puck/config.tsx';
import { StudioProvider } from '../../lib/puck/studio-context.tsx';
import { countPuckBlocks } from '../../lib/puck/data.ts';
import { ProgressBar } from '../ui/Preloader.tsx';
import type {
  CmsPageData,
  ServiceItem,
  SiteSettingsData,
} from '../../lib/types.ts';

interface PuckPageBuilderTabProps {
  pages: CmsPageData[];
  settings: SiteSettingsData;
  services: ServiceItem[];
  bearerToken: string;
  onPageSaved: (page: CmsPageData) => void;
}

export default function PuckPageBuilderTab({
  pages,
  settings,
  services,
  bearerToken,
  onPageSaved,
}: PuckPageBuilderTabProps) {
  const [selectedSlug, setSelectedSlug] = useState(pages[0]?.slug ?? 'home');
  const activePage = pages.find((p) => p.slug === selectedSlug) ?? pages[0];

  const [title, setTitle] = useState(activePage?.title ?? '');
  const [seoTitle, setSeoTitle] = useState(activePage?.seoTitle ?? '');
  const [seoDescription, setSeoDescription] = useState(
    activePage?.seoDescription ?? '',
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [editorKey, setEditorKey] = useState(0);

  function selectPage(slug: string) {
    const page = pages.find((p) => p.slug === slug);
    if (!page) return;
    setSelectedSlug(slug);
    setTitle(page.title);
    setSeoTitle(page.seoTitle);
    setSeoDescription(page.seoDescription);
    setNotice('');
    setError('');
    setEditorKey((k) => k + 1);
  }

  async function handlePublish(data: Data) {
    if (!activePage) return;
    setSaving(true);
    setError('');
    setNotice('');

    try {
      const res = await fetch('/api/admin/cms', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          kind: 'page',
          page: {
            slug: activePage.slug,
            title,
            seoTitle,
            seoDescription,
            data,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.page) {
        setError(json.error || 'Could not save this page.');
        return;
      }
      const saved = json.page as CmsPageData;
      onPageSaved(saved);
      setNotice(`Published ${saved.title}. The public page is live now.`);
    } catch {
      setError('Network error while publishing this page.');
    } finally {
      setSaving(false);
    }
  }

  if (!activePage) {
    return (
      <p className="text-sm text-slate-600">
        No CMS pages found. Reload the console to restore default pages.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">
            Page Builder (Puck)
          </h2>
          <p className="text-xs text-slate-500">
            Drag blocks onto the canvas, edit fields on the right, then press
            Publish to update the live page.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="puck-page-select" className="text-xs font-semibold text-slate-600">
            Page
          </label>
          <select
            id="puck-page-select"
            value={selectedSlug}
            onChange={(e) => selectPage(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-md bg-white capitalize"
          >
            {pages.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.title} (/{p.slug === 'home' ? '' : p.slug})
              </option>
            ))}
          </select>
          <a
            href={activePage.slug === 'home' ? '/' : `/${activePage.slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View page
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div>
          <label htmlFor="page-title" className="block text-xs font-semibold text-slate-700 mb-1">
            Page label
          </label>
          <input
            id="page-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="page-seo-title" className="block text-xs font-semibold text-slate-700 mb-1">
            SEO title
          </label>
          <input
            id="page-seo-title"
            type="text"
            value={seoTitle}
            onChange={(e) => setSeoTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>
        <div>
          <label
            htmlFor="page-seo-description"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            SEO description
          </label>
          <input
            id="page-seo-description"
            type="text"
            value={seoDescription}
            onChange={(e) => setSeoDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>
      </div>

      {error && (
        <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          <Check className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}

      <div className="text-xs text-slate-500">
        {countPuckBlocks(activePage.blocks)} block
        {countPuckBlocks(activePage.blocks) === 1 ? '' : 's'} ·{' '}
        {saving
          ? 'Publishing…'
          : 'Saved changes appear on the public site after Publish.'}
      </div>

      {saving && <ProgressBar label="Publishing page" />}

      <div className="h-[calc(100vh-18rem)] min-h-[640px] border border-slate-200 rounded-lg overflow-hidden bg-white">
        <StudioProvider settings={settings} services={services}>
          <Puck
            key={`${activePage.slug}-${editorKey}`}
            config={puckConfig}
            data={activePage.blocks as unknown as Data}
            onPublish={handlePublish}
            headerTitle={title || activePage.title}
            headerPath={activePage.slug === 'home' ? '/' : `/${activePage.slug}`}
            height="100%"
          />
        </StudioProvider>
      </div>
    </div>
  );
}
