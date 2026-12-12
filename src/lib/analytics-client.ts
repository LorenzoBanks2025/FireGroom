import type { AnalyticsConfig } from './types.ts';

/**
 * Browser side helpers for the tag IDs the studio adds in the admin panel.
 * Every call is a no-op when the tag is off, so nothing loads by accident.
 */
type TagWindow = Window & {
  gtag?: (...args: unknown[]) => void;
  fbq?: (...args: unknown[]) => void;
};

const GA_SCRIPT_ID = 'fg-ga4-script';
const GA_INIT_ID = 'fg-ga4-init';
const FB_SCRIPT_ID = 'fg-meta-pixel';

function addScript(id: string, src: string): void {
  if (document.getElementById(id)) return;
  const script = document.createElement('script');
  script.id = id;
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

/** Loads gtag.js and the Meta Pixel once, then sends the page view. */
export function loadAnalytics(config: AnalyticsConfig, pagePath: string): void {
  if (typeof window === 'undefined') return;
  const win = window as TagWindow;

  if (config.gaEnabled && config.gaMeasurementId) {
    addScript(
      GA_SCRIPT_ID,
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.gaMeasurementId)}`,
    );
    if (!document.getElementById(GA_INIT_ID)) {
      const init = document.createElement('script');
      init.id = GA_INIT_ID;
      init.text = [
        'window.dataLayer = window.dataLayer || [];',
        'function gtag(){dataLayer.push(arguments);}',
        'window.gtag = gtag;',
        "gtag('js', new Date());",
        `gtag('config', ${JSON.stringify(config.gaMeasurementId)}, ${
          config.gaAnonymizeIp ? "{ anonymize_ip: true }" : '{}'
        });`,
      ].join('\n');
      document.head.appendChild(init);
    }
    if (config.trackPageView) {
      win.gtag?.('event', 'page_view', { page_path: pagePath });
    }
  }

  if (config.fbPixelEnabled && config.fbPixelId && config.trackPageView) {
    if (!document.getElementById(FB_SCRIPT_ID)) {
      const init = document.createElement('script');
      init.id = FB_SCRIPT_ID;
      init.text = [
        "!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?",
        'n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;',
        "n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;",
        "t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}",
        "(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');",
        `fbq('init', ${JSON.stringify(config.fbPixelId)});`,
      ].join('');
      document.head.appendChild(init);
    }
    win.fbq?.('track', 'PageView');
  }
}

/** Booking step events. The other toggles do nothing. */
export function trackBookingEvent(
  config: AnalyticsConfig,
  event: 'schedule' | 'begin_checkout',
  details: { valueCents?: number; currency?: string } = {},
): void {
  if (typeof window === 'undefined') return;
  const win = window as TagWindow;
  const value = details.valueCents ? details.valueCents / 100 : undefined;

  if (event === 'schedule' && !config.trackSchedule) return;
  if (event === 'begin_checkout' && !config.trackInitiateCheckout) return;

  if (config.gaEnabled && config.gaMeasurementId) {
    win.gtag?.('event', event === 'schedule' ? 'schedule' : 'begin_checkout', {
      ...(value !== undefined ? { value, currency: details.currency ?? 'USD' } : {}),
    });
  }
  if (config.fbPixelEnabled && config.fbPixelId) {
    win.fbq?.('trackCustom', event === 'schedule' ? 'Schedule' : 'InitiateCheckout', {
      ...(value !== undefined ? { value, currency: details.currency ?? 'USD' } : {}),
    });
  }
}
