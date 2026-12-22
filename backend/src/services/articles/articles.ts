import "server-only";
import { sanitizeArticleRichTextHtml } from "@shared/article-rich-text";
import {
  articleLimits,
  businessDivisionLabels,
  type BusinessDivisionKey,
  type PublicArticleCategory,
  type PublicArticleDetail,
  type PublicArticleListResponse,
  type PublicArticleMedia,
  type PublicArticleRedirectResult,
  type PublicArticleRelatedProduct,
  type PublicArticleSeo,
  type PublicArticleSummary,
} from "@shared/articles";
import type { CartDb } from "@/db/cart";
import { getPrisma } from "@/db/client";
import {
  allowPreviewArticleFixtures,
  buildPublicArticleWhere,
  publicArticleDetailInclude,
  publicArticleSummaryInclude,
  type LoadedArticleDetail,
  type LoadedArticleSummary,
} from "@/db/articles";
import type { CatalogueMediaSource } from "@/generated/prisma/client";
import { isPurchasable } from "@/services/catalogue/inventory";
import { catalogueMedia } from "@/services/catalogue/media";
import { cataloguePrice, priceText } from "@/services/catalogue/pricing";
import type { ArticleListQueryInput } from "@/validation/articles";

function resolveEditorialMediaUrl(source: CatalogueMediaSource, storageKey: string): string | null {
  const trimmed = storageKey.trim();
  if (!trimmed || trimmed.includes("..")) return null;
  if (source === "WEBSITE_PUBLIC") {
    return /^\/(?:products|home|businesses|insights|brand|company)\/[a-z0-9][a-z0-9./_-]*$/i.test(trimmed)
      ? trimmed
      : null;
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:"
      && !url.username
      && !url.password
      && !url.port
      && ["rvbrothers.in", "www.rvbrothers.in"].includes(url.hostname)
      && url.pathname.startsWith("/wp-content/uploads/")
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function mapMedia(
  media: LoadedArticleSummary["featuredMedia"],
  overrideAlt?: string | null,
  overrideCaption?: string | null,
): PublicArticleMedia | null {
  if (!media) return null;
  const url = resolveEditorialMediaUrl(media.source, media.storageKey);
  if (!url) return null;
  return {
    url,
    alt: (overrideAlt?.trim() || media.alt).trim(),
    caption: overrideCaption?.trim() || media.caption || null,
    width: media.width ?? null,
    height: media.height ?? null,
  };
}

export function isArticlePubliclyEligible(
  article: {
    status: string;
    publishedAt: Date | null;
    scheduledAt: Date | null;
    isPreviewFixture: boolean;
    category: { isActive: boolean; isPreviewFixture: boolean };
  },
  now = new Date(),
  includeFixtures = allowPreviewArticleFixtures(),
): boolean {
  if (article.status !== "PUBLISHED") return false;
  if (!article.category.isActive) return false;
  if (article.scheduledAt && article.scheduledAt > now) return false;
  if (article.publishedAt && article.publishedAt > now) return false;
  if (!includeFixtures && (article.isPreviewFixture || article.category.isPreviewFixture)) return false;
  return true;
}

export function mapPublicArticleSummary(article: LoadedArticleSummary): PublicArticleSummary {
  const effectivePublished = article.publishedAt ?? article.scheduledAt ?? article.createdAt;
  const authorAvatarUrl =
    article.author?.avatarSource && article.author.avatarKey
      ? resolveEditorialMediaUrl(article.author.avatarSource, article.author.avatarKey)
      : null;

  const division = article.businessDivision
    ? {
        key: article.businessDivision as BusinessDivisionKey,
        ...businessDivisionLabels[article.businessDivision as BusinessDivisionKey],
      }
    : null;

  return {
    slug: article.slug,
    title: article.title,
    excerpt: article.excerpt,
    featuredImage: mapMedia(article.featuredMedia, article.featuredImageAlt, article.featuredImageCaption),
    category: {
      name: article.category.name,
      slug: article.category.slug,
    },
    tags: article.tags.map((t) => ({ name: t.tag.name, slug: t.tag.slug })),
    author: article.author?.isActive
      ? {
          displayName: article.author.displayName,
          slug: article.author.slug,
          designation: article.author.designation,
          bio: article.author.bio,
          avatarUrl: authorAvatarUrl,
          avatarAlt: article.author.avatarAlt,
          isCompanyAttribution: article.author.isCompanyAttribution,
        }
      : null,
    businessDivision: division,
    isFeatured: article.isFeatured,
    showOnHomepage: article.showOnHomepage,
    publishedAt: effectivePublished.toISOString(),
    updatedAt: article.updatedAt.toISOString(),
    isPreviewFixture: article.isPreviewFixture,
  };
}

function mapRelatedProducts(article: LoadedArticleDetail, now: Date): PublicArticleRelatedProduct[] {
  const out: PublicArticleRelatedProduct[] = [];
  for (const assoc of article.relatedProducts) {
    const p = assoc.product;
    if (p.publication !== "PUBLISHED" || p.visibility !== "VISIBLE") continue;
    const media = catalogueMedia(p.images[0]);
    let lowestEffective: string | null = null;
    let anyPurchasable = false;

    for (const v of p.variants) {
      if (!v.isActive) continue;
      const offer = cataloguePrice(v, now);
      if (offer.effective && (!lowestEffective || offer.effective.lessThan(lowestEffective))) {
        lowestEffective = priceText(offer.effective);
      }
      if (isPurchasable(p, v, offer.effective)) {
        anyPurchasable = true;
      }
    }

    out.push({
      slug: p.slug,
      name: p.name,
      brandName: p.brand.isActive ? p.brand.name : null,
      imageUrl: media?.url ?? null,
      imageAlt: media?.alt ?? null,
      priceText: lowestEffective,
      purchasable: anyPurchasable,
    });
  }
  return out;
}

function mapSeo(article: LoadedArticleDetail, featuredImage: PublicArticleMedia | null): PublicArticleSeo {
  const ogMedia = mapMedia(article.ogMedia) ?? featuredImage;
  const title = article.seoTitle?.trim() || article.title;
  const description = article.seoDescription?.trim() || article.excerpt;
  return {
    title,
    description,
    canonicalUrl: article.canonicalUrl?.trim() || `/insights/${article.slug}`,
    ogTitle: article.ogTitle?.trim() || title,
    ogDescription: article.ogDescription?.trim() || description,
    ogImageUrl: ogMedia?.url ?? null,
    ogImageAlt: ogMedia?.alt ?? null,
    noIndex: article.noIndex || article.isPreviewFixture,
  };
}

export async function getRelatedArticles(
  source: LoadedArticleDetail,
  limit = 3,
  db: CartDb = getPrisma(),
  now = new Date(),
  includeFixtures = allowPreviewArticleFixtures(),
): Promise<PublicArticleSummary[]> {
  const candidates = await db.article.findMany({
    where: {
      AND: [
        buildPublicArticleWhere(now, undefined, includeFixtures),
        { id: { not: source.id } },
      ],
    },
    include: publicArticleSummaryInclude,
    orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
    take: 30,
  });

  const sourceTagSlugs = new Set(source.tags.map((t) => t.tag.slug));

  const scored = candidates
    .map((c) => {
      let score = 0;
      if (c.category.slug === source.category.slug) score += 3;
      if (source.businessDivision && c.businessDivision === source.businessDivision) score += 2;
      for (const t of c.tags) {
        if (sourceTagSlugs.has(t.tag.slug)) score += 1;
      }
      return { article: c, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aTime = (a.article.publishedAt ?? a.article.createdAt).getTime();
      const bTime = (b.article.publishedAt ?? b.article.createdAt).getTime();
      if (bTime !== aTime) return bTime - aTime;
      return a.article.id.localeCompare(b.article.id);
    })
    .slice(0, limit);

  return scored.map((entry) => mapPublicArticleSummary(entry.article));
}

export async function listPublicArticles(
  query: ArticleListQueryInput,
  db: CartDb = getPrisma(),
  now = new Date(),
  includeFixtures = allowPreviewArticleFixtures(),
): Promise<PublicArticleListResponse> {
  const where = buildPublicArticleWhere(now, query, includeFixtures);
  const skip = (query.page - 1) * query.limit;

  const [total, rows] = await Promise.all([
    db.article.count({ where }),
    db.article.findMany({
      where,
      include: publicArticleSummaryInclude,
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items: rows.map(mapPublicArticleSummary),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
    filters: {
      category: query.category,
      tag: query.tag,
      business: query.business,
      featured: query.featured,
      search: query.search,
    },
  };
}

export async function getPublicArticleBySlug(
  slug: string,
  db: CartDb = getPrisma(),
  now = new Date(),
  includeFixtures = allowPreviewArticleFixtures(),
): Promise<PublicArticleDetail | PublicArticleRedirectResult | null> {
  const row = await db.article.findUnique({
    where: { slug },
    include: publicArticleDetailInclude,
  });

  if (row) {
    if (!isArticlePubliclyEligible(row, now, includeFixtures)) return null;
    const summary = mapPublicArticleSummary(row);
    const relatedArticles = await getRelatedArticles(row, 3, db, now, includeFixtures);
    return {
      ...summary,
      contentHtml: sanitizeArticleRichTextHtml(row.contentHtml),
      legacyUrl: row.legacyUrl,
      seo: mapSeo(row, summary.featuredImage),
      relatedProducts: mapRelatedProducts(row, now),
      relatedArticles,
    };
  }

  // Check historical slug redirects ONLY when target article is currently publicly eligible
  const hist = await db.articleSlugHistory.findUnique({
    where: { oldSlug: slug },
    include: {
      article: {
        select: {
          slug: true,
          status: true,
          publishedAt: true,
          scheduledAt: true,
          isPreviewFixture: true,
          category: { select: { isActive: true, isPreviewFixture: true } },
        },
      },
    },
  });

  if (!hist || !isArticlePubliclyEligible(hist.article, now, includeFixtures)) {
    return null;
  }
  if (hist.article.slug === slug) return null;

  return {
    redirect: true,
    targetSlug: hist.article.slug,
  };
}

export async function getFeaturedArticles(
  limit: number = articleLimits.featuredLimitDefault,
  db: CartDb = getPrisma(),
  now = new Date(),
  includeFixtures = allowPreviewArticleFixtures(),
): Promise<{ items: PublicArticleSummary[] }> {
  const rows = await db.article.findMany({
    where: buildPublicArticleWhere(now, { featured: true }, includeFixtures),
    include: publicArticleSummaryInclude,
    orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
    take: limit,
  });
  return { items: rows.map(mapPublicArticleSummary) };
}

export async function getHomepageArticles(
  limit: number = articleLimits.homepageLimitDefault,
  db: CartDb = getPrisma(),
  now = new Date(),
  includeFixtures = allowPreviewArticleFixtures(),
): Promise<{ items: PublicArticleSummary[] }> {
  const explicit = await db.article.findMany({
    where: {
      AND: [
        buildPublicArticleWhere(now, undefined, includeFixtures),
        { showOnHomepage: true },
      ],
    },
    include: publicArticleSummaryInclude,
    orderBy: [{ homepagePriority: "asc" }, { publishedAt: "desc" }, { id: "asc" }],
    take: limit,
  });

  if (explicit.length >= limit) {
    return { items: explicit.map(mapPublicArticleSummary) };
  }

  const fallback = await db.article.findMany({
    where: {
      AND: [
        buildPublicArticleWhere(now, undefined, includeFixtures),
        { id: { notIn: explicit.map((a) => a.id) } },
      ],
    },
    include: publicArticleSummaryInclude,
    orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
    take: limit - explicit.length,
  });

  return { items: [...explicit, ...fallback].map(mapPublicArticleSummary) };
}

export async function listPublicArticleCategories(
  db: CartDb = getPrisma(),
  now = new Date(),
  includeFixtures = allowPreviewArticleFixtures(),
): Promise<{ items: PublicArticleCategory[] }> {
  const categories = await db.articleCategory.findMany({
    where: {
      isActive: true,
      ...(includeFixtures ? {} : { isPreviewFixture: false }),
    },
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: {
          articles: {
            where: buildPublicArticleWhere(now, undefined, includeFixtures),
          },
        },
      },
    },
  });

  return {
    items: categories.map((c) => ({
      name: c.name,
      slug: c.slug,
      description: c.description,
      displayOrder: c.displayOrder,
      articleCount: c._count.articles,
    })),
  };
}
