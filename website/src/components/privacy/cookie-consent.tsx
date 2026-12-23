"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { CookieConsentPreference, GoogleAnalyticsPublicConfigDto, PublicWebsiteSettingsDto } from "@shared/website-settings";
import {
  clearFirstPartyAnalyticsCookies,
  readStoredCookieConsent,
  writeStoredCookieConsent,
} from "@/lib/analytics";
import { Ga4AnalyticsLoader } from "@/components/analytics/ga4-analytics";

type CookieConsentContextValue = {
  preference: CookieConsentPreference | null;
  openPreferences: () => void;
};

const CookieConsentContext = createContext<CookieConsentContextValue>({
  preference: null,
  openPreferences: () => {},
});

export function useCookieConsent() {
  return useContext(CookieConsentContext);
}

type Props = {
  config: PublicWebsiteSettingsDto["cookieConsent"];
  analytics: GoogleAnalyticsPublicConfigDto;
  children: ReactNode;
};

export function CookieConsentProvider({ config, analytics, children }: Props) {
  const [preference, setPreference] = useState<CookieConsentPreference | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [analyticsChoice, setAnalyticsChoice] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = readStoredCookieConsent(config.policyVersion);
      if (saved) {
        setPreference(saved);
        setAnalyticsChoice(saved.analytics);
        setBannerVisible(false);
      } else if (config.enabled) {
        setBannerVisible(true);
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [config.enabled, config.policyVersion]);

  const applyChoice = useCallback(
    (analyticsAllowed: boolean) => {
      const next = writeStoredCookieConsent(analyticsAllowed, config.policyVersion, config.expiryDays);
      setPreference(next);
      setAnalyticsChoice(analyticsAllowed);
      setBannerVisible(false);
      setModalOpen(false);
      if (!analyticsAllowed) {
        clearFirstPartyAnalyticsCookies();
      }
    },
    [config.expiryDays, config.policyVersion],
  );

  const openPreferences = useCallback(() => {
    setAnalyticsChoice(Boolean(preference?.analytics));
    setModalOpen(true);
  }, [preference]);

  return (
    <CookieConsentContext.Provider value={{ preference, openPreferences }}>
      <Ga4AnalyticsLoader
        analytics={analytics}
        consentGranted={Boolean(hydrated && preference?.analytics)}
      />
      {children}

      {hydrated && bannerVisible && !modalOpen ? (
        <aside
          role="dialog"
          className="cookie-notice"
          aria-live="polite"
          aria-label={config.heading}
          data-testid="cookie-consent-banner"
          style={{
            position: "fixed",
            bottom: "1rem",
            left: "1rem",
            right: "1rem",
            maxWidth: "36rem",
            marginInline: "auto",
            zIndex: 60,
            background: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderRadius: "0.75rem",
            padding: "1.1rem 1.25rem",
            boxShadow: "0 16px 40px rgba(16, 43, 63, 0.16)",
            color: "#171B1E",
            fontSize: "0.875rem",
          }}
        >
          <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "#102B3F", marginBottom: "0.35rem" }}>
            {config.heading}
          </div>
          <p style={{ margin: "0 0 0.85rem", lineHeight: 1.5, color: "#475569", fontSize: "0.82rem" }}>
            {config.body}{" "}
            <Link href="/privacy-policy" style={{ color: "#102B3F", textDecoration: "underline" }}>
              Privacy Policy
            </Link>
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <button
              type="button"
              onClick={() => applyChoice(true)}
              style={{
                flex: "1 1 120px",
                padding: "0.55rem 0.9rem",
                borderRadius: "0.5rem",
                border: "1px solid #102B3F",
                background: "#102B3F",
                color: "#FFFFFF",
                fontWeight: 600,
                fontSize: "0.8rem",
                cursor: "pointer",
              }}
            >
              Accept Optional
            </button>
            <button
              type="button"
              onClick={() => applyChoice(false)}
              style={{
                flex: "1 1 120px",
                padding: "0.55rem 0.9rem",
                borderRadius: "0.5rem",
                border: "1px solid #102B3F",
                background: "#FFFFFF",
                color: "#102B3F",
                fontWeight: 600,
                fontSize: "0.8rem",
                cursor: "pointer",
              }}
            >
              Reject Optional
            </button>
            <button
              type="button"
              onClick={openPreferences}
              style={{
                flex: "1 1 110px",
                padding: "0.55rem 0.85rem",
                borderRadius: "0.5rem",
                border: "1px solid #CBD5E1",
                background: "#F4F5F2",
                color: "#171B1E",
                fontWeight: 500,
                fontSize: "0.8rem",
                cursor: "pointer",
              }}
            >
              Customize
            </button>
          </div>
        </aside>
      ) : null}

      {modalOpen ? (
        <div
          role="dialog"
          className="cookie-preferences"
          aria-modal="true"
          aria-label="Cookie preferences"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(16, 43, 63, 0.55)",
            display: "grid",
            placeItems: "center",
            padding: "1rem",
          }}
        >
          <div
            style={{
              background: "#FFFFFF",
              borderRadius: "0.85rem",
              maxWidth: "32rem",
              width: "100%",
              padding: "1.4rem",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.25)",
              color: "#171B1E",
            }}
          >
            <h2 style={{ margin: "0 0 0.4rem", fontSize: "1.1rem", color: "#102B3F" }}>Cookie Preferences</h2>
            <p style={{ margin: "0 0 1rem", fontSize: "0.82rem", color: "#475569", lineHeight: 1.5 }}>
              Control optional cookies below. Cookie preferences never subscribe you to marketing emails.
            </p>
            <div style={{ display: "grid", gap: "0.75rem", marginBottom: "1.15rem" }}>
              <div style={{ border: "1px solid #E2E6E8", borderRadius: "0.55rem", padding: "0.75rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, fontSize: "0.85rem" }}>
                  <span>Necessary cookies</span>
                  <span style={{ color: "#2C6B43", fontSize: "0.75rem" }}>Always active</span>
                </div>
                <p style={{ margin: "0.25rem 0 0", fontSize: "0.78rem", color: "#64748B" }}>
                  Required for shopping cart, guest checkout, order tracking, and security protections.
                </p>
              </div>
              <label style={{ display: "block", border: "1px solid #E2E6E8", borderRadius: "0.55rem", padding: "0.75rem", cursor: "pointer" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 600, fontSize: "0.85rem" }}>
                  <span>Analytics cookies (Optional)</span>
                  <input
                    type="checkbox"
                    checked={analyticsChoice}
                    onChange={(e) => setAnalyticsChoice(e.target.checked)}
                  />
                </div>
                <p style={{ margin: "0.25rem 0 0", fontSize: "0.78rem", color: "#64748B" }}>
                  Disabled by default. Helps us measure aggregated page visits and store usage without personal data or advertising.
                </p>
              </label>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => applyChoice(false)}
                style={{
                  padding: "0.55rem 0.9rem",
                  borderRadius: "0.5rem",
                  border: "1px solid #CBD5E1",
                  background: "#FFFFFF",
                  color: "#102B3F",
                  fontWeight: 600,
                  fontSize: "0.8rem",
                  cursor: "pointer",
                }}
              >
                Reject Optional
              </button>
              <button
                type="button"
                onClick={() => applyChoice(analyticsChoice)}
                style={{
                  padding: "0.55rem 0.95rem",
                  borderRadius: "0.5rem",
                  border: "1px solid #102B3F",
                  background: "#102B3F",
                  color: "#FFFFFF",
                  fontWeight: 600,
                  fontSize: "0.8rem",
                  cursor: "pointer",
                }}
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </CookieConsentContext.Provider>
  );
}

export function CookiePreferencesButton() {
  const { openPreferences } = useCookieConsent();
  return (
    <button
      type="button"
      onClick={openPreferences}
      style={{
        background: "transparent",
        border: 0,
        padding: 0,
        color: "inherit",
        font: "inherit",
        cursor: "pointer",
        textDecoration: "underline",
      }}
    >
      Cookie Preferences
    </button>
  );
}
