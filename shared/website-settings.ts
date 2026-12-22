export type SocialLinkItem = {
  platform: string;
  label: string;
  url: string;
};

export type HeaderNavItem = {
  id: string;
  label: string;
  href: string;
  isVisible: boolean;
  displayOrder: number;
  kind: "link" | "businesses_dropdown" | "products_dropdown";
  openInNewTab?: boolean;
};

export type FooterLinkItem = {
  label: string;
  href: string;
  openInNewTab?: boolean;
};

export type FooterColumnItem = {
  id: string;
  heading: string;
  links: FooterLinkItem[];
};

export type FooterConfig = {
  summary: string;
  copyrightText: string;
  columns: FooterColumnItem[];
  policyLinks: FooterLinkItem[];
};

export type GoogleAnalyticsEventConfig = {
  pageView: boolean;
  viewItem: boolean;
  selectItem: boolean;
  addToCart: boolean;
  removeFromCart: boolean;
  viewCart: boolean;
  beginCheckout: boolean;
  shippingPayment: boolean;
  purchase: boolean;
  refund: boolean;
  generateLead: boolean;
};

export type GoogleAnalyticsPublicConfigDto = {
  enabled: boolean;
  measurementId: string | null;
  events: GoogleAnalyticsEventConfig;
};

export type GoogleAnalyticsAdminConfigDto = {
  enabled: boolean;
  measurementId: string;
  configured: boolean;
  events: GoogleAnalyticsEventConfig;
  updatedAt: string | null;
};

export type SeoPageMetadataDto = {
  pageKey: string;
  label: string;
  routePath: string;
  seoTitle: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageUrl: string | null;
  ogImageAlt: string | null;
  noIndex: boolean;
  sitemapPriority: number | null;
  sitemapChangeFreq: string | null;
  updatedByEmail: string | null;
  updatedAt: string;
};

export type UrlRedirectDto = {
  id: string;
  sourcePath: string;
  targetPath: string;
  statusCode: 301 | 308;
  isActive: boolean;
  note: string | null;
  createdByEmail: string | null;
  updatedAt: string;
};

export type PublicWebsiteSettingsDto = {
  websiteDisplayName: string;
  companyDisplayName: string;
  websiteDescription: string;
  businessEmail: string | null;
  supportEmail: string | null;
  phonePrimary: string | null;
  phoneSecondary: string | null;
  whatsappNumber: string | null;
  whatsappMessage: string | null;
  registeredAddress: string | null;
  businessAddress: string | null;
  businessHours: string | null;
  googleMapsUrl: string | null;
  socialLinks: SocialLinkItem[];
  branding: {
    primaryLogoUrl: string;
    primaryLogoAlt: string;
    whiteLogoUrl: string;
    whiteLogoAlt: string;
    footerLogoUrl: string;
    footerLogoAlt: string;
    faviconUrl: string;
    defaultOgImageUrl: string | null;
    defaultOgImageAlt: string | null;
  };
  headerNav: HeaderNavItem[];
  footer: FooterConfig;
  seo: {
    defaultSeoTitle: string;
    defaultMetaDescription: string;
    titleSuffix: string;
    canonicalOrigin: string;
    gscVerificationToken: string | null;
    robotsExtraDisallow: string[];
    pages: SeoPageMetadataDto[];
  };
  cookieConsent: {
    enabled: boolean;
    heading: string;
    body: string;
    policyVersion: string;
    expiryDays: number;
  };
  analytics: GoogleAnalyticsPublicConfigDto;
};

export type AdminWebsiteSettingsDto = PublicWebsiteSettingsDto & {
  updatedByEmail: string | null;
  updatedAt: string;
};

export type CookieConsentPreference = {
  version: string;
  necessary: true;
  analytics: boolean;
  decidedAt: string;
  expiresAt: string;
};

export const DEFAULT_GA4_EVENTS: GoogleAnalyticsEventConfig = {
  pageView: true,
  viewItem: true,
  selectItem: true,
  addToCart: true,
  removeFromCart: true,
  viewCart: true,
  beginCheckout: true,
  shippingPayment: true,
  purchase: true,
  refund: false,
  generateLead: true,
};

export const COOKIE_CONSENT_COOKIE_NAME = "rvb_cookie_consent";
export const COOKIE_CONSENT_STORAGE_KEY = "rvb_cookie_consent_v1";

/** Valid GA4 Measurement ID format: G-XXXXXXXXXX */
export function isValidGa4MeasurementId(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return false;
  return /^G-[A-Z0-9]{6,16}$/.test(raw.trim().toUpperCase());
}

/** Valid Google Search Console HTML meta verification token (never allows tags/HTML/JS). */
export function isValidGscVerificationToken(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  return /^[A-Za-z0-9_-]{16,128}$/.test(raw.trim());
}

/** Permits safe internal relative paths (/...), https://, mailto:, and tel:. */
export function isSafeNavigationHref(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (/^(mailto|tel):/i.test(trimmed)) return !/[\r\n<>]/.test(trimmed);
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeRedirectPath(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  let trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  // Drop query/hash for redirect matching safety
  trimmed = trimmed.split("?")[0].split("#")[0];
  if (trimmed.length > 1) trimmed = trimmed.replace(/\/+$/, "");
  if (!/^\/[a-zA-Z0-9/_-]*$/.test(trimmed)) return null;
  // Prevent conflicting with internal system routes
  if (/^\/(api|admin|_next|cms-preview|media)(\/|$)/i.test(trimmed)) return null;
  return trimmed;
}

export function sanitizePlainText(raw: unknown, maxLen = 500): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, "")
    .trim()
    .slice(0, maxLen);
}

const SENSITIVE_QUERY_KEYS = new Set([
  "token",
  "otp",
  "code",
  "email",
  "phone",
  "mobile",
  "key",
  "secret",
  "orderreference",
  "order",
  "grant",
  "session",
  "sig",
  "signature",
  "name",
  "address",
]);

/**
 * Strips sensitive query parameters and hashes before reporting URLs to GA4.
 * Never discloses private tokens, OTPs, emails, or order references.
 */
export function sanitizeAnalyticsUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const key of [...parsed.searchParams.keys()]) {
      if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = "";
    // Never include private order token segment paths verbatim
    if (/^\/checkout\/orders\/[^/]+/i.test(parsed.pathname)) {
      parsed.pathname = "/checkout/orders/[order]";
    }
    if (/^\/cms-preview\/[^/]+/i.test(parsed.pathname)) {
      parsed.pathname = "/cms-preview/[preview]";
    }
    return parsed.toString();
  } catch {
    return "";
  }
}

export function isExcludedAnalyticsPath(pathname: string): boolean {
  return (
    /^\/(admin|api|cms-preview|track-order|shop\/preview)(\/|$)/i.test(pathname)
  );
}
