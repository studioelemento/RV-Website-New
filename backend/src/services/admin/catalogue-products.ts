import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { AdminProfileDto } from "@shared/admin";
import {
  normalizeCatalogueSlug,
  type AdminMediaSourceType,
  type AdminProductDetailDto,
  type AdminProductListItemDto,
  type AdminProductListResponseDto,
  type AdminProductSavePayload,
  type AdminStockAlertState,
} from "@shared/admin-catalogue";
import { sanitizeRichTextHtml } from "@shared/rich-text";
import { getPrisma } from "@/db/client";
import { getActiveReservedQuantityMap } from "@/db/inventory";
import { Prisma, type CatalogueMediaSource, type PrismaClient } from "@/generated/prisma/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { classifyVariantStockStatus } from "@/services/admin/catalogue-inventory";
import {
  evaluatePurchaseReadiness,
  parseNonNegativeDecimal,
  validateProductSavePayload,
  type ProductValidationIssue,
} from "@/services/admin/catalogue-product-validation";
import { hasAdminPermission } from "@/services/admin/permissions";
import { resolveCatalogueMediaUrl } from "@/services/catalogue/media";
import { cataloguePrice, priceText } from "@/services/catalogue/pricing";
import { catalogueAvailability } from "@/services/catalogue/inventory";

type ActorContext = {
  admin: AdminProfileDto;
  correlationId: string;
};

type ServiceFailure = {
  ok: false;
  status: number;
  code: string;
  message: string;
  issues?: ProductValidationIssue[];
};

const PREVIEW_BRAND_SLUG = "preview-fixture-catalogue";

function aggregateProductStockState(
  variants: {
    id: string;
    isActive: boolean;
    manageStock: boolean;
    allowBackorders: boolean;
    stockQuantity: number | null;
    lowStockThreshold: number | null;
  }[],
  reservedMap: Map<string, number>,
): { status: AdminStockAlertState; totalAvailable: number | null } {
  if (variants.length === 0) return { status: "UNCONFIGURED", totalAvailable: null };
  const active = variants.filter((v) => v.isActive);
  if (active.length === 0) return { status: "INACTIVE", totalAvailable: 0 };

  const states = active.map((v) => classifyVariantStockStatus(v, reservedMap.get(v.id) ?? 0));
  const managed = active.filter((v) => v.manageStock && v.stockQuantity !== null);
  const totalAvailable =
    managed.length > 0
      ? managed.reduce((sum, v) => sum + Math.max(0, (v.stockQuantity ?? 0) - (reservedMap.get(v.id) ?? 0)), 0)
      : null;

  if (states.includes("IN_STOCK") && !states.includes("LOW_STOCK") && !states.includes("OUT_OF_STOCK")) {
    return { status: "IN_STOCK", totalAvailable };
  }
  if (states.includes("OUT_OF_STOCK") && !states.includes("IN_STOCK") && !states.includes("LOW_STOCK") && !states.includes("BACKORDER")) {
    return { status: "OUT_OF_STOCK", totalAvailable };
  }
  if (states.includes("LOW_STOCK")) return { status: "LOW_STOCK", totalAvailable };
  if (states.includes("IN_STOCK")) return { status: "IN_STOCK", totalAvailable };
  if (states.includes("BACKORDER")) return { status: "BACKORDER", totalAvailable };
  if (states.includes("OUT_OF_STOCK")) return { status: "OUT_OF_STOCK", totalAvailable };
  return { status: "UNCONFIGURED", totalAvailable };
}

export async function listAdminProducts(
  filters: {
    search?: string;
    brandId?: string;
    categoryId?: string;
    type?: string;
    publication?: string;
    purchaseEnabled?: string;
    stockStatus?: string;
    sort?: string;
    includeFixtures?: boolean;
    page?: number;
    limit?: number;
  } = {},
  db: PrismaClient = getPrisma(),
): Promise<AdminProductListResponseDto> {
  const q = filters.search?.trim().replace(/[\\%_]/g, "\\$&");
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(50, Math.max(1, filters.limit ?? 15));
  const includeFixtures = filters.includeFixtures === true && process.env.NODE_ENV !== "production";

  const baseScopeWhere: Prisma.ProductWhereInput = includeFixtures
    ? {}
    : {
        brand: { slug: { not: PREVIEW_BRAND_SLUG } },
        slug: { not: { startsWith: "preview-fixture-" } },
      };

  const where: Prisma.ProductWhereInput = {
    ...baseScopeWhere,
    ...(filters.brandId ? { brandId: filters.brandId } : {}),
    ...(filters.categoryId ? { categories: { some: { categoryId: filters.categoryId } } } : {}),
    ...(filters.type === "SIMPLE" || filters.type === "VARIABLE" ? { type: filters.type } : {}),
    ...(filters.publication === "DRAFT" || filters.publication === "PUBLISHED" || filters.publication === "ARCHIVED"
      ? { publication: filters.publication }
      : {}),
    ...(filters.purchaseEnabled === "true"
      ? { purchaseEnabled: true }
      : filters.purchaseEnabled === "false"
        ? { purchaseEnabled: false }
        : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q } },
            { slug: { contains: q } },
            { variants: { some: { sku: { contains: q } } } },
          ],
        }
      : {}),
  };

  const allScoped = await db.product.findMany({
    where: baseScopeWhere,
    select: {
      id: true,
      publication: true,
      purchaseEnabled: true,
      variants: {
        select: {
          id: true,
          isActive: true,
          manageStock: true,
          allowBackorders: true,
          stockQuantity: true,
          lowStockThreshold: true,
        },
      },
    },
  });

  // The filtered list is always a subset of this scope. An empty catalogue
  // needs no relation queries, even when a search or stock filter is active.
  const matchingRows = allScoped.length === 0 ? [] : await db.product.findMany({
    where,
    include: {
      brand: { select: { id: true, name: true } },
      categories: { select: { category: { select: { name: true } } }, orderBy: { category: { name: "asc" } } },
      images: { orderBy: { position: "asc" }, take: 1 },
      variants: {
        orderBy: [{ sku: "asc" }],
        select: {
          id: true,
          sku: true,
          isActive: true,
          regularPrice: true,
          salePrice: true,
          saleStartsAt: true,
          saleEndsAt: true,
          manageStock: true,
          allowBackorders: true,
          stockQuantity: true,
          lowStockThreshold: true,
        },
      },
      _count: { select: { reviews: true } },
    },
  });

  const allVariantIds = Array.from(
    new Set([
      ...allScoped.flatMap((p) => p.variants.map((v) => v.id)),
      ...matchingRows.flatMap((p) => p.variants.map((v) => v.id)),
    ]),
  );
  const now = new Date();
  const reservedMap = await getActiveReservedQuantityMap(allVariantIds, db, now);

  let publishedCount = 0;
  let draftCount = 0;
  let archivedCount = 0;
  let purchasableEnabledCount = 0;
  let lowOrOutOfStockCount = 0;

  for (const row of allScoped) {
    if (row.publication === "PUBLISHED") publishedCount += 1;
    else if (row.publication === "DRAFT") draftCount += 1;
    else archivedCount += 1;
    if (row.purchaseEnabled) purchasableEnabledCount += 1;
    const agg = aggregateProductStockState(row.variants, reservedMap);
    if (agg.status === "LOW_STOCK" || agg.status === "OUT_OF_STOCK") {
      lowOrOutOfStockCount += 1;
    }
  }

  let items: AdminProductListItemDto[] = matchingRows.map((row) => {
    const activeVariants = row.variants.filter((v) => v.isActive);
    const priceList = (activeVariants.length ? activeVariants : row.variants)
      .map((v) => cataloguePrice(v, now).effective)
      .filter((v): v is Prisma.Decimal => v !== null)
      .sort((a, b) => a.comparedTo(b));

    const firstSku = row.variants[0]?.sku ?? "No SKU";
    const skuSummary =
      row.variants.length <= 1 ? firstSku : `${firstSku} (+${row.variants.length - 1} more)`;
    const agg = aggregateProductStockState(row.variants, reservedMap);

    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      type: row.type,
      brandId: row.brand.id,
      brandName: row.brand.name,
      categoryNames: row.categories.map((c) => c.category.name),
      thumbnailUrl: row.images[0]
        ? resolveCatalogueMediaUrl(row.images[0].source, row.images[0].storageKey)
        : null,
      skuSummary,
      variantCount: row.variants.length,
      minPriceInr: priceText(priceList[0] ?? null),
      maxPriceInr: priceText(priceList.at(-1) ?? null),
      inventoryStatus: agg.status,
      totalAvailableStock: agg.totalAvailable,
      publication: row.publication,
      visibility: row.visibility,
      isFeatured: row.isFeatured,
      featuredOrder: row.featuredOrder,
      purchaseEnabled: row.purchaseEnabled,
      reviewCount: row._count.reviews,
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  if (filters.stockStatus) {
    items = items.filter((item) => item.inventoryStatus === filters.stockStatus);
  }

  const sort = filters.sort ?? "updated_desc";
  items.sort((a, b) => {
    switch (sort) {
      case "name_asc":
        return a.name.localeCompare(b.name, "en");
      case "name_desc":
        return b.name.localeCompare(a.name, "en");
      case "featured_asc":
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return a.featuredOrder - b.featuredOrder || a.name.localeCompare(b.name, "en");
      case "price_asc":
        return Number(a.minPriceInr ?? Number.MAX_SAFE_INTEGER) - Number(b.minPriceInr ?? Number.MAX_SAFE_INTEGER);
      case "price_desc":
        return Number(b.minPriceInr ?? -1) - Number(a.minPriceInr ?? -1);
      default:
        return b.updatedAt.localeCompare(a.updatedAt);
    }
  });

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const paged = items.slice((page - 1) * limit, page * limit);

  return {
    items: paged,
    stats: {
      totalProducts: allScoped.length,
      publishedCount,
      draftCount,
      archivedCount,
      purchasableEnabledCount,
      lowOrOutOfStockCount,
    },
    pagination: { page, limit, total, totalPages },
  };
}

async function checkShippingSlabsMatchVariants(
  variants: { isActive: boolean; weightGrams: string }[],
  isFixtureBrand: boolean,
  db: PrismaClient,
): Promise<boolean> {
  const slabs = await db.shippingWeightSlab.findMany({
    where: { isActive: true, isPreviewFixture: isFixtureBrand },
    select: { minWeightGrams: true, maxWeightGrams: true },
  });
  if (slabs.length === 0) return false;

  for (const v of variants) {
    if (!v.isActive) continue;
    const w = parseNonNegativeDecimal(v.weightGrams, false);
    if (w === null || Number.isNaN(w)) return false;
    const matched = slabs.some((s) => w >= s.minWeightGrams && w <= s.maxWeightGrams);
    if (!matched) return false;
  }
  return true;
}

export async function getAdminProductDetail(
  id: string,
  db: PrismaClient = getPrisma(),
): Promise<AdminProductDetailDto | null> {
  const product = await db.product.findUnique({
    where: { id },
    include: {
      brand: { select: { id: true, name: true, slug: true } },
      categories: { select: { categoryId: true } },
      images: { orderBy: { position: "asc" } },
      shortDescriptionItems: { orderBy: [{ position: "asc" }, { id: "asc" }] },
      specifications: { orderBy: [{ position: "asc" }, { label: "asc" }] },
      supportingContent: { include: { image: true } },
      attributes: {
        orderBy: [{ position: "asc" }],
        include: { values: { orderBy: [{ position: "asc" }] } },
      },
      variants: {
        orderBy: [{ sku: "asc" }],
        include: {
          image: true,
          selections: {
            include: {
              value: { include: { attribute: true } },
            },
          },
          _count: {
            select: {
              orderItems: true,
              cartItems: true,
              inventoryReservations: true,
              directPurchaseIntents: true,
              movements: true,
            },
          },
        },
      },
      seo: { include: { openGraphImage: true } },
      slugHistory: { orderBy: { createdAt: "desc" } },
      related: { orderBy: { position: "asc" }, select: { relatedProductId: true } },
    },
  });

  if (!product) return null;

  const reservedMap = await getActiveReservedQuantityMap(
    product.variants.map((v) => v.id),
    db,
    new Date(),
  );

  const mappedVariants = product.variants.map((v) => {
    const reserved = reservedMap.get(v.id) ?? 0;
    const available = v.stockQuantity === null ? null : Math.max(0, v.stockQuantity - reserved);
    const hasHistoricalReferences =
      v._count.orderItems > 0 ||
      v._count.cartItems > 0 ||
      v._count.inventoryReservations > 0 ||
      v._count.directPurchaseIntents > 0 ||
      v._count.movements > 0;

    return {
      id: v.id,
      sku: v.sku,
      isActive: v.isActive,
      combinationKey: v.combinationKey,
      selections: v.selections.map((s) => ({
        attributeKey: s.value.attribute.key,
        attributeName: s.value.attribute.name,
        valueKey: s.value.key,
        valueLabel: s.value.label,
      })),
      regularPrice: v.regularPrice?.toFixed(2) ?? "",
      salePrice: v.salePrice?.toFixed(2) ?? "",
      saleStartsAt: v.saleStartsAt ? v.saleStartsAt.toISOString().slice(0, 16) : "",
      saleEndsAt: v.saleEndsAt ? v.saleEndsAt.toISOString().slice(0, 16) : "",
      manageStock: v.manageStock,
      allowBackorders: v.allowBackorders,
      stockQuantity: v.stockQuantity,
      reservedQuantity: reserved,
      availableQuantity: available,
      lowStockThreshold: v.lowStockThreshold,
      maxOrderQuantity: v.maxOrderQuantity ?? null,
      weightGrams: v.weightGrams?.toFixed(2) ?? "",
      lengthMm: v.lengthMm?.toFixed(2) ?? "",
      widthMm: v.widthMm?.toFixed(2) ?? "",
      heightMm: v.heightMm?.toFixed(2) ?? "",
      imageId: v.imageId,
      imageStorageKey: v.image?.storageKey ?? null,
      hasHistoricalReferences,
    };
  });

  const hasMatchingSlab = await checkShippingSlabsMatchVariants(
    mappedVariants,
    product.brand.slug === PREVIEW_BRAND_SLUG,
    db,
  );

  const purchaseReadiness = evaluatePurchaseReadiness({
    publication: product.publication,
    visibility: product.visibility,
    hsnCode: product.hsnCode ?? "",
    gstRate: product.gstRate?.toFixed(2) ?? "",
    variants: mappedVariants,
    hasMatchingShippingSlab: hasMatchingSlab,
  });

  const supportImgSource =
    (product.supportingContent?.image?.source ?? product.supportingContent?.imageSource ?? null) as AdminMediaSourceType | null;
  const supportImgKey =
    product.supportingContent?.image?.storageKey ?? product.supportingContent?.imageKey ?? null;

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    type: product.type,
    brandId: product.brandId,
    brandName: product.brand.name,
    categoryIds: product.categories.map((c) => c.categoryId),
    publication: product.publication,
    visibility: product.visibility,
    isFeatured: product.isFeatured,
    featuredOrder: product.featuredOrder,
    purchaseEnabled: product.purchaseEnabled,
    packageInformation: product.packageInformation ?? "",
    hsnCode: product.hsnCode ?? "",
    gstRate: product.gstRate?.toFixed(2) ?? "",
    shortDescription: product.shortDescription ?? "",
    shortDescriptionItems: product.shortDescriptionItems.map((item) => ({
      id: item.id,
      content: item.content,
      position: item.position,
    })),
    description: product.description ?? "",
    ingredients: product.ingredients ?? "",
    usageInstructions: product.usageInstructions ?? "",
    storageInstructions: product.storageInstructions ?? "",
    specifications: product.specifications.map((s) => ({
      label: s.label,
      value: s.value,
      position: s.position,
    })),
    supportingContent: {
      enabled: product.supportingContent?.enabled ?? false,
      imageId: product.supportingContent?.imageId ?? null,
      imageSource: supportImgSource,
      imageKey: supportImgKey,
      imageUrl: supportImgSource && supportImgKey ? resolveCatalogueMediaUrl(supportImgSource, supportImgKey) : null,
      imageAlt: product.supportingContent?.imageAlt ?? "",
      heading: product.supportingContent?.heading ?? "",
      description: product.supportingContent?.description ?? "",
    },
    images: product.images.map((img) => ({
      id: img.id,
      source: img.source as AdminMediaSourceType,
      storageKey: img.storageKey,
      url: resolveCatalogueMediaUrl(img.source, img.storageKey) ?? img.storageKey,
      alt: img.alt,
      position: img.position,
    })),
    attributes: product.attributes.map((a) => ({
      name: a.name,
      key: a.key,
      values: a.values.map((v) => ({ label: v.label, key: v.key })),
    })),
    variants: mappedVariants,
    seo: {
      title: product.seo?.title ?? "",
      description: product.seo?.description ?? "",
      focusKeyword: product.seo?.focusKeyword ?? "",
      canonicalUrl: product.seo?.canonicalUrl ?? "",
      openGraphTitle: product.seo?.openGraphTitle ?? "",
      openGraphDescription: product.seo?.openGraphDescription ?? "",
      openGraphImageId: product.seo?.openGraphImageId ?? null,
      openGraphImageKey: product.seo?.openGraphImage?.storageKey ?? null,
      indexable: product.seo?.indexable ?? false,
    },
    slugHistory: product.slugHistory.map((h) => ({
      id: h.id,
      oldSlug: h.oldSlug,
      createdAt: h.createdAt.toISOString(),
    })),
    relatedProductIds: product.related.map((r) => r.relatedProductId),
    purchaseReadiness,
    hasOrdersOrCarts: mappedVariants.some((v) => v.hasHistoricalReferences),
    sourceUrl: product.sourceUrl,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export async function saveAdminProduct(
  productId: string | null,
  payload: AdminProductSavePayload,
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; product: AdminProductDetailDto } | ServiceFailure> {
  const validation = validateProductSavePayload(payload);
  if (!validation.ok) {
    return {
      ok: false,
      status: 422,
      code: "PRODUCT_VALIDATION_FAILED",
      message: validation.issues[0]?.message ?? "Please review highlighted fields.",
      issues: validation.issues,
    };
  }

  const { normalizedSlug, sanitizedDescription, sanitizedSupportingDescription, combinationKeys } =
    validation;

  const existing = productId
    ? await db.product.findUnique({
        where: { id: productId },
        include: {
          brand: { select: { slug: true } },
          seo: true,
          variants: {
            include: {
              _count: {
                select: {
                  orderItems: true,
                  cartItems: true,
                  inventoryReservations: true,
                  directPurchaseIntents: true,
                  movements: true,
                },
              },
            },
          },
        },
      })
    : null;

  if (productId && !existing) {
    return { ok: false, status: 404, code: "PRODUCT_NOT_FOUND", message: "Product not found." };
  }

  // Optimistic concurrency protection
  if (existing && payload.expectedUpdatedAt && existing.updatedAt.toISOString() !== payload.expectedUpdatedAt) {
    return {
      ok: false,
      status: 409,
      code: "CONCURRENCY_CONFLICT",
      message: "This product was modified by another administrator session. Refresh before overwriting newer changes.",
    };
  }

  // Granular RBAC checks on sensitive state transitions
  if (
    payload.publication === "PUBLISHED" ||
    payload.publication === "ARCHIVED" ||
    (existing && (existing.publication !== payload.publication || existing.visibility !== payload.visibility))
  ) {
    if (!hasAdminPermission(actor.admin, "products.publish")) {
      return { ok: false, status: 403, code: "ADMIN_FORBIDDEN", message: "Publication changes require products.publish permission." };
    }
  }

  if (
    (payload.purchaseEnabled && (!existing || !existing.purchaseEnabled)) ||
    (existing &&
      (existing.hsnCode !== (payload.hsnCode.trim() || null) ||
        (existing.gstRate?.toFixed(2) ?? "") !== (payload.gstRate.trim() ? Number(payload.gstRate).toFixed(2) : "")))
  ) {
    if (!hasAdminPermission(actor.admin, "tax.configure")) {
      return { ok: false, status: 403, code: "ADMIN_FORBIDDEN", message: "HSN/GST or purchase activation changes require tax.configure permission." };
    }
  }

  // Verify Brand & Categories
  const brand = await db.brand.findUnique({ where: { id: payload.brandId }, select: { id: true, slug: true } });
  if (!brand) {
    return {
      ok: false,
      status: 422,
      code: "BRAND_NOT_FOUND",
      message: "Selected brand does not exist.",
      issues: [{ tab: "general", field: "brandId", message: "Selected brand does not exist." }],
    };
  }
  const uniqueCategoryIds = Array.from(new Set(payload.categoryIds.filter(Boolean)));
  if (uniqueCategoryIds.length > 0) {
    const foundCats = await db.category.count({ where: { id: { in: uniqueCategoryIds } } });
    if (foundCats !== uniqueCategoryIds.length) {
      return {
        ok: false,
        status: 422,
        code: "CATEGORY_NOT_FOUND",
        message: "One or more selected categories do not exist.",
        issues: [{ tab: "general", field: "categoryIds", message: "Invalid category selection." }],
      };
    }
  }

  // Prevent slug conflicts and redirect loops
  const slugConflict = await db.product.findUnique({ where: { slug: normalizedSlug }, select: { id: true } });
  if (slugConflict && slugConflict.id !== productId) {
    return {
      ok: false,
      status: 409,
      code: "DUPLICATE_PRODUCT_SLUG",
      message: `Product slug "${normalizedSlug}" is already assigned to another product.`,
      issues: [{ tab: "general", field: "slug", message: "Slug is already in use." }],
    };
  }
  const historyConflict = await db.productSlugHistory.findUnique({
    where: { oldSlug: normalizedSlug },
    select: { productId: true },
  });
  if (historyConflict && historyConflict.productId !== productId) {
    return {
      ok: false,
      status: 409,
      code: "SLUG_HISTORY_CONFLICT",
      message: `Slug "${normalizedSlug}" is reserved in another product's permanent redirect history.`,
      issues: [{ tab: "seo", field: "slug", message: "Slug belongs to an existing redirect history entry." }],
    };
  }

  // Protect Simple <-> Variable conversion if existing variants/orders/reservations exist
  if (existing && existing.type !== payload.type) {
    const anyRefs = existing.variants.some(
      (v) =>
        v._count.orderItems > 0 ||
        v._count.cartItems > 0 ||
        v._count.inventoryReservations > 0 ||
        v._count.directPurchaseIntents > 0 ||
        v._count.movements > 0,
    );
    if (anyRefs || existing.variants.length > 1) {
      return {
        ok: false,
        status: 409,
        code: "PRODUCT_TYPE_CHANGE_BLOCKED",
        message: "Cannot switch product type while existing variants, stock movements, carts, or orders exist.",
        issues: [{ tab: "general", field: "type", message: "Product type locked by existing SKU/order history." }],
      };
    }
  }

  // Protect globally unique SKUs and referenced SKU immutability/deletion
  for (const v of payload.variants) {
    const cleanSku = v.sku.trim();
    const existingBySku = await db.productVariant.findUnique({
      where: { sku: cleanSku },
      select: { id: true, productId: true },
    });
    if (existingBySku && existingBySku.productId !== productId) {
      return {
        ok: false,
        status: 409,
        code: "DUPLICATE_SKU",
        message: `SKU "${cleanSku}" is already assigned to another product.`,
        issues: [{ tab: payload.type === "VARIABLE" ? "variations" : "pricing", field: "variants", message: `Duplicate SKU "${cleanSku}".` }],
      };
    }
    if (existingBySku && v.id && existingBySku.id !== v.id) {
      return {
        ok: false,
        status: 409,
        code: "DUPLICATE_SKU",
        message: `SKU "${cleanSku}" conflicts with another variant in this product.`,
        issues: [{ tab: "variations", field: "variants", message: `Duplicate SKU "${cleanSku}".` }],
      };
    }
  }

  if (existing) {
    const incomingIds = new Set(payload.variants.map((v) => v.id).filter((id): id is string => Boolean(id)));
    for (const prevVar of existing.variants) {
      const hasRefs =
        prevVar._count.orderItems > 0 ||
        prevVar._count.cartItems > 0 ||
        prevVar._count.inventoryReservations > 0 ||
        prevVar._count.directPurchaseIntents > 0 ||
        prevVar._count.movements > 0;

      if (!incomingIds.has(prevVar.id) && hasRefs) {
        return {
          ok: false,
          status: 409,
          code: "VARIANT_HAS_REFERENCES",
          message: `SKU "${prevVar.sku}" is referenced by orders, carts, reservations, or stock movements and cannot be deleted. Set it inactive instead.`,
          issues: [{ tab: "variations", field: "variants", message: `Archive SKU "${prevVar.sku}" instead of deleting.` }],
        };
      }
      const matchingIncoming = payload.variants.find((v) => v.id === prevVar.id);
      if (matchingIncoming && matchingIncoming.sku.trim() !== prevVar.sku && hasRefs) {
        return {
          ok: false,
          status: 409,
          code: "SKU_REFERENCED_IMMUTABLE",
          message: `SKU code "${prevVar.sku}" is referenced by historical records and cannot be renamed.`,
          issues: [{ tab: "variations", field: "variants", message: `SKU "${prevVar.sku}" is immutable.` }],
        };
      }
    }
  }

  // Purchase activation prerequisites check
  if (payload.purchaseEnabled) {
    const variantStockCheck = payload.variants.map((v) => {
      const prev = existing?.variants.find((pv) => pv.id === v.id);
      return {
        ...v,
        stockQuantity: prev?.stockQuantity ?? null,
      };
    });
    const slabMatched = await checkShippingSlabsMatchVariants(
      payload.variants,
      brand.slug === PREVIEW_BRAND_SLUG,
      db,
    );
    const readiness = evaluatePurchaseReadiness({
      publication: payload.publication,
      visibility: payload.visibility,
      hsnCode: payload.hsnCode,
      gstRate: payload.gstRate,
      variants: variantStockCheck,
      hasMatchingShippingSlab: slabMatched,
    });
    if (!readiness.ready) {
      return {
        ok: false,
        status: 422,
        code: "PURCHASE_PREREQUISITES_FAILED",
        message: readiness.reasons.join(" "),
        issues: readiness.reasons.map((r) => ({ tab: "pricing", field: "purchaseEnabled", message: r })),
      };
    }
  }

  const savedId = await db.$transaction(async (tx) => {
    const gstText = (payload.gstRate ?? "").trim();
    const gstDecimal = gstText ? new Prisma.Decimal(Number(gstText).toFixed(2)) : null;

    const prod = existing
      ? await tx.product.update({
          where: { id: existing.id },
          data: {
            name: payload.name.trim(),
            slug: normalizedSlug,
            type: payload.type,
            brandId: brand.id,
            shortDescription: (payload.shortDescription ?? "").trim() || null,
            description: sanitizedDescription,
            ingredients: (payload.ingredients ?? "").trim() || null,
            usageInstructions: (payload.usageInstructions ?? "").trim() || null,
            storageInstructions: (payload.storageInstructions ?? "").trim() || null,
            packageInformation: (payload.packageInformation ?? "").trim() || null,
            hsnCode: (payload.hsnCode ?? "").trim() || null,
            gstRate: gstDecimal,
            isFeatured: payload.isFeatured,
            featuredOrder: payload.featuredOrder,
            publication: payload.publication,
            visibility: payload.visibility,
            purchaseEnabled: payload.purchaseEnabled,
          },
        })
      : await tx.product.create({
          data: {
            name: payload.name.trim(),
            slug: normalizedSlug,
            type: payload.type,
            brandId: brand.id,
            shortDescription: (payload.shortDescription ?? "").trim() || null,
            description: sanitizedDescription,
            ingredients: (payload.ingredients ?? "").trim() || null,
            usageInstructions: (payload.usageInstructions ?? "").trim() || null,
            storageInstructions: (payload.storageInstructions ?? "").trim() || null,
            packageInformation: (payload.packageInformation ?? "").trim() || null,
            hsnCode: (payload.hsnCode ?? "").trim() || null,
            gstRate: gstDecimal,
            isFeatured: payload.isFeatured,
            featuredOrder: payload.featuredOrder,
            publication: payload.publication,
            visibility: payload.visibility,
            purchaseEnabled: payload.purchaseEnabled,
          },
        });

    // Record permanent redirect when changing slug of a published product
    if (existing && existing.slug !== normalizedSlug) {
      await tx.productSlugHistory.deleteMany({ where: { oldSlug: normalizedSlug, productId: prod.id } });
      if (existing.publication === "PUBLISHED" || payload.publication === "PUBLISHED") {
        await tx.productSlugHistory.upsert({
          where: { oldSlug: existing.slug },
          update: { productId: prod.id },
          create: { productId: prod.id, oldSlug: existing.slug },
        });
      }
    }

    // Categories
    await tx.productCategory.deleteMany({ where: { productId: prod.id } });
    if (uniqueCategoryIds.length > 0) {
      await tx.productCategory.createMany({
        data: uniqueCategoryIds.map((categoryId) => ({ productId: prod.id, categoryId })),
      });
    }

    // Specifications
    await tx.productSpecification.deleteMany({ where: { productId: prod.id } });
    if (payload.specifications.length > 0) {
      await tx.productSpecification.createMany({
        data: payload.specifications.map((s, idx) => ({
          productId: prod.id,
          label: s.label.trim(),
          value: s.value.trim(),
          position: idx,
        })),
      });
    }

    // Structured Short Description Items
    await tx.productShortDescriptionItem.deleteMany({ where: { productId: prod.id } });
    if (payload.shortDescriptionItems.length > 0) {
      await tx.productShortDescriptionItem.createMany({
        data: payload.shortDescriptionItems.map((item, idx) => ({
          productId: prod.id,
          content: item.content.trim(),
          position: idx,
        })),
      });
    }

    // Nullify variant/seo/supporting image FK links before syncing gallery cleanly
    await tx.productVariant.updateMany({ where: { productId: prod.id }, data: { imageId: null } });
    if (existing?.seo) {
      await tx.productSeo.update({ where: { productId: prod.id }, data: { openGraphImageId: null } });
    }
    await tx.productSupportingContent.updateMany({ where: { productId: prod.id }, data: { imageId: null } });
    await tx.productImage.deleteMany({ where: { productId: prod.id } });

    const imageIdByStorageKey = new Map<string, string>();
    for (let idx = 0; idx < payload.images.length; idx += 1) {
      const img = payload.images[idx];
      const createdImg = await tx.productImage.create({
        data: {
          productId: prod.id,
          source: img.source as CatalogueMediaSource,
          storageKey: img.storageKey.trim(),
          alt: img.alt.trim() || prod.name,
          position: idx,
        },
      });
      imageIdByStorageKey.set(createdImg.storageKey, createdImg.id);
    }

    // Supporting Content
    const sc = payload.supportingContent;
    const scImageKey = sc.imageKey?.trim() || null;
    const scImageId = scImageKey ? imageIdByStorageKey.get(scImageKey) ?? null : null;
    const scSource = scImageKey
      ? ((sc.imageSource ?? (scImageKey.startsWith("/") ? "WEBSITE_PUBLIC" : "BACKEND_MEDIA")) as CatalogueMediaSource)
      : null;

    await tx.productSupportingContent.upsert({
      where: { productId: prod.id },
      update: {
        enabled: sc.enabled,
        imageId: scImageId,
        imageSource: scSource,
        imageKey: scImageKey,
        imageAlt: (sc.imageAlt ?? "").trim() || null,
        heading: (sc.heading ?? "").trim() || null,
        description: sanitizedSupportingDescription,
      },
      create: {
        productId: prod.id,
        enabled: sc.enabled,
        imageId: scImageId,
        imageSource: scSource,
        imageKey: scImageKey,
        imageAlt: (sc.imageAlt ?? "").trim() || null,
        heading: (sc.heading ?? "").trim() || null,
        description: sanitizedSupportingDescription,
      },
    });

    // Rebuild product attributes cleanly inside transaction
    await tx.variantAttributeValue.deleteMany({ where: { productId: prod.id } });
    await tx.attributeValue.deleteMany({ where: { productId: prod.id } });
    await tx.productAttribute.deleteMany({ where: { productId: prod.id } });

    const valueIdLookup = new Map<string, { attributeId: string; valueId: string }>();
    if (payload.type === "VARIABLE") {
      for (let aIdx = 0; aIdx < payload.attributes.length; aIdx += 1) {
        const attr = payload.attributes[aIdx];
        const aKey = normalizeCatalogueSlug(attr.key || attr.name);
        if (!aKey) continue;
        const createdAttr = await tx.productAttribute.create({
          data: { productId: prod.id, name: attr.name.trim(), key: aKey, position: aIdx },
        });
        for (let vIdx = 0; vIdx < attr.values.length; vIdx += 1) {
          const val = attr.values[vIdx];
          const vKey = normalizeCatalogueSlug(val.key || val.label);
          if (!vKey) continue;
          const createdVal = await tx.attributeValue.create({
            data: { attributeId: createdAttr.id, productId: prod.id, label: val.label.trim(), key: vKey, position: vIdx },
          });
          valueIdLookup.set(`${aKey}::${vKey}`, { attributeId: createdAttr.id, valueId: createdVal.id });
        }
      }
    }

    // Delete removed unreferenced variants
    const incomingVarIds = new Set(payload.variants.map((v) => v.id).filter((id): id is string => Boolean(id)));
    if (existing) {
      const toDeleteIds = existing.variants.filter((v) => !incomingVarIds.has(v.id)).map((v) => v.id);
      if (toDeleteIds.length > 0) {
        await tx.productVariant.deleteMany({ where: { id: { in: toDeleteIds } } });
      }
    }

    // Upsert variants WITHOUT altering physical stockQuantity (managed strictly via InventoryService)
    for (let i = 0; i < payload.variants.length; i += 1) {
      const v = payload.variants[i];
      const comboKey = combinationKeys[i];
      const imageId = v.imageStorageKey ? imageIdByStorageKey.get(v.imageStorageKey) ?? null : null;

      const variantData = {
        sku: v.sku.trim(),
        combinationKey: comboKey,
        isActive: v.isActive,
        regularPrice: (v.regularPrice ?? "").trim() ? new Prisma.Decimal(Number(v.regularPrice).toFixed(2)) : null,
        salePrice: (v.salePrice ?? "").trim() ? new Prisma.Decimal(Number(v.salePrice).toFixed(2)) : null,
        saleStartsAt: (v.saleStartsAt ?? "").trim() ? new Date(v.saleStartsAt!) : null,
        saleEndsAt: (v.saleEndsAt ?? "").trim() ? new Date(v.saleEndsAt!) : null,
        manageStock: v.manageStock,
        allowBackorders: v.allowBackorders,
        lowStockThreshold: v.lowStockThreshold,
        maxOrderQuantity: v.maxOrderQuantity,
        weightGrams: (v.weightGrams ?? "").trim() ? new Prisma.Decimal(Number(v.weightGrams).toFixed(2)) : null,
        lengthMm: (v.lengthMm ?? "").trim() ? new Prisma.Decimal(Number(v.lengthMm).toFixed(2)) : null,
        widthMm: (v.widthMm ?? "").trim() ? new Prisma.Decimal(Number(v.widthMm).toFixed(2)) : null,
        heightMm: (v.heightMm ?? "").trim() ? new Prisma.Decimal(Number(v.heightMm).toFixed(2)) : null,
        imageId,
      };

      const savedVar =
        v.id && existing?.variants.some((pv) => pv.id === v.id)
          ? await tx.productVariant.update({ where: { id: v.id }, data: variantData })
          : await tx.productVariant.create({ data: { productId: prod.id, ...variantData } });

      if (payload.type === "VARIABLE") {
        for (const sel of v.selections) {
          const found = valueIdLookup.get(`${normalizeCatalogueSlug(sel.attributeKey)}::${normalizeCatalogueSlug(sel.valueKey)}`);
          if (found) {
            await tx.variantAttributeValue.create({
              data: {
                productId: prod.id,
                variantId: savedVar.id,
                attributeId: found.attributeId,
                valueId: found.valueId,
              },
            });
          }
        }
      }
    }

    // SEO
    const ogImgId = payload.seo.openGraphImageKey
      ? imageIdByStorageKey.get(payload.seo.openGraphImageKey) ?? null
      : null;

    await tx.productSeo.upsert({
      where: { productId: prod.id },
      update: {
        title: (payload.seo.title ?? "").trim() || null,
        description: (payload.seo.description ?? "").trim() || null,
        focusKeyword: (payload.seo.focusKeyword ?? "").trim() || null,
        canonicalUrl: (payload.seo.canonicalUrl ?? "").trim() || null,
        openGraphTitle: (payload.seo.openGraphTitle ?? "").trim() || null,
        openGraphDescription: (payload.seo.openGraphDescription ?? "").trim() || null,
        openGraphImageId: ogImgId,
        indexable: payload.seo.indexable,
      },
      create: {
        productId: prod.id,
        title: (payload.seo.title ?? "").trim() || null,
        description: (payload.seo.description ?? "").trim() || null,
        focusKeyword: (payload.seo.focusKeyword ?? "").trim() || null,
        canonicalUrl: (payload.seo.canonicalUrl ?? "").trim() || null,
        openGraphTitle: (payload.seo.openGraphTitle ?? "").trim() || null,
        openGraphDescription: (payload.seo.openGraphDescription ?? "").trim() || null,
        openGraphImageId: ogImgId,
        indexable: payload.seo.indexable,
      },
    });

    return prod.id;
  });

  await recordAdminAuditEvent({
    adminUserId: actor.admin.id,
    actorEmail: actor.admin.email,
    eventType: existing ? "CATALOGUE_PRODUCT_UPDATED" : "CATALOGUE_PRODUCT_CREATED",
    targetType: "Product",
    targetRef: savedId,
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: {
      slug: normalizedSlug,
      publication: payload.publication,
      purchaseEnabled: payload.purchaseEnabled,
      variantCount: payload.variants.length,
    },
  });

  const detail = await getAdminProductDetail(savedId, db);
  if (!detail) {
    return { ok: false, status: 500, code: "PRODUCT_LOAD_FAILED", message: "Product saved but could not be reloaded." };
  }
  return { ok: true, product: detail };
}

export async function duplicateAdminProductAsDraft(
  sourceProductId: string,
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; product: AdminProductDetailDto } | ServiceFailure> {
  const src = await getAdminProductDetail(sourceProductId, db);
  if (!src) {
    return { ok: false, status: 404, code: "PRODUCT_NOT_FOUND", message: "Source product not found." };
  }

  let candidateSlug = normalizeCatalogueSlug(`${src.slug}-copy`).slice(0, 150);
  let suffix = 2;
  while (
    (await db.product.findUnique({ where: { slug: candidateSlug }, select: { id: true } })) ||
    (await db.productSlugHistory.findUnique({ where: { oldSlug: candidateSlug }, select: { id: true } }))
  ) {
    candidateSlug = normalizeCatalogueSlug(`${src.slug}-copy-${suffix}`).slice(0, 150);
    suffix += 1;
  }

  const suffixRand = randomBytes(3).toString("hex").toUpperCase();
  const payload: AdminProductSavePayload = {
    name: `${src.name} (Copy)`.slice(0, 200),
    slug: candidateSlug,
    type: src.type,
    brandId: src.brandId,
    categoryIds: src.categoryIds,
    publication: "DRAFT",
    visibility: "HIDDEN",
    isFeatured: false,
    featuredOrder: 0,
    purchaseEnabled: false,
    packageInformation: src.packageInformation,
    hsnCode: src.hsnCode,
    gstRate: src.gstRate,
    shortDescription: src.shortDescription,
    shortDescriptionItems: src.shortDescriptionItems.map((i) => ({ content: i.content })),
    description: src.description,
    ingredients: src.ingredients,
    usageInstructions: src.usageInstructions,
    storageInstructions: src.storageInstructions,
    specifications: src.specifications.map((s) => ({ label: s.label, value: s.value })),
    supportingContent: {
      enabled: src.supportingContent.enabled,
      imageSource: src.supportingContent.imageSource,
      imageKey: src.supportingContent.imageKey,
      imageAlt: src.supportingContent.imageAlt,
      heading: src.supportingContent.heading,
      description: src.supportingContent.description,
    },
    images: src.images.map((img) => ({
      source: img.source,
      storageKey: img.storageKey,
      alt: img.alt,
    })),
    attributes: src.attributes,
    variants: src.variants.map((v, idx) => ({
      sku: `${v.sku.slice(0, 75)}-COPY-${suffixRand}${idx > 0 ? `-${idx + 1}` : ""}`,
      isActive: true,
      selections: v.selections.map((s) => ({ attributeKey: s.attributeKey, valueKey: s.valueKey })),
      regularPrice: v.regularPrice,
      salePrice: v.salePrice,
      saleStartsAt: v.saleStartsAt,
      saleEndsAt: v.saleEndsAt,
      manageStock: false,
      allowBackorders: false,
      lowStockThreshold: v.lowStockThreshold,
      maxOrderQuantity: v.maxOrderQuantity,
      weightGrams: v.weightGrams,
      lengthMm: v.lengthMm,
      widthMm: v.widthMm,
      heightMm: v.heightMm,
      imageStorageKey: v.imageStorageKey,
    })),
    seo: {
      title: src.seo.title,
      description: src.seo.description,
      focusKeyword: src.seo.focusKeyword,
      canonicalUrl: "",
      openGraphTitle: src.seo.openGraphTitle,
      openGraphDescription: src.seo.openGraphDescription,
      openGraphImageKey: src.seo.openGraphImageKey,
      indexable: false,
    },
  };

  const result = await saveAdminProduct(null, payload, actor, db);
  if (result.ok) {
    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "CATALOGUE_PRODUCT_DUPLICATED",
      targetType: "Product",
      targetRef: result.product.id,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { sourceProductId, newSlug: result.product.slug },
    });
  }
  return result;
}

export async function archiveOrRestoreAdminProduct(
  productId: string,
  action: "archive" | "restore",
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; product: AdminProductDetailDto } | ServiceFailure> {
  const existing = await db.product.findUnique({ where: { id: productId } });
  if (!existing) {
    return { ok: false, status: 404, code: "PRODUCT_NOT_FOUND", message: "Product not found." };
  }

  await db.product.update({
    where: { id: productId },
    data:
      action === "archive"
        ? { publication: "ARCHIVED", visibility: "HIDDEN", purchaseEnabled: false, isFeatured: false }
        : { publication: "DRAFT", visibility: "HIDDEN" },
  });

  await recordAdminAuditEvent({
    adminUserId: actor.admin.id,
    actorEmail: actor.admin.email,
    eventType: action === "archive" ? "CATALOGUE_PRODUCT_ARCHIVED" : "CATALOGUE_PRODUCT_RESTORED",
    targetType: "Product",
    targetRef: productId,
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: { slug: existing.slug },
  });

  const detail = await getAdminProductDetail(productId, db);
  if (!detail) {
    return { ok: false, status: 500, code: "PRODUCT_LOAD_FAILED", message: "Product could not be reloaded." };
  }
  return { ok: true, product: detail };
}

export async function bulkUpdateAdminProducts(
  input: { ids: string[]; action: "archive" | "restore" | "feature" | "unfeature" },
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<
  | { ok: true; updatedIds: string[]; skipped: { id: string; reason: string }[] }
  | ServiceFailure
> {
  const ids = Array.from(new Set(input.ids.filter(Boolean))).slice(0, 50);
  if (ids.length === 0) {
    return { ok: false, status: 422, code: "EMPTY_SELECTION", message: "Select at least one product." };
  }

  const updatedIds: string[] = [];
  const skipped: { id: string; reason: string }[] = [];

  for (const id of ids) {
    const product = await db.product.findUnique({ where: { id }, select: { id: true, name: true, publication: true } });
    if (!product) {
      skipped.push({ id, reason: "Product not found." });
      continue;
    }

    if (input.action === "archive") {
      await db.product.update({
        where: { id },
        data: { publication: "ARCHIVED", visibility: "HIDDEN", purchaseEnabled: false, isFeatured: false },
      });
      updatedIds.push(id);
    } else if (input.action === "restore") {
      if (product.publication !== "ARCHIVED") {
        skipped.push({ id, reason: `${product.name}: Only archived products can be restored.` });
        continue;
      }
      await db.product.update({
        where: { id },
        data: { publication: "DRAFT", visibility: "HIDDEN" },
      });
      updatedIds.push(id);
    } else if (input.action === "feature") {
      if (product.publication !== "PUBLISHED") {
        skipped.push({ id, reason: `${product.name}: Must be published before featuring.` });
        continue;
      }
      await db.product.update({ where: { id }, data: { isFeatured: true } });
      updatedIds.push(id);
    } else {
      await db.product.update({ where: { id }, data: { isFeatured: false } });
      updatedIds.push(id);
    }
  }

  await recordAdminAuditEvent({
    adminUserId: actor.admin.id,
    actorEmail: actor.admin.email,
    eventType: `CATALOGUE_PRODUCTS_BULK_${input.action.toUpperCase()}`,
    targetType: "Product",
    targetRef: `${updatedIds.length} products`,
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: { action: input.action, updatedIds, skippedCount: skipped.length },
  });

  return { ok: true, updatedIds, skipped };
}

export async function createProductPreviewSnapshot(
  input: { productId?: string | null; payload?: AdminProductSavePayload | null },
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; token: string; expiresAt: string } | ServiceFailure> {
  // Purge expired snapshots opportunistically
  await db.adminPreviewSnapshot.deleteMany({ where: { expiresAt: { lt: new Date() } } });

  let previewProductData: Record<string, unknown> | null = null;

  if (input.payload) {
    const payload = input.payload;
    const now = new Date();
    const brand = payload.brandId
      ? await db.brand.findUnique({ where: { id: payload.brandId }, select: { name: true, slug: true } })
      : null;
    const categories = payload.categoryIds.length
      ? await db.category.findMany({ where: { id: { in: payload.categoryIds } }, select: { name: true, slug: true } })
      : [];

    const variants = (payload.variants ?? []).map((v) => {
      const regDec = v.regularPrice.trim() ? new Prisma.Decimal(Number(v.regularPrice).toFixed(2)) : null;
      const saleDec = v.salePrice.trim() ? new Prisma.Decimal(Number(v.salePrice).toFixed(2)) : null;
      const offer = cataloguePrice(
        {
          regularPrice: regDec,
          salePrice: saleDec,
          saleStartsAt: v.saleStartsAt.trim() ? new Date(v.saleStartsAt) : null,
          saleEndsAt: v.saleEndsAt.trim() ? new Date(v.saleEndsAt) : null,
        },
        now,
      );
      const img = payload.images.find((i) => i.storageKey === v.imageStorageKey);
      return {
        sku: v.sku || "DRAFT-PREVIEW-SKU",
        price: {
          regular: priceText(offer.regular),
          sale: priceText(offer.sale),
          effective: priceText(offer.effective),
          onSale: offer.onSale,
        },
        availability: "UNKNOWN",
        purchasable: false,
        maxOrderQuantity: 0,
        image: img
          ? {
              url: resolveCatalogueMediaUrl(img.source as CatalogueMediaSource, img.storageKey) ?? img.storageKey,
              alt: img.alt || payload.name,
            }
          : null,
        attributes: (v.selections ?? []).map((s) => {
          const attr = payload.attributes.find((a) => a.key === s.attributeKey);
          const val = attr?.values.find((av) => av.key === s.valueKey);
          return {
            key: s.attributeKey,
            name: attr?.name ?? s.attributeKey,
            value: s.valueKey,
            label: val?.label ?? s.valueKey,
          };
        }),
      };
    });

    const amounts = variants
      .map((v) => v.price.effective)
      .filter((p): p is string => p !== null)
      .map(Number)
      .filter(Number.isFinite)
      .sort((a, b) => a - b);

    const gallery = payload.images
      .map((img) => {
        const url = resolveCatalogueMediaUrl(img.source as CatalogueMediaSource, img.storageKey);
        return url ? { url, alt: img.alt || payload.name } : null;
      })
      .filter((i): i is { url: string; alt: string } => i !== null);

    const sc = payload.supportingContent;
    const scUrl =
      sc.enabled && sc.imageKey
        ? resolveCatalogueMediaUrl(
            (sc.imageSource ?? (sc.imageKey.startsWith("/") ? "WEBSITE_PUBLIC" : "BACKEND_MEDIA")) as CatalogueMediaSource,
            sc.imageKey,
          )
        : null;
    const scDesc = sanitizeRichTextHtml(sc.description);

    previewProductData = {
      name: payload.name.trim() || "Untitled Draft Product",
      slug: normalizeCatalogueSlug(payload.slug || payload.name || "draft-preview"),
      type: payload.type,
      featured: payload.isFeatured,
      shortDescription: payload.shortDescription.trim() || null,
      packageInformation: payload.packageInformation.trim() || null,
      legacyProductUrl: null,
      brand: brand ?? null,
      categories,
      image: gallery[0] ?? null,
      currency: "INR",
      price: {
        min: amounts.length ? amounts[0].toFixed(2) : null,
        max: amounts.length ? amounts[amounts.length - 1].toFixed(2) : null,
        onSale: variants.some((v) => v.price.onSale),
      },
      availability: catalogueAvailability({
        isActive: true,
        manageStock: false,
        allowBackorders: false,
        stockQuantity: null,
        weightGrams: null,
        lengthMm: null,
        widthMm: null,
        heightMm: null,
      }),
      purchasable: false,
      rating: { count: 0, average: null, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
      shortDescriptionItems: payload.shortDescriptionItems.map((i) => i.content.trim()).filter(Boolean),
      description: sanitizeRichTextHtml(payload.description),
      supportingContent: sc.enabled
        ? {
            enabled: true,
            image: scUrl ? { url: scUrl, alt: sc.imageAlt.trim() || payload.name } : null,
            heading: sc.heading.trim() || null,
            description: scDesc,
          }
        : null,
      ingredients: payload.ingredients.trim() || null,
      usageInstructions: payload.usageInstructions.trim() || null,
      storageInstructions: payload.storageInstructions.trim() || null,
      specifications: payload.specifications.filter((s) => s.label.trim() && s.value.trim()),
      images: gallery,
      attributes:
        payload.type === "VARIABLE"
          ? payload.attributes.map((a) => ({
              key: normalizeCatalogueSlug(a.key || a.name),
              name: a.name,
              values: a.values.map((val) => ({ key: normalizeCatalogueSlug(val.key || val.label), label: val.label })),
            }))
          : [],
      variants,
      seo: {
        canonicalSlug: normalizeCatalogueSlug(payload.slug || "draft-preview"),
        canonicalUrl: null,
        title: payload.seo.title.trim() || null,
        description: payload.seo.description.trim() || null,
        focusKeyword: payload.seo.focusKeyword.trim() || null,
        openGraphTitle: payload.seo.openGraphTitle.trim() || null,
        openGraphDescription: payload.seo.openGraphDescription.trim() || null,
        openGraphImage: null,
        indexable: false,
      },
      related: [],
      previewBanner: {
        mode: input.productId ? "UNSAVED_OR_SAVED_ADMIN_PREVIEW" : "NEW_DRAFT_PREVIEW",
        publication: payload.publication,
      },
    };
  } else if (input.productId) {
    const saved = await getAdminProductDetail(input.productId, db);
    if (!saved) {
      return { ok: false, status: 404, code: "PRODUCT_NOT_FOUND", message: "Product not found." };
    }
    return createProductPreviewSnapshot(
      {
        productId: saved.id,
        payload: {
          name: saved.name,
          slug: saved.slug,
          type: saved.type,
          brandId: saved.brandId,
          categoryIds: saved.categoryIds,
          publication: saved.publication,
          visibility: saved.visibility,
          isFeatured: saved.isFeatured,
          featuredOrder: saved.featuredOrder,
          purchaseEnabled: false,
          packageInformation: saved.packageInformation,
          hsnCode: saved.hsnCode,
          gstRate: saved.gstRate,
          shortDescription: saved.shortDescription,
          shortDescriptionItems: saved.shortDescriptionItems.map((i) => ({ content: i.content })),
          description: saved.description,
          ingredients: saved.ingredients,
          usageInstructions: saved.usageInstructions,
          storageInstructions: saved.storageInstructions,
          specifications: saved.specifications.map((s) => ({ label: s.label, value: s.value })),
          supportingContent: {
            enabled: saved.supportingContent.enabled,
            imageSource: saved.supportingContent.imageSource,
            imageKey: saved.supportingContent.imageKey,
            imageAlt: saved.supportingContent.imageAlt,
            heading: saved.supportingContent.heading,
            description: saved.supportingContent.description,
          },
          images: saved.images.map((i) => ({ source: i.source, storageKey: i.storageKey, alt: i.alt })),
          attributes: saved.attributes,
          variants: saved.variants.map((v) => ({
            sku: v.sku,
            isActive: v.isActive,
            selections: v.selections.map((s) => ({ attributeKey: s.attributeKey, valueKey: s.valueKey })),
            regularPrice: v.regularPrice,
            salePrice: v.salePrice,
            saleStartsAt: v.saleStartsAt,
            saleEndsAt: v.saleEndsAt,
            manageStock: v.manageStock,
            allowBackorders: v.allowBackorders,
            lowStockThreshold: v.lowStockThreshold,
            maxOrderQuantity: v.maxOrderQuantity,
            weightGrams: v.weightGrams,
            lengthMm: v.lengthMm,
            widthMm: v.widthMm,
            heightMm: v.heightMm,
            imageStorageKey: v.imageStorageKey,
          })),
          seo: {
            title: saved.seo.title,
            description: saved.seo.description,
            focusKeyword: saved.seo.focusKeyword,
            canonicalUrl: saved.seo.canonicalUrl,
            openGraphTitle: saved.seo.openGraphTitle,
            openGraphDescription: saved.seo.openGraphDescription,
            openGraphImageKey: saved.seo.openGraphImageKey,
            indexable: saved.seo.indexable,
          },
        },
      },
      actor,
      db,
    );
  }

  if (!previewProductData) {
    return { ok: false, status: 422, code: "INVALID_PREVIEW_REQUEST", message: "Provide a productId or draft payload to preview." };
  }

  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.adminPreviewSnapshot.create({
    data: {
      tokenHash,
      entityType: "PRODUCT",
      entityId: input.productId ?? null,
      payloadJson: JSON.stringify(previewProductData),
      createdByAdminId: actor.admin.id,
      expiresAt,
    },
  });

  return { ok: true, token: rawToken, expiresAt: expiresAt.toISOString() };
}

import { attachPreviewMediaGrants } from "@/services/storage/media-access";

export async function getProductPreviewByToken(
  token: string,
  db: PrismaClient = getPrisma(),
): Promise<Record<string, unknown> | null> {
  if (!/^[a-f0-9]{64}$/i.test(token)) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const now = new Date();
  const row = await db.adminPreviewSnapshot.findUnique({ where: { tokenHash } });
  if (!row || row.entityType !== "PRODUCT" || row.revokedAt !== null || row.expiresAt < now) {
    return null;
  }
  const parsed = JSON.parse(row.payloadJson) as Record<string, unknown>;
  return attachPreviewMediaGrants(parsed, row.expiresAt);
}

export async function revokeProductPreviewSnapshots(
  input: { token?: string; productId?: string },
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; revokedCount: number }> {
  const now = new Date();
  let revokedCount = 0;

  if (input.token && /^[a-f0-9]{64}$/i.test(input.token)) {
    const tokenHash = createHash("sha256").update(input.token).digest("hex");
    const res = await db.adminPreviewSnapshot.updateMany({
      where: { tokenHash, entityType: "PRODUCT", revokedAt: null },
      data: { revokedAt: now },
    });
    revokedCount += res.count;
  } else if (input.productId) {
    const res = await db.adminPreviewSnapshot.updateMany({
      where: { entityType: "PRODUCT", entityId: input.productId, revokedAt: null },
      data: { revokedAt: now },
    });
    revokedCount += res.count;
  } else {
    const res = await db.adminPreviewSnapshot.updateMany({
      where: { entityType: "PRODUCT", createdByAdminId: actor.admin.id, revokedAt: null },
      data: { revokedAt: now },
    });
    revokedCount += res.count;
  }

  await recordAdminAuditEvent({
    adminUserId: actor.admin.id,
    actorEmail: actor.admin.email,
    eventType: "PRODUCT_PREVIEW_REVOKED",
    targetType: "AdminPreviewSnapshot",
    targetRef: input.productId ?? "token",
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: { revokedCount },
  });

  return { ok: true, revokedCount };
}
