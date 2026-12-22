import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { BusinessDivisionKey } from "@shared/articles";
import { InsightsListing } from "@/components/insights/insights-listing";
import {
  getArticleCategories,
  getArticlesList,
  getFeaturedArticles,
  insightsFunctionalityEnabled,
} from "@/lib/articles";
import { requireSitePreview } from "@/lib/preview";

type InsightsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function singleParam(value: string | string[] | undefined): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  return null;
}

function parseBusiness(raw: string | null): BusinessDivisionKey | null {
  if (
    raw === "INDUSTRIAL_FASTENERS_BEARINGS"
    || raw === "EDUCATIONAL_TOYS"
    || raw === "FMCG_HEALTH_ESSENTIALS"
  ) {
    return raw;
  }
  return null;
}

function parsePage(raw: string | null): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export async function generateMetadata({ searchParams }: InsightsPageProps): Promise<Metadata> {
  const params = await searchParams;
  const hasFilters = Boolean(
    singleParam(params.category)
      || singleParam(params.tag)
      || singleParam(params.business)
      || singleParam(params.q)
      || parsePage(singleParam(params.page)) > 1,
  );
  const previewNoIndex = process.env.NODE_ENV !== "production" || process.env.ENABLE_SITE_PREVIEW === "true";

  return {
    title: "Insights | RV Brothers Business Consortium",
    description: "Ideas, perspectives and stories from across RV Brothers Business Consortium's industrial, educational and FMCG divisions.",
    alternates: { canonical: "/insights" },
    robots: {
      index: !previewNoIndex && !hasFilters,
      follow: !previewNoIndex,
    },
    openGraph: {
      title: "Insights | RV Brothers Business Consortium",
      description: "Ideas, perspectives and stories from across RV Brothers Business Consortium's industrial, educational and FMCG divisions.",
      type: "website",
      locale: "en_IN",
    },
  };
}

export default async function InsightsPage({ searchParams }: InsightsPageProps) {
  await requireSitePreview();
  if (!insightsFunctionalityEnabled()) {
    notFound();
  }

  const params = await searchParams;
  const activeCategory = singleParam(params.category);
  const activeTag = singleParam(params.tag);
  const activeBusiness = parseBusiness(singleParam(params.business));
  const searchQuery = singleParam(params.q) ?? "";
  const requestedPage = parsePage(singleParam(params.page));

  const hasFilters = Boolean(activeCategory || activeTag || activeBusiness || searchQuery);

  const [categoriesResult, listResult, featuredResult] = await Promise.all([
    getArticleCategories(),
    getArticlesList({
      category: activeCategory,
      tag: activeTag,
      business: activeBusiness,
      search: searchQuery || null,
      page: requestedPage,
      limit: 9,
    }),
    !hasFilters && requestedPage === 1 ? getFeaturedArticles(1) : Promise.resolve(null),
  ]);

  const categories = categoriesResult.status === "ok" ? categoriesResult.categories : [];
  const featuredArticle = featuredResult?.status === "ok" ? (featuredResult.items[0] ?? null) : null;
  const listData = listResult.status === "ok" ? listResult.data : null;

  return (
    <InsightsListing
      categories={categories}
      featuredArticle={featuredArticle}
      listData={listData}
      unavailable={listResult.status === "unavailable"}
      activeCategory={activeCategory}
      activeTag={activeTag}
      activeBusiness={activeBusiness}
      searchQuery={searchQuery}
      requestedPage={requestedPage}
    />
  );
}
