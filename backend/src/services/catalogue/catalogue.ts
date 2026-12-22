import {
  catalogueBrands, catalogueCategories, catalogueFallbackRelated, cataloguePage,
  catalogueProduct, catalogueProductId, catalogueRatings, catalogueReviews,
  catalogueVerifiedPurchaseEmails,
} from "@/db/catalogue";
import { getPrisma } from "@/db/client";
import { catalogueRating } from "./rating";
import { publicProductDetail, publicProductSummary, publicReview } from "./public-response";
import type { CatalogueDb } from "@/db/catalogue";
import type { Pagination, productQuery, reviewQuery } from "@/validation/catalogue";

export async function resolveCatalogueProductRedirect(slug: string, db = getPrisma()): Promise<string | null> {
  const row = await db.productSlugHistory.findUnique({
    where: { oldSlug: slug },
    select: {
      product: {
        select: { slug: true, publication: true, visibility: true },
      },
    },
  });
  if (!row || row.product.publication !== "PUBLISHED" || row.product.visibility !== "VISIBLE") {
    return null;
  }
  return row.product.slug;
}

function pagination(query: Pagination, total: number) {
  return { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) };
}

export async function listCatalogue(query: NonNullable<ReturnType<typeof productQuery>>, db?: CatalogueDb) {
  const now = new Date();
  const [products, total] = await cataloguePage(query, db);
  const ratings = await catalogueRatings(products.map(({ id }) => id), db);
  return {
    items: products.map(product => publicProductSummary(product, catalogueRating(ratings.get(product.id) ?? []), now)),
    pagination: pagination(query, total),
  };
}

export async function getCatalogueProduct(slug: string, db?: CatalogueDb) {
  const product = await catalogueProduct(slug, db);
  if (!product) return null;
  const now = new Date();
  const explicitRelated = product.related.map(({ relatedProduct }) => relatedProduct).filter(item => item.id !== product.id);
  const fallbackRelated = explicitRelated.length < 4
    ? await catalogueFallbackRelated(
        product.id,
        explicitRelated.map(item => item.id),
        product.categories.map(({ category }) => category.slug),
        4 - explicitRelated.length,
        db,
      )
    : [];
  const relatedProducts = [...explicitRelated, ...fallbackRelated].slice(0, 4);
  const ratings = await catalogueRatings([product.id, ...relatedProducts.map(item => item.id)], db);
  return publicProductDetail(
    product,
    catalogueRating(ratings.get(product.id) ?? []),
    relatedProducts.map(item => publicProductSummary(item, catalogueRating(ratings.get(item.id) ?? []), now)),
    now,
  );
}

export async function listCatalogueReviews(slug: string, query: NonNullable<ReturnType<typeof reviewQuery>>, db?: CatalogueDb) {
  const product = await catalogueProductId(slug, db);
  if (!product) return null;
  const [reviews, ratings] = await Promise.all([catalogueReviews(product.id, query, db), catalogueRatings([product.id], db)]);
  const emails = reviews.map((r) => r.email).filter((e): e is string => Boolean(e));
  const verifiedEmails = await catalogueVerifiedPurchaseEmails(product.id, emails, db);
  const rating = catalogueRating(ratings.get(product.id) ?? []);
  return {
    items: reviews.map((review) =>
      publicReview(
        review,
        Boolean(review.email && verifiedEmails.has(review.email.trim().toLowerCase())),
      ),
    ),
    rating,
    pagination: pagination(query, rating.count),
  };
}

export async function listCatalogueBrands(query: Pagination) {
  const [items, total] = await catalogueBrands(query);
  return { items, pagination: pagination(query, total) };
}

export async function listCatalogueCategories(query: Pagination) {
  const [rows, total] = await catalogueCategories(query);
  return {
    items: rows.map(({ name, slug, parent }) => ({ name, slug, parentSlug: parent?.isActive ? parent.slug : null })),
    pagination: pagination(query, total),
  };
}
