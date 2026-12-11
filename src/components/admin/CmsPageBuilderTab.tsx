'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type { CmsBlock, CmsBlockType, CmsPageData } from '../../lib/types.ts';

interface CmsPageBuilderTabProps {
  pages: CmsPageData[];
  bearerToken: string;
  onPageSaved: (page: CmsPageData) => void;
}

const BLOCK_TYPES: Array<{ type: CmsBlockType; label: string }> = [
  { type: 'hero', label: 'Hero Banner' },
  { type: 'feature_grid', label: 'Feature Grid' },
  { type: 'split_story', label: 'Split Story + Image' },
  { type: 'pricing_showcase', label: 'Live Pricing Showcase' },
  { type: 'testimonials', label: 'Client Testimonials' },
  { type: 'faq_list', label: 'FAQ Accordion' },
  { type: 'cta_banner', label: 'CTA Banner' },
  { type: 'legal_prose', label: 'Legal / Long-Form Text' },
];

export default function CmsPageBuilderTab({
  pages,
  bearerToken,
  onPageSaved,
}: CmsPageBuilderTabProps) {
  const [selectedSlug, setSelectedSlug] = useState(pages[0]?.slug ?? 'home');
  const activePage = pages.find((p) => p.slug === selectedSlug) ?? pages[0];

  const [draftPage, setDraftPage] = useState<CmsPageData | null>(activePage ?? null);
  const [selectedBlockIdx, setSelectedBlockIdx] = useState<number>(0);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const blockCounterRef = React.useRef(1);

  function selectPage(slug: string) {
    setSelectedSlug(slug);
    const found = pages.find((p) => p.slug === slug);
    if (found) {
      setDraftPage(JSON.parse(JSON.stringify(found)) as CmsPageData);
      setSelectedBlockIdx(0);
      setSavedNotice('');
    }
  }

  if (!draftPage) return null;

  function reorderBlocks(from: number, to: number) {
    if (to < 0 || to >= draftPage!.blocks.length || from === to) return;
    const next = [...draftPage!.blocks];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setDraftPage({ ...draftPage!, blocks: next });
    setSelectedBlockIdx(to);
  }

  function addBlock(type: CmsBlockType) {
    blockCounterRef.current += 1;
    const newBlock: CmsBlock = {
      id: `${type}-custom-${blockCounterRef.current}`,
      type,
      heading: `New ${type.replace('_', ' ')} section`,
      subheading: 'Edit this subheading in the block inspector.',
      body: type === 'split_story' || type === 'legal_prose' ? 'Add prose content here.' : undefined,
      ctaLabel: type === 'hero' || type === 'cta_banner' ? 'Book Now' : undefined,
      ctaHref: type === 'hero' || type === 'cta_banner' ? '/booking' : undefined,
      imageUrl:
        type === 'hero' || type === 'split_story'
          ? '/images/hero_grooming_salon_1797009465831.jpg'
          : undefined,
      items:
        type === 'feature_grid' || type === 'testimonials' || type === 'faq_list'
          ? [{ title: 'New Item', description: 'Describe this item.' }]
          : undefined,
    };
    const nextBlocks = [...draftPage!.blocks, newBlock];
    setDraftPage({ ...draftPage!, blocks: nextBlocks });
    setSelectedBlockIdx(nextBlocks.length - 1);
  }

  function removeBlock(idx: number) {
    const next = draftPage!.blocks.filter((_, i) => i !== idx);
    setDraftPage({ ...draftPage!, blocks: next });
    setSelectedBlockIdx(Math.max(0, idx - 1));
  }

  function updateBlock(idx: number, patch: Partial<CmsBlock>) {
    const next = draftPage!.blocks.map((b, i) => (i === idx ? { ...b, ...patch } : b));
    setDraftPage({ ...draftPage!, blocks: next });
  }

  async function savePage() {
    if (!draftPage) return;
    setSaving(true);
    setSavedNotice('');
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
            slug: draftPage.slug,
            title: draftPage.title,
            seoTitle: draftPage.seoTitle,
            seoDescription: draftPage.seoDescription,
            blocks: draftPage.blocks,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.page) {
        onPageSaved(data.page);
        setSavedNotice(`Published updates to /${draftPage.slug === 'home' ? '' : draftPage.slug}.`);
      }
    } finally {
      setSaving(false);
    }
  }

  const activeBlock = draftPage.blocks[selectedBlockIdx] ?? null;

  return (
    <div className="space-y-6">
      {/* Page Selector & Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-2">
          {pages.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => selectPage(p.slug)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md border whitespace-nowrap shrink-0 ${
                draftPage.slug === p.slug
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={savePage}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save & Publish Page'}
        </button>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2">
          <Check className="w-4 h-4" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Drag-and-Drop Builder Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Block Stack + Add Palette */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <p className="text-xs font-semibold text-slate-700">
              Page Blocks (Drag to reorder or use arrows)
            </p>
            <div className="space-y-2">
              {draftPage.blocks.map((block, idx) => {
                const selected = idx === selectedBlockIdx;
                return (
                  <div
                    key={block.id}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null) {
                        reorderBlocks(dragIdx, idx);
                        setDragIdx(null);
                      }
                    }}
                    className={`flex items-center justify-between gap-2 p-3 rounded-md border cursor-grab transition-colors ${
                      selected
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedBlockIdx(idx)}
                      className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                    >
                      <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {block.heading || block.type}
                        </p>
                        <p className="text-[11px] text-slate-500 capitalize">
                          {block.type.replace('_', ' ')}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Move block ${idx + 1} up`}
                        onClick={() => reorderBlocks(idx, idx - 1)}
                        disabled={idx === 0}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move block ${idx + 1} down`}
                        onClick={() => reorderBlocks(idx, idx + 1)}
                        disabled={idx === draftPage.blocks.length - 1}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete block ${idx + 1}`}
                        onClick={() => removeBlock(idx)}
                        className="p-1 text-red-500 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <p className="text-xs font-semibold text-slate-700">Add Section Block</p>
            <div className="grid grid-cols-2 gap-2">
              {BLOCK_TYPES.map((bt) => (
                <button
                  key={bt.type}
                  type="button"
                  onClick={() => addBlock(bt.type)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-50 text-left"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{bt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Block & Page SEO Inspector */}
        <div className="lg:col-span-7 space-y-4">
          {activeBlock && (
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Editing Block: <span className="capitalize">{activeBlock.type.replace('_', ' ')}</span>
              </h3>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Heading
                </label>
                <input
                  type="text"
                  value={activeBlock.heading}
                  onChange={(e) =>
                    updateBlock(selectedBlockIdx, { heading: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subheading
                </label>
                <input
                  type="text"
                  value={activeBlock.subheading ?? ''}
                  onChange={(e) =>
                    updateBlock(selectedBlockIdx, { subheading: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                />
              </div>

              {(activeBlock.type === 'split_story' || activeBlock.type === 'legal_prose') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Body Copy
                  </label>
                  <textarea
                    rows={6}
                    value={activeBlock.body ?? ''}
                    onChange={(e) =>
                      updateBlock(selectedBlockIdx, { body: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                  />
                </div>
              )}

              {(activeBlock.type === 'hero' ||
                activeBlock.type === 'split_story' ||
                activeBlock.type === 'cta_banner' ||
                activeBlock.type === 'pricing_showcase') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      CTA Button Label
                    </label>
                    <input
                      type="text"
                      value={activeBlock.ctaLabel ?? ''}
                      onChange={(e) =>
                        updateBlock(selectedBlockIdx, { ctaLabel: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      CTA Link
                    </label>
                    <input
                      type="text"
                      value={activeBlock.ctaHref ?? ''}
                      onChange={(e) =>
                        updateBlock(selectedBlockIdx, { ctaHref: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                    />
                  </div>
                </div>
              )}

              {activeBlock.items && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Section Items
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateBlock(selectedBlockIdx, {
                          items: [
                            ...(activeBlock.items ?? []),
                            { title: 'New Item', description: 'Description' },
                          ],
                        })
                      }
                      className="text-xs font-semibold text-slate-700 hover:underline"
                    >
                      + Add Item
                    </button>
                  </div>

                  {activeBlock.items.map((item, itemIdx) => (
                    <div
                      key={itemIdx}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2"
                    >
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => {
                          const nextItems = activeBlock.items!.map((it, i) =>
                            i === itemIdx ? { ...it, title: e.target.value } : it,
                          );
                          updateBlock(selectedBlockIdx, { items: nextItems });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded bg-white"
                      />
                      <textarea
                        rows={2}
                        value={item.description}
                        onChange={(e) => {
                          const nextItems = activeBlock.items!.map((it, i) =>
                            i === itemIdx ? { ...it, description: e.target.value } : it,
                          );
                          updateBlock(selectedBlockIdx, { items: nextItems });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Per-Page SEO Overrides */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Page SEO Metadata</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                SEO Title Tag
              </label>
              <input
                type="text"
                value={draftPage.seoTitle}
                onChange={(e) =>
                  setDraftPage({ ...draftPage, seoTitle: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Meta Description
              </label>
              <textarea
                rows={2}
                value={draftPage.seoDescription}
                onChange={(e) =>
                  setDraftPage({ ...draftPage, seoDescription: e.target.value })
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
