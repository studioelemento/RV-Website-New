import "server-only";
import {
  DEFAULT_GA4_EVENTS,
  isSafeNavigationHref,
  isValidGa4MeasurementId,
  isValidGscVerificationToken,
  normalizeRedirectPath,
  sanitizePlainText,
  type AdminWebsiteSettingsDto,
  type FooterConfig,
  type GoogleAnalyticsAdminConfigDto,
  type GoogleAnalyticsEventConfig,
  type GoogleAnalyticsPublicConfigDto,
  type HeaderNavItem,
  type PublicWebsiteSettingsDto,
  type SeoPageMetadataDto,
  type SocialLinkItem,
  type UrlRedirectDto,
} from "@shared/website-settings";
import type { AdminProfileDto } from "@shared/admin";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";

type Actor = { admin: AdminProfileDto; correlationId?: string | null };
type ServiceError = { ok: false; status: number; code: string; message: string };

const DEFAULT_HEADER_NAV: HeaderNavItem[] = [
  { id: "home", label: "Home", href: "/", isVisible: true, displayOrder: 0, kind: "link" },
  { id: "about", label: "About Us", href: "/about", isVisible: true, displayOrder: 1, kind: "link" },
  { id: "businesses", label: "Our Businesses", href: "/businesses", isVisible: true, displayOrder: 2, kind: "businesses_dropdown" },
  { id: "products", label: "Products", href: "/#products", isVisible: true, displayOrder: 3, kind: "products_dropdown" },
  { id: "insights", label: "Insights", href: "/insights", isVisible: true, displayOrder: 4, kind: "link" },
  { id: "contact", label: "Contact Us", href: "/contact", isVisible: true, displayOrder: 5, kind: "link" },
];

const DEFAULT_FOOTER_CONFIG: FooterConfig = {
  summary:
    "RV Brothers Business Consortium supplies fasteners, bearings and educational toys, and offers consumer goods and health essentials.",
  copyrightText: "RV Brothers Business Consortium",
  columns: [
    {
      id: "company",
      heading: "Company",
      links: [
        { label: "Home", href: "/" },
        { label: "About Us", href: "/about" },
        { label: "Our Businesses", href: "/businesses" },
        { label: "Products", href: "/#products" },
        { label: "Insights", href: "/insights" },
        { label: "Contact Us", href: "/contact" },
        { label: "Track Order", href: "/track-order" },
      ],
    },
    {
      id: "businesses",
      heading: "Our Businesses",
      links: [
        { label: "Industrial Fasteners & Bearings", href: "/businesses/industrial-fasteners-bearings" },
        { label: "Educational Toys", href: "/businesses/educational-toys" },
        { label: "FMCG & Health Essentials", href: "/businesses/fmcg-health-essentials" },
      ],
    },
  ],
  policyLinks: [
    { label: "Shipping Policy", href: "/shipping-policy" },
    { label: "Return & Refund Policy", href: "/return-refund-policy" },
    { label: "Privacy Policy", href: "/privacy-policy" },
    { label: "Terms & Conditions", href: "/terms-and-conditions" },
  ],
};

const DEFAULT_SOCIAL_LINKS: SocialLinkItem[] = [
  { platform: "LinkedIn", label: "LinkedIn", url: "https://in.linkedin.com/company/rvbrothersgroup" },
];

export const DEFAULT_SEO_PAGES: readonly {
  pageKey: string;
  label: string;
  routePath: string;
  seoTitle: string;
  metaDescription: string;
  sitemapPriority: number;
  sitemapChangeFreq: string;
}[] = [
  {
    pageKey: "home",
    label: "Homepage",
    routePath: "/",
    seoTitle: "RV Brothers Business Consortium | Industrial, Educational & Consumer Goods",
    metaDescription:
      "Explore RV Brothers Business Consortium’s industrial fasteners and bearings, educational toys, and FMCG and health essentials.",
    sitemapPriority: 1.0,
    sitemapChangeFreq: "weekly",
  },
  {
    pageKey: "about",
    label: "About Us",
    routePath: "/about",
    seoTitle: "About Us | RV Brothers Business Consortium",
    metaDescription:
      "Meet the family behind RV Brothers Business Consortium, a Kerala business with roots in industrial distribution and a growing presence in educational toys and health essentials.",
    sitemapPriority: 0.8,
    sitemapChangeFreq: "monthly",
  },
  {
    pageKey: "businesses",
    label: "Businesses Overview",
    routePath: "/businesses",
    seoTitle: "Our Businesses | RV Brothers Business Consortium",
    metaDescription:
      "Explore the RV Brothers business portfolio across industrial fasteners and bearings, educational toys, and FMCG and health essentials.",
    sitemapPriority: 0.8,
    sitemapChangeFreq: "monthly",
  },
  {
    pageKey: "business-industrial",
    label: "Industrial Fasteners & Bearings",
    routePath: "/businesses/industrial-fasteners-bearings",
    seoTitle: "Industrial Fasteners & Bearings | RV Brothers Business Consortium",
    metaDescription:
      "Stainless steel fasteners and bearings for industrial and commercial supply requirements.",
    sitemapPriority: 0.8,
    sitemapChangeFreq: "monthly",
  },
  {
    pageKey: "business-toys",
    label: "Educational Toys",
    routePath: "/businesses/educational-toys",
    seoTitle: "Educational Toys | RV Brothers Business Consortium",
    metaDescription:
      "We distribute educational toys with a focus on products made in India and the ways children learn through play.",
    sitemapPriority: 0.8,
    sitemapChangeFreq: "monthly",
  },
  {
    pageKey: "business-fmcg",
    label: "FMCG & Health Essentials",
    routePath: "/businesses/fmcg-health-essentials",
    seoTitle: "FMCG & Health Essentials | RV Brothers Business Consortium",
    metaDescription:
      "Everyday consumer goods and health essentials, including our own Greenbae brand and products from associated brands.",
    sitemapPriority: 0.85,
    sitemapChangeFreq: "weekly",
  },
  {
    pageKey: "insights",
    label: "Insights Listing",
    routePath: "/insights",
    seoTitle: "Insights | RV Brothers Business Consortium",
    metaDescription:
      "Corporate updates, product awareness, and industry knowledge from RV Brothers Business Consortium.",
    sitemapPriority: 0.8,
    sitemapChangeFreq: "weekly",
  },
  {
    pageKey: "contact",
    label: "Contact Us",
    routePath: "/contact",
    seoTitle: "Contact Us | RV Brothers Business Consortium",
    metaDescription:
      "Contact RV Brothers Business Consortium for business enquiries, distribution, partnerships, and product support.",
    sitemapPriority: 0.7,
    sitemapChangeFreq: "monthly",
  },
  {
    pageKey: "policy-privacy-policy",
    label: "Privacy Policy",
    routePath: "/privacy-policy",
    seoTitle: "Privacy Policy | RV Brothers Business Consortium",
    metaDescription: "How RV Brothers Business Consortium collects, uses, and protects personal information.",
    sitemapPriority: 0.4,
    sitemapChangeFreq: "yearly",
  },
  {
    pageKey: "policy-terms-and-conditions",
    label: "Terms & Conditions",
    routePath: "/terms-and-conditions",
    seoTitle: "Terms & Conditions | RV Brothers Business Consortium",
    metaDescription: "Terms governing the use of the RV Brothers Business Consortium website and services.",
    sitemapPriority: 0.4,
    sitemapChangeFreq: "yearly",
  },
  {
    pageKey: "policy-shipping-policy",
    label: "Shipping Policy",
    routePath: "/shipping-policy",
    seoTitle: "Shipping Policy | RV Brothers Business Consortium",
    metaDescription: "Dispatch timelines, weight-based shipping charges, and delivery information.",
    sitemapPriority: 0.4,
    sitemapChangeFreq: "yearly",
  },
  {
    pageKey: "policy-return-refund-policy",
    label: "Cancellation, Returns & Refund Policy",
    routePath: "/return-refund-policy",
    seoTitle: "Cancellation, Returns & Refund Policy | RV Brothers Business Consortium",
    metaDescription: "Guidelines for cancellations, damaged or incorrect deliveries, and refunds.",
    sitemapPriority: 0.4,
    sitemapChangeFreq: "yearly",
  },
] as const;

const PROTECTED_SYSTEM_PATHS = new Set([
  "/",
  "/about",
  "/businesses",
  "/businesses/industrial-fasteners-bearings",
  "/businesses/educational-toys",
  "/businesses/fmcg-health-essentials",
  "/contact",
  "/insights",
  "/cart",
  "/checkout",
  "/track-order",
  "/privacy-policy",
  "/terms-and-conditions",
  "/shipping-policy",
  "/return-refund-policy",
  "/robots.txt",
  "/sitemap.xml",
]);

export async function ensureDefaultWebsiteSettingsSeeded(db: PrismaClient = getPrisma()): Promise<void> {
  const existing = await db.websiteSettings.findUnique({ where: { key: "default" } });
  if (!existing) {
    await db.websiteSettings.create({
      data: {
        key: "default",
        websiteDisplayName: "RV Brothers Business Consortium",
        companyDisplayName: "RV Brothers Business Consortium",
        websiteDescription:
          "Explore RV Brothers Business Consortium’s industrial fasteners and bearings, educational toys, and FMCG and health essentials.",
        businessEmail: "services.rvgroup@gmail.com",
        supportEmail: "services.rvgroup@gmail.com",
        phonePrimary: "+91 89217 67274",
        phoneSecondary: null,
        whatsappNumber: null,
        whatsappMessage: null,
        registeredAddress: "Karakkamandapam, Trivandrum, Kerala",
        businessAddress: "Karakkamandapam, Trivandrum, Kerala",
        businessHours: "Mon–Sat, 9 am–7 pm",
        googleMapsUrl: null,
        socialLinksJson: DEFAULT_SOCIAL_LINKS as unknown as Prisma.InputJsonValue,
        primaryLogoUrl: "/brand/rv-brothers-logo.png",
        primaryLogoAlt: "RV Brothers Business Consortium logo",
        whiteLogoUrl: "/brand/rv-brothers-logo-white.png",
        whiteLogoAlt: "RV Brothers Business Consortium logo",
        footerLogoUrl: "/brand/rv-brothers-logo-white.png",
        footerLogoAlt: "RV Brothers Business Consortium logo",
        faviconUrl: "/icon.png",
        defaultOgImageUrl: "https://rvbrothers.in/wp-content/uploads/2025/05/RV-Group-logo-1200x630-1.png",
        defaultOgImageAlt: "RV Brothers Business Consortium logo",
        headerNavJson: DEFAULT_HEADER_NAV as unknown as Prisma.InputJsonValue,
        footerConfigJson: DEFAULT_FOOTER_CONFIG as unknown as Prisma.InputJsonValue,
        defaultSeoTitle: "RV Brothers Business Consortium | Industrial, Educational & Consumer Goods",
        defaultMetaDescription:
          "Explore RV Brothers Business Consortium’s industrial fasteners and bearings, educational toys, and FMCG and health essentials.",
        titleSuffix: "RV Brothers Business Consortium",
        canonicalOrigin: "https://rvbrothers.in",
        gscVerificationToken: null,
        robotsExtraDisallowJson: [] as unknown as Prisma.InputJsonValue,
        cookieBannerEnabled: true,
        cookieBannerHeading: "Your privacy choices",
        cookieBannerBody:
          "We use necessary cookies to keep shopping, cart, and security features working. Optional analytics cookies help us understand site usage and stay disabled unless you accept.",
        cookiePolicyVersion: "2026-12-22.v1",
        cookieExpiryDays: 180,
      },
    });
  }

  for (const page of DEFAULT_SEO_PAGES) {
    const found = await db.seoPageMetadata.findUnique({ where: { pageKey: page.pageKey } });
    if (!found) {
      await db.seoPageMetadata.create({
        data: {
          pageKey: page.pageKey,
          label: page.label,
          routePath: page.routePath,
          seoTitle: page.seoTitle,
          metaDescription: page.metaDescription,
          sitemapPriority: page.sitemapPriority,
          sitemapChangeFreq: page.sitemapChangeFreq,
          noIndex: false,
        },
      });
    }
  }
}

export async function getGoogleAnalyticsAdminConfig(
  db: PrismaClient = getPrisma(),
): Promise<GoogleAnalyticsAdminConfigDto> {
  const row = await db.serviceIntegration.findUnique({ where: { provider: "GOOGLE_ANALYTICS" } });
  const cfg = (row?.configJson as Record<string, unknown> | null) ?? {};
  const measurementId = typeof cfg.measurementId === "string" ? cfg.measurementId.trim().toUpperCase() : "";
  const rawEvents = (cfg.events as Record<string, unknown> | null) ?? {};
  const events: GoogleAnalyticsEventConfig = {
    pageView: rawEvents.pageView !== false,
    viewItem: rawEvents.viewItem !== false,
    selectItem: rawEvents.selectItem !== false,
    addToCart: rawEvents.addToCart !== false,
    removeFromCart: rawEvents.removeFromCart !== false,
    viewCart: rawEvents.viewCart !== false,
    beginCheckout: rawEvents.beginCheckout !== false,
    shippingPayment: rawEvents.shippingPayment !== false,
    purchase: rawEvents.purchase !== false,
    refund: rawEvents.refund === true,
    generateLead: rawEvents.generateLead !== false,
  };
  return {
    enabled: Boolean(row?.isEnabled) && isValidGa4MeasurementId(measurementId),
    measurementId,
    configured: isValidGa4MeasurementId(measurementId),
    events,
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

export async function updateGoogleAnalyticsConfig(
  input: { enabled: boolean; measurementId: string; events?: Partial<GoogleAnalyticsEventConfig> },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; config: GoogleAnalyticsAdminConfigDto } | ServiceError> {
  const cleanId = input.measurementId.trim().toUpperCase();
  if (cleanId && !isValidGa4MeasurementId(cleanId)) {
    return {
      ok: false,
      status: 422,
      code: "INVALID_GA4_ID",
      message: "Enter a valid GA4 Measurement ID matching G-XXXXXXXXXX.",
    };
  }
  if (input.enabled && !isValidGa4MeasurementId(cleanId)) {
    return {
      ok: false,
      status: 422,
      code: "GA4_ID_REQUIRED",
      message: "A valid GA4 Measurement ID (G-XXXXXXXXXX) is required before enabling Google Analytics.",
    };
  }

  const events: GoogleAnalyticsEventConfig = {
    ...DEFAULT_GA4_EVENTS,
    ...(input.events ?? {}),
  };

  await db.serviceIntegration.upsert({
    where: { provider: "GOOGLE_ANALYTICS" },
    create: {
      provider: "GOOGLE_ANALYTICS",
      isEnabled: Boolean(input.enabled && cleanId),
      mode: "LIVE",
      configJson: { measurementId: cleanId, events } as unknown as Prisma.InputJsonValue,
      lastVerificationStatus: cleanId ? "CONFIGURED" : "UNCONFIGURED",
      lastVerificationMessage: cleanId
        ? "GA4 Measurement ID format validated. Live telemetry activates only after explicit visitor analytics consent."
        : "Optional analytics integration disabled.",
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
    update: {
      isEnabled: Boolean(input.enabled && cleanId),
      configJson: { measurementId: cleanId, events } as unknown as Prisma.InputJsonValue,
      lastVerificationStatus: cleanId ? "CONFIGURED" : "UNCONFIGURED",
      lastVerificationMessage: cleanId
        ? "GA4 Measurement ID format validated. Live telemetry activates only after explicit visitor analytics consent."
        : "Optional analytics integration disabled.",
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "GA4_SETTINGS_UPDATED",
      targetType: "ServiceIntegration",
      targetRef: "GOOGLE_ANALYTICS",
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { enabled: Boolean(input.enabled && cleanId), configured: Boolean(cleanId) },
    },
    db,
  );

  return { ok: true, config: await getGoogleAnalyticsAdminConfig(db) };
}

function mapSeoPage(r: {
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
  sitemapPriority: Prisma.Decimal | null;
  sitemapChangeFreq: string | null;
  updatedByEmail: string | null;
  updatedAt: Date;
}): SeoPageMetadataDto {
  return {
    pageKey: r.pageKey,
    label: r.label,
    routePath: r.routePath,
    seoTitle: r.seoTitle,
    metaDescription: r.metaDescription,
    canonicalUrl: r.canonicalUrl,
    ogTitle: r.ogTitle,
    ogDescription: r.ogDescription,
    ogImageUrl: r.ogImageUrl,
    ogImageAlt: r.ogImageAlt,
    noIndex: r.noIndex,
    sitemapPriority: r.sitemapPriority ? Number(r.sitemapPriority) : null,
    sitemapChangeFreq: r.sitemapChangeFreq,
    updatedByEmail: r.updatedByEmail,
    updatedAt: r.updatedAt.toISOString(),
  };
}

function mapSettingsToPublic(
  row: Awaited<ReturnType<PrismaClient["websiteSettings"]["findUniqueOrThrow"]>>,
  pages: SeoPageMetadataDto[],
  ga: GoogleAnalyticsPublicConfigDto,
): PublicWebsiteSettingsDto {
  const socialLinks = Array.isArray(row.socialLinksJson)
    ? (row.socialLinksJson as SocialLinkItem[])
    : DEFAULT_SOCIAL_LINKS;
  const headerNav = Array.isArray(row.headerNavJson)
    ? (row.headerNavJson as HeaderNavItem[]).sort((a, b) => a.displayOrder - b.displayOrder)
    : DEFAULT_HEADER_NAV;
  const footer = (row.footerConfigJson as FooterConfig | null) ?? DEFAULT_FOOTER_CONFIG;
  const robotsExtraDisallow = Array.isArray(row.robotsExtraDisallowJson)
    ? (row.robotsExtraDisallowJson as string[]).filter((s) => typeof s === "string")
    : [];

  return {
    websiteDisplayName: row.websiteDisplayName,
    companyDisplayName: row.companyDisplayName,
    websiteDescription: row.websiteDescription,
    businessEmail: row.businessEmail,
    supportEmail: row.supportEmail,
    phonePrimary: row.phonePrimary,
    phoneSecondary: row.phoneSecondary,
    whatsappNumber: row.whatsappNumber,
    whatsappMessage: row.whatsappMessage,
    registeredAddress: row.registeredAddress,
    businessAddress: row.businessAddress,
    businessHours: row.businessHours,
    googleMapsUrl: row.googleMapsUrl,
    socialLinks,
    branding: {
      primaryLogoUrl: row.primaryLogoUrl,
      primaryLogoAlt: row.primaryLogoAlt,
      whiteLogoUrl: row.whiteLogoUrl,
      whiteLogoAlt: row.whiteLogoAlt,
      footerLogoUrl: row.footerLogoUrl,
      footerLogoAlt: row.footerLogoAlt,
      faviconUrl: row.faviconUrl,
      defaultOgImageUrl: row.defaultOgImageUrl,
      defaultOgImageAlt: row.defaultOgImageAlt,
    },
    headerNav,
    footer,
    seo: {
      defaultSeoTitle: row.defaultSeoTitle,
      defaultMetaDescription: row.defaultMetaDescription,
      titleSuffix: row.titleSuffix,
      canonicalOrigin: row.canonicalOrigin,
      gscVerificationToken: row.gscVerificationToken,
      robotsExtraDisallow,
      pages,
    },
    cookieConsent: {
      enabled: row.cookieBannerEnabled,
      heading: row.cookieBannerHeading,
      body: row.cookieBannerBody,
      policyVersion: row.cookiePolicyVersion,
      expiryDays: row.cookieExpiryDays,
    },
    analytics: ga,
  };
}

export async function getPublicWebsiteConfig(db: PrismaClient = getPrisma()): Promise<PublicWebsiteSettingsDto> {
  await ensureDefaultWebsiteSettingsSeeded(db);
  const [row, seoRows, gaAdmin] = await Promise.all([
    db.websiteSettings.findUniqueOrThrow({ where: { key: "default" } }),
    db.seoPageMetadata.findMany({ orderBy: { routePath: "asc" } }),
    getGoogleAnalyticsAdminConfig(db),
  ]);
  const gaPublic: GoogleAnalyticsPublicConfigDto = {
    enabled: gaAdmin.enabled,
    measurementId: gaAdmin.enabled ? gaAdmin.measurementId : null,
    events: gaAdmin.events,
  };
  return mapSettingsToPublic(row, seoRows.map(mapSeoPage), gaPublic);
}

export async function getAdminWebsiteSettings(db: PrismaClient = getPrisma()): Promise<AdminWebsiteSettingsDto> {
  await ensureDefaultWebsiteSettingsSeeded(db);
  const [row, seoRows, gaAdmin] = await Promise.all([
    db.websiteSettings.findUniqueOrThrow({ where: { key: "default" } }),
    db.seoPageMetadata.findMany({ orderBy: { routePath: "asc" } }),
    getGoogleAnalyticsAdminConfig(db),
  ]);
  const pub = mapSettingsToPublic(row, seoRows.map(mapSeoPage), {
    enabled: gaAdmin.enabled,
    measurementId: gaAdmin.enabled ? gaAdmin.measurementId : null,
    events: gaAdmin.events,
  });
  return {
    ...pub,
    updatedByEmail: row.updatedByEmail,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updateWebsiteSettings(
  input: Partial<{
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
    branding: Partial<PublicWebsiteSettingsDto["branding"]>;
    headerNav: HeaderNavItem[];
    footer: FooterConfig;
    seo: Partial<Pick<PublicWebsiteSettingsDto["seo"], "defaultSeoTitle" | "defaultMetaDescription" | "titleSuffix" | "canonicalOrigin" | "gscVerificationToken" | "robotsExtraDisallow">>;
    cookieConsent: Partial<PublicWebsiteSettingsDto["cookieConsent"]>;
  }>,
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; settings: AdminWebsiteSettingsDto } | ServiceError> {
  await ensureDefaultWebsiteSettingsSeeded(db);
  const existing = await db.websiteSettings.findUniqueOrThrow({ where: { key: "default" } });

  if (input.googleMapsUrl && !isSafeNavigationHref(input.googleMapsUrl)) {
    return { ok: false, status: 422, code: "INVALID_MAPS_URL", message: "Google Maps URL must use https://." };
  }
  if (input.seo?.gscVerificationToken !== undefined && !isValidGscVerificationToken(input.seo.gscVerificationToken)) {
    return {
      ok: false,
      status: 422,
      code: "INVALID_GSC_TOKEN",
      message: "Enter only the documented Google Search Console verification token (letters, digits, hyphens, underscores — no HTML tags).",
    };
  }
  if (input.seo?.canonicalOrigin) {
    try {
      const parsed = new URL(input.seo.canonicalOrigin);
      if (parsed.protocol !== "https:") throw new Error("not https");
    } catch {
      return { ok: false, status: 422, code: "INVALID_ORIGIN", message: "Canonical production origin must be a valid https:// URL." };
    }
  }

  // Validate navigation links against unsafe URL schemes
  const cleanHeaderNav = Array.isArray(input.headerNav)
    ? input.headerNav
        .filter((i) => i && typeof i.label === "string" && isSafeNavigationHref(i.href))
        .map((i, idx) => ({
          id: sanitizePlainText(i.id || `nav-${idx}`, 40),
          label: sanitizePlainText(i.label, 60),
          href: i.href.trim().slice(0, 300),
          isVisible: Boolean(i.isVisible),
          displayOrder: Number.isInteger(i.displayOrder) ? i.displayOrder : idx,
          kind: (i.kind === "businesses_dropdown" || i.kind === "products_dropdown" ? i.kind : "link") as HeaderNavItem["kind"],
          openInNewTab: Boolean(i.openInNewTab),
        }))
    : undefined;

  const cleanSocial = Array.isArray(input.socialLinks)
    ? input.socialLinks
        .filter((s) => s && s.url && isSafeNavigationHref(s.url) && s.url.startsWith("https://"))
        .map((s) => ({
          platform: sanitizePlainText(s.platform, 40),
          label: sanitizePlainText(s.label || s.platform, 60),
          url: s.url.trim().slice(0, 400),
        }))
    : undefined;

  const cleanBranding = input.branding
    ? {
        primaryLogoUrl: input.branding.primaryLogoUrl && isSafeNavigationHref(input.branding.primaryLogoUrl) ? input.branding.primaryLogoUrl.trim() : existing.primaryLogoUrl,
        primaryLogoAlt: input.branding.primaryLogoAlt !== undefined ? sanitizePlainText(input.branding.primaryLogoAlt, 200) : existing.primaryLogoAlt,
        whiteLogoUrl: input.branding.whiteLogoUrl && isSafeNavigationHref(input.branding.whiteLogoUrl) ? input.branding.whiteLogoUrl.trim() : existing.whiteLogoUrl,
        whiteLogoAlt: input.branding.whiteLogoAlt !== undefined ? sanitizePlainText(input.branding.whiteLogoAlt, 200) : existing.whiteLogoAlt,
        footerLogoUrl: input.branding.footerLogoUrl && isSafeNavigationHref(input.branding.footerLogoUrl) ? input.branding.footerLogoUrl.trim() : existing.footerLogoUrl,
        footerLogoAlt: input.branding.footerLogoAlt !== undefined ? sanitizePlainText(input.branding.footerLogoAlt, 200) : existing.footerLogoAlt,
        faviconUrl: input.branding.faviconUrl && isSafeNavigationHref(input.branding.faviconUrl) ? input.branding.faviconUrl.trim() : existing.faviconUrl,
        defaultOgImageUrl: input.branding.defaultOgImageUrl !== undefined
          ? (input.branding.defaultOgImageUrl && isSafeNavigationHref(input.branding.defaultOgImageUrl) ? input.branding.defaultOgImageUrl.trim() : null)
          : existing.defaultOgImageUrl,
        defaultOgImageAlt: input.branding.defaultOgImageAlt !== undefined
          ? sanitizePlainText(input.branding.defaultOgImageAlt, 200) || null
          : existing.defaultOgImageAlt,
      }
    : undefined;

  await db.websiteSettings.update({
    where: { key: "default" },
    data: {
      ...(input.websiteDisplayName !== undefined ? { websiteDisplayName: sanitizePlainText(input.websiteDisplayName, 120) || existing.websiteDisplayName } : {}),
      ...(input.companyDisplayName !== undefined ? { companyDisplayName: sanitizePlainText(input.companyDisplayName, 160) || existing.companyDisplayName } : {}),
      ...(input.websiteDescription !== undefined ? { websiteDescription: sanitizePlainText(input.websiteDescription, 500) } : {}),
      ...(input.businessEmail !== undefined ? { businessEmail: input.businessEmail ? sanitizePlainText(input.businessEmail, 254) : null } : {}),
      ...(input.supportEmail !== undefined ? { supportEmail: input.supportEmail ? sanitizePlainText(input.supportEmail, 254) : null } : {}),
      ...(input.phonePrimary !== undefined ? { phonePrimary: input.phonePrimary ? sanitizePlainText(input.phonePrimary, 40) : null } : {}),
      ...(input.phoneSecondary !== undefined ? { phoneSecondary: input.phoneSecondary ? sanitizePlainText(input.phoneSecondary, 40) : null } : {}),
      ...(input.whatsappNumber !== undefined ? { whatsappNumber: input.whatsappNumber ? sanitizePlainText(input.whatsappNumber, 40) : null } : {}),
      ...(input.whatsappMessage !== undefined ? { whatsappMessage: input.whatsappMessage ? sanitizePlainText(input.whatsappMessage, 300) : null } : {}),
      ...(input.registeredAddress !== undefined ? { registeredAddress: input.registeredAddress ? sanitizePlainText(input.registeredAddress, 400) : null } : {}),
      ...(input.businessAddress !== undefined ? { businessAddress: input.businessAddress ? sanitizePlainText(input.businessAddress, 400) : null } : {}),
      ...(input.businessHours !== undefined ? { businessHours: input.businessHours ? sanitizePlainText(input.businessHours, 160) : null } : {}),
      ...(input.googleMapsUrl !== undefined ? { googleMapsUrl: input.googleMapsUrl && isSafeNavigationHref(input.googleMapsUrl) ? input.googleMapsUrl.trim().slice(0, 500) : null } : {}),
      ...(cleanSocial !== undefined ? { socialLinksJson: cleanSocial as unknown as Prisma.InputJsonValue } : {}),
      ...(cleanBranding ?? {}),
      ...(cleanHeaderNav !== undefined ? { headerNavJson: cleanHeaderNav as unknown as Prisma.InputJsonValue } : {}),
      ...(input.footer !== undefined ? {
        footerConfigJson: {
          summary: sanitizePlainText(input.footer.summary, 400),
          copyrightText: sanitizePlainText(input.footer.copyrightText, 120),
          columns: (input.footer.columns ?? []).map((col, idx) => ({
            id: sanitizePlainText(col.id || `col-${idx}`, 40),
            heading: sanitizePlainText(col.heading, 80),
            links: (col.links ?? [])
              .filter((l) => l && isSafeNavigationHref(l.href))
              .map((l) => ({ label: sanitizePlainText(l.label, 80), href: l.href.trim().slice(0, 300), openInNewTab: Boolean(l.openInNewTab) })),
          })),
          policyLinks: (input.footer.policyLinks ?? [])
            .filter((l) => l && isSafeNavigationHref(l.href))
            .map((l) => ({ label: sanitizePlainText(l.label, 80), href: l.href.trim().slice(0, 300) })),
        } as unknown as Prisma.InputJsonValue,
      } : {}),
      ...(input.seo?.defaultSeoTitle !== undefined ? { defaultSeoTitle: sanitizePlainText(input.seo.defaultSeoTitle, 160) || existing.defaultSeoTitle } : {}),
      ...(input.seo?.defaultMetaDescription !== undefined ? { defaultMetaDescription: sanitizePlainText(input.seo.defaultMetaDescription, 320) || existing.defaultMetaDescription } : {}),
      ...(input.seo?.titleSuffix !== undefined ? { titleSuffix: sanitizePlainText(input.seo.titleSuffix, 80) } : {}),
      ...(input.seo?.canonicalOrigin !== undefined ? { canonicalOrigin: new URL(input.seo.canonicalOrigin).origin } : {}),
      ...(input.seo?.gscVerificationToken !== undefined ? { gscVerificationToken: input.seo.gscVerificationToken?.trim() || null } : {}),
      ...(input.seo?.robotsExtraDisallow !== undefined ? {
        robotsExtraDisallowJson: input.seo.robotsExtraDisallow
          .map((line) => line.trim())
          .filter((line) => line.startsWith("/") && !/[\r\n]/.test(line))
          .slice(0, 40) as unknown as Prisma.InputJsonValue,
      } : {}),
      ...(input.cookieConsent?.enabled !== undefined ? { cookieBannerEnabled: Boolean(input.cookieConsent.enabled) } : {}),
      ...(input.cookieConsent?.heading !== undefined ? { cookieBannerHeading: sanitizePlainText(input.cookieConsent.heading, 140) || existing.cookieBannerHeading } : {}),
      ...(input.cookieConsent?.body !== undefined ? { cookieBannerBody: sanitizePlainText(input.cookieConsent.body, 600) || existing.cookieBannerBody } : {}),
      ...(input.cookieConsent?.policyVersion !== undefined ? { cookiePolicyVersion: sanitizePlainText(input.cookieConsent.policyVersion, 40) || existing.cookiePolicyVersion } : {}),
      ...(input.cookieConsent?.expiryDays !== undefined ? { cookieExpiryDays: Math.max(30, Math.min(365, Math.round(Number(input.cookieConsent.expiryDays) || 180))) } : {}),
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "WEBSITE_SETTINGS_UPDATED",
      targetType: "WebsiteSettings",
      targetRef: "default",
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
    },
    db,
  );

  return { ok: true, settings: await getAdminWebsiteSettings(db) };
}

export async function listSeoPages(db: PrismaClient = getPrisma()): Promise<SeoPageMetadataDto[]> {
  await ensureDefaultWebsiteSettingsSeeded(db);
  const rows = await db.seoPageMetadata.findMany({ orderBy: { routePath: "asc" } });
  return rows.map(mapSeoPage);
}

export async function updateSeoPageMetadata(
  input: {
    pageKey: string;
    seoTitle?: string | null;
    metaDescription?: string | null;
    canonicalUrl?: string | null;
    ogTitle?: string | null;
    ogDescription?: string | null;
    ogImageUrl?: string | null;
    ogImageAlt?: string | null;
    noIndex?: boolean;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; page: SeoPageMetadataDto } | ServiceError> {
  const existing = await db.seoPageMetadata.findUnique({ where: { pageKey: input.pageKey } });
  if (!existing) return { ok: false, status: 404, code: "SEO_PAGE_NOT_FOUND", message: "SEO page record not found." };
  if (input.canonicalUrl && !isSafeNavigationHref(input.canonicalUrl)) {
    return { ok: false, status: 422, code: "INVALID_CANONICAL", message: "Canonical URL must be an https:// URL or relative path." };
  }
  if (input.ogImageUrl && !isSafeNavigationHref(input.ogImageUrl)) {
    return { ok: false, status: 422, code: "INVALID_OG_IMAGE", message: "Social sharing image URL must be safe (relative /... or https://)." };
  }

  const updated = await db.seoPageMetadata.update({
    where: { pageKey: input.pageKey },
    data: {
      seoTitle: input.seoTitle !== undefined ? sanitizePlainText(input.seoTitle, 160) || null : existing.seoTitle,
      metaDescription: input.metaDescription !== undefined ? sanitizePlainText(input.metaDescription, 320) || null : existing.metaDescription,
      canonicalUrl: input.canonicalUrl !== undefined ? (input.canonicalUrl?.trim() || null) : existing.canonicalUrl,
      ogTitle: input.ogTitle !== undefined ? sanitizePlainText(input.ogTitle, 160) || null : existing.ogTitle,
      ogDescription: input.ogDescription !== undefined ? sanitizePlainText(input.ogDescription, 320) || null : existing.ogDescription,
      ogImageUrl: input.ogImageUrl !== undefined ? (input.ogImageUrl?.trim() || null) : existing.ogImageUrl,
      ogImageAlt: input.ogImageAlt !== undefined ? sanitizePlainText(input.ogImageAlt, 200) || null : existing.ogImageAlt,
      noIndex: input.noIndex !== undefined ? Boolean(input.noIndex) : existing.noIndex,
      updatedByAdminId: actor.admin.id,
      updatedByEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "SEO_PAGE_UPDATED",
      targetType: "SeoPageMetadata",
      targetRef: input.pageKey,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { noIndex: updated.noIndex },
    },
    db,
  );

  return { ok: true, page: mapSeoPage(updated) };
}

export async function listUrlRedirects(db: PrismaClient = getPrisma()): Promise<UrlRedirectDto[]> {
  const rows = await db.urlRedirect.findMany({ orderBy: { createdAt: "desc" } });
  return rows.map((r) => ({
    id: r.id,
    sourcePath: r.sourcePath,
    targetPath: r.targetPath,
    statusCode: r.statusCode === 301 ? 301 : 308,
    isActive: r.isActive,
    note: r.note,
    createdByEmail: r.createdByEmail,
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function saveUrlRedirect(
  input: {
    id?: string;
    sourcePath: string;
    targetPath: string;
    statusCode?: number;
    isActive?: boolean;
    note?: string | null;
  },
  actor: Actor,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; redirect: UrlRedirectDto } | ServiceError> {
  const source = normalizeRedirectPath(input.sourcePath);
  if (!source) {
    return { ok: false, status: 422, code: "INVALID_SOURCE_PATH", message: "Source path must be a safe relative path (e.g. /old-page) and cannot conflict with /api, /admin, /_next, or /media." };
  }
  if (PROTECTED_SYSTEM_PATHS.has(source)) {
    return { ok: false, status: 409, code: "CONFLICTS_WITH_CORE_ROUTE", message: `Cannot redirect core route "${source}".` };
  }

  const rawTarget = input.targetPath.trim();
  const isInternalTarget = rawTarget.startsWith("/") && !rawTarget.startsWith("//");
  const isSafeExternalHttps = (() => {
    if (isInternalTarget) return false;
    try { return new URL(rawTarget).protocol === "https:"; } catch { return false; }
  })();
  if (!isInternalTarget && !isSafeExternalHttps) {
    return { ok: false, status: 422, code: "INVALID_TARGET_PATH", message: "Target must be a relative path (/...) or an https:// URL." };
  }
  const normalizedTarget = isInternalTarget ? (rawTarget.length > 1 ? rawTarget.replace(/\/+$/, "") : "/") : rawTarget;

  if (normalizedTarget === source) {
    return { ok: false, status: 422, code: "REDIRECT_LOOP", message: "Source and target cannot be identical (redirect loop)." };
  }

  // Loop & redirect-chain prevention across existing redirects
  const all = await db.urlRedirect.findMany({ where: input.id ? { id: { not: input.id } } : undefined });
  if (all.some((r) => r.sourcePath === source)) {
    return { ok: false, status: 409, code: "DUPLICATE_SOURCE", message: `A redirect already exists for "${source}".` };
  }
  if (isInternalTarget) {
    const chainTarget = all.find((r) => r.sourcePath === normalizedTarget && r.isActive);
    if (chainTarget) {
      return {
        ok: false,
        status: 422,
        code: "REDIRECT_CHAIN_DETECTED",
        message: `Target "${normalizedTarget}" is already redirected to "${chainTarget.targetPath}". Point directly to the final destination to prevent chains.`,
      };
    }
    const incomingToSource = all.find((r) => r.targetPath === source && r.isActive);
    if (incomingToSource && incomingToSource.sourcePath === normalizedTarget) {
      return {
        ok: false,
        status: 422,
        code: "REDIRECT_LOOP",
        message: `Redirecting "${source}" → "${normalizedTarget}" would create a redirect loop.`,
      };
    }
  }

  const statusCode = input.statusCode === 301 ? 301 : 308;
  const saved = input.id
    ? await db.urlRedirect.update({
        where: { id: input.id },
        data: {
          sourcePath: source,
          targetPath: normalizedTarget,
          statusCode,
          isActive: input.isActive !== false,
          note: input.note ? sanitizePlainText(input.note, 240) : null,
        },
      })
    : await db.urlRedirect.create({
        data: {
          sourcePath: source,
          targetPath: normalizedTarget,
          statusCode,
          isActive: input.isActive !== false,
          note: input.note ? sanitizePlainText(input.note, 240) : null,
          createdByAdminId: actor.admin.id,
          createdByEmail: actor.admin.email,
        },
      });

  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "URL_REDIRECT_SAVED",
      targetType: "UrlRedirect",
      targetRef: source,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { targetPath: normalizedTarget, statusCode },
    },
    db,
  );

  return {
    ok: true,
    redirect: {
      id: saved.id,
      sourcePath: saved.sourcePath,
      targetPath: saved.targetPath,
      statusCode: saved.statusCode === 301 ? 301 : 308,
      isActive: saved.isActive,
      note: saved.note,
      createdByEmail: saved.createdByEmail,
      updatedAt: saved.updatedAt.toISOString(),
    },
  };
}

export async function deleteUrlRedirect(id: string, actor: Actor, db: PrismaClient = getPrisma()): Promise<{ ok: true } | ServiceError> {
  const existing = await db.urlRedirect.findUnique({ where: { id } });
  if (!existing) return { ok: false, status: 404, code: "NOT_FOUND", message: "Redirect not found." };
  await db.urlRedirect.delete({ where: { id } });
  await recordAdminAuditEvent(
    {
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "URL_REDIRECT_DELETED",
      targetType: "UrlRedirect",
      targetRef: existing.sourcePath,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
    },
    db,
  );
  return { ok: true };
}
