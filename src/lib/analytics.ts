const CONSENT_KEY = 'mitro_cookie_consent';

export type ConsentChoice = 'accepted' | 'rejected' | null;

export function getConsentChoice(): ConsentChoice {
  try {
    const val = localStorage.getItem(CONSENT_KEY);
    if (val === 'accepted' || val === 'rejected') return val;
    return null;
  } catch {
    return null;
  }
}

export function setConsentChoice(choice: 'accepted' | 'rejected') {
  try {
    localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

type AnalyticsEvent =
  | 'page_view'
  | 'product_viewed'
  | 'added_to_cart'
  | 'removed_from_cart'
  | 'wishlist_add'
  | 'search'
  | 'checkout_started'
  | 'order_completed'
  | 'signup'
  | 'login';

/**
 * Privacy-first analytics dispatcher.
 * Strictly gated behind explicit cookie consent and never transmits PII (emails, passwords, payment data).
 */
export function trackEvent(event: AnalyticsEvent, props: Record<string, string | number | boolean> = {}) {
  if (getConsentChoice() !== 'accepted') return;

  const win = window as unknown as {
    plausible?: (e: string, o?: { props?: Record<string, string | number | boolean> }) => void;
    gtag?: (cmd: string, e: string, p?: Record<string, string | number | boolean>) => void;
  };

  // Strip any accidental sensitive keys defensively
  const safeProps: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(props)) {
    if (/email|password|card|token|phone|address/i.test(k)) continue;
    safeProps[k] = v;
  }

  if (typeof win.plausible === 'function') {
    win.plausible(event, { props: safeProps });
  }
  if (typeof win.gtag === 'function') {
    win.gtag('event', event, safeProps);
  }
}
