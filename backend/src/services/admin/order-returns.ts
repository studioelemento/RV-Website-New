import "server-only";
import { randomBytes } from "node:crypto";
import {
  adminOrderLimits,
  RETURN_CASE_ALLOWED_TRANSITIONS,
  sanitizeOrderPlainText,
  validateSafeTrackingUrl,
  type AdminReturnCaseDto,
  type ReturnCaseStatus,
  type ReturnIssueCategory,
  type ReturnItemDisposition,
  type ReturnResolutionType,
} from "@shared/admin-orders";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { withCartTx } from "@/db/cart";
import { lockOrderRow, lockVariantRowsInOrder } from "@/db/orders";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { createAdminRefundRequest, type OrderActorContext } from "@/services/admin/order-refunds";
import { enqueueOrderNotificationEvent } from "@/services/notifications/order-events";

type ServiceError = { ok: false; status: number; code: string; message: string };

const refAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function generateReturnReference(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const bytes = randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += refAlphabet[bytes[i] % refAlphabet.length];
  return `RVB-RET-${y}${m}${d}-${suffix}`;
}

export const returnCaseFullInclude = {
  order: {
    select: {
      id: true,
      orderReference: true,
      customerName: true,
      customerEmail: true,
      orderStatus: true,
      paymentStatus: true,
      returnRefundPolicyVersion: true,
      isPreviewFixtureOrder: true,
    },
  },
  items: {
    include: {
      orderItem: { select: { productName: true, sku: true, quantity: true } },
    },
    orderBy: { id: "asc" as const },
  },
  events: { orderBy: { createdAt: "asc" as const } },
  evidence: { orderBy: { createdAt: "asc" as const } },
  replacementShipments: { orderBy: { createdAt: "asc" as const } },
  refunds: {
    select: { id: true, refundReference: true, status: true, requestedAmountInr: true },
    orderBy: { requestedAt: "desc" as const },
  },
} satisfies Prisma.ReturnCaseInclude;

export type LoadedReturnCase = Prisma.ReturnCaseGetPayload<{ include: typeof returnCaseFullInclude }>;

export function mapAdminReturnCaseDto(rc: LoadedReturnCase, canViewPii: boolean): AdminReturnCaseDto {
  return {
    id: rc.id,
    caseReference: rc.caseReference,
    orderId: rc.orderId,
    orderReference: rc.order.orderReference,
    isPreviewFixture: rc.isPreviewFixture,
    customerDisplayName: rc.order.customerName,
    customerEmail: canViewPii ? rc.order.customerEmail : null,
    orderStatus: rc.order.orderStatus,
    paymentStatus: rc.order.paymentStatus,
    issueCategory: rc.issueCategory,
    status: rc.status,
    resolutionType: rc.resolutionType,
    customerReason: rc.customerReason,
    customerResolutionSummary: rc.customerResolutionSummary,
    internalNotes: rc.internalNotes,
    returnShippingPaidByRv: rc.returnShippingPaidByRv,
    policyVersion: rc.policyVersion,
    assignedAdminEmail: rc.assignedAdminEmail,
    decidedByEmail: rc.decidedByEmail,
    decidedAt: rc.decidedAt ? rc.decidedAt.toISOString() : null,
    resolvedAt: rc.resolvedAt ? rc.resolvedAt.toISOString() : null,
    createdAt: rc.createdAt.toISOString(),
    updatedAt: rc.updatedAt.toISOString(),
    items: rc.items.map((item) => ({
      id: item.id,
      orderItemId: item.orderItemId,
      productName: item.orderItem.productName,
      sku: item.orderItem.sku,
      orderedQuantity: item.orderItem.quantity,
      quantity: item.quantity,
      restockedQuantity: item.restockedQuantity,
      disposition: item.disposition,
      notes: item.notes,
    })),
    events: rc.events.map((e) => ({
      id: e.id,
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      note: e.note,
      actorEmail: e.actorEmail,
      createdAt: e.createdAt.toISOString(),
    })),
    evidence: rc.evidence.map((ev) => ({
      id: ev.id,
      originalFilename: ev.originalFilename,
      mimeType: ev.mimeType,
      sizeBytes: ev.sizeBytes,
      uploadedByType: ev.uploadedByType,
      createdAt: ev.createdAt.toISOString(),
    })),
    replacementShipments: rc.replacementShipments.map((s) => ({
      id: s.id,
      courierName: s.courierName,
      trackingNumber: s.trackingNumber,
      trackingUrl: s.trackingUrl,
      dispatchDate: s.dispatchDate ? s.dispatchDate.toISOString() : null,
      estimatedDeliveryDate: s.estimatedDeliveryDate ? s.estimatedDeliveryDate.toISOString() : null,
      deliveredAt: s.deliveredAt ? s.deliveredAt.toISOString() : null,
      notes: s.notes,
      isManualEntry: s.isManualEntry,
      isReplacementShipment: s.isReplacementShipment,
      returnCaseId: s.returnCaseId,
      recordedByEmail: s.recordedByEmail,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
    refunds: rc.refunds.map((rf) => ({
      id: rf.id,
      refundReference: rf.refundReference,
      status: rf.status,
      requestedAmountInr: rf.requestedAmountInr.toFixed(2),
    })),
  };
}

export async function listAdminReturnCases(
  params: {
    search?: string;
    status?: string;
    issueCategory?: string;
    includeFixtures?: boolean;
    page?: number;
    limit?: number;
  },
  canViewPii: boolean,
  db: PrismaClient = getPrisma(),
) {
  const fixtureMode = params.includeFixtures === true && process.env.NODE_ENV !== "production";
  const page = Math.max(1, Math.floor(params.page || 1));
  const limit = Math.min(50, Math.max(1, Math.floor(params.limit || 20)));
  const where: Prisma.ReturnCaseWhereInput = { isPreviewFixture: fixtureMode };

  if (params.status && params.status !== "ALL") {
    where.status = params.status as ReturnCaseStatus;
  }
  if (params.issueCategory && params.issueCategory !== "ALL") {
    where.issueCategory = params.issueCategory as ReturnIssueCategory;
  }
  const q = params.search?.trim();
  if (q) {
    where.OR = [
      { caseReference: { contains: q } },
      { order: { orderReference: { contains: q } } },
      { order: { customerName: { contains: q } } },
      ...(canViewPii ? [{ order: { customerEmail: { contains: q } } }] : []),
    ];
  }

  const [total, rows, statusCounts] = await Promise.all([
    db.returnCase.count({ where }),
    db.returnCase.findMany({
      where,
      include: returnCaseFullInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    db.returnCase.groupBy({
      by: ["status"],
      where: { isPreviewFixture: fixtureMode },
      _count: { _all: true },
    }),
  ]);

  const countsMap = new Map<string, number>();
  for (const sc of statusCounts) countsMap.set(sc.status, sc._count._all);

  return {
    summary: {
      total: Array.from(countsMap.values()).reduce((a, b) => a + b, 0),
      received: countsMap.get("RECEIVED") ?? 0,
      underReview: countsMap.get("UNDER_REVIEW") ?? 0,
      approved: countsMap.get("APPROVED") ?? 0,
      inProgress: countsMap.get("RESOLUTION_IN_PROGRESS") ?? 0,
      resolved: countsMap.get("RESOLVED") ?? 0,
      rejected: countsMap.get("REJECTED") ?? 0,
    },
    items: rows.map((rc) => mapAdminReturnCaseDto(rc, canViewPii)),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    fixtureMode,
  };
}

export async function getAdminReturnCaseDetail(
  returnCaseId: string,
  canViewPii: boolean,
  db: PrismaClient = getPrisma(),
): Promise<AdminReturnCaseDto | null> {
  const row = await db.returnCase.findUnique({
    where: { id: returnCaseId },
    include: returnCaseFullInclude,
  });
  return row ? mapAdminReturnCaseDto(row, canViewPii) : null;
}

export async function createAdminReturnCase(
  input: {
    orderId: string;
    issueCategory: ReturnIssueCategory;
    customerReason: string;
    items: { orderItemId: string; quantity: number }[];
    internalNotes?: string | null;
    returnShippingPaidByRv?: boolean;
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; returnCase: AdminReturnCaseDto } | ServiceError> {
  const customerReason = sanitizeOrderPlainText(input.customerReason, adminOrderLimits.returnReasonMax);
  if (!customerReason || customerReason.length < 10) {
    return {
      ok: false,
      status: 422,
      code: "INVALID_REASON",
      message: "Provide the customer issue reason (at least 10 characters).",
    };
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return {
      ok: false,
      status: 422,
      code: "ITEMS_REQUIRED",
      message: "Select at least one order item for the return/replacement case.",
    };
  }

  return withCartTx(db, async (tx): Promise<{ ok: true; returnCase: AdminReturnCaseDto } | ServiceError> => {
    await lockOrderRow(input.orderId, tx);
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      include: {
        items: true,
        returnCases: {
          where: { status: { not: "REJECTED" } },
          include: { items: true },
        },
      },
    });
    if (!order) {
      return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };
    }
    if (!["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED"].includes(order.orderStatus)) {
      return {
        ok: false,
        status: 422,
        code: "ORDER_NOT_ELIGIBLE_FOR_RETURN",
        message: "Returns and replacements apply only after dispatch or delivery. Use cancellation requests before dispatch.",
      };
    }

    // Track already claimed non-rejected quantities per orderItem
    const claimedMap = new Map<string, number>();
    for (const rc of order.returnCases) {
      for (const rci of rc.items) {
        claimedMap.set(rci.orderItemId, (claimedMap.get(rci.orderItemId) ?? 0) + rci.quantity);
      }
    }

    const dedup = new Set<string>();
    const validatedItems: { orderItemId: string; quantity: number }[] = [];
    for (const reqItem of input.items) {
      if (dedup.has(reqItem.orderItemId)) {
        return { ok: false, status: 422, code: "DUPLICATE_RETURN_ITEM", message: "Duplicate item line in return request." };
      }
      dedup.add(reqItem.orderItemId);
      const orderItem = order.items.find((oi) => oi.id === reqItem.orderItemId);
      if (!orderItem) {
        return { ok: false, status: 422, code: "INVALID_ORDER_ITEM", message: "Selected item does not belong to this order." };
      }
      const qty = Math.floor(reqItem.quantity);
      const remaining = orderItem.quantity - (claimedMap.get(orderItem.id) ?? 0);
      if (qty < 1 || qty > remaining) {
        return {
          ok: false,
          status: 422,
          code: "EXCEEDS_CLAIMABLE_QTY",
          message: `Cannot claim ${qty} unit(s) for ${orderItem.sku}. Remaining claimable quantity: ${Math.max(0, remaining)}.`,
        };
      }
      validatedItems.push({ orderItemId: orderItem.id, quantity: qty });
    }

    const rvResponsibleDefault = ["DAMAGED", "INCORRECT", "MISSING", "DEFECTIVE"].includes(
      input.issueCategory,
    );
    const created = await tx.returnCase.create({
      data: {
        caseReference: generateReturnReference(now),
        orderId: order.id,
        issueCategory: input.issueCategory,
        status: "RECEIVED",
        customerReason,
        internalNotes: sanitizeOrderPlainText(input.internalNotes, adminOrderLimits.noteMax),
        returnShippingPaidByRv: input.returnShippingPaidByRv ?? rvResponsibleDefault,
        policyVersion: order.returnRefundPolicyVersion,
        assignedAdminId: actor.admin.id,
        assignedAdminEmail: actor.admin.email,
        isPreviewFixture: order.isPreviewFixtureOrder,
        items: { create: validatedItems },
        events: {
          create: {
            fromStatus: null,
            toStatus: "RECEIVED",
            note: `Support-registered return/replacement case (${input.issueCategory}).`,
            actorAdminId: actor.admin.id,
            actorEmail: actor.admin.email,
          },
        },
      },
      include: returnCaseFullInclude,
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousOrderStatus: order.orderStatus,
        orderStatus: order.orderStatus,
        previousPaymentStatus: order.paymentStatus,
        paymentStatus: order.paymentStatus,
        actorType: "ADMIN",
        actorAdminId: actor.admin.id,
        actorEmail: actor.admin.email,
        customerFacing: true,
        reason: `Return/replacement case ${created.caseReference} received (${input.issueCategory}).`,
      },
    });

    await enqueueOrderNotificationEvent(
      {
        eventKey: `return:${created.id}:received`,
        eventType: "RETURN_ACKNOWLEDGED",
        orderId: order.id,
        targetEmail: order.customerEmail,
        targetMobile: order.customerMobile,
        payload: {
          orderReference: order.orderReference,
          caseReference: created.caseReference,
          issueCategory: input.issueCategory,
        },
      },
      tx,
    );

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "RETURN_CASE_CREATED",
      targetType: "ReturnCase",
      targetRef: created.caseReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        orderReference: order.orderReference,
        issueCategory: input.issueCategory,
        itemCount: validatedItems.length,
      },
    });

    return {
      ok: true,
      returnCase: mapAdminReturnCaseDto(created, actor.admin.permissions.includes("orders.customer_pii")),
    };
  });
}

export async function updateReturnCaseWorkflow(
  returnCaseId: string,
  input: {
    nextStatus: ReturnCaseStatus;
    resolutionType?: ReturnResolutionType | null;
    customerResolutionSummary?: string | null;
    internalNotes?: string | null;
    returnShippingPaidByRv?: boolean;
    note?: string | null;
    createRefundAmountInr?: number | string | null;
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; returnCase: AdminReturnCaseDto } | ServiceError> {
  const note = sanitizeOrderPlainText(input.note, adminOrderLimits.reasonMax);
  const summary = sanitizeOrderPlainText(input.customerResolutionSummary, adminOrderLimits.returnReasonMax);

  return withCartTx(db, async (tx): Promise<{ ok: true; returnCase: AdminReturnCaseDto } | ServiceError> => {
    const existing = await tx.returnCase.findUnique({
      where: { id: returnCaseId },
      select: { id: true, orderId: true },
    });
    if (!existing) {
      return { ok: false, status: 404, code: "RETURN_CASE_NOT_FOUND", message: "Return case not found." };
    }

    await lockOrderRow(existing.orderId, tx);
    const rc = await tx.returnCase.findUniqueOrThrow({
      where: { id: returnCaseId },
      include: { order: true, items: true },
    });

    const allowed = RETURN_CASE_ALLOWED_TRANSITIONS[rc.status];
    if (!allowed.includes(input.nextStatus)) {
      return {
        ok: false,
        status: 422,
        code: "INVALID_RETURN_TRANSITION",
        message: `Cannot transition return case from ${rc.status} to ${input.nextStatus}.`,
      };
    }

    if (input.nextStatus === "REJECTED" && (!note || note.length < 5)) {
      return {
        ok: false,
        status: 422,
        code: "REJECTION_REASON_REQUIRED",
        message: "Provide a documented reason when rejecting a return/replacement request.",
      };
    }

    const nextResolution = input.resolutionType ?? rc.resolutionType;
    if (input.nextStatus === "APPROVED" && !nextResolution) {
      return {
        ok: false,
        status: 422,
        code: "RESOLUTION_REQUIRED",
        message: "Select an approved resolution (Replacement, Full Refund, Partial Refund, or Other Lawful).",
      };
    }

    const isDecision = input.nextStatus === "APPROVED" || input.nextStatus === "REJECTED";
    await tx.returnCase.update({
      where: { id: rc.id },
      data: {
        status: input.nextStatus,
        resolutionType: nextResolution,
        customerResolutionSummary: summary ?? rc.customerResolutionSummary,
        internalNotes:
          input.internalNotes !== undefined
            ? sanitizeOrderPlainText(input.internalNotes, adminOrderLimits.noteMax)
            : rc.internalNotes,
        returnShippingPaidByRv:
          input.returnShippingPaidByRv !== undefined
            ? input.returnShippingPaidByRv
            : rc.returnShippingPaidByRv,
        decidedByAdminId: isDecision ? actor.admin.id : rc.decidedByAdminId,
        decidedByEmail: isDecision ? actor.admin.email : rc.decidedByEmail,
        decidedAt: isDecision ? now : rc.decidedAt,
        resolvedAt: input.nextStatus === "RESOLVED" ? now : rc.resolvedAt,
        events: {
          create: {
            fromStatus: rc.status,
            toStatus: input.nextStatus,
            note: note ?? summary ?? `Case moved to ${input.nextStatus}`,
            actorAdminId: actor.admin.id,
            actorEmail: actor.admin.email,
          },
        },
      },
    });

    // Optional linked refund creation when approved for FULL_REFUND / PARTIAL_REFUND
    if (
      input.nextStatus === "APPROVED" &&
      (nextResolution === "FULL_REFUND" || nextResolution === "PARTIAL_REFUND") &&
      input.createRefundAmountInr !== null &&
      input.createRefundAmountInr !== undefined &&
      Number(input.createRefundAmountInr) > 0
    ) {
      const refRes = await createAdminRefundRequest(
        {
          orderId: rc.orderId,
          refundType: nextResolution === "FULL_REFUND" ? "FULL" : "PARTIAL",
          requestedAmountInr: input.createRefundAmountInr,
          reason: note ?? `Refund obligation from return case ${rc.caseReference}`,
          returnCaseId: rc.id,
        },
        actor,
        db,
        now,
        tx,
      );
      if (!refRes.ok) {
        throw new Error(`REFUND_LINK_FAILED:${refRes.code}:${refRes.message}`);
      }
    }

    if (input.nextStatus === "RESOLVED" || isDecision) {
      await enqueueOrderNotificationEvent(
        {
          eventKey: `return:${rc.id}:${input.nextStatus}`,
          eventType: "RETURN_RESOLVED",
          orderId: rc.orderId,
          targetEmail: rc.order.customerEmail,
          targetMobile: rc.order.customerMobile,
          payload: {
            orderReference: rc.order.orderReference,
            caseReference: rc.caseReference,
            status: input.nextStatus,
            resolutionType: nextResolution,
          },
        },
        tx,
      );
    }

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "RETURN_CASE_UPDATED",
      targetType: "ReturnCase",
      targetRef: rc.caseReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        orderReference: rc.order.orderReference,
        fromStatus: rc.status,
        toStatus: input.nextStatus,
        resolutionType: nextResolution,
      },
    });

    const refreshed = await tx.returnCase.findUniqueOrThrow({
      where: { id: rc.id },
      include: returnCaseFullInclude,
    });
    return {
      ok: true,
      returnCase: mapAdminReturnCaseDto(refreshed, actor.admin.permissions.includes("orders.customer_pii")),
    };
  }).catch((err: unknown): ServiceError => {
    const msg = err instanceof Error ? err.message : "";
    if (msg.startsWith("REFUND_LINK_FAILED:")) {
      const [, code, ...rest] = msg.split(":");
      return { ok: false, status: 422, code, message: rest.join(":") };
    }
    throw err;
  });
}

/**
 * Explicit physical inventory reconciliation for a return case line.
 * Damaged, expired, compromised, or unreturned items NEVER increase sellable stock.
 */
export async function reconcileReturnItemInventory(
  returnCaseId: string,
  input: {
    returnCaseItemId: string;
    disposition: ReturnItemDisposition;
    restockQuantity: number;
    reason: string;
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; returnCase: AdminReturnCaseDto } | ServiceError> {
  const reason = sanitizeOrderPlainText(input.reason, adminOrderLimits.reasonMax);
  if (!reason || reason.length < 5) {
    return { ok: false, status: 422, code: "REASON_REQUIRED", message: "A reconciliation reason is required." };
  }

  return withCartTx(db, async (tx): Promise<{ ok: true; returnCase: AdminReturnCaseDto } | ServiceError> => {
    const rc = await tx.returnCase.findUnique({
      where: { id: returnCaseId },
      include: {
        order: true,
        items: { include: { orderItem: true } },
      },
    });
    if (!rc) return { ok: false, status: 404, code: "RETURN_CASE_NOT_FOUND", message: "Return case not found." };

    const line = rc.items.find((i) => i.id === input.returnCaseItemId);
    if (!line) return { ok: false, status: 404, code: "RETURN_ITEM_NOT_FOUND", message: "Return item not found." };

    const addQty = Math.floor(input.restockQuantity);
    if (input.disposition !== "RESTOCKED_SELLABLE" && addQty !== 0) {
      return {
        ok: false,
        status: 422,
        code: "NON_SELLABLE_RESTOCK_BLOCKED",
        message: "Only inspected sellable items (RESTOCKED_SELLABLE) may be returned to sellable inventory.",
      };
    }
    if (addQty < 0 || line.restockedQuantity + addQty > line.quantity) {
      return {
        ok: false,
        status: 422,
        code: "RESTOCK_QTY_EXCEEDED",
        message: `Cannot restock ${addQty} unit(s); already restocked ${line.restockedQuantity} of ${line.quantity}.`,
      };
    }

    if (addQty > 0) {
      await lockVariantRowsInOrder([line.orderItem.variantId], tx);
      const variant = await tx.productVariant.findUniqueOrThrow({
        where: { id: line.orderItem.variantId },
        select: { id: true, manageStock: true, stockQuantity: true },
      });
      if (variant.manageStock && variant.stockQuantity !== null) {
        const nextStock = variant.stockQuantity + addQty;
        await tx.productVariant.update({
          where: { id: variant.id },
          data: { stockQuantity: nextStock },
        });
        await tx.inventoryMovement.create({
          data: {
            variantId: variant.id,
            type: "RETURN",
            quantityDelta: addQty,
            quantityAfter: nextStock,
            reason: `Return ${rc.caseReference}: ${input.disposition}`,
            notes: reason,
            actorAdminId: actor.admin.id,
            actorEmail: actor.admin.email,
            reference: rc.order.orderReference,
          },
        });
      }
    }

    await tx.returnCaseItem.update({
      where: { id: line.id },
      data: {
        disposition: input.disposition,
        restockedQuantity: line.restockedQuantity + addQty,
        notes: reason,
      },
    });

    await tx.returnCaseEvent.create({
      data: {
        returnCaseId: rc.id,
        fromStatus: rc.status,
        toStatus: rc.status,
        note: `Inventory reconciled for ${line.orderItem.sku}: ${input.disposition}${addQty > 0 ? ` (+${addQty} sellable)` : " (0 restocked)"} — ${reason}`,
        actorAdminId: actor.admin.id,
        actorEmail: actor.admin.email,
      },
    });

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "RETURN_INVENTORY_RECONCILED",
      targetType: "ReturnCase",
      targetRef: rc.caseReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        orderReference: rc.order.orderReference,
        sku: line.orderItem.sku,
        disposition: input.disposition,
        restockedDelta: addQty,
      },
    });

    const refreshed = await tx.returnCase.findUniqueOrThrow({
      where: { id: rc.id },
      include: returnCaseFullInclude,
    });
    return {
      ok: true,
      returnCase: mapAdminReturnCaseDto(refreshed, actor.admin.permissions.includes("orders.customer_pii")),
    };
  });
}

/**
 * Records a replacement shipment linked to an approved ReturnCase without creating
 * a new paid Order or consuming coupons a second time. Deducts replacement SKU stock atomically.
 */
export async function recordReplacementShipment(
  returnCaseId: string,
  input: {
    courierName: string;
    trackingNumber?: string | null;
    trackingUrl?: string | null;
    dispatchDate?: string | null;
    estimatedDeliveryDate?: string | null;
    notes?: string | null;
    deductStock?: boolean;
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; returnCase: AdminReturnCaseDto } | ServiceError> {
  const courierName = sanitizeOrderPlainText(input.courierName, adminOrderLimits.courierNameMax);
  if (!courierName) {
    return { ok: false, status: 422, code: "COURIER_REQUIRED", message: "Courier name is required." };
  }
  const urlCheck = validateSafeTrackingUrl(input.trackingUrl);
  if (!urlCheck.ok) {
    return { ok: false, status: 422, code: "INVALID_TRACKING_URL", message: urlCheck.message };
  }

  return withCartTx(db, async (tx): Promise<{ ok: true; returnCase: AdminReturnCaseDto } | ServiceError> => {
    const rc = await tx.returnCase.findUnique({
      where: { id: returnCaseId },
      include: { order: true, items: { include: { orderItem: true } }, replacementShipments: true },
    });
    if (!rc) return { ok: false, status: 404, code: "RETURN_CASE_NOT_FOUND", message: "Return case not found." };
    if (!["APPROVED", "RESOLUTION_IN_PROGRESS"].includes(rc.status) || rc.resolutionType !== "REPLACEMENT") {
      return {
        ok: false,
        status: 422,
        code: "REPLACEMENT_NOT_APPROVED",
        message: "Replacement shipments require an approved case with REPLACEMENT resolution.",
      };
    }

    if (input.deductStock !== false && rc.replacementShipments.length === 0) {
      await lockVariantRowsInOrder(
        rc.items.map((i) => i.orderItem.variantId),
        tx,
      );
      for (const line of rc.items) {
        const variant = await tx.productVariant.findUniqueOrThrow({
          where: { id: line.orderItem.variantId },
          select: { id: true, sku: true, manageStock: true, allowBackorders: true, stockQuantity: true },
        });
        if (variant.manageStock && variant.stockQuantity !== null) {
          const nextStock = variant.stockQuantity - line.quantity;
          if (!variant.allowBackorders && nextStock < 0) {
            return {
              ok: false,
              status: 422,
              code: "INSUFFICIENT_REPLACEMENT_STOCK",
              message: `Insufficient stock for replacement SKU ${variant.sku} (available: ${variant.stockQuantity}, needed: ${line.quantity}).`,
            };
          }
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { stockQuantity: nextStock },
          });
          await tx.inventoryMovement.create({
            data: {
              variantId: variant.id,
              type: "ADJUSTMENT",
              quantityDelta: -line.quantity,
              quantityAfter: nextStock,
              reason: `Replacement shipment for ${rc.caseReference}`,
              notes: `Linked to original order ${rc.order.orderReference} (no duplicate sale or coupon use).`,
              actorAdminId: actor.admin.id,
              actorEmail: actor.admin.email,
              reference: rc.caseReference,
            },
          });
        }
      }
    }

    await tx.orderShipment.create({
      data: {
        orderId: rc.orderId,
        returnCaseId: rc.id,
        courierName,
        trackingNumber: sanitizeOrderPlainText(input.trackingNumber, adminOrderLimits.trackingNumberMax),
        trackingUrl: urlCheck.url,
        dispatchDate: input.dispatchDate ? new Date(input.dispatchDate) : now,
        estimatedDeliveryDate: input.estimatedDeliveryDate ? new Date(input.estimatedDeliveryDate) : null,
        notes: sanitizeOrderPlainText(input.notes, adminOrderLimits.reasonMax),
        isManualEntry: true,
        isReplacementShipment: true,
        recordedByAdminId: actor.admin.id,
        recordedByEmail: actor.admin.email,
      },
    });

    await tx.returnCase.update({
      where: { id: rc.id },
      data: {
        status: "RESOLUTION_IN_PROGRESS",
        events: {
          create: {
            fromStatus: rc.status,
            toStatus: "RESOLUTION_IN_PROGRESS",
            note: `Replacement shipment recorded (${courierName}${input.trackingNumber ? ` · ${input.trackingNumber}` : ""}).`,
            actorAdminId: actor.admin.id,
            actorEmail: actor.admin.email,
          },
        },
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: rc.orderId,
        previousOrderStatus: rc.order.orderStatus,
        orderStatus: rc.order.orderStatus,
        previousPaymentStatus: rc.order.paymentStatus,
        paymentStatus: rc.order.paymentStatus,
        actorType: "ADMIN",
        actorAdminId: actor.admin.id,
        actorEmail: actor.admin.email,
        customerFacing: true,
        reason: `Replacement shipment dispatched for ${rc.caseReference} via ${courierName} (manual tracking entry).`,
      },
    });

    await enqueueOrderNotificationEvent(
      {
        eventKey: `return:${rc.id}:replacement:${rc.replacementShipments.length + 1}`,
        eventType: "ORDER_TRACKING_UPDATED",
        orderId: rc.orderId,
        targetEmail: rc.order.customerEmail,
        targetMobile: rc.order.customerMobile,
        payload: {
          orderReference: rc.order.orderReference,
          caseReference: rc.caseReference,
          courierName,
          trackingNumber: input.trackingNumber ?? null,
          isReplacementShipment: true,
        },
      },
      tx,
    );

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "REPLACEMENT_SHIPMENT_RECORDED",
      targetType: "ReturnCase",
      targetRef: rc.caseReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        orderReference: rc.order.orderReference,
        courierName,
        trackingNumber: input.trackingNumber ?? null,
      },
    });

    const refreshed = await tx.returnCase.findUniqueOrThrow({
      where: { id: rc.id },
      include: returnCaseFullInclude,
    });
    return {
      ok: true,
      returnCase: mapAdminReturnCaseDto(refreshed, actor.admin.permissions.includes("orders.customer_pii")),
    };
  });
}
