import "server-only";
import {
  adminOrderLimits,
  ORDER_ACTION_TARGET,
  resolveOrderNextActions,
  sanitizeOrderPlainText,
  validateSafeTrackingUrl,
  type AdminCancellationItemDto,
  type AdminOrderAddressDto,
  type AdminOrderDetailDto,
  type AdminOrderListItemDto,
  type AdminOrderListResponseDto,
  type OrderLifecycleAction,
} from "@shared/admin-orders";
import type { CancellationRequestStatus, OrderStatus, PaymentStatus } from "@shared/orders";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";
import { withCartTx } from "@/db/cart";
import { getActiveReservedQuantityMap } from "@/db/inventory";
import { lockOrderRow, lockVariantRowsInOrder } from "@/db/orders";
import { recordAdminAuditEvent } from "@/services/admin/audit";
import { catalogueMedia } from "@/services/catalogue/media";
import {
  computeOrderRefundAccounting,
  createAdminRefundRequest,
  mapAdminRefundDto,
  refundFullInclude,
  type OrderActorContext,
} from "@/services/admin/order-refunds";
import { mapAdminReturnCaseDto, returnCaseFullInclude } from "@/services/admin/order-returns";
import { enqueueOrderNotificationEvent } from "@/services/notifications/order-events";

type ServiceError = { ok: false; status: number; code: string; message: string };

const adminOrderDetailInclude = {
  items: {
    include: {
      variant: {
        select: {
          stockQuantity: true,
          manageStock: true,
          product: {
            select: {
              images: {
                orderBy: { position: "asc" as const },
                take: 1,
                select: { source: true, storageKey: true, alt: true },
              },
            },
          },
        },
      },
      returnCaseItems: {
        where: { returnCase: { status: { not: "REJECTED" } } },
        select: { quantity: true },
      },
      refundItems: {
        where: { refund: { status: { in: ["APPROVED", "AWAITING_INITIATION", "PROCESSING", "COMPLETED"] } } },
        select: { quantity: true },
      },
    },
    orderBy: { id: "asc" as const },
  },
  addresses: { orderBy: { type: "asc" as const } },
  addressCorrections: { orderBy: { createdAt: "desc" as const } },
  statusHistory: { orderBy: { createdAt: "asc" as const } },
  notes: { orderBy: { createdAt: "desc" as const } },
  shipments: { orderBy: { createdAt: "desc" as const } },
  paymentAttempts: { orderBy: { createdAt: "asc" as const } },
  reservations: true,
  couponRedemption: {
    include: { coupon: { select: { code: true } } },
  },
  cancellationRequests: { orderBy: { requestedAt: "desc" as const } },
  returnCases: { include: returnCaseFullInclude, orderBy: { createdAt: "desc" as const } },
  refunds: { include: refundFullInclude, orderBy: { requestedAt: "desc" as const } },
  notifications: { orderBy: { createdAt: "desc" as const }, take: 25 },
} satisfies Prisma.OrderInclude;

export type LoadedAdminOrder = Prisma.OrderGetPayload<{ include: typeof adminOrderDetailInclude }>;

function mapAddr(a: LoadedAdminOrder["addresses"][number]): AdminOrderAddressDto {
  return {
    recipientName: a.recipientName,
    country: a.country,
    addressLine1: a.addressLine1,
    locality: a.locality,
    landmark: a.landmark,
    postalCode: a.postalCode,
    city: a.city,
    stateCode: a.stateCode,
    stateName: a.stateName,
  };
}

function mapAdminOrderDetail(order: LoadedAdminOrder, canViewPii: boolean): AdminOrderDetailDto {
  const acct = computeOrderRefundAccounting({
    finalPayableAmountInr: order.finalPayableAmountInr,
    paymentStatus: order.paymentStatus,
    refunds: order.refunds,
  });

  const delivery = order.addresses.find((a) => a.type === "DELIVERY") ?? null;
  const billing = order.addresses.find((a) => a.type === "BILLING") ?? delivery;
  const hasPendingCancellation = order.cancellationRequests.some(
    (c) => c.status === "PENDING_REVIEW" || c.status === "UNDER_REVIEW",
  );
  const hasPrimaryShipment = order.shipments.some((s) => !s.isReplacementShipment);

  return {
    id: order.id,
    orderReference: order.orderReference,
    source: order.source,
    isPreviewFixtureOrder: order.isPreviewFixtureOrder,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    currency: order.currency,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    reservationExpiresAt: order.reservationExpiresAt.toISOString(),
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    paidAt: order.paidAt?.toISOString() ?? null,
    packedAt: order.packedAt?.toISOString() ?? null,
    shippedAt: order.shippedAt?.toISOString() ?? null,
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    expiredAt: order.expiredAt?.toISOString() ?? null,
    acceptedPolicies: {
      termsVersion: order.termsVersion,
      privacyPolicyVersion: order.privacyPolicyVersion,
      shippingPolicyVersion: order.shippingPolicyVersion,
      returnRefundPolicyVersion: order.returnRefundPolicyVersion,
      acknowledgedAt: order.termsAndPrivacyAcknowledgedAt.toISOString(),
    },
    customer: {
      fullName: order.customerName,
      email: canViewPii ? order.customerEmail : null,
      mobile: canViewPii ? order.customerMobile : null,
      piiRedacted: !canViewPii,
    },
    deliveryAddress: canViewPii && delivery ? mapAddr(delivery) : null,
    billingAddress: canViewPii && billing ? mapAddr(billing) : null,
    addressCorrections: canViewPii
      ? order.addressCorrections.map((ac) => ({
          id: ac.id,
          addressType: ac.addressType,
          originalSnapshot: ac.originalSnapshotJson as unknown as AdminOrderAddressDto,
          correctedSnapshot: ac.correctedSnapshotJson as unknown as AdminOrderAddressDto,
          reason: ac.reason,
          actorEmail: ac.actorEmail,
          createdAt: ac.createdAt.toISOString(),
        }))
      : [],
    gst: {
      requested: order.gstInvoiceRequested,
      businessLegalName: canViewPii ? order.businessLegalName : null,
      gstin: canViewPii ? order.gstin : null,
    },
    pricing: {
      productSubtotalInr: order.productSubtotalInr.toFixed(2),
      includedSaleSavingsInr: order.includedSaleSavingsInr.toFixed(2),
      couponCode: order.couponCode,
      couponDiscountInr: order.couponDiscountInr.toFixed(2),
      discountedProductTotalInr: order.discountedProductTotalInr.toFixed(2),
      productTaxableAmountInr: order.productTaxableAmountInr.toFixed(2),
      productTaxAmountInr: order.productTaxAmountInr.toFixed(2),
      taxSupplyType: order.taxSupplyType,
      cgstAmountInr: order.cgstAmountInr.toFixed(2),
      sgstAmountInr: order.sgstAmountInr.toFixed(2),
      utgstAmountInr: order.utgstAmountInr.toFixed(2),
      igstAmountInr: order.igstAmountInr.toFixed(2),
      supplierStateCode: order.supplierStateCode,
      placeOfSupplyStateCode: order.placeOfSupplyStateCode,
      totalShippingWeightGrams: order.totalShippingWeightGrams.toFixed(2),
      shippingSlabMinGrams: order.shippingSlabMinGrams,
      shippingSlabMaxGrams: order.shippingSlabMaxGrams,
      shippingChargeInr: order.shippingChargeInr.toFixed(2),
      finalPayableAmountInr: order.finalPayableAmountInr.toFixed(2),
      confirmedRefundedTotalInr: acct.confirmedRefundedTotalInr,
      approvedUncompletedRefundTotalInr: acct.approvedUncompletedRefundTotalInr,
      remainingRefundableInr: acct.remainingRefundableInr,
      netCollectedCalculable: acct.netCollectedCalculable,
      netCollectedAmountInr: acct.netCollectedAmountInr,
      hasUnknownLegacyPartialRefund: acct.hasUnknownLegacyPartialRefund,
    },
    couponRedemption: order.couponRedemption
      ? {
          code: order.couponRedemption.coupon.code,
          status: order.couponRedemption.status,
          discountAmountInr: order.couponRedemption.discountAmountInr.toFixed(2),
        }
      : null,
    items: order.items.map((item) => {
      const thumb = item.variant.product.images[0]
        ? catalogueMedia(item.variant.product.images[0])
        : null;
      return {
        id: item.id,
        variantId: item.variantId,
        productSlug: item.productSlug,
        productName: item.productName,
        brandName: item.brandName,
        sku: item.sku,
        variationSummary: item.variationSummary,
        packageInformation: item.packageInformation,
        thumbnailUrl: thumb?.url ?? null,
        quantity: item.quantity,
        hsnCode: item.hsnCode,
        gstRate: item.gstRate.toFixed(2),
        unitRegularPriceInr: item.unitRegularPriceInr.toFixed(2),
        unitEffectivePriceInr: item.unitEffectivePriceInr.toFixed(2),
        lineGrossAmountInr: item.lineGrossAmountInr.toFixed(2),
        couponDiscountAllocatedInr: item.couponDiscountAllocatedInr.toFixed(2),
        lineDiscountedGrossInr: item.lineDiscountedGrossInr.toFixed(2),
        taxableAmountInr: item.taxableAmountInr.toFixed(2),
        gstAmountInr: item.gstAmountInr.toFixed(2),
        cgstAmountInr: item.cgstAmountInr.toFixed(2),
        sgstAmountInr: item.sgstAmountInr.toFixed(2),
        utgstAmountInr: item.utgstAmountInr.toFixed(2),
        igstAmountInr: item.igstAmountInr.toFixed(2),
        unitShippingWeightGrams: item.unitShippingWeightGrams.toFixed(2),
        lineShippingWeightGrams: item.lineShippingWeightGrams.toFixed(2),
        alreadyClaimedReturnQty: item.returnCaseItems.reduce((s, r) => s + r.quantity, 0),
        alreadyRefundedQty: item.refundItems.reduce((s, r) => s + r.quantity, 0),
        currentStockQuantity: item.variant.stockQuantity,
        manageStock: item.variant.manageStock,
      };
    }),
    paymentAttempts: order.paymentAttempts.map((p) => ({
      id: p.id,
      gateway: p.gateway,
      status: p.status,
      amountInr: p.amountInr.toFixed(2),
      currency: p.currency,
      gatewayOrderId: p.gatewayOrderId,
      gatewayPaymentId: p.gatewayPaymentId,
      failureReason: p.failureReason,
      stockDeductedAt: p.stockDeductedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    })),
    shipments: order.shipments.map((s) => ({
      id: s.id,
      courierName: s.courierName,
      trackingNumber: s.trackingNumber,
      trackingUrl: s.trackingUrl,
      dispatchDate: s.dispatchDate?.toISOString() ?? null,
      estimatedDeliveryDate: s.estimatedDeliveryDate?.toISOString() ?? null,
      deliveredAt: s.deliveredAt?.toISOString() ?? null,
      notes: s.notes,
      isManualEntry: s.isManualEntry,
      isReplacementShipment: s.isReplacementShipment,
      returnCaseId: s.returnCaseId,
      recordedByEmail: s.recordedByEmail,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    })),
    statusHistory: order.statusHistory.map((h) => ({
      id: h.id,
      previousOrderStatus: h.previousOrderStatus,
      orderStatus: h.orderStatus,
      previousPaymentStatus: h.previousPaymentStatus,
      paymentStatus: h.paymentStatus,
      actorType: h.actorType,
      actorEmail: h.actorEmail,
      customerFacing: h.customerFacing,
      reason: h.reason,
      createdAt: h.createdAt.toISOString(),
    })),
    notes: order.notes.map((n) => ({
      id: n.id,
      content: n.content,
      actorEmail: n.actorEmail,
      createdAt: n.createdAt.toISOString(),
    })),
    cancellationRequests: order.cancellationRequests.map((c) => {
      const linkedRef = order.refunds.find((rf) => rf.id === c.refundId || rf.cancellationRequestId === c.id);
      return {
        id: c.id,
        orderId: order.id,
        orderReference: order.orderReference,
        isPreviewFixtureOrder: order.isPreviewFixtureOrder,
        customerDisplayName: order.customerName,
        customerEmail: canViewPii ? order.customerEmail : null,
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        finalPayableAmountInr: order.finalPayableAmountInr.toFixed(2),
        scope: c.scope,
        status: c.status,
        reason: c.reason,
        policyVersion: c.policyVersion ?? order.returnRefundPolicyVersion,
        adminDecisionNote: c.adminDecisionNote,
        reviewedByEmail: c.reviewedByEmail,
        refundId: linkedRef?.id ?? c.refundId,
        refundReference: linkedRef?.refundReference ?? null,
        requestedAt: c.requestedAt.toISOString(),
        reviewedAt: c.reviewedAt?.toISOString() ?? null,
      };
    }),
    returnCases: order.returnCases.map((rc) => mapAdminReturnCaseDto(rc, canViewPii)),
    refunds: order.refunds.map((rf) => mapAdminRefundDto(rf, canViewPii)),
    nextActions: resolveOrderNextActions({
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      hasPendingCancellation,
      hasShipmentRecorded: hasPrimaryShipment,
    }),
    notificationEvents: order.notifications.map((ne) => ({
      id: ne.id,
      eventType: ne.eventType,
      status: ne.status,
      createdAt: ne.createdAt.toISOString(),
    })),
  };
}

export async function listAdminOrders(
  params: {
    search?: string;
    orderStatus?: string;
    paymentStatus?: string;
    refundFilter?: string;
    fromDate?: string;
    toDate?: string;
    sort?: string;
    includeFixtures?: boolean;
    page?: number;
    limit?: number;
  },
  canViewPii: boolean,
  db: PrismaClient = getPrisma(),
): Promise<AdminOrderListResponseDto> {
  const fixtureMode = params.includeFixtures === true && process.env.NODE_ENV !== "production";
  const page = Math.max(1, Math.floor(params.page || 1));
  const limit = Math.min(50, Math.max(1, Math.floor(params.limit || 15)));

  const where: Prisma.OrderWhereInput = { isPreviewFixtureOrder: fixtureMode };

  if (params.orderStatus && params.orderStatus !== "ALL") {
    where.orderStatus = params.orderStatus as OrderStatus;
  }
  if (params.paymentStatus && params.paymentStatus !== "ALL") {
    where.paymentStatus = params.paymentStatus as PaymentStatus;
  }
  if (params.refundFilter && params.refundFilter !== "ALL") {
    if (params.refundFilter === "HAS_REFUND") {
      where.refunds = { some: {} };
    } else if (params.refundFilter === "NONE") {
      where.refunds = { none: {} };
    } else if (params.refundFilter === "PARTIALLY_REFUNDED" || params.refundFilter === "REFUNDED") {
      where.paymentStatus = params.refundFilter;
    } else {
      where.refunds = { some: { status: params.refundFilter as Prisma.EnumRefundStatusFilter["equals"] } };
    }
  }
  if (params.fromDate || params.toDate) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (params.fromDate) createdAt.gte = new Date(`${params.fromDate}T00:00:00.000Z`);
    if (params.toDate) createdAt.lte = new Date(`${params.toDate}T23:59:59.999Z`);
    where.createdAt = createdAt;
  }
  const q = params.search?.trim();
  if (q) {
    where.OR = [
      { orderReference: { contains: q } },
      { customerName: { contains: q } },
      ...(canViewPii
        ? [
            { customerEmail: { contains: q } },
            { customerMobile: { contains: q } },
          ]
        : []),
    ];
  }

  let orderBy: Prisma.OrderOrderByWithRelationInput = { createdAt: "desc" };
  if (params.sort === "oldest") orderBy = { createdAt: "asc" };
  else if (params.sort === "total_desc") orderBy = { finalPayableAmountInr: "desc" };
  else if (params.sort === "total_asc") orderBy = { finalPayableAmountInr: "asc" };

  const [
    total,
    rows,
    sumTotal,
    requiringProcessing,
    packedReadyToShip,
    pendingCancellations,
    openReturns,
    refundsRequiringAttention,
  ] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        items: { select: { quantity: true } },
        cancellationRequests: { where: { status: { in: ["PENDING_REVIEW", "UNDER_REVIEW"] } }, select: { id: true } },
        returnCases: { where: { status: { notIn: ["RESOLVED", "REJECTED"] } }, select: { id: true } },
        refunds: { select: { status: true, requestedAmountInr: true, approvedAmountInr: true, confirmedRefundedAmountInr: true } },
      },
    }),
    db.order.count({ where: { isPreviewFixtureOrder: fixtureMode } }),
    db.order.count({ where: { isPreviewFixtureOrder: fixtureMode, orderStatus: { in: ["CONFIRMED", "PROCESSING"] } } }),
    db.order.count({ where: { isPreviewFixtureOrder: fixtureMode, orderStatus: "PACKED" } }),
    db.cancellationRequest.count({ where: { status: { in: ["PENDING_REVIEW", "UNDER_REVIEW"] }, order: { isPreviewFixtureOrder: fixtureMode } } }),
    db.returnCase.count({ where: { isPreviewFixture: fixtureMode, status: { notIn: ["RESOLVED", "REJECTED"] } } }),
    db.orderRefund.count({ where: { isPreviewFixture: fixtureMode, status: { in: ["REQUESTED", "APPROVED", "AWAITING_INITIATION", "FAILED"] } } }),
  ]);

  const items: AdminOrderListItemDto[] = rows.map((row) => {
    const acct = computeOrderRefundAccounting({
      finalPayableAmountInr: row.finalPayableAmountInr,
      paymentStatus: row.paymentStatus,
      refunds: row.refunds,
    });
    let refundSummaryStatus: AdminOrderListItemDto["refundSummaryStatus"] = "NONE";
    if (row.paymentStatus === "REFUNDED") refundSummaryStatus = "FULL";
    else if (row.paymentStatus === "PARTIALLY_REFUNDED") refundSummaryStatus = "PARTIAL";
    else if (row.refunds.length > 0) refundSummaryStatus = row.refunds[0].status;

    return {
      id: row.id,
      orderReference: row.orderReference,
      isPreviewFixtureOrder: row.isPreviewFixtureOrder,
      customerDisplayName: row.customerName,
      customerEmail: canViewPii ? row.customerEmail : null,
      customerMobile: canViewPii ? row.customerMobile : null,
      createdAt: row.createdAt.toISOString(),
      itemCount: row.items.reduce((sum, i) => sum + i.quantity, 0),
      finalPayableAmountInr: row.finalPayableAmountInr.toFixed(2),
      confirmedRefundedAmountInr: acct.confirmedRefundedTotalInr,
      paymentStatus: row.paymentStatus,
      orderStatus: row.orderStatus,
      refundSummaryStatus,
      hasPendingCancellation: row.cancellationRequests.length > 0,
      hasOpenReturnCase: row.returnCases.length > 0,
    };
  });

  return {
    summary: {
      totalOrders: sumTotal,
      requiringProcessing,
      packedReadyToShip,
      pendingCancellations,
      openReturns,
      refundsRequiringAttention,
    },
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    fixtureMode,
    canViewCustomerPii: canViewPii,
  };
}

export async function getAdminOrderDetail(
  idOrReference: string,
  canViewPii: boolean,
  db: PrismaClient = getPrisma(),
): Promise<AdminOrderDetailDto | null> {
  const key = idOrReference.trim();
  const order = await db.order.findFirst({
    where: {
      OR: [{ id: key }, { orderReference: key.toUpperCase() }],
    },
    include: adminOrderDetailInclude,
  });
  return order ? mapAdminOrderDetail(order, canViewPii) : null;
}

export async function transitionAdminOrderStatus(
  idOrReference: string,
  input: {
    action: OrderLifecycleAction;
    expectedUpdatedAt?: string | null;
    note?: string | null;
    overrideCancellationHold?: boolean;
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; order: AdminOrderDetailDto } | ServiceError> {
  const note = sanitizeOrderPlainText(input.note, adminOrderLimits.reasonMax);

  return withCartTx(db, async (tx) => {
    const found = await tx.order.findFirst({
      where: { OR: [{ id: idOrReference }, { orderReference: idOrReference.toUpperCase() }] },
      select: { id: true },
    });
    if (!found) return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };

    await lockOrderRow(found.id, tx);
    const order = await tx.order.findUniqueOrThrow({
      where: { id: found.id },
      include: {
        cancellationRequests: { where: { status: { in: ["PENDING_REVIEW", "UNDER_REVIEW"] } } },
        shipments: { where: { isReplacementShipment: false } },
      },
    });

    if (input.expectedUpdatedAt && order.updatedAt.toISOString() !== input.expectedUpdatedAt) {
      return {
        ok: false,
        status: 409,
        code: "CONCURRENCY_CONFLICT",
        message: "This order was modified by another administrator. Refresh before continuing.",
      };
    }

    const hasPendingCancel = order.cancellationRequests.length > 0;
    const allowed = resolveOrderNextActions({
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      hasPendingCancellation: hasPendingCancel,
      hasShipmentRecorded: order.shipments.length > 0,
    });
    const matched = allowed.find((a) => a.action === input.action);
    if (!matched) {
      return {
        ok: false,
        status: 422,
        code: "INVALID_ORDER_TRANSITION",
        message: `Action "${input.action}" is not allowed when order is ${order.orderStatus} with payment status ${order.paymentStatus}.`,
      };
    }
    if (matched.blockedReason) {
      const canOverride =
        hasPendingCancel &&
        input.overrideCancellationHold === true &&
        note &&
        note.length >= 10 &&
        input.action !== "MARK_SHIPPED";
      if (!canOverride) {
        return {
          ok: false,
          status: 422,
          code: "ORDER_ACTION_BLOCKED",
          message: matched.blockedReason,
        };
      }
    }

    const targetStatus = ORDER_ACTION_TARGET[input.action];
    const updateData: Prisma.OrderUpdateInput = { orderStatus: targetStatus };
    if (targetStatus === "PACKED") updateData.packedAt = now;
    if (targetStatus === "SHIPPED") updateData.shippedAt = now;
    if (targetStatus === "DELIVERED") {
      updateData.deliveredAt = now;
      if (order.shipments.length > 0) {
        await tx.orderShipment.updateMany({
          where: { orderId: order.id, isReplacementShipment: false, deliveredAt: null },
          data: { deliveredAt: now },
        });
      }
    }

    await tx.order.update({ where: { id: order.id }, data: updateData });
    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousOrderStatus: order.orderStatus,
        orderStatus: targetStatus,
        previousPaymentStatus: order.paymentStatus,
        paymentStatus: order.paymentStatus,
        actorType: "ADMIN",
        actorAdminId: actor.admin.id,
        actorEmail: actor.admin.email,
        customerFacing: true,
        reason: note ?? `Order moved to ${targetStatus}.`,
      },
    });

    const eventMap: Record<OrderLifecycleAction, "ORDER_PROCESSING" | "ORDER_PACKED" | "ORDER_SHIPPED" | "ORDER_DELIVERED"> = {
      BEGIN_PROCESSING: "ORDER_PROCESSING",
      MARK_PACKED: "ORDER_PACKED",
      MARK_SHIPPED: "ORDER_SHIPPED",
      CONFIRM_DELIVERY: "ORDER_DELIVERED",
    };
    await enqueueOrderNotificationEvent(
      {
        eventKey: `order:${order.id}:status:${targetStatus}`,
        eventType: eventMap[input.action],
        orderId: order.id,
        targetEmail: order.customerEmail,
        targetMobile: order.customerMobile,
        payload: {
          orderReference: order.orderReference,
          orderStatus: targetStatus,
          note,
        },
      },
      tx,
    );

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "ORDER_STATUS_UPDATED",
      targetType: "Order",
      targetRef: order.orderReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        fromStatus: order.orderStatus,
        toStatus: targetStatus,
        overrideCancellationHold: Boolean(input.overrideCancellationHold),
      },
    });

    const refreshed = await tx.order.findUniqueOrThrow({
      where: { id: order.id },
      include: adminOrderDetailInclude,
    });
    return {
      ok: true,
      order: mapAdminOrderDetail(refreshed, actor.admin.permissions.includes("orders.customer_pii")),
    };
  });
}

export async function recordOrderShipment(
  idOrReference: string,
  input: {
    courierName: string;
    trackingNumber?: string | null;
    trackingUrl?: string | null;
    dispatchDate?: string | null;
    estimatedDeliveryDate?: string | null;
    notes?: string | null;
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; order: AdminOrderDetailDto } | ServiceError> {
  const courierName = sanitizeOrderPlainText(input.courierName, adminOrderLimits.courierNameMax);
  if (!courierName) {
    return { ok: false, status: 422, code: "COURIER_REQUIRED", message: "Courier name is required." };
  }
  const urlCheck = validateSafeTrackingUrl(input.trackingUrl);
  if (!urlCheck.ok) {
    return { ok: false, status: 422, code: "INVALID_TRACKING_URL", message: urlCheck.message };
  }

  return withCartTx(db, async (tx) => {
    const found = await tx.order.findFirst({
      where: { OR: [{ id: idOrReference }, { orderReference: idOrReference.toUpperCase() }] },
      select: { id: true },
    });
    if (!found) return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };

    await lockOrderRow(found.id, tx);
    const order = await tx.order.findUniqueOrThrow({
      where: { id: found.id },
      include: { shipments: { where: { isReplacementShipment: false }, orderBy: { createdAt: "desc" } } },
    });
    if (!["PAID", "PARTIALLY_REFUNDED"].includes(order.paymentStatus)) {
      return {
        ok: false,
        status: 422,
        code: "ORDER_UNPAID",
        message: "Shipment details cannot be recorded for unpaid or fully refunded orders.",
      };
    }
    if (["CANCELLED", "EXPIRED", "RETURNED"].includes(order.orderStatus)) {
      return {
        ok: false,
        status: 422,
        code: "ORDER_NOT_SHIPPABLE",
        message: `Shipment details cannot be recorded when order is ${order.orderStatus}.`,
      };
    }

    const trackingNumber = sanitizeOrderPlainText(input.trackingNumber, adminOrderLimits.trackingNumberMax);
    const dispatchDate = input.dispatchDate ? new Date(input.dispatchDate) : now;
    const estDate = input.estimatedDeliveryDate ? new Date(input.estimatedDeliveryDate) : null;
    const notes = sanitizeOrderPlainText(input.notes, adminOrderLimits.reasonMax);

    const existing = order.shipments[0];
    if (existing) {
      await tx.orderShipment.update({
        where: { id: existing.id },
        data: {
          courierName,
          trackingNumber,
          trackingUrl: urlCheck.url,
          dispatchDate,
          estimatedDeliveryDate: estDate,
          notes,
          isManualEntry: true,
          recordedByAdminId: actor.admin.id,
          recordedByEmail: actor.admin.email,
        },
      });
    } else {
      await tx.orderShipment.create({
        data: {
          orderId: order.id,
          courierName,
          trackingNumber,
          trackingUrl: urlCheck.url,
          dispatchDate,
          estimatedDeliveryDate: estDate,
          notes,
          isManualEntry: true,
          isReplacementShipment: false,
          recordedByAdminId: actor.admin.id,
          recordedByEmail: actor.admin.email,
        },
      });
    }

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
        reason: `Shipment ${existing ? "updated" : "recorded"}: ${courierName}${trackingNumber ? ` · AWB ${trackingNumber}` : ""} (manual entry).`,
      },
    });

    await enqueueOrderNotificationEvent(
      {
        eventKey: `order:${order.id}:shipment:${trackingNumber ?? "manual"}:${existing ? existing.updatedAt.getTime() : 1}`,
        eventType: "ORDER_TRACKING_UPDATED",
        orderId: order.id,
        targetEmail: order.customerEmail,
        targetMobile: order.customerMobile,
        payload: { orderReference: order.orderReference, courierName, trackingNumber, trackingUrl: urlCheck.url },
      },
      tx,
    );

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: existing ? "ORDER_SHIPMENT_UPDATED" : "ORDER_SHIPMENT_RECORDED",
      targetType: "Order",
      targetRef: order.orderReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { courierName, hasTrackingNumber: Boolean(trackingNumber), hasTrackingUrl: Boolean(urlCheck.url) },
    });

    const refreshed = await tx.order.findUniqueOrThrow({ where: { id: order.id }, include: adminOrderDetailInclude });
    return {
      ok: true,
      order: mapAdminOrderDetail(refreshed, actor.admin.permissions.includes("orders.customer_pii")),
    };
  });
}

export async function addOrderInternalNote(
  idOrReference: string,
  contentRaw: string,
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; order: AdminOrderDetailDto } | ServiceError> {
  const content = sanitizeOrderPlainText(contentRaw, adminOrderLimits.noteMax);
  if (!content || content.length < 2) {
    return { ok: false, status: 422, code: "INVALID_NOTE", message: "Note content cannot be empty." };
  }

  const order = await db.order.findFirst({
    where: { OR: [{ id: idOrReference }, { orderReference: idOrReference.toUpperCase() }] },
    select: { id: true, orderReference: true },
  });
  if (!order) return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };

  await db.orderNote.create({
    data: {
      orderId: order.id,
      content,
      actorAdminId: actor.admin.id,
      actorEmail: actor.admin.email,
    },
  });

  await recordAdminAuditEvent({
    adminUserId: actor.admin.id,
    actorEmail: actor.admin.email,
    eventType: "ORDER_INTERNAL_NOTE_ADDED",
    targetType: "Order",
    targetRef: order.orderReference,
    outcome: "SUCCESS",
    correlationId: actor.correlationId,
    metadata: { noteLength: content.length },
  });

  const refreshed = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: adminOrderDetailInclude });
  return {
    ok: true,
    order: mapAdminOrderDetail(refreshed, actor.admin.permissions.includes("orders.customer_pii")),
  };
}

export async function correctOrderAddressPreDispatch(
  idOrReference: string,
  input: {
    addressType: "DELIVERY" | "BILLING";
    recipientName: string;
    addressLine1: string;
    locality?: string | null;
    landmark?: string | null;
    postalCode: string;
    city: string;
    stateCode: string;
    stateName: string;
    reason: string;
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
): Promise<{ ok: true; order: AdminOrderDetailDto } | ServiceError> {
  const reason = sanitizeOrderPlainText(input.reason, adminOrderLimits.reasonMax);
  if (!reason || reason.length < 5) {
    return { ok: false, status: 422, code: "REASON_REQUIRED", message: "Provide a reason for the pre-dispatch address correction." };
  }

  return withCartTx(db, async (tx) => {
    const found = await tx.order.findFirst({
      where: { OR: [{ id: idOrReference }, { orderReference: idOrReference.toUpperCase() }] },
      select: { id: true },
    });
    if (!found) return { ok: false, status: 404, code: "ORDER_NOT_FOUND", message: "Order not found." };
    await lockOrderRow(found.id, tx);

    const order = await tx.order.findUniqueOrThrow({
      where: { id: found.id },
      include: { addresses: true },
    });
    if (["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED", "EXPIRED", "RETURNED"].includes(order.orderStatus)) {
      return {
        ok: false,
        status: 422,
        code: "ADDRESS_CORRECTION_CLOSED",
        message: "Addresses may only be corrected before dispatch.",
      };
    }

    const target = order.addresses.find((a) => a.type === input.addressType);
    if (!target) {
      return { ok: false, status: 404, code: "ADDRESS_NOT_FOUND", message: "Order address record not found." };
    }

    const originalSnapshot = mapAddr(target);
    const correctedSnapshot: AdminOrderAddressDto = {
      recipientName: input.recipientName.trim().slice(0, 120),
      country: "IN",
      addressLine1: input.addressLine1.trim().slice(0, 240),
      locality: input.locality?.trim().slice(0, 160) || null,
      landmark: input.landmark?.trim().slice(0, 160) || null,
      postalCode: input.postalCode.trim().slice(0, 10),
      city: input.city.trim().slice(0, 120),
      stateCode: input.stateCode.trim().toUpperCase().slice(0, 10),
      stateName: input.stateName.trim().slice(0, 80),
    };

    await tx.orderAddressCorrection.create({
      data: {
        orderId: order.id,
        addressType: input.addressType,
        originalSnapshotJson: originalSnapshot as Prisma.InputJsonValue,
        correctedSnapshotJson: correctedSnapshot as Prisma.InputJsonValue,
        reason,
        actorAdminId: actor.admin.id,
        actorEmail: actor.admin.email,
      },
    });

    await tx.orderAddress.update({
      where: { id: target.id },
      data: {
        recipientName: correctedSnapshot.recipientName,
        addressLine1: correctedSnapshot.addressLine1,
        locality: correctedSnapshot.locality,
        landmark: correctedSnapshot.landmark,
        postalCode: correctedSnapshot.postalCode,
        city: correctedSnapshot.city,
        stateCode: correctedSnapshot.stateCode,
        stateName: correctedSnapshot.stateName,
      },
    });

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "ORDER_ADDRESS_CORRECTED",
      targetType: "Order",
      targetRef: order.orderReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: { addressType: input.addressType, reason },
    });

    const refreshed = await tx.order.findUniqueOrThrow({ where: { id: order.id }, include: adminOrderDetailInclude });
    return {
      ok: true,
      order: mapAdminOrderDetail(refreshed, actor.admin.permissions.includes("orders.customer_pii")),
    };
  });
}

export async function listAdminCancellationRequests(
  params: {
    search?: string;
    status?: string;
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
  const where: Prisma.CancellationRequestWhereInput = {
    order: { isPreviewFixtureOrder: fixtureMode },
  };

  if (params.status && params.status !== "ALL") {
    where.status = params.status as CancellationRequestStatus;
  }
  const q = params.search?.trim();
  if (q) {
    where.OR = [
      { reason: { contains: q } },
      { order: { orderReference: { contains: q } } },
      { order: { customerName: { contains: q } } },
      ...(canViewPii ? [{ order: { customerEmail: { contains: q } } }] : []),
    ];
  }

  const [total, rows, statusCounts] = await Promise.all([
    db.cancellationRequest.count({ where }),
    db.cancellationRequest.findMany({
      where,
      include: {
        order: {
          include: {
            refunds: { select: { id: true, refundReference: true, cancellationRequestId: true } },
          },
        },
      },
      orderBy: { requestedAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    db.cancellationRequest.groupBy({
      by: ["status"],
      where: { order: { isPreviewFixtureOrder: fixtureMode } },
      _count: { _all: true },
    }),
  ]);

  const countsMap = new Map<string, number>();
  for (const sc of statusCounts) countsMap.set(sc.status, sc._count._all);

  const items: AdminCancellationItemDto[] = rows.map((c) => {
    const linked = c.order.refunds.find((rf) => rf.id === c.refundId || rf.cancellationRequestId === c.id);
    return {
      id: c.id,
      orderId: c.orderId,
      orderReference: c.order.orderReference,
      isPreviewFixtureOrder: c.order.isPreviewFixtureOrder,
      customerDisplayName: c.order.customerName,
      customerEmail: canViewPii ? c.order.customerEmail : null,
      orderStatus: c.order.orderStatus,
      paymentStatus: c.order.paymentStatus,
      finalPayableAmountInr: c.order.finalPayableAmountInr.toFixed(2),
      scope: c.scope,
      status: c.status,
      reason: c.reason,
      policyVersion: c.policyVersion ?? c.order.returnRefundPolicyVersion,
      adminDecisionNote: c.adminDecisionNote,
      reviewedByEmail: c.reviewedByEmail,
      refundId: linked?.id ?? c.refundId,
      refundReference: linked?.refundReference ?? null,
      requestedAt: c.requestedAt.toISOString(),
      reviewedAt: c.reviewedAt?.toISOString() ?? null,
    };
  });

  return {
    summary: {
      total: Array.from(countsMap.values()).reduce((a, b) => a + b, 0),
      pendingReview: countsMap.get("PENDING_REVIEW") ?? 0,
      underReview: countsMap.get("UNDER_REVIEW") ?? 0,
      approved: countsMap.get("APPROVED") ?? 0,
      rejected: countsMap.get("REJECTED") ?? 0,
      withdrawn: countsMap.get("WITHDRAWN") ?? 0,
    },
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    fixtureMode,
  };
}

export async function reviewAdminCancellationRequest(
  requestId: string,
  input: {
    decision: "UNDER_REVIEW" | "APPROVE" | "REJECT";
    note?: string | null;
    restorePhysicalStock?: boolean;
  },
  actor: OrderActorContext,
  db: PrismaClient = getPrisma(),
  now = new Date(),
): Promise<{ ok: true; cancellation: AdminCancellationItemDto; createdRefundReference: string | null } | ServiceError> {
  const note = sanitizeOrderPlainText(input.note, adminOrderLimits.reasonMax);
  if (input.decision === "REJECT" && (!note || note.length < 5)) {
    return {
      ok: false,
      status: 422,
      code: "REJECTION_REASON_REQUIRED",
      message: "Provide a meaningful rejection reason for the cancellation request.",
    };
  }

  return withCartTx(db, async (tx) => {
    const existing = await tx.cancellationRequest.findUnique({
      where: { id: requestId },
      select: { id: true, orderId: true },
    });
    if (!existing) {
      return { ok: false, status: 404, code: "CANCELLATION_NOT_FOUND", message: "Cancellation request not found." };
    }

    await lockOrderRow(existing.orderId, tx);
    const req = await tx.cancellationRequest.findUniqueOrThrow({
      where: { id: requestId },
      include: {
        order: {
          include: {
            items: true,
            reservations: true,
            couponRedemption: true,
            refunds: true,
          },
        },
      },
    });

    if (!["PENDING_REVIEW", "UNDER_REVIEW"].includes(req.status)) {
      return {
        ok: false,
        status: 422,
        code: "CANCELLATION_ALREADY_DECIDED",
        message: `Cancellation request is already ${req.status}.`,
      };
    }

    const order = req.order;
    if (input.decision === "UNDER_REVIEW") {
      const updated = await tx.cancellationRequest.update({
        where: { id: req.id },
        data: { status: "UNDER_REVIEW", adminDecisionNote: note ?? req.adminDecisionNote, reviewedByAdminId: actor.admin.id, reviewedByEmail: actor.admin.email },
      });
      return {
        ok: true,
        createdRefundReference: null,
        cancellation: {
          id: updated.id,
          orderId: order.id,
          orderReference: order.orderReference,
          isPreviewFixtureOrder: order.isPreviewFixtureOrder,
          customerDisplayName: order.customerName,
          customerEmail: actor.admin.permissions.includes("orders.customer_pii") ? order.customerEmail : null,
          orderStatus: order.orderStatus,
          paymentStatus: order.paymentStatus,
          finalPayableAmountInr: order.finalPayableAmountInr.toFixed(2),
          scope: updated.scope,
          status: updated.status,
          reason: updated.reason,
          policyVersion: updated.policyVersion ?? order.returnRefundPolicyVersion,
          adminDecisionNote: updated.adminDecisionNote,
          reviewedByEmail: updated.reviewedByEmail,
          refundId: updated.refundId,
          refundReference: null,
          requestedAt: updated.requestedAt.toISOString(),
          reviewedAt: updated.reviewedAt?.toISOString() ?? null,
        },
      };
    }

    if (input.decision === "REJECT") {
      const updated = await tx.cancellationRequest.update({
        where: { id: req.id },
        data: {
          status: "REJECTED",
          adminDecisionNote: note,
          reviewedByAdminId: actor.admin.id,
          reviewedByEmail: actor.admin.email,
          reviewedAt: now,
        },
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
          reason: `Cancellation request rejected: ${note}`,
        },
      });
      await enqueueOrderNotificationEvent(
        {
          eventKey: `cancel:${req.id}:rejected`,
          eventType: "CANCELLATION_DECIDED",
          orderId: order.id,
          targetEmail: order.customerEmail,
          targetMobile: order.customerMobile,
          payload: { orderReference: order.orderReference, decision: "REJECTED", note },
        },
        tx,
      );
      await recordAdminAuditEvent({
        adminUserId: actor.admin.id,
        actorEmail: actor.admin.email,
        eventType: "ORDER_CANCELLATION_REJECTED",
        targetType: "CancellationRequest",
        targetRef: order.orderReference,
        outcome: "SUCCESS",
        correlationId: actor.correlationId,
        metadata: { cancellationId: req.id, reason: note },
      });
      return {
        ok: true,
        createdRefundReference: null,
        cancellation: {
          id: updated.id,
          orderId: order.id,
          orderReference: order.orderReference,
          isPreviewFixtureOrder: order.isPreviewFixtureOrder,
          customerDisplayName: order.customerName,
          customerEmail: actor.admin.permissions.includes("orders.customer_pii") ? order.customerEmail : null,
          orderStatus: order.orderStatus,
          paymentStatus: order.paymentStatus,
          finalPayableAmountInr: order.finalPayableAmountInr.toFixed(2),
          scope: updated.scope,
          status: updated.status,
          reason: updated.reason,
          policyVersion: updated.policyVersion ?? order.returnRefundPolicyVersion,
          adminDecisionNote: updated.adminDecisionNote,
          reviewedByEmail: updated.reviewedByEmail,
          refundId: updated.refundId,
          refundReference: null,
          requestedAt: updated.requestedAt.toISOString(),
          reviewedAt: updated.reviewedAt?.toISOString() ?? null,
        },
      };
    }

    // APPROVE
    if (["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(order.orderStatus)) {
      return {
        ok: false,
        status: 422,
        code: "ORDER_ALREADY_DISPATCHED",
        message: "Dispatched or delivered orders cannot be cancelled directly; use Returns & Replacements instead.",
      };
    }

    const activeRes = order.reservations.filter((r) => r.status === "ACTIVE");
    if (activeRes.length > 0) {
      await lockVariantRowsInOrder(activeRes.map((r) => r.variantId), tx);
      await tx.inventoryReservation.updateMany({
        where: { id: { in: activeRes.map((r) => r.id) } },
        data: { status: "RELEASED", releasedAt: now },
      });
      const reservedMap = await getActiveReservedQuantityMap(activeRes.map((r) => r.variantId), tx, now);
      for (const r of activeRes) {
        const v = await tx.productVariant.findUnique({ where: { id: r.variantId }, select: { stockQuantity: true } });
        if (v?.stockQuantity !== null && v?.stockQuantity !== undefined) {
          await tx.inventoryMovement.create({
            data: {
              variantId: r.variantId,
              type: "RELEASE",
              quantityDelta: r.quantity,
              quantityAfter: Math.max(0, v.stockQuantity - (reservedMap.get(r.variantId) ?? 0)),
              reason: "Unpaid cancellation reservation released",
              actorAdminId: actor.admin.id,
              actorEmail: actor.admin.email,
              reference: order.orderReference,
            },
          });
        }
      }
    }

    // Unpaid coupon hold release only — completed REDEEMED coupons are never auto-reversed!
    if (order.couponRedemption && order.couponRedemption.status === "APPLIED") {
      await tx.couponRedemption.update({ where: { id: order.couponRedemption.id }, data: { status: "RELEASED" } });
      await tx.coupon.updateMany({
        where: { id: order.couponRedemption.couponId, usedCount: { gt: 0 } },
        data: { usedCount: { decrement: 1 } },
      });
    }

    // Paid pre-dispatch cancellation restores stock ONLY when explicitly requested and authorized
    const isPaid = ["PAID", "PARTIALLY_REFUNDED"].includes(order.paymentStatus);
    if (isPaid && input.restorePhysicalStock && actor.admin.permissions.includes("inventory.adjust")) {
      await lockVariantRowsInOrder(order.items.map((i) => i.variantId), tx);
      for (const item of order.items) {
        const v = await tx.productVariant.findUnique({ where: { id: item.variantId }, select: { id: true, manageStock: true, stockQuantity: true } });
        if (v?.manageStock && v.stockQuantity !== null) {
          const nextStock = v.stockQuantity + item.quantity;
          await tx.productVariant.update({ where: { id: v.id }, data: { stockQuantity: nextStock } });
          await tx.inventoryMovement.create({
            data: {
              variantId: v.id,
              type: "RETURN",
              quantityDelta: item.quantity,
              quantityAfter: nextStock,
              reason: "Pre-dispatch paid cancellation restock",
              notes: note ?? "Restocked prior to shipment",
              actorAdminId: actor.admin.id,
              actorEmail: actor.admin.email,
              reference: order.orderReference,
            },
          });
        }
      }
    }

    let createdRefundId: string | null = null;
    let createdRefundRef: string | null = null;
    if (isPaid) {
      const acct = computeOrderRefundAccounting({
        finalPayableAmountInr: order.finalPayableAmountInr,
        paymentStatus: order.paymentStatus,
        refunds: order.refunds,
      });
      if (!acct.hasUnknownLegacyPartialRefund && acct.remainingRefundablePaise > 0) {
        const refRes = await createAdminRefundRequest(
          {
            orderId: order.id,
            refundType: "FULL",
            requestedAmountInr: acct.remainingRefundableInr,
            reason: `Approved pre-dispatch cancellation (${order.orderReference}): no cancellation fee applied.`,
            cancellationRequestId: req.id,
          },
          actor,
          db,
          now,
          tx,
        );
        if (refRes.ok) {
          createdRefundId = refRes.refund.id;
          createdRefundRef = refRes.refund.refundReference;
        }
      }
    } else {
      await tx.paymentAttempt.updateMany({
        where: { orderId: order.id, status: { in: ["PENDING", "PROCESSING"] } },
        data: { status: "EXPIRED" },
      });
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        orderStatus: "CANCELLED",
        cancelledAt: now,
      },
    });

    const updated = await tx.cancellationRequest.update({
      where: { id: req.id },
      data: {
        status: "APPROVED",
        adminDecisionNote: note ?? "Cancellation approved. No cancellation charge applied.",
        reviewedByAdminId: actor.admin.id,
        reviewedByEmail: actor.admin.email,
        reviewedAt: now,
        refundId: createdRefundId,
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousOrderStatus: order.orderStatus,
        orderStatus: "CANCELLED",
        previousPaymentStatus: order.paymentStatus,
        paymentStatus: order.paymentStatus,
        actorType: "ADMIN",
        actorAdminId: actor.admin.id,
        actorEmail: actor.admin.email,
        customerFacing: true,
        reason: isPaid
          ? `Order cancelled after manual review (no cancellation charge). Refund obligation ${createdRefundRef ?? "queued"} prepared pending refund approval and verification.`
          : "Unpaid order cancelled after manual review; temporary reservations released.",
      },
    });

    await enqueueOrderNotificationEvent(
      {
        eventKey: `cancel:${req.id}:approved`,
        eventType: "CANCELLATION_DECIDED",
        orderId: order.id,
        targetEmail: order.customerEmail,
        targetMobile: order.customerMobile,
        payload: {
          orderReference: order.orderReference,
          decision: "APPROVED",
          refundReference: createdRefundRef,
          noCancellationFee: true,
        },
      },
      tx,
    );

    await recordAdminAuditEvent({
      adminUserId: actor.admin.id,
      actorEmail: actor.admin.email,
      eventType: "ORDER_CANCELLATION_APPROVED",
      targetType: "CancellationRequest",
      targetRef: order.orderReference,
      outcome: "SUCCESS",
      correlationId: actor.correlationId,
      metadata: {
        cancellationId: req.id,
        isPaid,
        createdRefundRef,
        restoredStock: Boolean(isPaid && input.restorePhysicalStock),
      },
    });

    return {
      ok: true,
      createdRefundReference: createdRefundRef,
      cancellation: {
        id: updated.id,
        orderId: order.id,
        orderReference: order.orderReference,
        isPreviewFixtureOrder: order.isPreviewFixtureOrder,
        customerDisplayName: order.customerName,
        customerEmail: actor.admin.permissions.includes("orders.customer_pii") ? order.customerEmail : null,
        orderStatus: "CANCELLED",
        paymentStatus: order.paymentStatus,
        finalPayableAmountInr: order.finalPayableAmountInr.toFixed(2),
        scope: updated.scope,
        status: updated.status,
        reason: updated.reason,
        policyVersion: updated.policyVersion ?? order.returnRefundPolicyVersion,
        adminDecisionNote: updated.adminDecisionNote,
        reviewedByEmail: updated.reviewedByEmail,
        refundId: updated.refundId,
        refundReference: createdRefundRef,
        requestedAt: updated.requestedAt.toISOString(),
        reviewedAt: updated.reviewedAt?.toISOString() ?? null,
      },
    };
  });
}
