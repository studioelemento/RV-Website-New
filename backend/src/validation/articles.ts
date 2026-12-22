import "server-only";
import {
  articlePlainTextLength,
  safeArticleHref,
  sanitizeArticleRichTextHtml,
} from "@shared/article-rich-text";
import {
  articleLimits,
  isReservedArticleSlug,
  normalizeArticleSlug,
  type BusinessDivisionKey,
} from "@shared/articles";

const allowedBusinessDivisions = new Set<BusinessDivisionKey>([
  "INDUSTRIAL_FASTENERS_BEARINGS",
  "EDUCATIONAL_TOYS",
  "FMCG_HEALTH_ESSENTIALS",
]);

const allowedListParams = new Set(["page", "limit", "category", "tag", "business", "featured", "search"]);

function singleParam(params: URLSearchParams, name: string): string | null | undefined {
  const all = params.getAll(name);
  if (all.length === 0) return undefined;
  if (all.length > 1) return null;
  return all[0];
}

export type ArticleListQueryInput = {
  page: number;
  limit: number;
  category: string | null;
  tag: string | null;
  business: BusinessDivisionKey | null;
  featured: boolean | null;
  search: string | null;
};

export function parseArticleListQuery(params: URLSearchParams): ArticleListQueryInput | null {
  for (const key of params.keys()) {
    if (!allowedListParams.has(key)) return null;
  }

  const pageRaw = singleParam(params, "page");
  if (pageRaw === null) return null;
  let page = 1;
  if (pageRaw !== undefined) {
    if (!/^[1-9]\d{0,3}$/.test(pageRaw)) return null;
    page = Number(pageRaw);
  }

  const limitRaw = singleParam(params, "limit");
  if (limitRaw === null) return null;
  let limit: number = articleLimits.pageLimitDefault;
  if (limitRaw !== undefined) {
    if (!/^[1-9]\d{0,2}$/.test(limitRaw)) return null;
    limit = Math.min(Number(limitRaw), articleLimits.pageLimitMax);
  }

  const categoryRaw = singleParam(params, "category");
  if (categoryRaw === null) return null;
  let category: string | null = null;
  if (categoryRaw !== undefined && categoryRaw.trim() !== "") {
    const norm = normalizeArticleSlug(categoryRaw);
    if (!norm || norm.length > 120) return null;
    category = norm;
  }

  const tagRaw = singleParam(params, "tag");
  if (tagRaw === null) return null;
  let tag: string | null = null;
  if (tagRaw !== undefined && tagRaw.trim() !== "") {
    const norm = normalizeArticleSlug(tagRaw);
    if (!norm || norm.length > 80) return null;
    tag = norm;
  }

  const bizRaw = singleParam(params, "business");
  if (bizRaw === null) return null;
  let business: BusinessDivisionKey | null = null;
  if (bizRaw !== undefined && bizRaw.trim() !== "") {
    const upper = bizRaw.trim().toUpperCase() as BusinessDivisionKey;
    if (!allowedBusinessDivisions.has(upper)) return null;
    business = upper;
  }

  const featRaw = singleParam(params, "featured");
  if (featRaw === null) return null;
  let featured: boolean | null = null;
  if (featRaw !== undefined) {
    if (featRaw === "true") featured = true;
    else if (featRaw === "false") featured = false;
    else return null;
  }

  const searchRaw = singleParam(params, "search");
  if (searchRaw === null) return null;
  let search: string | null = null;
  if (searchRaw !== undefined) {
    const trimmed = searchRaw.trim().replace(/\s+/g, " ");
    if (trimmed.length > articleLimits.searchMax) return null;
    if (trimmed.length > 0) search = trimmed;
  }

  return { page, limit, category, tag, business, featured, search };
}

export function parseArticleLimitQuery(params: URLSearchParams, defaultLimit: number, maxLimit: number): number | null {
  for (const key of params.keys()) {
    if (key !== "limit") return null;
  }
  const raw = singleParam(params, "limit");
  if (raw === null) return null;
  if (raw === undefined) return defaultLimit;
  if (!/^[1-9]\d{0,2}$/.test(raw)) return null;
  return Math.min(Number(raw), maxLimit);
}

export function parseArticleSlugParam(raw: string): string | null {
  const norm = normalizeArticleSlug(raw);
  if (!norm || norm.length < articleLimits.slugMin || norm.length > articleLimits.slugMax) return null;
  if (norm !== raw.trim().toLowerCase()) return null;
  return norm;
}

export type EditorialArticleValidationInput = {
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  categoryId: string;
  featuredMediaId?: string | null;
  featuredImageAlt?: string | null;
  publishedAt?: Date | null;
  scheduledAt?: Date | null;
  canonicalUrl?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  relatedProductIds?: string[];
};

export function validateArticleEditorialInput(
  input: EditorialArticleValidationInput,
): { ok: true; sanitizedHtml: string; normalizedSlug: string } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  if (title.length < articleLimits.titleMin || title.length > articleLimits.titleMax) {
    errors.title = `Title must be between ${articleLimits.titleMin} and ${articleLimits.titleMax} characters.`;
  }

  const normalizedSlug = normalizeArticleSlug(input.slug);
  if (normalizedSlug.length < articleLimits.slugMin || normalizedSlug.length > articleLimits.slugMax) {
    errors.slug = `Slug must be between ${articleLimits.slugMin} and ${articleLimits.slugMax} characters.`;
  } else if (isReservedArticleSlug(normalizedSlug)) {
    errors.slug = `Slug "${normalizedSlug}" is reserved and cannot be used for an article.`;
  }

  const excerpt = input.excerpt.trim();
  if (excerpt.length < articleLimits.excerptMin || excerpt.length > articleLimits.excerptMax) {
    errors.excerpt = `Excerpt must be between ${articleLimits.excerptMin} and ${articleLimits.excerptMax} characters.`;
  }

  if (input.contentHtml.length > articleLimits.contentHtmlMax) {
    errors.contentHtml = "Article body exceeds maximum allowed length.";
  }

  const sanitizedHtml = sanitizeArticleRichTextHtml(input.contentHtml);
  if (input.status === "PUBLISHED" && articlePlainTextLength(sanitizedHtml) < articleLimits.contentPlainMin) {
    errors.contentHtml = `Published articles require at least ${articleLimits.contentPlainMin} characters of valid editorial body text.`;
  }

  if (!input.categoryId?.trim()) {
    errors.categoryId = "Article category is required.";
  }

  if (input.featuredMediaId && (!input.featuredImageAlt || !input.featuredImageAlt.trim())) {
    errors.featuredImageAlt = "Alt text is required when a featured image is attached.";
  }

  if (input.canonicalUrl) {
    const safeCanonical = safeArticleHref(input.canonicalUrl);
    if (!safeCanonical) {
      errors.canonicalUrl = "Canonical URL must use a safe https://, http://, or root-relative / path.";
    }
  }

  if (input.seoTitle && input.seoTitle.trim().length > 160) {
    errors.seoTitle = "SEO title cannot exceed 160 characters.";
  }
  if (input.seoDescription && input.seoDescription.trim().length > 320) {
    errors.seoDescription = "SEO meta description cannot exceed 320 characters.";
  }

  if (input.scheduledAt && input.publishedAt && input.scheduledAt > input.publishedAt && input.status === "PUBLISHED") {
    // Valid future schedule; publication eligibility checks scheduledAt <= now
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, sanitizedHtml, normalizedSlug };
}
