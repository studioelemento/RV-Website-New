import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  AboutPageCmsView,
  BusinessDetailCmsView,
  BusinessesOverviewCmsView,
  HomePageCmsView,
} from "@/components/cms/cms-page-renderers";
import { getPreviewCmsPage, type CmsFetchResult } from "@/lib/cms";
import "../../home.css";
import "../../about/about.css";
import "../../businesses/businesses.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Draft Preview | RV Brothers",
  robots: { index: false, follow: false, nocache: true },
};

type Params = { params: Promise<{ token: string }> };

export default async function CmsDraftPreviewPage({ params }: Params) {
  const { token } = await params;
  const page = await getPreviewCmsPage(token);
  if (!page) notFound();

  const cmsResult: CmsFetchResult = { status: "published", page };

  return (
    <>
      <div
        role="status"
        style={{
          background: "#102B3F",
          color: "#FFFFFF",
          padding: "8px 16px",
          fontSize: "12px",
          fontWeight: 500,
          textAlign: "center",
          letterSpacing: "0.01em",
        }}
      >
        Authenticated Draft Preview ({page.title} · Draft v{page.publishedVersion}) — not visible to public visitors and excluded from search indexing.
      </div>
      {page.slug === "home" ? <HomePageCmsView cms={cmsResult} /> : null}
      {page.slug === "about" ? <AboutPageCmsView cms={cmsResult} /> : null}
      {page.slug === "businesses" ? <BusinessesOverviewCmsView cms={cmsResult} /> : null}
      {page.slug === "business-industrial" ? (
        <BusinessDetailCmsView slug="industrial-fasteners-bearings" cms={cmsResult} />
      ) : null}
      {page.slug === "business-toys" ? (
        <BusinessDetailCmsView slug="educational-toys" cms={cmsResult} />
      ) : null}
      {page.slug === "business-fmcg" ? (
        <BusinessDetailCmsView slug="fmcg-health-essentials" cms={cmsResult} />
      ) : null}
    </>
  );
}
