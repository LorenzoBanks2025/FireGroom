'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  BookOpen,
  Calendar,
  CreditCard,
  KeyRound,
  Layout,
  LogOut,
  Mail,
  DatabaseBackup,
  BadgeCheck,
  Bell,
  CalendarSync,
  Camera,
  Tag,
  Scissors,
  Gift,
  Palette,
  ShieldAlert,
  Star,
  ScrollText,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import BookingsCalendarTab from './BookingsCalendarTab.tsx';
import ClientsDogsTab from './ClientsDogsTab.tsx';
import dynamic from 'next/dynamic';

// The Puck editor is large, so it loads only when the Pages tab opens.
const PuckPageBuilderTab = dynamic(() => import('./PuckPageBuilderTab.tsx'), {
  ssr: false,
  loading: () => (
    <div className="p-10 text-sm text-slate-500">Loading page builder…</div>
  ),
});
import BlogEditorTab from './BlogEditorTab.tsx';
import ThemesManagerTab from './ThemesManagerTab.tsx';
import AnalyticsSeoTab from './AnalyticsSeoTab.tsx';
import MessagingPaymentsTab from './MessagingPaymentsTab.tsx';
import RevenueFinanceTab from './RevenueFinanceTab.tsx';
import StudioConfigTab from './StudioConfigTab.tsx';
import BrandingTab from './BrandingTab.tsx';
import SecretsTab from './SecretsTab.tsx';
import SecurityTab from './SecurityTab.tsx';
import AuditLogTab from './AuditLogTab.tsx';
import SystemTab from './SystemTab.tsx';
import PoliciesTab from './PoliciesTab.tsx';
import GiftPacksTab from './GiftPacksTab.tsx';
import ReviewsWaitlistTab from './ReviewsWaitlistTab.tsx';
import AlertsPrivacyTab from './AlertsPrivacyTab.tsx';
import StaffTab from './StaffTab.tsx';
import CalendarSyncTab from './CalendarSyncTab.tsx';
import PromosTab from './PromosTab.tsx';
import PhotosTab from './PhotosTab.tsx';
import LicenceTab from './LicenceTab.tsx';
import Preloader from '../ui/Preloader.tsx';
import { THEME_LIST } from '../../lib/themes.ts';
import { adminLogoFontStack, normalizeAdminBranding } from '../../lib/branding.ts';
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
  | 'staff'
  | 'calsync'
  | 'promos'
  | 'photos'
  | 'gifts'
  | 'reviews'
  | 'messaging'
  | 'payments'
  | 'policies'
  | 'pages'
  | 'blog'
  | 'themes'
  | 'analytics'
  | 'revenue'
  | 'services'
  | 'business'
  | 'branding'
  | 'secrets'
  | 'security'
  | 'audit'
  | 'privacy'
  | 'licence'
  | 'system';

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
      { id: 'staff', label: 'Groomers & Time Off', icon: Scissors },
      { id: 'calsync', label: 'My Calendar', icon: CalendarSync },
      { id: 'photos', label: 'Before & After Photos', icon: Camera },
      { id: 'gifts', label: 'Gift Cards & Credit', icon: Gift },
      { id: 'reviews', label: 'Reviews & Waitlist', icon: Star },
      { id: 'messaging', label: 'SMS, Email & Sync', icon: Mail },
      { id: 'payments', label: 'Payment Gateways', icon: CreditCard },
      { id: 'policies', label: 'No-Show & Client Page', icon: ShieldAlert },
    ],
  },
  {
    heading: 'CMS & Design',
    items: [
      { id: 'pages', label: 'Page Builder (Puck)', icon: Layout },
      { id: 'blog', label: 'Blog Editor', icon: BookOpen },
      { id: 'themes', label: `Themes (${THEME_LIST.length} Styles)`, icon: Palette },
      { id: 'analytics', label: 'Analytics, Pixel & SEO', icon: BarChart3 },
    ],
  },
  {
    heading: 'Revenue & Studio',
    items: [
      { id: 'revenue', label: 'Revenue & PDF Reports', icon: TrendingUp },
      { id: 'promos', label: 'Promo Codes', icon: Tag },
      { id: 'services', label: 'Services & Hours', icon: Sliders },
      { id: 'business', label: 'Logo & Business Info', icon: Settings },
      { id: 'branding', label: 'Admin Panel Branding', icon: Sparkles },
    ],
  },
  {
    heading: 'System',
    items: [
      { id: 'secrets', label: 'API Keys & Secrets', icon: KeyRound },
      { id: 'security', label: 'Sign-In Security', icon: ShieldCheck },
      { id: 'audit', label: 'Audit log', icon: ScrollText },
      { id: 'privacy', label: 'Alerts & Client Data', icon: Bell },
      { id: 'licence', label: 'Licence', icon: BadgeCheck },
      { id: 'system', label: 'Backups & Error Log', icon: DatabaseBackup },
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

  const branding = normalizeAdminBranding(data?.settings.adminBranding);

  useEffect(() => {
    document.title = data
      ? `${branding.panelName} \u00b7 ${data.settings.businessName}`
      : branding.panelName;
  }, [branding.panelName, data]);

  if (loading) {
    return <Preloader />;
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
            <div className="min-w-0">
              {branding.logoMode === 'image' && branding.logoImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={branding.logoImageUrl}
                  alt={branding.logoText || branding.panelName}
                  className="max-h-9 w-auto"
                />
              ) : (
                <p
                  className="text-lg leading-tight tracking-tight truncate"
                  style={{
                    fontFamily: adminLogoFontStack(branding.logoFont),
                    color: branding.accentColor,
                    fontWeight: 700,
                  }}
                >
                  {branding.logoText || branding.panelName}
                </p>
              )}
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mt-1 truncate">
                {branding.panelName}
              </p>
            </div>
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
                        active ? 'text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                      style={active ? { backgroundColor: branding.accentColor } : undefined}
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
          {branding.footerNote && (
            <p className="text-[10px] text-slate-400 text-center leading-relaxed">
              {branding.footerNote}
            </p>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            <span>{branding.panelName}</span>
            <span className="mx-2">/</span>
            <span className="font-semibold text-slate-900">{activeLabel}</span>
          </div>
          <Link
            href="/booking"
            className="px-3.5 py-1.5 text-xs font-semibold text-white rounded-md whitespace-nowrap shrink-0"
            style={{ backgroundColor: branding.accentColor }}
          >
            Public Booking Page
          </Link>
        </header>

        <main
          className={`flex-1 p-6 lg:p-8 w-full ${
            activeTab === 'pages' ? 'max-w-none' : 'max-w-6xl'
          }`}
        >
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

          {activeTab === 'staff' && (
            <StaffTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'licence' && (
            <LicenceTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'calsync' && (
            <CalendarSyncTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'promos' && (
            <PromosTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'photos' && (
            <PhotosTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'gifts' && (
            <GiftPacksTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'reviews' && (
            <ReviewsWaitlistTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'policies' && (
            <PoliciesTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'privacy' && (
            <AlertsPrivacyTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSettingsUpdated={(next) =>
                setData((prev) => (prev ? { ...prev, settings: next } : prev))
              }
            />
          )}

          {activeTab === 'pages' && (
            <PuckPageBuilderTab
              pages={data.pages}
              settings={data.settings}
              services={data.services}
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

          {activeTab === 'branding' && (
            <BrandingTab
              settings={data.settings}
              bearerToken={bearerToken}
              onSaved={loadOverview}
            />
          )}

          {activeTab === 'secrets' && (
            <SecretsTab bearerToken={bearerToken} />
          )}

          {activeTab === 'security' && <SecurityTab bearerToken={bearerToken} />}

          {activeTab === 'audit' && <AuditLogTab bearerToken={bearerToken} />}

          {activeTab === 'system' && <SystemTab bearerToken={bearerToken} />}
        </main>
      </div>
    </div>
  );
}
