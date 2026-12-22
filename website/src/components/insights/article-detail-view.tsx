import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { PublicArticleDetail, PublicArticleRelatedProduct } from "@shared/articles";
import { ProductCard } from "@/components/shop/product-card";
import { Container, Section } from "@/components/ui/layout";
import type { CatalogueProduct } from "@/lib/catalogue-product";
import {
  buildInsightsHref,
  calculateArticleReadingMinutes,
  formatArticleDate,
  formatReadingTimeLabel,
} from "@/lib/article-utils";
import { ArticleCard } from "./article-card";
import { ArticleRichText } from "./article-rich-text";
import { ArticleShareControls } from "./article-share-controls";
import "./insights.css";
import "./article-detail.css";

function toCatalogueProduct(item: PublicArticleRelatedProduct): CatalogueProduct {
  return {
    slug: item.slug,
    name: item.name,
    brand: item.brandName ? { name: item.brandName, slug: "" } : null,
    categories: [],
    shortDescription: null,
    packageInformation: null,
    image: item.imageUrl ? { url: item.imageUrl, alt: item.imageAlt ?? item.name } : null,
    featured: false,
    price: {
      min: item.priceText,
      max: item.priceText,
      onSale: false,
    },
    rating: { average: null, count: 0 },
    legacyProductUrl: null,
  };
}

export function ArticleDetailView({ article }: { article: PublicArticleDetail }) {
  const publishedDate = formatArticleDate(article.publishedAt);
  const readingMinutes = calculateArticleReadingMinutes(article.contentHtml);
  const readingLabel = formatReadingTimeLabel(readingMinutes);

  return (
    <>
      <article aria-labelledby="article-detail-title">
        <Section tone="stone" className="article-detail-intro">
          <Container>
            <div className="article-detail-intro-inner">
              <nav aria-label="Breadcrumb" className="insights-breadcrumb">
                <Link href="/">Home</Link>
                <span aria-hidden="true">/</span>
                <Link href="/insights">Insights</Link>
                <span aria-hidden="true">/</span>
                <span aria-current="page">{article.title}</span>
              </nav>

              <Link
                href={buildInsightsHref({ category: article.category.slug })}
                className="article-detail-category"
              >
                {article.category.name}
              </Link>

              <h1 id="article-detail-title" className="article-detail-title">
                {article.title}
              </h1>

              <p className="article-detail-excerpt">{article.excerpt}</p>

              {article.isPreviewFixture && (
                <p className="article-detail-fixture-note">
                  Illustrative local development fixture — genuine corporate articles will appear once verified editorial records are published.
                </p>
              )}

              <div className="article-detail-meta-row">
                <div className="article-detail-meta">
                  {article.author && (
                    <span className="article-detail-author">
                      {article.author.displayName}
                      {article.author.designation ? ` · ${article.author.designation}` : ""}
                    </span>
                  )}
                  {publishedDate && (
                    <>
                      {article.author && <span aria-hidden="true">·</span>}
                      <time dateTime={article.publishedAt}>{publishedDate}</time>
                    </>
                  )}
                  {readingLabel && (
                    <>
                      {(article.author || publishedDate) && <span aria-hidden="true">·</span>}
                      <span>{readingLabel}</span>
                    </>
                  )}
                </div>

                <ArticleShareControls
                  title={article.title}
                  canonicalUrl={article.seo.canonicalUrl}
                  isPreviewFixture={article.isPreviewFixture}
                  layout="inline"
                />
              </div>
            </div>
          </Container>
        </Section>

        {article.featuredImage && (
          <Section className="article-hero-media-section" aria-label="Featured article photograph">
            <Container>
              <figure className="article-hero-figure">
                <div className="article-hero-image-wrap">
                  <Image
                    src={article.featuredImage.url}
                    alt={article.featuredImage.alt || article.title}
                    fill
                    priority
                    sizes="(min-width: 64rem) 1024px, 94vw"
                    unoptimized={article.featuredImage.url.startsWith("https:")}
                  />
                </div>
                {article.featuredImage.caption && (
                  <figcaption className="article-hero-caption">
                    {article.featuredImage.caption}
                  </figcaption>
                )}
              </figure>
            </Container>
          </Section>
        )}

        <Section className="article-body-section">
          <Container>
            <div className="article-reading-shell">
              <aside className="article-rail-wrap" aria-label="Share article">
                <ArticleShareControls
                  title={article.title}
                  canonicalUrl={article.seo.canonicalUrl}
                  isPreviewFixture={article.isPreviewFixture}
                  layout="rail"
                />
              </aside>

              <div className="article-reading-column">
                <ArticleRichText html={article.contentHtml} />

                <footer className="article-footer-meta">
                  {article.tags.length > 0 && (
                    <div className="article-tags-row" aria-label="Article tags">
                      <span className="article-tags-label">Topics:</span>
                      {article.tags.map((tag) => (
                        <Link
                          key={tag.slug}
                          href={buildInsightsHref({ tag: tag.slug })}
                          className="article-tag-chip"
                        >
                          {tag.name}
                        </Link>
                      ))}
                    </div>
                  )}

                  {article.businessDivision && (
                    <p className="article-division-note">
                      Related business division:{" "}
                      <Link href={article.businessDivision.href} className="rv-text-link">
                        {article.businessDivision.name}
                      </Link>
                    </p>
                  )}

                  <div className="article-back-row">
                    <Link href="/insights" className="article-back-link">
                      <ArrowLeft size={16} aria-hidden="true" /> Back to all insights
                    </Link>
                  </div>
                </footer>

                {article.relatedProducts.length > 0 && (
                  <section
                    className="article-related-products"
                    aria-labelledby="article-related-products-heading"
                  >
                    <h2
                      id="article-related-products-heading"
                      className="article-related-products-heading"
                    >
                      Related products
                    </h2>
                    <ul className="article-related-products-grid">
                      {article.relatedProducts.map((product) => (
                        <ProductCard
                          key={product.slug}
                          product={toCatalogueProduct(product)}
                          imageSizes="(min-width: 40rem) 140px, 110px"
                          variant="compact"
                        />
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </div>
          </Container>
        </Section>
      </article>

      {article.relatedArticles.length > 0 && (
        <Section
          tone="stone"
          className="article-related-section"
          aria-labelledby="related-insights-heading"
        >
          <Container>
            <div className="article-related-head">
              <p className="insights-eyebrow">CONTINUE EXPLORING</p>
              <h2 id="related-insights-heading" className="article-related-title">
                Related insights.
              </h2>
            </div>
            <div className="article-related-grid">
              {article.relatedArticles.map((related) => (
                <ArticleCard key={related.slug} article={related} />
              ))}
            </div>
          </Container>
        </Section>
      )}
    </>
  );
}
