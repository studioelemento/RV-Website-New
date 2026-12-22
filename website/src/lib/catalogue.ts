import "server-only";
import { cache } from "react";
import { apiGet, apiGetResult } from "./api";
import type { Catalogue, CatalogueProduct, CatalogueProductDetail, CatalogueReviewsPage } from "./catalogue-product";

type ProductPage = { items: CatalogueProduct[]; pagination: { totalPages: number } };

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidProductSlug(slug: string) {
  return slug.length > 0 && slug.length <= 160 && slugPattern.test(slug);
}

async function fetchPage(page: number): Promise<ProductPage> {
  const result = await apiGet(`/api/v1/products?sort=name-asc&limit=50&page=${page}`) as { ok?: boolean; data?: ProductPage };
  if (result?.ok !== true || !Array.isArray(result.data?.items) ||
      !Number.isInteger(result.data.pagination?.totalPages)) throw new Error("Invalid catalogue response");
  return result.data;
}

// The layout and active page share the same request-time snapshot.
export const getCatalogue = cache(async (): Promise<Catalogue> => {
  try {
    const first = await fetchPage(1);
    const products = [...first.items];
    for (let page = 2; page <= Math.min(first.pagination.totalPages, 500); page++) {
      products.push(...(await fetchPage(page)).items);
    }
    return { available: true, products };
  } catch {
    return { available: false };
  }
});

export type ProductDetailResult =
  | { status: "ok"; product: CatalogueProductDetail }
  | { status: "redirect"; slug: string }
  | { status: "not_found" }
  | { status: "unavailable" };

export const getCatalogueProduct = cache(async (slug: string): Promise<ProductDetailResult> => {
  if (!isValidProductSlug(slug)) return { status: "not_found" };
  const result = await apiGetResult(`/api/v1/products/${encodeURIComponent(slug)}`);
  if (!result.ok) {
    return result.status === 404 ? { status: "not_found" } : { status: "unavailable" };
  }
  const payload = result.data as {
    ok?: boolean;
    data?: CatalogueProductDetail | { redirectToSlug?: string };
  };
  if (payload?.ok === true && payload.data && "redirectToSlug" in payload.data && typeof payload.data.redirectToSlug === "string") {
    return { status: "redirect", slug: payload.data.redirectToSlug };
  }
  const prod = payload?.data as CatalogueProductDetail | undefined;
  if (payload?.ok !== true || !prod || typeof prod.slug !== "string" || !Array.isArray(prod.variants)) {
    return { status: "unavailable" };
  }
  return { status: "ok", product: prod };
});

export async function getCatalogueProductPreview(
  token: string,
): Promise<{ status: "ok"; product: CatalogueProductDetail } | { status: "not_found" }> {
  if (!/^[a-f0-9]{64}$/i.test(token)) return { status: "not_found" };
  const result = await apiGetResult(`/api/v1/products/preview/${encodeURIComponent(token)}`);
  if (!result.ok) return { status: "not_found" };
  const payload = result.data as { ok?: boolean; data?: CatalogueProductDetail };
  if (payload?.ok !== true || !payload.data || typeof payload.data.name !== "string") {
    return { status: "not_found" };
  }
  return { status: "ok", product: payload.data };
}

export type ProductReviewsResult =
  | { status: "ok"; reviews: CatalogueReviewsPage }
  | { status: "unavailable" };

export async function getCatalogueReviews(
  slug: string,
  page = 1,
  limit = 6,
  sort: "newest" | "oldest" | "highest" | "lowest" = "newest",
): Promise<ProductReviewsResult> {
  if (!isValidProductSlug(slug)) return { status: "unavailable" };
  const result = await apiGetResult(
    `/api/v1/products/${encodeURIComponent(slug)}/reviews?page=${page}&limit=${limit}&sort=${sort}`,
  );
  if (!result.ok) return { status: "unavailable" };
  const payload = result.data as { ok?: boolean; data?: CatalogueReviewsPage };
  if (payload?.ok !== true || !payload.data || !Array.isArray(payload.data.items)) {
    return { status: "unavailable" };
  }
  return { status: "ok", reviews: payload.data };
}

export function temporaryProductDestination(product: CatalogueProduct) {
  if (product.legacyProductUrl) {
    try {
      const url = new URL(product.legacyProductUrl);
      if (url.origin === "https://rvbrothers.in" && !url.username && !url.password &&
          /^\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(url.pathname) && !url.search && !url.hash) return url.href;
    } catch {
      // A product can be published before a legacy destination is assigned.
    }
  }
  return product.categories.some(category => category.slug === "fmcg")
    ? "/businesses/fmcg-health-essentials#products"
    : "/#products";
}
