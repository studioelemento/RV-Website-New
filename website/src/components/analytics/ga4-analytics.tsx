"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  isExcludedAnalyticsPath,
  sanitizeAnalyticsUrl,
  type GoogleAnalyticsPublicConfigDto,
} from "@shared/website-settings";

type Props = {
  analytics: GoogleAnalyticsPublicConfigDto;
  consentGranted: boolean;
};

/**
 * Consent-gated GA4 script loader.
 * - ZERO scripts load, ZERO requests fire, and ZERO analytics cookies are created
 *   until `analytics.enabled === true`, a valid `G-...` ID exists, AND `consentGranted === true`.
 * - Excluded strictly from admin, preview, tracking, and API routes.
 * - Keeps production telemetry isolated from development traffic.
 */
export function Ga4AnalyticsLoader({ analytics, consentGranted }: Props) {
  const pathname = usePathname() || "/";
  const isProd = process.env.NODE_ENV === "production";
  const excluded = isExcludedAnalyticsPath(pathname);
  const canLoad = Boolean(isProd && analytics.enabled && analytics.measurementId && consentGranted && !excluded);

  useEffect(() => {
    window.__rvbGaConfig = analytics;
  }, [analytics]);

  useEffect(() => {
    if (!canLoad || !analytics.events.pageView || typeof window.gtag !== "function") return;
    window.gtag("event", "page_view", {
      page_location: sanitizeAnalyticsUrl(window.location.href),
      page_referrer: document.referrer ? sanitizeAnalyticsUrl(document.referrer) : undefined,
      page_path: pathname,
    });
  }, [canLoad, analytics.events.pageView, pathname]);

  if (!canLoad || !analytics.measurementId) {
    return (
      <span
        hidden
        data-testid="ga4-status"
        data-ga-active="false"
        data-ga-reason={
          !analytics.enabled
            ? "disabled"
            : !consentGranted
              ? "no_consent"
              : excluded
                ? "excluded_route"
                : !isProd
                  ? "non_production"
                  : "unconfigured"
        }
      />
    );
  }

  return (
    <>
      <span hidden data-testid="ga4-status" data-ga-active="true" data-ga-id={analytics.measurementId} />
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analytics.measurementId)}`}
        strategy="afterInteractive"
      />
      <Script id="rvb-ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${analytics.measurementId}',{send_page_view:false,anonymize_ip:true,allow_google_signals:false,allow_ad_personalization_signals:false});`}
      </Script>
    </>
  );
}
