import type { Metadata } from "next";
import { BusinessesOverviewCmsView } from "@/components/cms/cms-page-renderers";
import { getPublishedCmsPage } from "@/lib/cms";
import { requireSitePreview } from "@/lib/preview";
import { pageRobots } from "@/lib/seo";
import { getPublicWebsiteConfig, resolveSeoPageEntry } from "@/lib/website-config";
import "./businesses.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const cfg = await getPublicWebsiteConfig();
  const entry = resolveSeoPageEntry(cfg, "businesses");
  const title = entry?.seoTitle || `Our Businesses | ${cfg.websiteDisplayName}`;
  const description = entry?.metaDescription || cfg.seo.defaultMetaDescription;
  const canonical = entry?.canonicalUrl || `${cfg.seo.canonicalOrigin}/businesses`;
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
  const [cms, industrial, toys, fmcg] = await Promise.all([
    getPublishedCmsPage("businesses"),
    getPublishedCmsPage("business-industrial"),
    getPublishedCmsPage("business-toys"),
    getPublishedCmsPage("business-fmcg"),
  ]);

  return (
    <BusinessesOverviewCmsView
      cms={cms}
      divisionCms={{
        "industrial-fasteners-bearings": industrial,
        "educational-toys": toys,
        "fmcg-health-essentials": fmcg,
      }}
    />
  );
}
