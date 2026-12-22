"use client";

import {
  COOKIE_CONSENT_COOKIE_NAME,
  COOKIE_CONSENT_STORAGE_KEY,
  isExcludedAnalyticsPath,
  sanitizeAnalyticsUrl,
  type CookieConsentPreference,
  type GoogleAnalyticsEventConfig,
} from "@shared/website-settings";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __rvbGaConfig?: { enabled: boolean; measurementId: string | null; events: GoogleAnalyticsEventConfig };
  }
}

const PURCHASE_DEDUPE_KEY = "rvb_ga4_reported_purchases_v1";

export function readStoredCookieConsent(expectedVersion?: string): CookieConsentPreference | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CookieConsentPreference;
    if (!parsed || typeof parsed.analytics !== "boolean" || !parsed.expiresAt) return null;
    if (Date.parse(parsed.expiresAt) <= Date.now()) return null;
    if (expectedVersion && parsed.version !== expectedVersion) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeStoredCookieConsent(analytics: boolean, version: string, expiryDays: number): CookieConsentPreference {
  const now = new Date();
  const expires = new Date(now.getTime() + expiryDays * 86_400_000);
  const pref: CookieConsentPreference = {
    version,
    necessary: true,
    analytics,
    decidedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  };
  try {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(pref));
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_CONSENT_COOKIE_NAME}=${encodeURIComponent(JSON.stringify({ v: version, a: analytics ? 1 : 0 }))}; Path=/; Max-Age=${expiryDays * 86400}; SameSite=Lax${secure}`;
  } catch {
    // Ignore storage errors
  }
  return pref;
}

export function clearFirstPartyAnalyticsCookies(): void {
  if (typeof document === "undefined") return;
  const names = document.cookie
    .split(";")
    .map((c) => c.trim().split("=")[0])
    .filter((name) => name === "_ga" || name.startsWith("_ga_") || name === "_gid" || name.startsWith("_gat"));
  for (const name of names) {
    document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
  }
}

export function hasActiveAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  if (isExcludedAnalyticsPath(window.location.pathname)) return false;
  const cfg = window.__rvbGaConfig;
  if (!cfg?.enabled || !cfg.measurementId) return false;
  const pref = readStoredCookieConsent();
  return Boolean(pref?.analytics);
}

export function trackGaEvent(
  eventKey: keyof GoogleAnalyticsEventConfig,
  gaEventName: string,
  params: Record<string, unknown> = {},
): void {
  if (!hasActiveAnalyticsConsent()) return;
  const cfg = window.__rvbGaConfig;
  if (!cfg || !cfg.events[eventKey]) return;
  if (typeof window.gtag !== "function") return;
  // Never pass personal data or sensitive tokens
  const safeParams: Record<string, unknown> = {
    ...params,
    page_location: sanitizeAnalyticsUrl(window.location.href),
    page_referrer: document.referrer ? sanitizeAnalyticsUrl(document.referrer) : undefined,
  };
  delete safeParams.email;
  delete safeParams.phone;
  delete safeParams.mobile;
  delete safeParams.address;
  delete safeParams.fullName;
  window.gtag("event", gaEventName, safeParams);
}

/**
 * Fires GA4 `purchase` event strictly once per server-verified transaction ID.
 */
export function trackVerifiedPurchaseOnce(params: {
  transactionId: string;
  value: number;
  currency?: string;
  items?: { item_id: string; item_name: string; quantity: number; price: number }[];
}): void {
  if (!params.transactionId || !hasActiveAnalyticsConsent()) return;
  try {
    const raw = window.localStorage.getItem(PURCHASE_DEDUPE_KEY);
    const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (list.includes(params.transactionId)) return;
    trackGaEvent("purchase", "purchase", {
      transaction_id: params.transactionId,
      value: params.value,
      currency: params.currency ?? "INR",
      items: params.items ?? [],
    });
    const next = [...list.slice(-49), params.transactionId];
    window.localStorage.setItem(PURCHASE_DEDUPE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}
