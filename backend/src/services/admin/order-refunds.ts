import "server-only";
import { randomBytes } from "node:crypto";
import {
  adminOrderLimits,
  REFUND_STATUS_ALLOWED_TRANSITIONS,
  sanitizeOrderPlainText,
  type AdminRefundDto,
  type RefundStatus,
  type RefundType,
} from "@shared/admin-orders";
import type { AdminProfileDto } from "@shared/admin";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { lockOrderRow } from "@/db/orders";
import { withCartTx } from "@/db/cart";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { paiseToDecimal } from "@/services/commercial/tax";
import { enqueueOrderNotificationEvent } from "@/services/notifications/order-events";
import { computeRefundInitiationDeadline } from "@/services/admin/business-calendar";

export type OrderActorContext = {
  admin: AdminProfileDto;
  correlationId?: string | null;
};

type ServiceError = { ok: false; status: number; code: string; message: string };

const refAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateRefundReference(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const bytes = randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += refAlphabet[bytes[i] % refAlphabet.length];
  return `RVB-REF-${y}${m}${d}-${suffix}`;
}

export function decimalToPaise(val: Prisma.Decimal | string | number | null | undefined): number {
  if (val === null || val === undefined) return 0;
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function paiseToInrStr(paise: number): string {
  return paiseToDecimal(paise).toFixed(2);
}

/**
 * Computes exact refund accounting totals for an order using integer-paise arithmetic.
 * Preserves unknown-legacy-partial-refund safeguards when paymentStatus is PARTIALLY_REFUNDED
 * without corresponding COMPLETED OrderRefund ledger entries.
 */
export function computeOrderRefundAccounting(params: {
  finalPayableAmountInr: Prisma.Decimal;
  paymentStatus: string;
  refunds: readonly {
    status: string;
    requestedAmountInr: Prisma.Decimal;
    approvedAmountInr: Prisma.Decimal | null;
    confirmedRefundedAmountInr: Prisma.Decimal | null;
  }[];
}) {
  const payablePaise = decimalToPaise(params.finalPayableAmountInr);
  const isPaidFamily = ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(params.paymentStatus);

  let confirmedRefundedPaise = 0;
  let approvedUncompletedPaise = 0;
  let requestedReservedPaise = 0;
  let completedRefundCount = 0;

  for (const r of params.refunds) {
    if (r.status === "COMPLETED") {
      completedRefundCount += 1;
      confirmedRefundedPaise += decimalToPaise(r.confirmedRefundedAmountInr ?? r.approvedAmountInr ?? r.requestedAmountInr);
    } else if (r.status === "APPROVED" || r.status === "AWAITING_INITIATION" || r.status === "PROCESSING") {
      approvedUncompletedPaise += decimalToPaise(r.approvedAmountInr ?? r.requestedAmountInr);
    } else if (r.status === "REQUESTED") {
      requestedReservedPaise += decimalToPaise(r.requestedAmountInr);
    }
  }

  const hasUnknownLegacyPartialRefund =
    params.paymentStatus === "PARTIALLY_REFUNDED" && completedRefundCount === 0;

  if (params.paymentStatus === "REFUNDED" && completedRefundCount === 0) {
    confirmedRefundedPaise = payablePaise;
  }

  const committedPaise = confirmedRefundedPaise + approvedUncompletedPaise;
  const remainingRefundablePaise = isPaidFamily
    ? payablePaise > committedPaise
      ? payablePaise - committedPaise
      : 0
    : 0;

  const netCollectedCalculable = !hasUnknownLegacyPartialRefund;
  const netCollectedPaise = !isPaidFamily
    ? 0
    : payablePaise > confirmedRefundedPaise
      ? payablePaise - confirmedRefundedPaise
      : 0;

  return {
    payablePaise,
    confirmedRefundedPaise,
    approvedUncompletedPaise,
    requestedReservedPaise,
    remainingRefundablePaise,
    hasUnknownLegacyPartialRefund,
    netCollectedCalculable,
    netCollectedPaise: netCollectedCalculable ? netCollectedPaise : null,
    confirmedRefundedTotalInr: paiseToInrStr(confirmedRefundedPaise),
    approvedUncompletedRefundTotalInr: paiseToInrStr(approvedUncompletedPaise),
    remainingRefundableInr: hasUnknownLegacyPartialRefund ? "0.00" : paiseToInrStr(remainingRefundablePaise),
    netCollectedAmountInr: netCollectedCalculable ? paiseToInrStr(netCollectedPaise) : null,
    completedRefundCount,
  };
}

export const refundFullInclude = {
  order: {
    select: {
      id: true,
      orderReference: true,
      customerName: true,
      customerEmail: true,
      finalPayableAmountInr: true,
      paymentStatus: true,
      isPreviewFixtureOrder: true,
      refunds: {
        select: {
          status: true,
          requestedAmountInr: true,
          approvedAmountInr: true,
          confirmedRefundedAmountInr: true,
        },
      },
    },
  },
  returnCase: {
    select: { id: true, caseReference: true },
  },
  items: {
    include: {
      orderItem: { select: { productName: true, sku: true } },
    },
  },
  history: { orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.OrderRefundInclude;

export type LoadedRefund = Prisma.OrderRefundGetPayload<{ include: typeof refundFullInclude }>;

export function mapAdminRefundDto(r: LoadedRefund, canViewPii: boolean): AdminRefundDto {
  const acct = computeOrderRefundAccounting({
    finalPayableAmountInr: r.order.finalPayableAmountInr,
    paymentStatus: r.order.paymentStatus,
    refunds: r.order.refunds,
  });

  return {
    id: r.id,
    refundReference: r.refundReference,
    orderId: r.orderId,
    orderReference: r.order.orderReference,
    isPreviewFixture: r.isPreviewFixture,
    customerDisplayName: r.order.customerName,
    customerEmail: canViewPii ? r.order.customerEmail : null,
    originalPaymentAmountInr: r.order.finalPayableAmountInr.toFixed(2),
    remainingRefundableAmountInr: acct.remainingRefundableInr,
    refundType: r.refundType,
    status: r.status,
    requestedAmountInr: r.requestedAmountInr.toFixed(2),
    approvedAmountInr: r.approvedAmountInr ? r.approvedAmountInr.toFixed(2) : null,
    confirmedRefundedAmountInr: r.confirmedRefundedAmountInr
      ? r.confirmedRefundedAmountInr.toFixed(2)
      : null,
    currency: r.currency,
    reason: r.reason,
    providerRefundReference: r.providerRefundReference,
    failureReason: r.failureReason,
    cancellationRequestId: r.cancellationRequestId,
    returnCaseId: r.returnCaseId,
    returnCaseReference: r.returnCase?.caseReference ?? null,
    requestedAt: r.requestedAt.toISOString(),
    approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
    initiatedAt: r.initiatedAt ? r.initiatedAt.toISOString() : null,
    initiationDeadlineAt: r.initiationDeadlineAt ? r.initiationDeadlineAt.toISOString() : null,
    completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    failedAt: r.failedAt ? r.failedAt.toISOString() : null,
    requestedByEmail: r.requestedByEmail,
    approvedByEmail: r.approvedByEmail,
    items: r.items.map((item) => ({
      id: item.id,
      orderItemId: item.orderItemId,
      productName: item.orderItem.productName,
      sku: item.orderItem.sku,
      quantity: item.quantity,
      allocatedAmountInr: item.allocatedAmountInr.toFixed(2),
    })),
    history: r.history.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      actorType: h.actorType,
      actorEmail: h.actorEmail,
      providerRef: h.providerRef,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export async function listAdminRefunds(
  params: {
    search?: string;
    status?: string;
    refundType?: string;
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
  const where: Prisma.OrderRefundWhereInput = { isPreviewFixture: fixtureMode };

  if (params.status && params.status !== "ALL") {
    where.status = params.status as RefundStatus;
  }
  if (params.refundType && params.refundType !== "ALL") {
    where.refundType = params.refundType as RefundType;
  }
  const q = params.search?.trim();
  if (q) {
    where.OR = [
      { refundReference: { contains: q } },
      { providerRefundReference: { contains: q } },
      { order: { orderReference: { contains: q } } },
      { order: { customerName: { contains: q } } },
      ...(canViewPii ? [{ order: { customerEmail: { contains: q } } }] : []),
    ];
  }

  const [total, rows, statusCounts] = await Promise.all([
    db.orderRefund.count({ where }),
    db.orderRefund.findMany({
      where,
      include: refundFullInclude,
      orderBy: { requestedAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    db.orderRefund.groupBy({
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
      requested: countsMap.get("REQUESTED") ?? 0,
      approved: countsMap.get("APPROVED") ?? 0,
      awaitingInitiation: countsMap.get("AWAITING_INITIATION") ?? 0,
      processing: countsMap.get("PROCESSING") ?? 0,
      completed: countsMap.get("COMPLETED") ?? 0,
      failed: countsMap.get("FAILED") ?? 0,
    },
    items: rows.map((r) => mapAdminRefundDto(r, canViewPii)),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    fixtureMode,
  };
}

export async function getAdminRefundDetail(
  refundId: string,
  canViewPii: boolean,
  db: PrismaClient = getPrisma(),
): Promise<AdminRefundDto | null> {
  const row = await db.orderRefund.findUnique({
    where: { id: refundId },
    include: refundFullInclude,
  });
  return row ? mapAdminRefundDto(row, canViewPii) : null;
}

export async function createAdminRefundRequest(
  input: {
    orderId: string;
    refundType: RefundType;
    requestedAmountInr: number | string;
    reason: string;
    cancellationRequestId?: string | null;
    returnCaseId?: string | null;
    idempotencyKey?: string | null;
    items?: { orderItemId: string; quantity: number; allocatedAmountInr: number | string }[];
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
  now = new Date(),
  externalTx?: Prisma.TransactionClient,
): Promise<{ ok: true; refund: AdminRefundDto; idempotent?: boolean } | ServiceError> {
  const reason = sanitizeOrderPlainText(input.reason, adminOrderLimits.reasonMax);
  if (!reason || reason.length < 5) {
    return {
      ok: false,
      status: 422,
      code: "INVALID_REFUND_REASON",
      message: "Provide a clear refund reason (at least 5 characters).",
    };
  }

  const requestedPaise = decimalToPaise(input.requestedAmountInr);
  if (
    requestedPaise <= 0 ||
    requestedPaise > adminOrderLimits.maxRefundAmountInr * 100
  ) {
    return {
      ok: false,
      status: 422,
      code: "INVALID_REFUND_AMOUNT",
      message: "Refund amount must be greater than zero.",
    };
  }

  const run = async (tx: Prisma.TransactionClient): Promise<{ ok: true; refund: AdminRefundDto; idempotent?: boolean } | ServiceError> => {
    if (input.idempotencyKey) {
      const existing = await tx.orderRefund.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: refundFullInclude,
      });
      if (existing) {
        if (existing.orderId !== input.orderId) {
          return {
            ok: false,
            status: 409,
            code: "IDEMPOTENCY_CONFLICT",
            message: "Idempotency key is already bound to another order refund.",
          };
        }
        return {
          ok: true,
          idempotent: true,
          refund: mapAdminRefundDto(existing, actor.admin.permissions.includes("orders.customer_pii")),
        };
      }
    }

    await lockOrderRow(input.orderId, tx);
    const order = await tx.order.findUnique({
      where: { id: input.orderId },
      include: {
        paymentAttempts: { where: { status: "PAID" }, orderBy: { createdAt: "desc" }, take: 1 },
        refunds: true,
        items: true,
      },
    });
    if (!order) {
      return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };
    }
    if (!["PAID", "PARTIALLY_REFUNDED"].includes(order.paymentStatus)) {
      return {
        ok: false,
        status: 422,
        code: "ORDER_NOT_REFUNDABLE",
        message: "Only verified paid orders can receive refund requests.",
      };
    }

    const acct = computeOrderRefundAccounting({
      finalPayableAmountInr: order.finalPayableAmountInr,
      paymentStatus: order.paymentStatus,
      refunds: order.refunds,
    });
    if (acct.hasUnknownLegacyPartialRefund) {
      return {
        ok: false,
        status: 422,
        code: "LEGACY_PARTIAL_REFUND_UNKNOWN",
        message: "Cannot calculate remaining refundable amount because a legacy partial refund lacks itemized records.",
      };
    }

    // Check against already approved/completed + open requested reservations
    const maxRequestable =
      acct.payablePaise - (acct.confirmedRefundedPaise + acct.approvedUncompletedPaise + acct.requestedReservedPaise);
    if (requestedPaise > maxRequestable) {
      return {
        ok: false,
        status: 422,
        code: "REFUND_EXCEEDS_REMAINING",
        message: `Requested refund exceeds remaining refundable balance (INR ${paiseToInrStr(maxRequestable > 0 ? maxRequestable : 0)}).`,
      };
    }

    if (input.refundType === "FULL" && requestedPaise !== acct.remainingRefundablePaise) {
      return {
        ok: false,
        status: 422,
        code: "FULL_REFUND_AMOUNT_MISMATCH",
        message: `Full refund must match the remaining refundable balance (INR ${acct.remainingRefundableInr}).`,
      };
    }

    // Validate item allocations if provided
    const validatedItems: { orderItemId: string; quantity: number; allocatedPaise: number }[] = [];
    if (input.items && input.items.length > 0) {
      let sumPaise = 0;
      for (const line of input.items) {
        const orderItem = order.items.find((oi) => oi.id === line.orderItemId);
        if (!orderItem) {
          return { ok: false, status: 422, code: "INVALID_ORDER_ITEM", message: "Refund item does not belong to this order." };
        }
        const qty = Math.floor(line.quantity);
        if (qty < 1 || qty > orderItem.quantity) {
          return { ok: false, status: 422, code: "INVALID_REFUND_QTY", message: `Invalid refund quantity for SKU ${orderItem.sku}.` };
        }
        const alloc = decimalToPaise(line.allocatedAmountInr);
        if (alloc < 0) {
          return { ok: false, status: 422, code: "INVALID_REFUND_AMOUNT", message: "Item refund allocation cannot be negative." };
        }
        sumPaise += alloc;
        validatedItems.push({ orderItemId: orderItem.id, quantity: qty, allocatedPaise: alloc });
      }
      if (sumPaise > requestedPaise) {
        return {
          ok: false,
          status: 422,
          code: "ALLOCATION_EXCEEDS_TOTAL",
          message: "Sum of item refund allocations exceeds total requested refund amount.",
        };
      }
    }

    const created = await tx.orderRefund.create({
      data: {
        refundReference: generateRefundReference(now),
        orderId: order.id,
        paymentAttemptId: order.paymentAttempts[0]?.id ?? null,
        cancellationRequestId: input.cancellationRequestId ?? null,
        returnCaseId: input.returnCaseId ?? null,
        refundType: input.refundType,
        status: "REQUESTED",
        requestedAmountInr: paiseToDecimal(requestedPaise),
        currency: order.currency,
        reason,
        idempotencyKey: input.idempotencyKey ?? null,
        requestedAt: now,
        requestedByAdminId: actor.admin.id,
        requestedByEmail: actor.admin.email,
        isPreviewFixture: order.isPreviewFixtureOrder,
        items:
          validatedItems.length > 0
            ? {
                create: validatedItems.map((vi) => ({
                  orderItemId: vi.orderItemId,
                  quantity: vi.quantity,
                  allocatedAmountInr: paiseToDecimal(vi.allocatedPaise),
                })),
              }
            : undefined,
        history: {
          create: {
            fromStatus: null,
            toStatus: "REQUESTED",
            note: reason,
            actorType: "ADMIN",
            actorAdminId: actor.admin.id,
            actorEmail: actor.admin.email,
          },
        },
      },
      include: refundFullInclude,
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
        customerFacing: false,
        reason: `Refund ${created.refundReference} requested (INR ${paiseToInrStr(requestedPaise)}): ${reason.slice(0, 200)}`,
      },
    });

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "ORDER_REFUND_REQUESTED",
      targetType: "OrderRefund",
      targetRef: created.refundReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        orderReference: order.orderReference,
        refundType: input.refundType,
        requestedAmountInr: paiseToInrStr(requestedPaise),
      },
    });

    return {
      ok: true,
      refund: mapAdminRefundDto(created, actor.admin.permissions.includes("orders.customer_pii")),
    };
  };

  return externalTx ? run(externalTx) : withCartTx(db, run);
}

export async function approveOrDecideAdminRefund(
  refundId: string,
  input: {
    action: "APPROVE" | "REJECT" | "CANCEL" | "MARK_AWAITING_INITIATION";
    approvedAmountInr?: number | string | null;
    note?: string | null;
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; refund: AdminRefundDto } | ServiceError> {
  const note = sanitizeOrderPlainText(input.note, adminOrderLimits.reasonMax);
  if ((input.action === "REJECT" || input.action === "CANCEL") && (!note || note.length < 5)) {
    return {
      ok: false,
      status: 422,
      code: "REASON_REQUIRED",
      message: "Provide a meaningful reason before rejecting or cancelling a refund.",
    };
  }

  return withCartTx(db, async (tx) => {
    const existing = await tx.orderRefund.findUnique({ where: { id: refundId }, select: { id: true, orderId: true } });
    if (!existing) {
      return { ok: false, status: 404, code: "REFUND_NOT_FOUND", message: "Refund record not found." };
    }

    await lockOrderRow(existing.orderId, tx);
    const refund = await tx.orderRefund.findUniqueOrThrow({
      where: { id: refundId },
      include: { order: { include: { refunds: true } } },
    });

    const targetMap: Record<typeof input.action, RefundStatus> = {
      APPROVE: "APPROVED",
      REJECT: "REJECTED",
      CANCEL: "CANCELLED",
      MARK_AWAITING_INITIATION: "AWAITING_INITIATION",
    };
    const nextStatus = targetMap[input.action];
    const allowed = REFUND_STATUS_ALLOWED_TRANSITIONS[refund.status];
    if (!allowed.includes(nextStatus)) {
      return {
        ok: false,
        status: 422,
        code: "INVALID_REFUND_TRANSITION",
        message: `Cannot transition refund from ${refund.status} to ${nextStatus}.`,
      };
    }

    let approvedPaise: number | null = refund.approvedAmountInr ? decimalToPaise(refund.approvedAmountInr) : null;
    let approvedAt: Date | null = refund.approvedAt;
    let initiationDeadlineAt: Date | null = refund.initiationDeadlineAt;

    if (input.action === "APPROVE") {
      approvedPaise = decimalToPaise(input.approvedAmountInr ?? refund.requestedAmountInr);
      if (approvedPaise <= 0 || approvedPaise > decimalToPaise(refund.requestedAmountInr)) {
        return {
          ok: false,
          status: 422,
          code: "INVALID_APPROVED_AMOUNT",
          message: "Approved refund amount must be positive and cannot exceed the requested amount.",
        };
      }

      // Guard cumulative approved/completed across all other refunds on this order under lock
      const otherRefunds = refund.order.refunds.filter((r) => r.id !== refund.id);
      const acctOther = computeOrderRefundAccounting({
        finalPayableAmountInr: refund.order.finalPayableAmountInr,
        paymentStatus: refund.order.paymentStatus,
        refunds: otherRefunds,
      });
      if (approvedPaise > acctOther.remainingRefundablePaise) {
        return {
          ok: false,
          status: 422,
          code: "REFUND_LIMIT_EXCEEDED",
          message: `Approved refund would exceed remaining refundable balance (INR ${acctOther.remainingRefundableInr}).`,
        };
      }
      approvedAt = now;
      initiationDeadlineAt = await computeRefundInitiationDeadline(now, tx as unknown as PrismaClient);
    }

    const updated = await tx.orderRefund.update({
      where: { id: refund.id },
      data: {
        status: nextStatus,
        approvedAmountInr: approvedPaise !== null ? paiseToDecimal(approvedPaise) : null,
        approvedAt,
        initiationDeadlineAt,
        approvedByAdminId: input.action === "APPROVE" ? actor.admin.id : refund.approvedByAdminId,
        approvedByEmail: input.action === "APPROVE" ? actor.admin.email : refund.approvedByEmail,
        failureReason: input.action === "REJECT" || input.action === "CANCEL" ? note : refund.failureReason,
        history: {
          create: {
            fromStatus: refund.status,
            toStatus: nextStatus,
            note: note ?? `Transitioned to ${nextStatus}`,
            actorType: "ADMIN",
            actorAdminId: actor.admin.id,
            actorEmail: actor.admin.email,
          },
        },
      },
      include: refundFullInclude,
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: refund.orderId,
        previousOrderStatus: refund.order.orderStatus,
        orderStatus: refund.order.orderStatus,
        previousPaymentStatus: refund.order.paymentStatus,
        paymentStatus: refund.order.paymentStatus,
        actorType: "ADMIN",
        actorAdminId: actor.admin.id,
        actorEmail: actor.admin.email,
        customerFacing: input.action === "APPROVE",
        reason:
          input.action === "APPROVE"
            ? `Refund ${refund.refundReference} approved (INR ${paiseToInrStr(approvedPaise!)}). Target initiation within 5 business days.`
            : `Refund ${refund.refundReference} marked ${nextStatus}${note ? `: ${note.slice(0, 200)}` : ""}`,
      },
    });

    if (input.action === "APPROVE") {
      await enqueueOrderNotificationEvent(
        {
          eventKey: `refund:${refund.id}:approved`,
          eventType: "REFUND_INITIATED",
          orderId: refund.orderId,
          targetEmail: refund.order.customerEmail,
          targetMobile: refund.order.customerMobile,
          payload: {
            orderReference: refund.order.orderReference,
            refundReference: refund.refundReference,
            approvedAmountInr: paiseToInrStr(approvedPaise!),
            initiationDeadlineAt: initiationDeadlineAt!.toISOString(),
            status: "APPROVED_AWAITING_PROVIDER_INITIATION",
          },
        },
        tx,
      );
    }

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: `ORDER_REFUND_${input.action}`,
      targetType: "OrderRefund",
      targetRef: refund.refundReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        orderReference: refund.order.orderReference,
        fromStatus: refund.status,
        toStatus: nextStatus,
        approvedAmountInr: approvedPaise !== null ? paiseToInrStr(approvedPaise) : null,
      },
    });

    return {
      ok: true,
      refund: mapAdminRefundDto(updated, actor.admin.permissions.includes("orders.customer_pii")),
    };
  });
}

/**
 * Internal verified provider webhook/settlement transition reserved for Phase 10 Razorpay
 * refund webhooks and isolated Phase 9A verification tests. Never wired to production admin UI buttons.
 */
export async function recordVerifiedProviderRefundOutcome(
  params: {
    refundId: string;
    outcome: "PROCESSING" | "COMPLETED" | "FAILED";
    providerRefundReference: string;
    confirmedAmountInr?: number | string;
    failureReason?: string | null;
  },
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<
  | { ok: true; idempotent: boolean; orderPaymentStatus: string; refundStatus: RefundStatus }
  | ServiceError
> {
  return withCartTx(db, async (tx) => {
    const existing = await tx.orderRefund.findUnique({ where: { id: params.refundId }, select: { id: true, orderId: true } });
    if (!existing) {
      return { ok: false, status: 404, code: "REFUND_NOT_FOUND", message: "Refund not found." };
    }

    await lockOrderRow(existing.orderId, tx);
    const refund = await tx.orderRefund.findUniqueOrThrow({
      where: { id: params.refundId },
      include: { order: { include: { refunds: true } } },
    });

    // Duplicate provider event idempotency
    if (
      refund.status === "COMPLETED" &&
      params.outcome === "COMPLETED" &&
      refund.providerRefundReference === params.providerRefundReference
    ) {
      return {
        ok: true,
        idempotent: true,
        orderPaymentStatus: refund.order.paymentStatus,
        refundStatus: "COMPLETED",
      };
    }

    const allowed = REFUND_STATUS_ALLOWED_TRANSITIONS[refund.status];
    if (!allowed.includes(params.outcome)) {
      return {
        ok: false,
        status: 422,
        code: "INVALID_REFUND_TRANSITION",
        message: `Cannot transition refund from ${refund.status} to ${params.outcome}.`,
      };
    }

    let confirmedPaise: number | null = refund.confirmedRefundedAmountInr
      ? decimalToPaise(refund.confirmedRefundedAmountInr)
      : null;

    if (params.outcome === "COMPLETED") {
      const targetApproved = decimalToPaise(refund.approvedAmountInr ?? refund.requestedAmountInr);
      confirmedPaise = decimalToPaise(params.confirmedAmountInr ?? refund.approvedAmountInr ?? refund.requestedAmountInr);
      if (confirmedPaise <= 0 || confirmedPaise > targetApproved) {
        return {
          ok: false,
          status: 422,
          code: "INVALID_CONFIRMED_AMOUNT",
          message: "Confirmed refund amount must be positive and cannot exceed approved amount.",
        };
      }
    }

    await tx.orderRefund.update({
      where: { id: refund.id },
      data: {
        status: params.outcome,
        providerRefundReference: params.providerRefundReference,
        confirmedRefundedAmountInr: confirmedPaise !== null ? paiseToDecimal(confirmedPaise) : null,
        initiatedAt: params.outcome === "PROCESSING" ? now : refund.initiatedAt,
        completedAt: params.outcome === "COMPLETED" ? now : refund.completedAt,
        failedAt: params.outcome === "FAILED" ? now : refund.failedAt,
        failureReason: params.outcome === "FAILED" ? (params.failureReason ?? "Provider refund failed") : null,
        history: {
          create: {
            fromStatus: refund.status,
            toStatus: params.outcome,
            note: params.outcome === "FAILED" ? (params.failureReason ?? "Provider refund failed") : `Provider ref: ${params.providerRefundReference}`,
            actorType: "PAYMENT_WEBHOOK",
            providerRef: params.providerRefundReference,
          },
        },
      },
    });

    let nextOrderPaymentStatus = refund.order.paymentStatus;
    if (params.outcome === "COMPLETED") {
      const refreshedRefunds = await tx.orderRefund.findMany({
        where: { orderId: refund.orderId },
        select: {
          status: true,
          requestedAmountInr: true,
          approvedAmountInr: true,
          confirmedRefundedAmountInr: true,
        },
      });
      const acct = computeOrderRefundAccounting({
        finalPayableAmountInr: refund.order.finalPayableAmountInr,
        paymentStatus: refund.order.paymentStatus,
        refunds: refreshedRefunds,
      });
      nextOrderPaymentStatus =
        acct.confirmedRefundedPaise >= acct.payablePaise ? "REFUNDED" : "PARTIALLY_REFUNDED";

      await tx.order.update({
        where: { id: refund.orderId },
        data: { paymentStatus: nextOrderPaymentStatus },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: refund.orderId,
          previousOrderStatus: refund.order.orderStatus,
          orderStatus: refund.order.orderStatus,
          previousPaymentStatus: refund.order.paymentStatus,
          paymentStatus: nextOrderPaymentStatus,
          actorType: "PAYMENT_WEBHOOK",
          customerFacing: true,
          reason: `Verified refund ${refund.refundReference} completed (INR ${paiseToInrStr(confirmedPaise!)}).`,
        },
      });
      await enqueueOrderNotificationEvent(
        {
          eventKey: `refund:${refund.id}:completed`,
          eventType: "REFUND_COMPLETED",
          orderId: refund.orderId,
          targetEmail: refund.order.customerEmail,
          targetMobile: refund.order.customerMobile,
          payload: {
            orderReference: refund.order.orderReference,
            refundReference: refund.refundReference,
            confirmedAmountInr: paiseToInrStr(confirmedPaise!),
          },
        },
        tx,
      );
    } else if (params.outcome === "FAILED") {
      await enqueueOrderNotificationEvent(
        {
          eventKey: `refund:${refund.id}:failed:${params.providerRefundReference}`,
          eventType: "REFUND_FAILED",
          orderId: refund.orderId,
          targetEmail: refund.order.customerEmail,
          targetMobile: refund.order.customerMobile,
          payload: {
            orderReference: refund.order.orderReference,
            refundReference: refund.refundReference,
            failureReason: params.failureReason ?? "Provider refund failed",
          },
        },
        tx,
      );
    }

    return {
      ok: true,
      idempotent: false,
      orderPaymentStatus: nextOrderPaymentStatus,
      refundStatus: params.outcome,
    };
  });
}
