'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  BookOpen,
  Calendar,
  CreditCard,
  Layout,
  LogOut,
  Mail,
  Palette,
  Settings,
  Sliders,
  TrendingUp,
  Users,
} from 'lucide-react';
import BookingsCalendarTab from './BookingsCalendarTab.tsx';
import ClientsDogsTab from './ClientsDogsTab.tsx';
import CmsPageBuilderTab from './CmsPageBuilderTab.tsx';
import BlogEditorTab from './BlogEditorTab.tsx';
import ThemesManagerTab from './ThemesManagerTab.tsx';
import AnalyticsSeoTab from './AnalyticsSeoTab.tsx';
import MessagingPaymentsTab from './MessagingPaymentsTab.tsx';
import RevenueFinanceTab from './RevenueFinanceTab.tsx';
import StudioConfigTab from './StudioConfigTab.tsx';
import type {
  BlogPostItem,
  BookingRecord,
  CmsPageData,
  ServiceItem,
  SiteSettingsData,
} from '../../lib/types.ts';

type AdminTab =
  | 'bookings'
  | 'clients'
  | 'messaging'
  | 'payments'
  | 'pages'
  | 'blog'
  | 'themes'
  | 'analytics'
  | 'revenue'
  | 'services'
  | 'business';

interface OverviewPayload {
  settings: SiteSettingsData;
  services: ServiceItem[];
  pages: CmsPageData[];
  posts: BlogPostItem[];
  clients: Array<{
    id: number;
    fullName: string;
    email: string;
    phone: string;
    notes: string;
    smsOptIn: boolean;
  }>;
  dogs: Array<{
    id: number;
    clientId: number;
    name: string;
    breed: string;
    size: string;
    weightLbs: number;
    coatType: string;
    vaccinated: boolean;
    notes: string;
  }>;
  bookings: BookingRecord[];
  notificationLogs: Array<{
    id: number;
    channel: string;
    type: string;
    recipient: string;
    subjectOrPreview: string;
    status: string;
    createdAt: string;
  }>;
}

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    heading: 'Bookings & Clients',
    items: [
      { id: 'bookings', label: 'Today & Calendar', icon: Calendar },
      { id: 'clients', label: 'Clients & Dogs', icon: Users },
      { id: 'messaging', label: 'SMS, Email & Sync', icon: Mail },
      { id: 'payments', label: 'Payment Gateways', icon: CreditCard },
    ],
  },
  {
    heading: 'CMS & Design',
    items: [
      { id: 'pages', label: 'Page Builder', icon: Layout },
      { id: 'blog', label: 'Blog Editor', icon: BookOpen },
      { id: 'themes', label: 'Themes (5 Styles)', icon: Palette },
      { id: 'analytics', label: 'Analytics, Pixel & SEO', icon: BarChart3 },
    ],
  },
  {
    heading: 'Revenue & Studio',
    items: [
      { id: 'revenue', label: 'Revenue & PDF Reports', icon: TrendingUp },
      { id: 'services', label: 'Services & Hours', icon: Sliders },
      { id: 'business', label: 'Logo & Business Info', icon: Settings },
    ],
  },
];

export default function AdminWorkspace({
  bearerToken,
  adminEmail,
  onSignOut,
}: {
  bearerToken: string;
  adminEmail: string;
  onSignOut: () => void;
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>('bookings');
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (!res.ok) {
        setError('Unable to load studio workspace. Please sign in again.');
        return;
      }
      const json = (await res.json()) as OverviewPayload;
      setData(json);
      setError('');
    } catch {
      setError('Network error loading studio workspace.');
    } finally {
      setLoading(false);
    }
  }, [bearerToken]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${bearerToken}` },
    })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setError('Unable to load studio workspace. Please sign in again.');
          return;
        }
        const json = (await res.json()) as OverviewPayload;
        if (active) {
          setData(json);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('Network error loading studio workspace.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bearerToken]);

  const activeLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label ??
    'Dashboard';

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Loading FireGroom Console...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 p-6">
        <p className="text-sm text-red-600">{error || 'Workspace unavailable'}</p>
        <button
          type="button"
          onClick={onSignOut}
          className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-md"
        >
          Return to Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 shrink-0 bg-white border-b md:border-b-0 md:border-r border-slate-200 p-5 flex flex-col justify-between gap-6">
        <div className="space-y-6">
          <div className="flex items-center justify-between md:block">
            <p className="text-lg font-bold tracking-tight text-slate-900">
              {data.settings.businessName}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 truncate">{adminEmail}</p>
          </div>

          <nav aria-label="Admin Navigation" className="space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-400 px-2.5">
                  {group.heading}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-2">
          <Link
            href="/"
            className="block w-full text-center px-3 py-2 text-xs font-semibold border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50"
          >
            View Public Website ↗
          </Link>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            <span>FireGroom Admin</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-slate-900">{activeLabel}</span>
          </div>
          <Link
            href="/booking"
            className="px-3.5 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md whitespace-nowrap shrink-0"
          >
            Public Booking Page
          </Link>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full">
          {activeTab === 'bookings' && (
            <BookingsCalendarTab
              bookings={data.bookings}
              currency={data.settings.currency}
              bearerToken={bearerToken}
              onBookingUpdated={(updated) =>
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        bookings: prev.bookings.map((b) =>
                          b.id === updated.id ? updated : b,
                        ),
                      }
                    : prev,
                )
              }
            />
          )}

          {activeTab === 'clients' && (
            <ClientsDogsTab
              clients={data.clients}
              dogs={data.dogs}
              bookings={data.bookings}
              currency={data.settings.currency}
              bearerToken={bearerToken}
              onRefresh={loadOverview}
            />
          )}

          {activeTab === 'messaging' && (
            <MessagingPaymentsTab
              mode="messaging"
              settings={data.settings}
              notificationLogs={data.notificationLogs}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'payments' && (
            <MessagingPaymentsTab
              mode="payments"
              settings={data.settings}
              notificationLogs={data.notificationLogs}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'pages' && (
            <CmsPageBuilderTab
              pages={data.pages}
              bearerToken={bearerToken}
              onPageSaved={(savedPage) =>
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        pages: prev.pages.map((p) =>
                          p.slug === savedPage.slug ? savedPage : p,
                        ),
                      }
                    : prev,
                )
              }
            />
          )}

          {activeTab === 'blog' && (
            <BlogEditorTab
              posts={data.posts}
              bearerToken={bearerToken}
              onRefresh={loadOverview}
            />
          )}

          {activeTab === 'themes' && (
            <ThemesManagerTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsSeoTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'revenue' && (
            <RevenueFinanceTab bookings={data.bookings} settings={data.settings} />
          )}

          {activeTab === 'services' && (
            <StudioConfigTab
              mode="services"
              settings={data.settings}
              services={data.services}
              bearerToken={bearerToken}
              onRefresh={loadOverview}
            />
          )}

          {activeTab === 'business' && (
            <StudioConfigTab
              mode="business"
              settings={data.settings}
              services={data.services}
              bearerToken={bearerToken}
              onRefresh={loadOverview}
            />
          )}
        </main>
      </div>
    </div>
  );
}
