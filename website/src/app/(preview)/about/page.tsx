import type { Metadata } from "next";
import { AboutPageCmsView } from "@/components/cms/cms-page-renderers";
import { getPublishedCmsPage } from "@/lib/cms";
import { requireSitePreview } from "@/lib/preview";
import { pageRobots } from "@/lib/seo";
import { getPublicWebsiteConfig, resolveSeoPageEntry } from "@/lib/website-config";
import "./about.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const cfg = await getPublicWebsiteConfig();
  const entry = resolveSeoPageEntry(cfg, "about");
  const title = entry?.seoTitle || `About Us | ${cfg.websiteDisplayName}`;
  const description = entry?.metaDescription || cfg.seo.defaultMetaDescription;
  const canonical = entry?.canonicalUrl || `${cfg.seo.canonicalOrigin}/about`;
  return {
    title,
    description,
    robots: pageRobots(entry?.noIndex),
    alternates: { canonical },
    openGraph: {
      title: entry?.ogTitle || title,
      description: entry?.ogDescription || description,
      url: canonical,
      siteName: cfg.websiteDisplayName,
      type: "website",
      locale: "en_IN",
    },
  };
}

export default async function Page() {
  await requireSitePreview();
  const cms = await getPublishedCmsPage("about");
  return <AboutPageCmsView cms={cms} />;
}
