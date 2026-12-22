export type BusinessDivisionKey =
  | "INDUSTRIAL_FASTENERS_BEARINGS"
  | "EDUCATIONAL_TOYS"
  | "FMCG_HEALTH_ESSENTIALS";

export const businessDivisionLabels: Record<BusinessDivisionKey, { name: string; href: string }> = {
  INDUSTRIAL_FASTENERS_BEARINGS: {
    name: "Industrial Fasteners & Bearings",
    href: "/businesses/industrial-fasteners-bearings",
  },
  EDUCATIONAL_TOYS: {
    name: "Educational Toys",
    href: "/businesses/educational-toys",
  },
  FMCG_HEALTH_ESSENTIALS: {
    name: "FMCG & Health Essentials",
    href: "/businesses/fmcg-health-essentials",
  },
};

export const articleLimits = {
  titleMin: 5,
  titleMax: 220,
  slugMin: 3,
  slugMax: 190,
  excerptMin: 15,
  excerptMax: 600,
  contentPlainMin: 40,
  contentHtmlMax: 120_000,
  searchMax: 80,
  pageLimitDefault: 9,
  pageLimitMax: 24,
  homepageLimitDefault: 3,
  featuredLimitDefault: 6,
} as const;

export const reservedArticleSlugs = new Set([
  "featured",
  "homepage",
  "categories",
  "tags",
  "search",
  "page",
  "admin",
  "api",
  "feed",
  "rss",
  "sitemap",
]);

export function normalizeArticleSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isReservedArticleSlug(slug: string): boolean {
  return reservedArticleSlugs.has(slug.trim().toLowerCase());
}

export type PublicArticleMedia = {
  url: string;
  alt: string;
  caption: string | null;
  width: number | null;
  height: number | null;
};

export type PublicArticleAuthor = {
  displayName: string;
  slug: string;
  designation: string | null;
  bio: string | null;
  avatarUrl: string | null;
  avatarAlt: string | null;
  isCompanyAttribution: boolean;
};

export type PublicArticleCategory = {
  name: string;
  slug: string;
  description: string | null;
  displayOrder: number;
  articleCount?: number;
};

export type PublicArticleTag = {
  name: string;
  slug: string;
};

export type PublicArticleRelatedProduct = {
  slug: string;
  name: string;
  brandName: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  priceText: string | null;
  purchasable: boolean;
};

export type PublicArticleSeo = {
  title: string;
  description: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string | null;
  ogImageAlt: string | null;
  noIndex: boolean;
};

export type PublicArticleSummary = {
  slug: string;
  title: string;
  excerpt: string;
  featuredImage: PublicArticleMedia | null;
  category: { name: string; slug: string };
  tags: PublicArticleTag[];
  author: PublicArticleAuthor | null;
  businessDivision: { key: BusinessDivisionKey; name: string; href: string } | null;
  isFeatured: boolean;
  showOnHomepage: boolean;
  publishedAt: string;
  updatedAt: string;
  isPreviewFixture: boolean;
};

export type PublicArticleDetail = PublicArticleSummary & {
  contentHtml: string;
  legacyUrl: string | null;
  seo: PublicArticleSeo;
  relatedProducts: PublicArticleRelatedProduct[];
  relatedArticles: PublicArticleSummary[];
};

export type PublicArticleRedirectResult = {
  redirect: true;
  targetSlug: string;
};

export type PublicArticleListResponse = {
  items: PublicArticleSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    category: string | null;
    tag: string | null;
    business: BusinessDivisionKey | null;
    featured: boolean | null;
    search: string | null;
  };
};
