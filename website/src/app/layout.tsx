import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { getCanonicalOrigin } from "@/lib/seo";
import { getPublicWebsiteConfig } from "@/lib/website-config";
import "./globals.css";
import "./motion.css";
import "./design-language.css";
import { SiteMotion } from "@/components/site/site-motion";

const inter = localFont({
  src: "./fonts/inter.woff2", weight: "400 800", display: "swap", variable: "--font-inter",
});
const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans.woff2", weight: "400 800", display: "swap", variable: "--font-jakarta",
});

export async function generateMetadata(): Promise<Metadata> {
  const cfg = await getPublicWebsiteConfig();
  const origin = getCanonicalOrigin(cfg.seo.canonicalOrigin);
  return {
    metadataBase: new URL(origin),
    title: cfg.seo.defaultSeoTitle || cfg.websiteDisplayName,
    description: cfg.seo.defaultMetaDescription || cfg.websiteDescription,
    icons: cfg.branding.faviconUrl ? { icon: cfg.branding.faviconUrl } : undefined,
    verification: cfg.seo.gscVerificationToken
      ? { google: cfg.seo.gscVerificationToken }
      : undefined,
    openGraph: {
      siteName: cfg.websiteDisplayName,
      locale: "en_IN",
      type: "website",
      ...(cfg.branding.defaultOgImageUrl
        ? { images: [{ url: cfg.branding.defaultOgImageUrl, alt: cfg.branding.defaultOgImageAlt || cfg.websiteDisplayName }] }
        : {}),
    },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const cfg = await getPublicWebsiteConfig();
  const origin = getCanonicalOrigin(cfg.seo.canonicalOrigin);

  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: cfg.companyDisplayName,
    url: origin,
    logo: cfg.branding.primaryLogoUrl.startsWith("https://")
      ? cfg.branding.primaryLogoUrl
      : `${origin}${cfg.branding.primaryLogoUrl}`,
    ...(cfg.businessEmail ? { email: cfg.businessEmail } : {}),
    ...(cfg.phonePrimary ? { telephone: cfg.phonePrimary.replace(/\s+/g, "") } : {}),
    ...(cfg.registeredAddress
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: cfg.registeredAddress,
            addressCountry: "IN",
          },
        }
      : {}),
    ...(cfg.socialLinks.length > 0 ? { sameAs: cfg.socialLinks.map((s) => s.url) } : {}),
  };

  const siteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: cfg.websiteDisplayName,
    url: origin,
  };

  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="rv-v2">
        <SiteMotion />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify([orgJsonLd, siteJsonLd]).replace(/</g, "\\u003c") }}
        />
        {children}
      </body>
    </html>
  );
}
