import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArticleDetailView } from "@/components/insights/article-detail-view";
import { Container, Section } from "@/components/ui/layout";
import { articleHref } from "@/lib/article-utils";
import { getArticleBySlug, insightsFunctionalityEnabled } from "@/lib/articles";
import { requireSitePreview } from "@/lib/preview";

type ArticlePageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  if (!insightsFunctionalityEnabled()) {
    return { robots: { index: false, follow: false } };
  }
  const { slug } = await params;
  const result = await getArticleBySlug(slug);
  if (result.status !== "ok") {
    return { robots: { index: false, follow: false } };
  }

  const { article } = result;
  const previewNoIndex = process.env.NODE_ENV !== "production" || process.env.ENABLE_SITE_PREVIEW === "true";
  const indexable = !previewNoIndex && !article.seo.noIndex && !article.isPreviewFixture;

  return {
    title: article.seo.title,
    description: article.seo.description,
    alternates: { canonical: article.seo.canonicalUrl },
    robots: {
      index: indexable,
      follow: indexable,
    },
    openGraph: {
      title: article.seo.ogTitle,
      description: article.seo.ogDescription,
      type: "article",
      locale: "en_IN",
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      url: article.seo.canonicalUrl,
      images: article.seo.ogImageUrl
        ? [{ url: article.seo.ogImageUrl, alt: article.seo.ogImageAlt ?? article.title }]
        : undefined,
    },
  };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  await requireSitePreview();
  if (!insightsFunctionalityEnabled()) {
    notFound();
  }

  const { slug } = await params;
  const result = await getArticleBySlug(slug);

  if (result.status === "redirect") {
    permanentRedirect(articleHref(result.targetSlug));
  }
  if (result.status === "not_found") {
    notFound();
  }
  if (result.status === "unavailable") {
    return (
      <Section tone="stone">
        <Container>
          <div className="insights-state-panel" role="status">
            <h1>Article temporarily unavailable</h1>
            <p>
              We could not retrieve this article right now. Please try again or return to Insights.
            </p>
            <div className="insights-state-actions">
              <Link href="/insights" className="rv-button rv-button--primary">
                Back to Insights
              </Link>
            </div>
          </div>
        </Container>
      </Section>
    );
  }

  const { article } = result;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.excerpt,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    mainEntityOfPage: article.seo.canonicalUrl,
    ...(article.featuredImage ? { image: [article.featuredImage.url] } : {}),
    ...(article.author
      ? {
          author: {
            "@type": article.author.isCompanyAttribution ? "Organization" : "Person",
            name: article.author.displayName,
          },
        }
      : {}),
    publisher: {
      "@type": "Organization",
      name: "RV Brothers Business Consortium",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <ArticleDetailView article={article} />
    </>
  );
}
