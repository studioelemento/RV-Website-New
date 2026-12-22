import "server-only";
import type { AdminProfileDto } from "@shared/admin";
import {
  deriveEffectiveCouponStatus,
  validateCouponSavePayload,
  type AdminCouponDetailDto,
  type AdminCouponEffectiveStatus,
  type AdminCouponLifecycleAction,
  type AdminCouponListItemDto,
  type AdminCouponListResponseDto,
  type AdminCouponSavePayload,
  type AdminCouponScope,
  type AdminCouponSortKey,
  type AdminCouponStatsDto,
  type AdminCouponUsageReportDto,
  type CouponValidationIssue,
} from "@shared/admin-coupons";
import { getPrisma } from "@/db/client";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";

type ActorContext = {
  admin: AdminProfileDto;
  correlationId: string;
};

type ServiceFailure = {
  ok: false;
  status: number;
  code: string;
  message: string;
  issues?: CouponValidationIssue[];
};

const PREVIEW_BRAND_SLUG = "preview-fixture-catalogue";

function productScopeWhere(includeFixtures: boolean): Prisma.ProductWhereInput {
  if (includeFixtures) return {};
  return {
    brand: { slug: { not: PREVIEW_BRAND_SLUG } },
    slug: { not: { startsWith: "preview-fixture-" } },
  };
}

function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  const at = trimmed.indexOf("@");
  if (at <= 1) return "***";
  return `${trimmed[0]}***${trimmed.slice(at)}`;
}

async function aggregateRedemptionCounts(
  couponIds: readonly string[],
  includeFixtures: boolean,
  db: PrismaClient | Prisma.TransactionClient,
): Promise<Map<string, { applied: number; redeemed: number; released: number }>> {
  const map = new Map<string, { applied: number; redeemed: number; released: number }>();
  if (couponIds.length === 0) return map;

  const rows = await db.couponRedemption.groupBy({
    by: ["couponId", "status"],
    where: {
      couponId: { in: [...couponIds] },
      ...(includeFixtures ? {} : { order: { isPreviewFixtureOrder: false } }),
    },
    _count: { _all: true },
  });

  for (const row of rows) {
    const entry = map.get(row.couponId) ?? { applied: 0, redeemed: 0, released: 0 };
    if (row.status === "APPLIED") entry.applied = row._count._all;
    else if (row.status === "REDEEMED") entry.redeemed = row._count._all;
    else if (row.status === "RELEASED") entry.released = row._count._all;
    map.set(row.couponId, entry);
  }
  return map;
}

function mapCouponListItem(
  row: {
    id: string;
    code: string;
    description: string | null;
    discountType: "FIXED" | "PERCENTAGE";
    discountValue: Prisma.Decimal;
    maxDiscountInr: Prisma.Decimal | null;
    minPurchaseInr: Prisma.Decimal | null;
    usageLimit: number | null;
    perCustomerUsageLimit: number | null;
    usedCount: number;
    isDraft: boolean;
    isActive: boolean;
    archivedAt: Date | null;
    startsAt: Date | null;
    endsAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    _count: { products: number; categories: number };
  },
  counts: { applied: number; redeemed: number; released: number },
  now: Date,
): AdminCouponListItemDto {
  const scope: AdminCouponScope =
    row._count.products > 0
      ? "SELECTED_PRODUCTS"
      : row._count.categories > 0
        ? "SELECTED_CATEGORIES"
        : "ALL";

  const reservedOrRedeemed = counts.applied + counts.redeemed;
  const effectiveStatus = deriveEffectiveCouponStatus(
    {
      isDraft: row.isDraft,
      isActive: row.isActive,
      archivedAt: row.archivedAt,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      usageLimit: row.usageLimit,
      usedCount: row.usedCount,
      reservedOrRedeemedCount: reservedOrRedeemed,
    },
    now,
  );

  return {
    id: row.id,
    code: row.code,
    description: row.description,
    discountType: row.discountType,
    discountValue: row.discountValue.toFixed(2),
    maxDiscountInr: row.maxDiscountInr ? row.maxDiscountInr.toFixed(2) : null,
    minPurchaseInr: row.minPurchaseInr ? row.minPurchaseInr.toFixed(2) : null,
    scope,
    eligibleProductCount: row._count.products,
    eligibleCategoryCount: row._count.categories,
    startsAt: row.startsAt ? row.startsAt.toISOString() : null,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    usageLimit: row.usageLimit,
    perCustomerUsageLimit: row.perCustomerUsageLimit,
    reservedCount: counts.applied,
    completedCount: counts.redeemed,
    releasedCount: counts.released,
    usedCount: reservedOrRedeemed,
    isDraft: row.isDraft,
    isActive: row.isActive,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    effectiveStatus,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listAdminCoupons(
  filters: {
    search?: string;
    discountType?: string;
    status?: string;
    validFrom?: string;
    validTo?: string;
    sort?: string;
    includeFixtures?: boolean;
    page?: number;
    limit?: number;
  } = {},
  db: PrismaClient = getPrisma(),
): Promise<AdminCouponListResponseDto> {
  const includeFixtures = filters.includeFixtures === true && process.env.NODE_ENV !== "production";
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(50, Math.max(1, filters.limit ?? 15));
  const now = new Date();
  const q = filters.search?.trim().replace(/[\\%_]/g, "\\$&");

  const where: Prisma.CouponWhereInput = {
    ...(includeFixtures ? {} : { isPreviewFixture: false }),
    ...(filters.discountType === "FIXED" || filters.discountType === "PERCENTAGE"
      ? { discountType: filters.discountType }
      : {}),
    ...(q
      ? {
          OR: [{ code: { contains: q } }, { description: { contains: q } }],
        }
      : {}),
  };

  if (filters.validFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.validFrom)) {
    const startBound = new Date(`${filters.validFrom}T00:00:00.000Z`);
    if (!Number.isNaN(startBound.getTime())) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        { OR: [{ endsAt: null }, { endsAt: { gte: startBound } }] },
      ];
    }
  }
  if (filters.validTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.validTo)) {
    const endBound = new Date(`${filters.validTo}T23:59:59.999Z`);
    if (!Number.isNaN(endBound.getTime())) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        { OR: [{ startsAt: null }, { startsAt: { lte: endBound } }] },
      ];
    }
  }

  const sort = (filters.sort as AdminCouponSortKey) || "newest";
  const orderBy: Prisma.CouponOrderByWithRelationInput[] =
    sort === "code_asc"
      ? [{ code: "asc" }]
      : sort === "code_desc"
        ? [{ code: "desc" }]
        : sort === "usage_desc"
          ? [{ usedCount: "desc" }, { createdAt: "desc" }]
          : sort === "ends_asc"
            ? [{ endsAt: "asc" }, { createdAt: "desc" }]
            : [{ createdAt: "desc" }, { id: "desc" }];

  const [allScopedRows, filteredRows, availableProducts, availableCategories] = await Promise.all([
    db.coupon.findMany({
      where: includeFixtures ? {} : { isPreviewFixture: false },
      select: {
        id: true,
        isDraft: true,
        isActive: true,
        archivedAt: true,
        startsAt: true,
        endsAt: true,
        usageLimit: true,
        usedCount: true,
      },
    }),
    db.coupon.findMany({
      where,
      orderBy,
      include: {
        _count: { select: { products: true, categories: true } },
      },
    }),
    db.product.findMany({
      where: {
        ...productScopeWhere(includeFixtures),
        publication: { not: "ARCHIVED" },
      },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true, slug: true, publication: true },
    }),
    db.category.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true },
    }),
  ]);

  const countMap = await aggregateRedemptionCounts(
    Array.from(new Set([...allScopedRows.map((c) => c.id), ...filteredRows.map((c) => c.id)])),
    includeFixtures,
    db,
  );

  const stats: AdminCouponStatsDto = {
    total: 0,
    active: 0,
    scheduled: 0,
    draft: 0,
    expired: 0,
    inactive: 0,
    archived: 0,
  };

  for (const row of allScopedRows) {
    stats.total += 1;
    const c = countMap.get(row.id) ?? { applied: 0, redeemed: 0, released: 0 };
    const status = deriveEffectiveCouponStatus(
      { ...row, reservedOrRedeemedCount: c.applied + c.redeemed },
      now,
    );
    if (status === "ACTIVE") stats.active += 1;
    else if (status === "SCHEDULED") stats.scheduled += 1;
    else if (status === "DRAFT") stats.draft += 1;
    else if (status === "EXPIRED") stats.expired += 1;
    else if (status === "INACTIVE") stats.inactive += 1;
    else if (status === "ARCHIVED") stats.archived += 1;
  }

  let mapped = filteredRows.map((row) =>
    mapCouponListItem(row, countMap.get(row.id) ?? { applied: 0, redeemed: 0, released: 0 }, now),
  );

  const validEffectiveStatuses = new Set<AdminCouponEffectiveStatus>([
    "DRAFT",
    "ACTIVE",
    "SCHEDULED",
    "EXPIRED",
    "USAGE_LIMIT_REACHED",
    "INACTIVE",
    "ARCHIVED",
  ]);
  if (filters.status && validEffectiveStatuses.has(filters.status as AdminCouponEffectiveStatus)) {
    mapped = mapped.filter((item) => item.effectiveStatus === filters.status);
  }

  const total = mapped.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const paginated = mapped.slice((safePage - 1) * limit, safePage * limit);

  return {
    items: paginated,
    stats,
    availableProducts,
    availableCategories,
    pagination: { page: safePage, limit, total, totalPages },
  };
}

export async function getAdminCouponDetail(
  id: string,
  includeFixtures = false,
  db: PrismaClient | Prisma.TransactionClient = getPrisma(),
): Promise<AdminCouponDetailDto | null> {
  const row = await db.coupon.findUnique({
    where: { id },
    include: {
      _count: { select: { products: true, categories: true, redemptions: true } },
      products: {
        include: { product: { select: { id: true, name: true, slug: true } } },
      },
      categories: {
        include: { category: { select: { id: true, name: true, slug: true } } },
      },
    },
  });

  if (!row) return null;
  if (row.isPreviewFixture && !(includeFixtures && process.env.NODE_ENV !== "production")) {
    return null;
  }

  const countMap = await aggregateRedemptionCounts([row.id], includeFixtures && process.env.NODE_ENV !== "production", db);
  const listItem = mapCouponListItem(
    row,
    countMap.get(row.id) ?? { applied: 0, redeemed: 0, released: 0 },
    new Date(),
  );

  return {
    ...listItem,
    productIds: row.products.map((p) => p.productId),
    categoryIds: row.categories.map((c) => c.categoryId),
    products: row.products.map((p) => ({ id: p.product.id, label: p.product.name, slug: p.product.slug })),
    categories: row.categories.map((c) => ({ id: c.category.id, label: c.category.name, slug: c.category.slug })),
    canEditCode: row._count.redemptions === 0,
  };
}

export async function getAdminCouponUsageReport(
  id: string,
  includeFixtures = false,
  db: PrismaClient = getPrisma(),
): Promise<AdminCouponUsageReportDto | null> {
  const detail = await getAdminCouponDetail(id, includeFixtures, db);
  if (!detail) return null;

  const allowFixtureOrders = includeFixtures && process.env.NODE_ENV !== "production";
  const redemptions = await db.couponRedemption.findMany({
    where: {
      couponId: id,
      ...(allowFixtureOrders ? {} : { order: { isPreviewFixtureOrder: false } }),
    },
    orderBy: [{ createdAt: "desc" }],
    take: 100,
    include: {
      order: {
        select: {
          orderReference: true,
          orderStatus: true,
          paymentStatus: true,
          customerName: true,
          customerEmail: true,
        },
      },
    },
  });

  let confirmedPaise = 0;
  let reservedPaise = 0;
  for (const r of redemptions) {
    const p = Math.round(Number(r.discountAmountInr) * 100);
    if (r.status === "REDEEMED") confirmedPaise += p;
    else if (r.status === "APPLIED") reservedPaise += p;
  }

  const remainingAvailableUsage =
    detail.usageLimit !== null ? Math.max(0, detail.usageLimit - detail.usedCount) : null;

  return {
    coupon: detail,
    summary: {
      usageLimit: detail.usageLimit,
      perCustomerUsageLimit: detail.perCustomerUsageLimit,
      reservedCount: detail.reservedCount,
      completedCount: detail.completedCount,
      releasedCount: detail.releasedCount,
      remainingAvailableUsage,
      confirmedDiscountTotalInr: (confirmedPaise / 100).toFixed(2),
      reservedDiscountTotalInr: (reservedPaise / 100).toFixed(2),
    },
    redemptions: redemptions.map((r) => ({
      id: r.id,
      orderReference: r.order.orderReference,
      orderStatus: r.order.orderStatus,
      paymentStatus: r.order.paymentStatus,
      redemptionStatus: r.status,
      discountAmountInr: r.discountAmountInr.toFixed(2),
      customerLabel: r.order.customerName,
      customerEmailMasked: maskEmail(r.customerEmailNormalized ?? r.order.customerEmail),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
    orderNavigationLimitation:
      "Full order detail management and refund administration routes are scheduled for Phase 9 (Admin Sales Management).",
  };
}

export async function createAdminCoupon(
  rawPayload: AdminCouponSavePayload,
  actor: ActorContext,
  options: { isPreviewFixture?: boolean } = {},
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; coupon: AdminCouponDetailDto } | ServiceFailure> {
  const validated = validateCouponSavePayload(rawPayload);
  if (!validated.ok) {
    return {
      ok: false,
      status: 422,
      code: "INVALID_COUPON_PAYLOAD",
      message: validated.issues[0]?.message || "Correct the highlighted coupon fields.",
      issues: validated.issues,
    };
  }
  const data = validated.data;

  const existing = await db.coupon.findUnique({ where: { code: data.code }, select: { id: true } });
  if (existing) {
    return {
      ok: false,
      status: 409,
      code: "COUPON_CODE_EXISTS",
      message: `A coupon with code "${data.code}" already exists.`,
      issues: [{ field: "code", message: "Choose a unique coupon code." }],
    };
  }

  if (data.productIds.length > 0) {
    const foundProducts = await db.product.count({ where: { id: { in: data.productIds } } });
    if (foundProducts !== data.productIds.length) {
      return { ok: false, status: 422, code: "INVALID_PRODUCTS", message: "One or more selected products were not found." };
    }
  }
  if (data.categoryIds.length > 0) {
    const foundCategories = await db.category.count({ where: { id: { in: data.categoryIds } } });
    if (foundCategories !== data.categoryIds.length) {
      return { ok: false, status: 422, code: "INVALID_CATEGORIES", message: "One or more selected categories were not found." };
    }
  }

  const created = await db.$transaction(async (tx) => {
    const row = await tx.coupon.create({
      data: {
        code: data.code,
        description: data.description,
        discountType: data.discountType,
        discountValue: new Prisma.Decimal(data.discountValue),
        maxDiscountInr: data.maxDiscountInr ? new Prisma.Decimal(data.maxDiscountInr) : null,
        minPurchaseInr: data.minPurchaseInr ? new Prisma.Decimal(data.minPurchaseInr) : null,
        usageLimit: data.usageLimit,
        perCustomerUsageLimit: data.perCustomerUsageLimit,
        isDraft: data.isDraft,
        isActive: data.isActive,
        isPreviewFixture: Boolean(options.isPreviewFixture && process.env.NODE_ENV !== "production"),
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
        endsAt: data.endsAt ? new Date(data.endsAt) : null,
        products: data.productIds.length
          ? { create: data.productIds.map((productId) => ({ productId })) }
          : undefined,
        categories: data.categoryIds.length
          ? { create: data.categoryIds.map((categoryId) => ({ categoryId })) }
          : undefined,
      },
      select: { id: true },
    });

    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: "COUPON_CREATED",
        targetType: "Coupon",
        targetRef: row.id,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: {
          couponCode: data.code,
          discountType: data.discountType,
          discountValue: data.discountValue,
          scope: data.scope,
          isDraft: data.isDraft,
          isActive: data.isActive,
          usageLimit: data.usageLimit,
          perCustomerUsageLimit: data.perCustomerUsageLimit,
        },
      },
      tx,
    );

    return (await getAdminCouponDetail(row.id, Boolean(options.isPreviewFixture), tx))!;
  });

  return { ok: true, coupon: created };
}

export async function updateAdminCoupon(
  id: string,
  rawPayload: AdminCouponSavePayload,
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; coupon: AdminCouponDetailDto } | ServiceFailure> {
  const validated = validateCouponSavePayload(rawPayload);
  if (!validated.ok) {
    return {
      ok: false,
      status: 422,
      code: "INVALID_COUPON_PAYLOAD",
      message: validated.issues[0]?.message || "Correct the highlighted coupon fields.",
      issues: validated.issues,
    };
  }
  const data = validated.data;

  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM Coupon WHERE id = ${id} FOR UPDATE
    `;
    if (locked.length === 0) {
      return { ok: false as const, status: 404, code: "COUPON_NOT_FOUND", message: "Coupon not found." };
    }

    const current = await tx.coupon.findUniqueOrThrow({
      where: { id },
      include: {
        products: { select: { productId: true } },
        categories: { select: { categoryId: true } },
        _count: { select: { redemptions: true } },
      },
    });

    if (
      data.expectedUpdatedAt
      && new Date(data.expectedUpdatedAt).getTime() !== current.updatedAt.getTime()
    ) {
      return {
        ok: false as const,
        status: 409,
        code: "CONCURRENCY_CONFLICT",
        message: "This coupon was modified by another administrator. Reload before saving.",
      };
    }

    if (current.archivedAt !== null && (data.isActive || data.isDraft)) {
      return {
        ok: false as const,
        status: 409,
        code: "COUPON_ARCHIVED",
        message: "Restore an archived coupon before activating it.",
      };
    }

    if (current._count.redemptions > 0 && current.code !== data.code) {
      return {
        ok: false as const,
        status: 409,
        code: "COUPON_CODE_LOCKED",
        message: "Coupon codes with redemption history cannot be renamed. Duplicate as a new coupon instead.",
        issues: [{ field: "code", message: "Code is locked after redemptions exist." }],
      };
    }

    if (current.code !== data.code) {
      const collision = await tx.coupon.findUnique({ where: { code: data.code }, select: { id: true } });
      if (collision && collision.id !== current.id) {
        return {
          ok: false as const,
          status: 409,
          code: "COUPON_CODE_EXISTS",
          message: `Coupon code "${data.code}" is already in use.`,
          issues: [{ field: "code", message: "Choose a unique coupon code." }],
        };
      }
    }

    if (data.usageLimit !== null && data.usageLimit < current.usedCount) {
      return {
        ok: false as const,
        status: 422,
        code: "USAGE_LIMIT_BELOW_USED",
        message: `Total usage limit cannot be reduced below existing usage (${current.usedCount}).`,
        issues: [{ field: "usageLimit", message: `Must be at least ${current.usedCount}.` }],
      };
    }

    await tx.couponProduct.deleteMany({ where: { couponId: current.id } });
    await tx.couponCategory.deleteMany({ where: { couponId: current.id } });

    await tx.coupon.update({
      where: { id: current.id },
      data: {
        code: data.code,
        description: data.description,
        discountType: data.discountType,
        discountValue: new Prisma.Decimal(data.discountValue),
        maxDiscountInr: data.maxDiscountInr ? new Prisma.Decimal(data.maxDiscountInr) : null,
        minPurchaseInr: data.minPurchaseInr ? new Prisma.Decimal(data.minPurchaseInr) : null,
        usageLimit: data.usageLimit,
        perCustomerUsageLimit: data.perCustomerUsageLimit,
        isDraft: data.isDraft,
        isActive: current.archivedAt ? false : data.isActive,
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
        endsAt: data.endsAt ? new Date(data.endsAt) : null,
        products: data.productIds.length
          ? { create: data.productIds.map((productId) => ({ productId })) }
          : undefined,
        categories: data.categoryIds.length
          ? { create: data.categoryIds.map((categoryId) => ({ categoryId })) }
          : undefined,
      },
    });

    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: "COUPON_UPDATED",
        targetType: "Coupon",
        targetRef: current.id,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: {
          couponCode: data.code,
          discountType: data.discountType,
          discountValue: data.discountValue,
          scope: data.scope,
          usageLimitChanged: current.usageLimit !== data.usageLimit,
          perCustomerLimitChanged: current.perCustomerUsageLimit !== data.perCustomerUsageLimit,
          eligibilityChanged:
            JSON.stringify(current.products.map((p) => p.productId).sort())
              !== JSON.stringify([...data.productIds].sort())
            || JSON.stringify(current.categories.map((c) => c.categoryId).sort())
              !== JSON.stringify([...data.categoryIds].sort()),
          previousActive: current.isActive,
          nextActive: current.archivedAt ? false : data.isActive,
        },
      },
      tx,
    );

    return {
      ok: true as const,
      coupon: (await getAdminCouponDetail(current.id, current.isPreviewFixture, tx))!,
    };
  });
}

export async function transitionAdminCouponStatus(
  id: string,
  action: AdminCouponLifecycleAction,
  expectedUpdatedAt: string | null | undefined,
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; coupon: AdminCouponDetailDto } | ServiceFailure> {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM Coupon WHERE id = ${id} FOR UPDATE
    `;
    if (locked.length === 0) {
      return { ok: false as const, status: 404, code: "COUPON_NOT_FOUND", message: "Coupon not found." };
    }

    const current = await tx.coupon.findUniqueOrThrow({ where: { id } });

    if (
      expectedUpdatedAt
      && new Date(expectedUpdatedAt).getTime() !== current.updatedAt.getTime()
    ) {
      return {
        ok: false as const,
        status: 409,
        code: "CONCURRENCY_CONFLICT",
        message: "This coupon was updated by another administrator. Refresh before continuing.",
      };
    }

    let updateData: Prisma.CouponUpdateInput;
    let eventType: string;

    if (action === "ACTIVATE") {
      if (current.archivedAt !== null) {
        return {
          ok: false as const,
          status: 409,
          code: "COUPON_ARCHIVED",
          message: "Restore an archived coupon before activating it.",
        };
      }
      updateData = { isDraft: false, isActive: true };
      eventType = "COUPON_ACTIVATED";
    } else if (action === "DEACTIVATE") {
      if (current.archivedAt !== null) {
        return {
          ok: false as const,
          status: 409,
          code: "COUPON_ARCHIVED",
          message: "Coupon is already archived and inactive.",
        };
      }
      updateData = { isDraft: false, isActive: false };
      eventType = "COUPON_DEACTIVATED";
    } else if (action === "ARCHIVE") {
      updateData = { archivedAt: now, isDraft: false, isActive: false };
      eventType = "COUPON_ARCHIVED";
    } else if (action === "RESTORE") {
      if (current.archivedAt === null) {
        return {
          ok: false as const,
          status: 409,
          code: "COUPON_NOT_ARCHIVED",
          message: "Coupon is not archived.",
        };
      }
      updateData = { archivedAt: null, isDraft: false, isActive: false };
      eventType = "COUPON_RESTORED";
    } else {
      return { ok: false as const, status: 422, code: "INVALID_ACTION", message: "Unsupported coupon action." };
    }

    await tx.coupon.update({ where: { id: current.id }, data: updateData });

    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType,
        targetType: "Coupon",
        targetRef: current.id,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: { couponCode: current.code, action },
      },
      tx,
    );

    return {
      ok: true as const,
      coupon: (await getAdminCouponDetail(current.id, current.isPreviewFixture, tx))!,
    };
  });
}

export async function duplicateAdminCoupon(
  id: string,
  actor: ActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; coupon: AdminCouponDetailDto } | ServiceFailure> {
  return db.$transaction(async (tx) => {
    const source = await tx.coupon.findUnique({
      where: { id },
      include: {
        products: { select: { productId: true } },
        categories: { select: { categoryId: true } },
      },
    });
    if (!source) {
      return { ok: false as const, status: 404, code: "COUPON_NOT_FOUND", message: "Source coupon not found." };
    }

    let candidateCode = `${source.code.slice(0, 32)}_COPY`;
    let suffix = 2;
    while (await tx.coupon.findUnique({ where: { code: candidateCode }, select: { id: true } })) {
      candidateCode = `${source.code.slice(0, 30)}_COPY${suffix}`;
      suffix += 1;
    }

    const created = await tx.coupon.create({
      data: {
        code: candidateCode,
        description: source.description,
        discountType: source.discountType,
        discountValue: source.discountValue,
        maxDiscountInr: source.maxDiscountInr,
        minPurchaseInr: source.minPurchaseInr,
        usageLimit: source.usageLimit,
        perCustomerUsageLimit: source.perCustomerUsageLimit,
        usedCount: 0,
        isDraft: false,
        isActive: false,
        archivedAt: null,
        isPreviewFixture: source.isPreviewFixture,
        startsAt: source.startsAt,
        endsAt: source.endsAt,
        products: source.products.length
          ? { create: source.products.map((p) => ({ productId: p.productId })) }
          : undefined,
        categories: source.categories.length
          ? { create: source.categories.map((c) => ({ categoryId: c.categoryId })) }
          : undefined,
      },
      select: { id: true },
    });

    await recordAdminAuditEvent(
      {
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: "COUPON_DUPLICATED",
        targetType: "Coupon",
        targetRef: created.id,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: {
          sourceCouponId: source.id,
          sourceCouponCode: source.code,
          couponCode: candidateCode,
        },
      },
      tx,
    );

    return {
      ok: true as const,
      coupon: (await getAdminCouponDetail(created.id, source.isPreviewFixture, tx))!,
    };
  });
}
