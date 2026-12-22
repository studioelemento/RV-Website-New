import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import {
  businessDivisionLabels,
  type BusinessDivisionKey,
  type PublicArticleCategory,
  type PublicArticleListResponse,
  type PublicArticleSummary,
} from "@shared/articles";
import { Container, Section } from "@/components/ui/layout";
import { articleHref, buildInsightsHref, formatArticleDate } from "@/lib/article-utils";
import { ArticleCard } from "./article-card";
import { InsightsSearch } from "./insights-controls";
import "./insights.css";

type InsightsListingProps = {
  categories: PublicArticleCategory[];
  featuredArticle: PublicArticleSummary | null;
  listData: PublicArticleListResponse | null;
  unavailable: boolean;
  activeCategory: string | null;
  activeTag: string | null;
  activeBusiness: BusinessDivisionKey | null;
  searchQuery: string;
  requestedPage: number;
};

export function InsightsListing({
  categories,
  featuredArticle,
  listData,
  unavailable,
  activeCategory,
  activeTag,
  activeBusiness,
  searchQuery,
  requestedPage,
}: InsightsListingProps) {
  const hasFilters = Boolean(activeCategory || activeTag || activeBusiness || searchQuery);
  const showFeatured = Boolean(featuredArticle && !hasFilters && requestedPage === 1 && !unavailable);

  const visibleItems = (() => {
    if (!listData) return [];
    if (showFeatured && featuredArticle) {
      return listData.items.filter((item) => item.slug !== featuredArticle.slug);
    }
    return listData.items;
  })();

  const pagination = listData?.pagination;
  const isInvalidPage = Boolean(pagination && pagination.total > 0 && requestedPage > pagination.totalPages);

  return (
    <>
      <Section tone="stone" className="insights-intro" aria-labelledby="insights-page-title">
        <Container>
          <nav aria-label="Breadcrumb" className="insights-breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Insights</span>
          </nav>
          <p className="insights-eyebrow">KNOWLEDGE. PERSPECTIVES. PROGRESS.</p>
          <h1 id="insights-page-title" className="insights-intro-title">
            Insights
          </h1>
          <p className="insights-intro-copy">
            Ideas, perspectives and stories from across our businesses. Explore what shapes the industries we serve and the work we do.
          </p>
        </Container>
      </Section>

      {showFeatured && featuredArticle && (
        <Section className="insights-featured-section" aria-labelledby="featured-insight-heading">
          <Container>
            <Link
              href={articleHref(featuredArticle.slug)}
              className="insights-featured-card"
              aria-label={`Featured insight: ${featuredArticle.title}`}
            >
              <div className="insights-featured-media">
                {featuredArticle.featuredImage ? (
                  <Image
                    src={featuredArticle.featuredImage.url}
                    alt={featuredArticle.featuredImage.alt || featuredArticle.title}
                    fill
                    priority
                    sizes="(min-width: 64rem) 56vw, 94vw"
                    unoptimized={featuredArticle.featuredImage.url.startsWith("https:")}
                  />
                ) : (
                  <span className="insights-featured-fallback">{featuredArticle.category.name}</span>
                )}
              </div>
              <div className="insights-featured-body">
                <span className="insights-featured-label">FEATURED INSIGHT</span>
                <span className="insights-featured-category">{featuredArticle.category.name}</span>
                <h2 id="featured-insight-heading" className="insights-featured-title">
                  {featuredArticle.title}
                </h2>
                <p className="insights-featured-excerpt">{featuredArticle.excerpt}</p>
                <div className="insights-featured-meta">
                  {formatArticleDate(featuredArticle.publishedAt) && (
                    <time dateTime={featuredArticle.publishedAt}>
                      {formatArticleDate(featuredArticle.publishedAt)}
                    </time>
                  )}
                  {featuredArticle.author && (
                    <span>By {featuredArticle.author.displayName}</span>
                  )}
                </div>
                <span className="insights-featured-cta">
                  Read article <ArrowRight size={17} aria-hidden="true" />
                </span>
              </div>
            </Link>
          </Container>
        </Section>
      )}

      <Section className="insights-listing-section" aria-labelledby="latest-insights-heading">
        <Container>
          <div className="insights-toolbar">
            <h2 id="latest-insights-heading" className="insights-toolbar-title">
              Latest insights
            </h2>
            <InsightsSearch
              key={searchQuery}
              initialQuery={searchQuery}
              activeCategory={activeCategory}
              activeTag={activeTag}
              activeBusiness={activeBusiness}
            />
          </div>

          {categories.length > 0 && (
            <nav aria-label="Article categories" className="insights-categories-nav">
              <ul className="insights-categories-list">
                <li>
                  <Link
                    href={buildInsightsHref({ tag: activeTag, business: activeBusiness, q: searchQuery, page: 1 })}
                    className="insights-category-pill"
                    aria-current={!activeCategory ? "true" : undefined}
                  >
                    All insights
                  </Link>
                </li>
                {categories.map((cat) => (
                  <li key={cat.slug}>
                    <Link
                      href={buildInsightsHref({
                        category: cat.slug,
                        tag: activeTag,
                        business: activeBusiness,
                        q: searchQuery,
                        page: 1,
                      })}
                      className="insights-category-pill"
                      aria-current={activeCategory === cat.slug ? "true" : undefined}
                    >
                      {cat.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {(activeTag || activeBusiness || searchQuery) && (
            <div className="insights-active-filters" role="region" aria-label="Active filters">
              <span>Active filters:</span>
              {activeTag && (
                <Link
                  href={buildInsightsHref({ category: activeCategory, business: activeBusiness, q: searchQuery, page: 1 })}
                  className="insights-filter-chip"
                >
                  Tag: {activeTag} ×
                </Link>
              )}
              {activeBusiness && (
                <Link
                  href={buildInsightsHref({ category: activeCategory, tag: activeTag, q: searchQuery, page: 1 })}
                  className="insights-filter-chip"
                >
                  Division: {businessDivisionLabels[activeBusiness].name} ×
                </Link>
              )}
              {searchQuery && (
                <Link
                  href={buildInsightsHref({ category: activeCategory, tag: activeTag, business: activeBusiness, page: 1 })}
                  className="insights-filter-chip"
                >
                  Search: &ldquo;{searchQuery}&rdquo; ×
                </Link>
              )}
              <Link href="/insights" className="rv-text-link">
                Reset all
              </Link>
            </div>
          )}

          {unavailable ? (
            <div className="insights-state-panel" role="status">
              <h3>Insights are temporarily unavailable</h3>
              <p>
                We could not retrieve articles from the editorial service right now. Please refresh or try again shortly.
              </p>
              <div className="insights-state-actions">
                <Link href="/insights" className="rv-button rv-button--secondary">
                  Retry
                </Link>
              </div>
            </div>
          ) : isInvalidPage ? (
            <div className="insights-state-panel" role="status">
              <h3>Page not available</h3>
              <p>
                The requested insights page does not exist. Return to the first page to browse available articles.
              </p>
              <div className="insights-state-actions">
                <Link
                  href={buildInsightsHref({
                    category: activeCategory,
                    tag: activeTag,
                    business: activeBusiness,
                    q: searchQuery,
                    page: 1,
                  })}
                  className="rv-button rv-button--primary"
                >
                  Go to page 1
                </Link>
              </div>
            </div>
          ) : visibleItems.length === 0 ? (
            showFeatured && featuredArticle ? null : (
              <div className="insights-state-panel" role="status">
                <h3>
                  {hasFilters ? "No matching insights found" : "No insights published yet"}
                </h3>
                <p>
                  {hasFilters
                    ? "Try clearing your search keyword or switching back to all insights."
                    : "Verified company announcements and editorial perspectives will appear here once published."}
                </p>
                {hasFilters && (
                  <div className="insights-state-actions">
                    <Link href="/insights" className="rv-button rv-button--primary">
                      Reset filters
                    </Link>
                  </div>
                )}
              </div>
            )
          ) : (
            <div className="insights-grid-wrap">
              <div className="insights-grid">
                {visibleItems.map((article) => (
                  <ArticleCard key={article.slug} article={article} />
                ))}
              </div>
            </div>
          )}

          {pagination && pagination.totalPages > 1 && !isInvalidPage && (
            <nav aria-label="Insights pagination" className="insights-pagination">
              <p className="insights-pagination-summary">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} insights)
              </p>
              <div className="insights-pagination-controls">
                <Link
                  href={buildInsightsHref({
                    category: activeCategory,
                    tag: activeTag,
                    business: activeBusiness,
                    q: searchQuery,
                    page: Math.max(1, pagination.page - 1),
                  })}
                  className="insights-page-link"
                  aria-disabled={pagination.page <= 1 ? "true" : undefined}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={16} aria-hidden="true" /> Previous
                </Link>

                {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map((pageNum) => (
                  <Link
                    key={pageNum}
                    href={buildInsightsHref({
                      category: activeCategory,
                      tag: activeTag,
                      business: activeBusiness,
                      q: searchQuery,
                      page: pageNum,
                    })}
                    className="insights-page-link"
                    aria-current={pageNum === pagination.page ? "page" : undefined}
                    aria-label={`Page ${pageNum}`}
                  >
                    {pageNum}
                  </Link>
                ))}

                <Link
                  href={buildInsightsHref({
                    category: activeCategory,
                    tag: activeTag,
                    business: activeBusiness,
                    q: searchQuery,
                    page: Math.min(pagination.totalPages, pagination.page + 1),
                  })}
                  className="insights-page-link"
                  aria-disabled={pagination.page >= pagination.totalPages ? "true" : undefined}
                  aria-label="Next page"
                >
                  Next <ChevronRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </nav>
          )}
        </Container>
      </Section>
    </>
  );
}
