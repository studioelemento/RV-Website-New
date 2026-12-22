import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PublicArticleSummary } from "@shared/articles";
import { articleHref, formatArticleDate } from "@/lib/article-utils";

type ArticleCardProps = {
  article: PublicArticleSummary;
  imageSizes?: string;
};

export function ArticleCard({
  article,
  imageSizes = "(min-width: 64rem) 380px, (min-width: 44rem) 46vw, 94vw",
}: ArticleCardProps) {
  const href = articleHref(article.slug);
  const publishedDate = formatArticleDate(article.publishedAt);

  return (
    <article className="article-card">
      <Link href={href} className="article-card-media-link" aria-label={`Read ${article.title}`}>
        {article.featuredImage ? (
          <Image
            src={article.featuredImage.url}
            alt={article.featuredImage.alt || article.title}
            fill
            sizes={imageSizes}
            unoptimized={article.featuredImage.url.startsWith("https:")}
          />
        ) : (
          <span className="article-card-media-fallback">{article.category.name}</span>
        )}
      </Link>

      <div className="article-card-meta">
        <span>{article.category.name}</span>
        {publishedDate && (
          <>
            <span aria-hidden="true">·</span>
            <time dateTime={article.publishedAt} className="article-card-date">
              {publishedDate}
            </time>
          </>
        )}
      </div>

      <h3 className="article-card-title">
        <Link href={href}>{article.title}</Link>
      </h3>

      <p className="article-card-excerpt">{article.excerpt}</p>

      <div className="article-card-footer">
        <Link href={href} className="article-card-read" aria-label={`Read insight: ${article.title}`}>
          Read insight <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
