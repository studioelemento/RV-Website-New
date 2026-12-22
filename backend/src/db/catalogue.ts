import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { approvedReview } from "@/services/catalogue/rating";
import type { Pagination, ProductSort, ReviewSort } from "@/validation/catalogue";

export const publicProducts = { publication: "PUBLISHED", visibility: "VISIBLE" } as const;
const mediaSelect = { source: true, storageKey: true, alt: true } as const;
const publicBrand = { name: true, slug: true, isActive: true } as const;

const variantSummary = {
  sku: true, isActive: true, regularPrice: true, salePrice: true, saleStartsAt: true, saleEndsAt: true,
  manageStock: true, allowBackorders: true, stockQuantity: true, maxOrderQuantity: true,
  weightGrams: true, lengthMm: true, widthMm: true, heightMm: true,
} as const;

const summarySelect = {
  id: true, name: true, slug: true, type: true, shortDescription: true, packageInformation: true, sourceUrl: true,
  isFeatured: true, purchaseEnabled: true, hsnCode: true, gstRate: true,
  brand: { select: publicBrand },
  categories: {
    where: { category: { isActive: true } },
    orderBy: { category: { name: "asc" } },
    select: { category: { select: { name: true, slug: true } } },
  },
  images: { orderBy: { position: "asc" }, take: 1, select: mediaSelect },
  variants: { where: { isActive: true }, orderBy: { sku: "asc" }, select: variantSummary },
} satisfies Prisma.ProductSelect;

const detailSelect = {
  ...summarySelect,
  shortDescriptionItems: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { content: true } },
  description: true, ingredients: true, usageInstructions: true, storageInstructions: true,
  images: { orderBy: { position: "asc" }, select: mediaSelect },
  attributes: {
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: {
      key: true, name: true,
      values: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { key: true, label: true } },
    },
  },
  variants: {
    ...summarySelect.variants,
    select: {
      ...variantSummary,
      image: { select: mediaSelect },
      selections: {
        orderBy: [{ value: { attribute: { position: "asc" } } }, { attributeId: "asc" }],
        select: { value: { select: { label: true, key: true, attribute: { select: { name: true, key: true } } } } },
      },
    },
  },
  specifications: { orderBy: [{ position: "asc" }, { label: "asc" }], select: { label: true, value: true } },
  seo: {
    select: {
      title: true, description: true, focusKeyword: true, canonicalUrl: true,
      openGraphTitle: true, openGraphDescription: true, openGraphImage: { select: mediaSelect }, indexable: true,
    },
  },
  supportingContent: {
    select: {
      enabled: true, imageSource: true, imageKey: true, imageAlt: true, heading: true, description: true,
      image: { select: mediaSelect },
    },
  },
  related: {
    where: { relatedProduct: publicProducts },
    orderBy: [{ position: "asc" }, { relatedProductId: "asc" }],
    take: 4,
    select: { relatedProduct: { select: summarySelect } },
  },
} satisfies Prisma.ProductSelect;

export type ProductSummary = Prisma.ProductGetPayload<{ select: typeof summarySelect }>;
export type ProductDetail = Prisma.ProductGetPayload<{ select: typeof detailSelect }>;

const publicReviewSelect = {
  id: true, email: true,
  displayName: true, rating: true, title: true, body: true, originalPublishedAt: true, createdAt: true,
  images: { orderBy: { position: "asc" }, select: mediaSelect },
  replies: {
    where: { visible: true }, orderBy: [{ publishedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { authorName: true, body: true, originalPublishedAt: true, publishedAt: true, createdAt: true },
  },
} satisfies Prisma.ProductReviewSelect;

export type PublicReview = Prisma.ProductReviewGetPayload<{ select: typeof publicReviewSelect }>;
export type CatalogueDb = Omit<Prisma.TransactionClient, "$connect">;

const sortProducts: Record<ProductSort, Prisma.ProductOrderByWithRelationInput[]> = {
  newest: [{ createdAt: "desc" }, { id: "desc" }],
  "name-asc": [{ name: "asc" }, { id: "asc" }],
  "name-desc": [{ name: "desc" }, { id: "desc" }],
};
const sortReviews: Record<ReviewSort, Prisma.ProductReviewOrderByWithRelationInput[]> = {
  newest: [{ createdAt: "desc" }, { id: "desc" }],
  oldest: [{ createdAt: "asc" }, { id: "asc" }],
  highest: [{ rating: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  lowest: [{ rating: "asc" }, { createdAt: "desc" }, { id: "desc" }],
};

type ProductFilters = Pagination & {
  sort: ProductSort;
  brand: string | null;
  category: string | null;
  featured?: boolean;
  search: string | null;
};

export function cataloguePage(filters: ProductFilters, db: CatalogueDb = getPrisma()) {
  const { brand, category, featured, search, sort, skip, limit } = filters;
  // Prisma binds values; escape the MySQL LIKE metacharacters for literal search.
  const query = search?.replace(/[\\%_]/g, "\\$&");
  const where: Prisma.ProductWhereInput = {
    ...publicProducts,
    ...(brand && { brand: { slug: brand, isActive: true } }),
    ...(category && { categories: { some: { category: { slug: category, isActive: true } } } }),
    isFeatured: featured,
    ...(query && {
      OR: [
        { name: { contains: query } },
        { shortDescription: { contains: query } },
        { shortDescriptionItems: { some: { content: { contains: query } } } },
      ],
    }),
  };
  const orderBy = featured
    ? [{ featuredOrder: "asc" as const }, ...sortProducts[sort]]
    : sortProducts[sort];
  return Promise.all([
    db.product.findMany({ where, orderBy, skip, take: limit, select: summarySelect }),
    db.product.count({ where }),
  ]);
}

export function catalogueProduct(slug: string, db: CatalogueDb = getPrisma()) {
  return db.product.findUnique({ where: { slug, ...publicProducts }, select: detailSelect });
}

export async function catalogueFallbackRelated(
  productId: string,
  excludeIds: readonly string[],
  categorySlugs: readonly string[],
  limit: number,
  db: CatalogueDb = getPrisma(),
): Promise<ProductSummary[]> {
  if (limit <= 0) return [];
  const excluded = [productId, ...excludeIds];
  const sameCategory = categorySlugs.length
    ? await db.product.findMany({
        where: {
          ...publicProducts,
          id: { notIn: excluded },
          categories: { some: { category: { slug: { in: [...categorySlugs] }, isActive: true } } },
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: limit,
        select: summarySelect,
      })
    : [];
  if (sameCategory.length >= limit) return sameCategory;
  const remaining = limit - sameCategory.length;
  const more = await db.product.findMany({
    where: {
      ...publicProducts,
      id: { notIn: [...excluded, ...sameCategory.map(item => item.id)] },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: remaining,
    select: summarySelect,
  });
  return [...sameCategory, ...more];
}

export function catalogueProductId(slug: string, db: CatalogueDb = getPrisma()) {
  return db.product.findUnique({ where: { slug, ...publicProducts }, select: { id: true } });
}

export async function catalogueRatings(productIds: readonly string[], db: CatalogueDb = getPrisma()) {
  const grouped = new Map<string, { rating: number; count: number }[]>();
  if (!productIds.length) return grouped;
  const rows = await db.productReview.groupBy({
    by: ["productId", "rating"],
    where: { productId: { in: [...productIds] }, ...approvedReview },
    _count: { _all: true },
  });
  for (const row of rows) {
    const product = grouped.get(row.productId) ?? [];
    product.push({ rating: row.rating, count: row._count._all });
    grouped.set(row.productId, product);
  }
  return grouped;
}

export function catalogueReviews(productId: string, { skip, limit, sort }: Pagination & { sort: ReviewSort }, db: CatalogueDb = getPrisma()) {
  return db.productReview.findMany({
    where: { productId, ...approvedReview }, orderBy: sortReviews[sort], skip, take: limit, select: publicReviewSelect,
  });
}

export async function catalogueVerifiedPurchaseEmails(
  productId: string,
  candidateEmails: readonly string[],
  db: CatalogueDb = getPrisma(),
): Promise<Set<string>> {
  const normalized = Array.from(
    new Set(candidateEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)),
  );
  if (normalized.length === 0) return new Set();
  const rows = await db.order.findMany({
    where: {
      isPreviewFixtureOrder: false,
      paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED"] },
      customerEmail: { in: normalized },
      items: { some: { variant: { productId } } },
    },
    select: { customerEmail: true },
  });
  return new Set(rows.map((r) => r.customerEmail.trim().toLowerCase()));
}

export function catalogueBrands({ skip, limit }: Pagination, db: CatalogueDb = getPrisma()) {
  const where = { isActive: true, products: { some: publicProducts } };
  return Promise.all([
    db.brand.findMany({ where, orderBy: [{ name: "asc" }, { id: "asc" }], skip, take: limit, select: { slug: true, name: true } }),
    db.brand.count({ where }),
  ]);
}

export function catalogueCategories({ skip, limit }: Pagination, db: CatalogueDb = getPrisma()) {
  const where = {
    isActive: true,
    OR: [
      { products: { some: { product: publicProducts } } },
      { children: { some: { isActive: true, products: { some: { product: publicProducts } } } } },
    ],
  };
  return Promise.all([
    db.category.findMany({
      where, orderBy: [{ displayOrder: "asc" }, { name: "asc" }, { id: "asc" }], skip, take: limit,
      select: { slug: true, name: true, parent: { select: { slug: true, isActive: true } } },
    }),
    db.category.count({ where }),
  ]);
}
