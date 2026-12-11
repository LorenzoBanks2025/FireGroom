'use client';

import React, { useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  Bold,
  Check,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  Plus,
  Quote,
  Save,
  Trash2,
} from 'lucide-react';
import type { BlogPostItem } from '../../lib/types.ts';

interface BlogEditorTabProps {
  posts: BlogPostItem[];
  bearerToken: string;
  onRefresh: () => void;
}

const COVER_OPTIONS = [
  {
    label: 'Coat Care Tools Flatlay',
    url: '/images/blog_coat_care_1797009465546.jpg',
  },
  {
    label: 'Groomer & Poodle Portrait',
    url: '/images/about_groomer_portrait_1797009465588.jpg',
  },
  {
    label: 'Bath & Linen Towel Spa',
    url: '/images/service_bath_brush_1797009466146.jpg',
  },
  {
    label: 'Hand-Scissored Bichon',
    url: '/images/service_breed_cut_1797009465249.jpg',
  },
];

export default function BlogEditorTab({
  posts,
  bearerToken,
  onRefresh,
}: BlogEditorTabProps) {
  const [selectedId, setSelectedId] = useState<number | 'new'>(posts[0]?.id ?? 'new');
  const initialPost = posts[0];

  const [title, setTitle] = useState(initialPost?.title ?? '');
  const [slug, setSlug] = useState(initialPost?.slug ?? '');
  const [category, setCategory] = useState(initialPost?.category ?? 'Coat Care');
  const [author, setAuthor] = useState(initialPost?.author ?? 'Claire Sato, Master Groomer');
  const [excerpt, setExcerpt] = useState(initialPost?.excerpt ?? '');
  const [content, setContent] = useState(initialPost?.content ?? '');
  const [coverImage, setCoverImage] = useState(
    initialPost?.coverImage ?? COVER_OPTIONS[0].url,
  );
  const [published, setPublished] = useState(initialPost?.published ?? true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  function loadPost(post: BlogPostItem) {
    setSelectedId(post.id);
    setTitle(post.title);
    setSlug(post.slug);
    setCategory(post.category);
    setAuthor(post.author);
    setExcerpt(post.excerpt);
    setContent(post.content);
    setCoverImage(post.coverImage);
    setPublished(post.published);
    setNotice('');
  }

  function startNewPost() {
    setSelectedId('new');
    setTitle('');
    setSlug('');
    setCategory('Coat Care');
    setAuthor('Claire Sato, Master Groomer');
    setExcerpt('');
    setContent('### Heading\n\nWrite your article content here...');
    setCoverImage(COVER_OPTIONS[0].url);
    setPublished(true);
    setNotice('');
  }

  function applyFormatting(prefix: string, suffix = '') {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || 'text';
    const next = `${content.slice(0, start)}${prefix}${selected}${suffix}${content.slice(end)}`;
    setContent(next);
  }

  async function savePost(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setNotice('');
    const computedSlug =
      slug.trim() ||
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

    try {
      const res = await fetch('/api/admin/cms', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          kind: 'blog',
          post: {
            id: selectedId === 'new' ? undefined : selectedId,
            slug: computedSlug,
            title,
            excerpt,
            content,
            category,
            author,
            coverImage,
            readTimeMinutes: Math.max(2, Math.ceil(content.split(/\s+/).length / 180)),
            published,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.post) {
        setSelectedId(data.post.id);
        setSlug(data.post.slug);
        setNotice(`Saved "${data.post.title}".`);
        onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function deletePost(id: number) {
    const res = await fetch('/api/admin/cms', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({ kind: 'blog_delete', postId: id }),
    });
    if (res.ok) {
      startNewPost();
      setNotice('Article deleted.');
      onRefresh();
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Post List */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-700">Blog Articles</h3>
          <button
            type="button"
            onClick={startNewPost}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-slate-900 text-white rounded"
          >
            <Plus className="w-3.5 h-3.5" />
            New Post
          </button>
        </div>

        <div className="space-y-2">
          {posts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => loadPost(p)}
              className={`w-full text-left p-3 rounded-md border transition-colors ${
                selectedId === p.id
                  ? 'border-slate-900 bg-slate-50'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <p className="text-xs font-semibold text-slate-900 line-clamp-1">{p.title}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {p.category} · {p.published ? 'Published' : 'Draft'}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Rich Text Editor + Split Preview */}
      <form
        onSubmit={savePost}
        className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">
            {selectedId === 'new' ? 'Create New Blog Article' : 'Edit Blog Article'}
          </h3>
          <div className="flex items-center gap-2">
            {selectedId !== 'new' && (
              <button
                type="button"
                onClick={() => deletePost(selectedId)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-600 border border-slate-200 rounded-md"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Article'}
            </button>
          </div>
        </div>

        {notice && (
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-3 py-2">
            <Check className="w-4 h-4" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">URL Slug</label>
            <input
              type="text"
              placeholder="auto-generated-from-title"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Cover Photo</label>
            <select
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
            >
              {COVER_OPTIONS.map((c) => (
                <option key={c.url} value={c.url}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Excerpt</label>
          <input
            type="text"
            value={excerpt}
            onChange={(e) => setExcerpt(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
          />
        </div>

        {/* Rich Text Toolbar */}
        <div className="border border-slate-200 rounded-md overflow-hidden">
          <div className="flex flex-wrap items-center gap-1 p-2 bg-slate-50 border-b border-slate-200">
            <button
              type="button"
              aria-label="Heading"
              onClick={() => applyFormatting('### ', '')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Heading2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Bold"
              onClick={() => applyFormatting('**', '**')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Bold className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Italic"
              onClick={() => applyFormatting('*', '*')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Italic className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Bullet List"
              onClick={() => applyFormatting('\n- ', '')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Blockquote"
              onClick={() => applyFormatting('\n> ', '')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <Quote className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Insert Link"
              onClick={() => applyFormatting('[', '](https://firegroom.studio)')}
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <LinkIcon className="w-4 h-4" />
            </button>
            <label className="ml-auto inline-flex items-center gap-2 text-xs font-medium text-slate-700 pr-2">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
              />
              Published
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            <textarea
              ref={textareaRef}
              rows={12}
              aria-label="Article Body"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full p-3 text-xs font-mono leading-relaxed focus:outline-none"
            />
            <div className="p-4 prose prose-sm max-w-none overflow-y-auto max-h-72 bg-slate-50/50">
              <Markdown>{content}</Markdown>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
