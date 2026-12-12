'use client';

import { useEffect, useRef } from 'react';

interface TurnstileApi {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
      theme?: 'auto' | 'light' | 'dark';
    },
  ) => string;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_ID = 'cf-turnstile-script';
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileWidgetProps {
  /** Public widget key. Nothing renders when it is empty. */
  siteKey: string;
  onToken: (token: string | null) => void;
  /** Change this number to ask for a fresh token after a failed submit. */
  resetSignal?: number;
}

/**
 * Shows the Cloudflare bot check. The token goes to the booking form, and the
 * server checks it before it saves the visit.
 */
export default function TurnstileWidget({
  siteKey,
  onToken,
  resetSignal = 0,
}: TurnstileWidgetProps) {
  const holder = useRef<HTMLDivElement | null>(null);
  const tokenHandler = useRef(onToken);

  // Keep the latest callback without re-rendering the challenge.
  useEffect(() => {
    tokenHandler.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey) return;

    function mount() {
      if (!holder.current || !window.turnstile) return;
      // Clear the old widget so a reset shows a fresh challenge.
      holder.current.innerHTML = '';
      window.turnstile.render(holder.current, {
        sitekey: siteKey,
        callback: (token: string) => tokenHandler.current(token),
        'expired-callback': () => tokenHandler.current(null),
        'error-callback': () => tokenHandler.current(null),
      });
    }

    if (window.turnstile) {
      mount();
      return;
    }

    const existing = document.getElementById(SCRIPT_ID);
    if (existing) {
      existing.addEventListener('load', mount, { once: true });
      return () => existing.removeEventListener('load', mount);
    }

    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', mount, { once: true });
    document.head.appendChild(script);
    return () => script.removeEventListener('load', mount);
  }, [siteKey, resetSignal]);

  if (!siteKey) return null;

  return <div ref={holder} className="min-h-[65px]" aria-label="Bot check" />;
}
