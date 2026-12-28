import "server-only";
import { publicSiteEnabled } from "@shared/production-features";
import { cache } from "react";
import {
  articleLimits,
  type BusinessDivisionKey,
  type PublicArticleCategory,
  type PublicArticleDetail,
  type PublicArticleListResponse,
  type PublicArticleSummary,
} from "@shared/articles";
import { apiGetResult } from "./api";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function insightsFunctionalityEnabled(): boolean {
  return publicSiteEnabled() || process.env.NODE_ENV === "development"
    || (process.env.ENABLE_SITE_PREVIEW !== "false" && process.env.ENABLE_INSIGHTS_PREVIEW !== "false");
}

export function isValidArticleSlug(slug: string): boolean {
  return slug.length >= articleLimits.slugMin && slug.length <= articleLimits.slugMax && slugPattern.test(slug);
}

export type ArticleCategoriesResult =
  | { status: "ok"; categories: PublicArticleCategory[] }
  | { status: "unavailable" };

export const getArticleCategories = cache(async (): Promise<ArticleCategoriesResult> => {
  if (!insightsFunctionalityEnabled()) return { status: "unavailable" };
  const result = await apiGetResult("/api/v1/article-categories");
  if (!result.ok) return { status: "unavailable" };
  const payload = result.data as { ok?: boolean; data?: { items?: PublicArticleCategory[] } };
  if (payload?.ok !== true || !Array.isArray(payload.data?.items)) {
    return { status: "unavailable" };
  }
  return { status: "ok", categories: payload.data.items };
});

export type ArticlesListResult =
  | { status: "ok"; data: PublicArticleListResponse }
  | { status: "unavailable" };

export type ArticlesListParams = {
  category?: string | null;
  tag?: string | null;
  business?: BusinessDivisionKey | null;
  featured?: boolean | null;
  search?: string | null;
  page?: number;
  limit?: number;
};

export async function getArticlesList(params: ArticlesListParams = {}): Promise<ArticlesListResult> {
  if (!insightsFunctionalityEnabled()) return { status: "unavailable" };
  const qs = new URLSearchParams();
  if (params.category) qs.set("category", params.category);
  if (params.tag) qs.set("tag", params.tag);
  if (params.business) qs.set("business", params.business);
  if (typeof params.featured === "boolean") qs.set("featured", String(params.featured));
  if (params.search) qs.set("search", params.search);
  if (params.page && params.page > 1) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));

  const query = qs.toString();
  const path = `/api/v1/articles${query ? `?${query}` : ""}` as `/api/v1/${string}`;
  const result = await apiGetResult(path);
  if (!result.ok) return { status: "unavailable" };

  const payload = result.data as { ok?: boolean; data?: PublicArticleListResponse };
  if (payload?.ok !== true || !payload.data || !Array.isArray(payload.data.items) || !payload.data.pagination) {
    return { status: "unavailable" };
  }
  return { status: "ok", data: payload.data };
}

export type ArticleCollectionResult =
  | { status: "ok"; items: PublicArticleSummary[] }
  | { status: "unavailable" };

export const getFeaturedArticles = cache(async (limit = 1): Promise<ArticleCollectionResult> => {
  if (!insightsFunctionalityEnabled()) return { status: "unavailable" };
  const result = await apiGetResult(`/api/v1/articles/featured?limit=${limit}`);
  if (!result.ok) return { status: "unavailable" };
  const payload = result.data as { ok?: boolean; data?: { items?: PublicArticleSummary[] } };
  if (payload?.ok !== true || !Array.isArray(payload.data?.items)) {
    return { status: "unavailable" };
  }
  return { status: "ok", items: payload.data.items };
});

export const getHomepageArticles = cache(async (limit = articleLimits.homepageLimitDefault): Promise<ArticleCollectionResult> => {
  if (!insightsFunctionalityEnabled()) return { status: "unavailable" };
  const result = await apiGetResult(`/api/v1/articles/homepage?limit=${limit}`);
  if (!result.ok) return { status: "unavailable" };
  const payload = result.data as { ok?: boolean; data?: { items?: PublicArticleSummary[] } };
  if (payload?.ok !== true || !Array.isArray(payload.data?.items)) {
    return { status: "unavailable" };
  }
  return { status: "ok", items: payload.data.items };
});

export type ArticleDetailResult =
  | { status: "ok"; article: PublicArticleDetail }
  | { status: "redirect"; targetSlug: string }
  | { status: "not_found" }
  | { status: "unavailable" };

export const getArticleBySlug = cache(async (slug: string): Promise<ArticleDetailResult> => {
  if (!insightsFunctionalityEnabled()) return { status: "not_found" };
  if (!isValidArticleSlug(slug)) return { status: "not_found" };
  const result = await apiGetResult(`/api/v1/articles/${encodeURIComponent(slug)}`);
  if (!result.ok) {
    return result.status === 404 ? { status: "not_found" } : { status: "unavailable" };
  }
  const payload = result.data as {
    ok?: boolean;
    data?: PublicArticleDetail | { redirect: true; targetSlug: string };
  };
  if (payload?.ok !== true || !payload.data) {
    return { status: "unavailable" };
  }
  if ("redirect" in payload.data && payload.data.redirect === true && typeof payload.data.targetSlug === "string") {
    return { status: "redirect", targetSlug: payload.data.targetSlug };
  }
  const detail = payload.data as PublicArticleDetail;
  if (typeof detail.slug !== "string" || typeof detail.contentHtml !== "string") {
    return { status: "unavailable" };
  }
  return { status: "ok", article: detail };
});
