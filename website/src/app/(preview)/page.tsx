import type { Metadata } from "next";
import { HomePageCmsView } from "@/components/cms/cms-page-renderers";
import { getPublishedCmsPage } from "@/lib/cms";
import { requireSitePreview } from "@/lib/preview";
import { pageRobots } from "@/lib/seo";
import { getPublicWebsiteConfig, resolveSeoPageEntry } from "@/lib/website-config";
import "./home.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const cfg = await getPublicWebsiteConfig();
  const entry = resolveSeoPageEntry(cfg, "home");
  const title = entry?.seoTitle || cfg.seo.defaultSeoTitle;
  const description = entry?.metaDescription || cfg.seo.defaultMetaDescription;
  return {
    title,
    description,
    robots: pageRobots(entry?.noIndex),
    alternates: entry?.canonicalUrl ? { canonical: entry.canonicalUrl } : { canonical: `${cfg.seo.canonicalOrigin}/` },
    openGraph: {
      title: entry?.ogTitle || title,
      description: entry?.ogDescription || description,
      siteName: cfg.websiteDisplayName,
      type: "website",
      locale: "en_IN",
      ...(entry?.ogImageUrl || cfg.branding.defaultOgImageUrl
        ? { images: [{ url: entry?.ogImageUrl || cfg.branding.defaultOgImageUrl!, alt: entry?.ogImageAlt || cfg.branding.defaultOgImageAlt || cfg.websiteDisplayName }] }
        : {}),
    },
  };
}

export default async function Page() {
  await requireSitePreview();
  const cms = await getPublishedCmsPage("home");
  return <HomePageCmsView cms={cms} />;
}
