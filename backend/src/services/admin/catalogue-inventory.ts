import "server-only";
import {
  adminInventoryReasons,
  type AdminInventoryAdjustmentMode,
  type AdminInventoryItemDto,
  type AdminInventoryMovementDto,
  type AdminInventoryReasonCode,
  type AdminStockAlertState,
} from "@shared/admin-catalogue";
import { getPrisma } from "@/db/client";
import { getActiveReservedQuantityMap } from "@/db/inventory";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { recordAdminAuditEvent } from "@/services/admin/audit";

const VALID_REASON_SET = new Set<string>(adminInventoryReasons.map((r) => r.value));

export function classifyVariantStockStatus(variant: {
  isActive: boolean;
  manageStock: boolean;
  allowBackorders: boolean;
  stockQuantity: number | null;
  lowStockThreshold: number | null;
}, reservedQty: number): AdminStockAlertState {
  if (!variant.isActive) return "INACTIVE";
  if (!variant.manageStock || variant.stockQuantity === null) return "UNCONFIGURED";
  const available = Math.max(0, variant.stockQuantity - reservedQty);
  if (available <= 0) {
    return variant.allowBackorders ? "BACKORDER" : "OUT_OF_STOCK";
  }
  if (variant.lowStockThreshold !== null && available <= variant.lowStockThreshold) {
    return "LOW_STOCK";
  }
  return "IN_STOCK";
}

export async function listAdminInventory(
  filters: {
    search?: string;
    brandId?: string;
    productId?: string;
    status?: string;
    includeFixtures?: boolean;
    page?: number;
    limit?: number;
  } = {},
  db: PrismaClient = getPrisma(),
): Promise<{
  items: AdminInventoryItemDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const q = filters.search?.trim().replace(/[\\%_]/g, "\\$&");
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(50, Math.max(1, filters.limit ?? 20));
  const now = new Date();

  const where: Prisma.ProductVariantWhereInput = {
    product: {
      ...(filters.includeFixtures ? {} : { brand: { slug: { not: "preview-fixture-catalogue" } } }),
      ...(filters.brandId ? { brandId: filters.brandId } : {}),
    },
    ...(filters.productId ? { productId: filters.productId } : {}),
    ...(q
      ? {
          OR: [
            { sku: { contains: q } },
            { product: { name: { contains: q } } },
            { product: { slug: { contains: q } } },
          ],
        }
      : {}),
  };

  const rows = await db.productVariant.findMany({
    where,
    orderBy: [{ product: { name: "asc" } }, { sku: "asc" }],
    include: {
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          publication: true,
          purchaseEnabled: true,
          brand: { select: { id: true, name: true } },
        },
      },
      selections: {
        orderBy: [{ value: { attribute: { position: "asc" } } }],
        select: { value: { select: { label: true } } },
      },
    },
  });

  const reservedMap = await getActiveReservedQuantityMap(
    rows.map((r) => r.id),
    db,
    now,
  );

  const mapped: AdminInventoryItemDto[] = rows.map((row) => {
    const reserved = reservedMap.get(row.id) ?? 0;
    const available = row.stockQuantity === null ? null : Math.max(0, row.stockQuantity - reserved);
    const stockStatus = classifyVariantStockStatus(row, reserved);
    const variantLabel = row.selections.map((s) => s.value.label).join(" / ") || "Standard SKU";

    return {
      variantId: row.id,
      productId: row.product.id,
      productName: row.product.name,
      productSlug: row.product.slug,
      productPublication: row.product.publication,
      brandId: row.product.brand.id,
      brandName: row.product.brand.name,
      sku: row.sku,
      variantLabel,
      isActive: row.isActive,
      purchaseEnabled: row.product.purchaseEnabled,
      manageStock: row.manageStock,
      allowBackorders: row.allowBackorders,
      stockQuantity: row.stockQuantity,
      reservedQuantity: reserved,
      availableQuantity: available,
      lowStockThreshold: row.lowStockThreshold,
      stockStatus,
      updatedAt: row.updatedAt.toISOString(),
    };
  });

  const filtered = filters.status ? mapped.filter((item) => item.stockStatus === filters.status) : mapped;
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const slice = filtered.slice((page - 1) * limit, page * limit);

  return {
    items: slice,
    pagination: { page, limit, total, totalPages },
  };
}

export async function listInventoryMovements(
  filters: { variantId?: string; productId?: string; page?: number; limit?: number } = {},
  db: PrismaClient = getPrisma(),
): Promise<{
  items: AdminInventoryMovementDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(50, Math.max(1, filters.limit ?? 20));

  const where: Prisma.InventoryMovementWhereInput = {
    variant: {
      product: { brand: { slug: { not: "preview-fixture-catalogue" } } },
      ...(filters.productId ? { productId: filters.productId } : {}),
    },
    ...(filters.variantId ? { variantId: filters.variantId } : {}),
  };

  const [rows, total] = await Promise.all([
    db.inventoryMovement.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        variant: {
          select: {
            id: true,
            sku: true,
            product: { select: { name: true } },
          },
        },
      },
    }),
    db.inventoryMovement.count({ where }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      variantId: row.variantId,
      sku: row.variant.sku,
      productName: row.variant.product.name,
      type: row.type,
      quantityDelta: row.quantityDelta,
      quantityAfter: row.quantityAfter,
      reason: row.reason ?? null,
      notes: row.notes ?? null,
      actorEmail: row.actorEmail ?? null,
      reference: row.reference ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function adjustVariantInventory(
  input: {
    variantId: string;
    mode: AdminInventoryAdjustmentMode;
    quantity: number;
    reason: AdminInventoryReasonCode;
    notes?: string;
    enableStockManagement?: boolean;
    lowStockThreshold?: number | null;
    expectedUpdatedAt?: string | null;
  },
  actor: { adminUserId: string; actorEmail: string; correlationId: string },
  db: PrismaClient = getPrisma(),
): Promise<
  | { ok: true; item: AdminInventoryItemDto; movement: AdminInventoryMovementDto }
  | { ok: false; status: number; code: string; message: string }
> {
  if (!Number.isInteger(input.quantity) || input.quantity < 0) {
    return { ok: false, status: 422, code: "INVALID_QUANTITY", message: "Quantity must be a non-negative whole integer." };
  }
  if ((input.mode === "INCREASE" || input.mode === "DECREASE") && input.quantity <= 0) {
    return { ok: false, status: 422, code: "INVALID_QUANTITY", message: "Adjustment delta must be at least 1 unit." };
  }
  if (!VALID_REASON_SET.has(input.reason)) {
    return { ok: false, status: 422, code: "INVALID_REASON", message: "Select a valid inventory adjustment reason." };
  }
  if (input.lowStockThreshold !== undefined && input.lowStockThreshold !== null && (!Number.isInteger(input.lowStockThreshold) || input.lowStockThreshold < 0)) {
    return { ok: false, status: 422, code: "INVALID_THRESHOLD", message: "Low-stock threshold must be a non-negative whole integer." };
  }

  try {
    const result = await db.$transaction(async (tx) => {
      // Lock variant row to prevent race conditions during concurrent stock adjustments or reservations
      await tx.$queryRaw(
        Prisma.sql`SELECT id FROM \`ProductVariant\` WHERE id = ${input.variantId} FOR UPDATE`,
      );

      const variant = await tx.productVariant.findUnique({
        where: { id: input.variantId },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              publication: true,
              purchaseEnabled: true,
              brand: { select: { id: true, name: true } },
            },
          },
          selections: {
            orderBy: [{ value: { attribute: { position: "asc" } } }],
            select: { value: { select: { label: true } } },
          },
        },
      });

      if (!variant) {
        return { ok: false as const, status: 404, code: "VARIANT_NOT_FOUND", message: "SKU variant not found." };
      }

      if (input.expectedUpdatedAt && variant.updatedAt.toISOString() !== input.expectedUpdatedAt) {
        return {
          ok: false as const,
          status: 409,
          code: "CONCURRENCY_CONFLICT",
          message: "Stock record was updated by another session. Reload latest stock counts before adjusting.",
        };
      }

      const reservedMap = await getActiveReservedQuantityMap([variant.id], tx, new Date());
      const reserved = reservedMap.get(variant.id) ?? 0;

      if (!variant.manageStock && !input.enableStockManagement && input.mode !== "SET_COUNT") {
        return {
          ok: false as const,
          status: 422,
          code: "STOCK_MANAGEMENT_DISABLED",
          message: "Enable stock management or set an initial opening stock count before adjusting.",
        };
      }

      const previousStock = variant.stockQuantity ?? 0;
      let nextStock: number;
      if (input.mode === "INCREASE") {
        nextStock = previousStock + input.quantity;
      } else if (input.mode === "DECREASE") {
        nextStock = previousStock - input.quantity;
      } else {
        nextStock = input.quantity;
      }

      if (nextStock < 0) {
        return {
          ok: false as const,
          status: 422,
          code: "NEGATIVE_STOCK_BLOCKED",
          message: `Stock cannot fall below 0 (requested resulting stock: ${nextStock}).`,
        };
      }

      if (nextStock < reserved) {
        return {
          ok: false as const,
          status: 409,
          code: "INSUFFICIENT_STOCK_FOR_RESERVATIONS",
          message: `Cannot set physical stock to ${nextStock} because ${reserved} unit(s) are currently reserved in active checkout sessions.`,
        };
      }

      const delta = nextStock - previousStock;
      const shouldEnableManage = input.enableStockManagement ?? (input.mode === "SET_COUNT" ? true : variant.manageStock);
      const nextThreshold =
        input.lowStockThreshold !== undefined ? input.lowStockThreshold : variant.lowStockThreshold;

      const updated = await tx.productVariant.update({
        where: { id: variant.id },
        data: {
          stockQuantity: nextStock,
          manageStock: shouldEnableManage,
          lowStockThreshold: nextThreshold,
        },
      });

      const movementType =
        input.reason === "RESTOCK" || input.reason === "OPENING_STOCK"
          ? "RECEIPT"
          : input.reason === "RETURNED"
            ? "RETURN"
            : "ADJUSTMENT";

      const cleanNotes = input.notes?.trim().slice(0, 500) || null;
      const movement = await tx.inventoryMovement.create({
        data: {
          variantId: variant.id,
          type: movementType,
          quantityDelta: delta,
          quantityAfter: nextStock,
          reason: input.reason,
          notes: cleanNotes,
          actorAdminId: actor.adminUserId,
          actorEmail: actor.actorEmail,
          reference: `ADMIN:${actor.correlationId.slice(0, 36)}`,
        },
      });

      return {
        ok: true as const,
        variant,
        updated,
        movement,
        reserved,
      };
    });

    if (!result.ok) {
      return result;
    }

    await recordAdminAuditEvent({
      adminUserId: actor.adminUserId,
      actorEmail: actor.actorEmail,
      eventType: "INVENTORY_ADJUSTED",
      targetType: "ProductVariant",
      targetRef: result.variant.sku,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        productId: result.variant.product.id,
        mode: input.mode,
        reason: input.reason,
        quantityDelta: result.movement.quantityDelta,
        quantityAfter: result.movement.quantityAfter,
      },
    });

    const available = Math.max(0, (result.updated.stockQuantity ?? 0) - result.reserved);
    const variantLabel = result.variant.selections.map((s) => s.value.label).join(" / ") || "Standard SKU";

    return {
      ok: true,
      item: {
        variantId: result.updated.id,
        productId: result.variant.product.id,
        productName: result.variant.product.name,
        productSlug: result.variant.product.slug,
        productPublication: result.variant.product.publication,
        brandId: result.variant.product.brand.id,
        brandName: result.variant.product.brand.name,
        sku: result.updated.sku,
        variantLabel,
        isActive: result.updated.isActive,
        purchaseEnabled: result.variant.product.purchaseEnabled,
        manageStock: result.updated.manageStock,
        allowBackorders: result.updated.allowBackorders,
        stockQuantity: result.updated.stockQuantity,
        reservedQuantity: result.reserved,
        availableQuantity: available,
        lowStockThreshold: result.updated.lowStockThreshold,
        stockStatus: classifyVariantStockStatus(result.updated, result.reserved),
        updatedAt: result.updated.updatedAt.toISOString(),
      },
      movement: {
        id: result.movement.id,
        variantId: result.movement.variantId,
        sku: result.updated.sku,
        productName: result.variant.product.name,
        type: result.movement.type,
        quantityDelta: result.movement.quantityDelta,
        quantityAfter: result.movement.quantityAfter,
        reason: result.movement.reason,
        notes: result.movement.notes,
        actorEmail: result.movement.actorEmail,
        reference: result.movement.reference,
        createdAt: result.movement.createdAt.toISOString(),
      },
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes("deadlock")) {
      return { ok: false, status: 409, code: "CONCURRENT_STOCK_CONTENTION", message: "Please retry stock adjustment." };
    }
    throw error;
  }
}
