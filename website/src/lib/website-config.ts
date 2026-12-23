import "server-only";
import { cache } from "react";
import {
  DEFAULT_GA4_EVENTS,
  type PublicWebsiteSettingsDto,
  type SeoPageMetadataDto,
} from "@shared/website-settings";
import { contactDetails } from "@/content/contact";
import { businessLinks, policyLinks, primaryLinks, trackOrder } from "@/lib/navigation";

function backendBaseUrl(): string {
  return process.env.API_BASE_URL?.trim() || "http://127.0.0.1:3001";
}

export const FALLBACK_WEBSITE_CONFIG: PublicWebsiteSettingsDto = {
  websiteDisplayName: "RV Brothers Business Consortium",
  companyDisplayName: "RV Brothers Business Consortium",
  websiteDescription:
    "Explore RV Brothers Business Consortium’s industrial fasteners and bearings, educational toys, and FMCG and health essentials.",
  businessEmail: contactDetails.email,
  supportEmail: contactDetails.email,
  phonePrimary: contactDetails.phone.label,
  phoneSecondary: null,
  whatsappNumber: null,
  whatsappMessage: null,
  registeredAddress: contactDetails.location,
  businessAddress: contactDetails.location,
  businessHours: contactDetails.hours,
  googleMapsUrl: null,
  socialLinks: [{ platform: "LinkedIn", label: "LinkedIn", url: contactDetails.linkedin }],
  branding: {
    primaryLogoUrl: "/brand/rv-brothers-logo.png",
    primaryLogoAlt: "RV Brothers Business Consortium logo",
    whiteLogoUrl: "/brand/rv-brothers-logo-white.png",
    whiteLogoAlt: "RV Brothers Business Consortium logo",
    footerLogoUrl: "/brand/rv-brothers-logo-white.png",
    footerLogoAlt: "RV Brothers Business Consortium logo",
    faviconUrl: "/icon.png",
    defaultOgImageUrl: "https://rvbrothers.in/wp-content/uploads/2025/05/RV-Group-logo-1200x630-1.png",
    defaultOgImageAlt: "RV Brothers Business Consortium logo",
  },
  headerNav: primaryLinks.map((l, idx) => ({
    id: l.href === "/" ? "home" : l.href.replace(/[^a-z0-9]/gi, ""),
    label: l.label,
    href: l.href,
    isVisible: true,
    displayOrder: idx,
    kind: l.href === "/businesses" ? "businesses_dropdown" : l.href === "/#products" ? "products_dropdown" : "link",
  })),
  footer: {
    summary:
      "RV Brothers Business Consortium supplies fasteners, bearings and educational toys, and offers consumer goods and health essentials.",
    copyrightText: "RV Brothers Business Consortium",
    columns: [
      { id: "company", heading: "Company", links: [...primaryLinks, trackOrder].map((l) => ({ label: l.label, href: l.href })) },
      { id: "businesses", heading: "Our Businesses", links: businessLinks.map((l) => ({ label: l.label, href: l.href })) },
    ],
    policyLinks: policyLinks.map((l) => ({ label: l.label, href: l.href })),
  },
  seo: {
    defaultSeoTitle: "RV Brothers Business Consortium | Industrial, Educational & Consumer Goods",
    defaultMetaDescription:
      "Explore RV Brothers Business Consortium’s industrial fasteners and bearings, educational toys, and FMCG and health essentials.",
    titleSuffix: "RV Brothers Business Consortium",
    canonicalOrigin: "https://rvbrothers.in",
    gscVerificationToken: null,
    robotsExtraDisallow: [],
    pages: [],
  },
  cookieConsent: {
    enabled: true,
    heading: "Your privacy choices",
    body: "We use necessary cookies to keep shopping, cart, and security features working. Optional analytics cookies help us understand site usage and stay disabled unless you accept.",
    policyVersion: "2026-12-22.v1",
    expiryDays: 180,
  },
  analytics: {
    enabled: false,
    measurementId: null,
    events: DEFAULT_GA4_EVENTS,
  },
};

// Share one fresh settings snapshot across layouts and metadata in the same render.
export const getPublicWebsiteConfig = cache(async (): Promise<PublicWebsiteSettingsDto> => {
  try {
    const res = await fetch(`${backendBaseUrl()}/api/v1/website/config`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return FALLBACK_WEBSITE_CONFIG;
    const json = (await res.json().catch(() => null)) as { ok?: boolean; settings?: PublicWebsiteSettingsDto } | null;
    if (!json || json.ok !== true || !json.settings) return FALLBACK_WEBSITE_CONFIG;
    return json.settings;
  } catch {
    return FALLBACK_WEBSITE_CONFIG;
  }
});

export function resolveSeoPageEntry(
  config: PublicWebsiteSettingsDto,
  pageKey: string,
): SeoPageMetadataDto | null {
  return config.seo.pages.find((p) => p.pageKey === pageKey) ?? null;
}

export async function getActiveRedirects(): Promise<{ sourcePath: string; targetPath: string; statusCode: 301 | 308 }[]> {
  try {
    const res = await fetch(`${backendBaseUrl()}/api/v1/website/redirects`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      redirects?: { sourcePath: string; targetPath: string; statusCode: 301 | 308 }[];
    } | null;
    return json?.ok === true && Array.isArray(json.redirects) ? json.redirects : [];
  } catch {
    return [];
  }
}
