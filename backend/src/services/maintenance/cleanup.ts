import "server-only";
import type { CartDb } from "@/db/cart";
import { scrubExpiredCheckoutDraftData } from "@/db/checkout";
import { getPrisma } from "@/db/client";
import { expirePendingOrderReservation } from "@/services/orders/orders";

export type MaintenanceCleanupSummary = {
  executedAt: string;
  scannedOverdueOrders: number;
  expiredOrderCount: number;
  releasedReservationCount: number;
  scrubbedDraftCount: number;
  expiredCartCount: number;
  expiredBuyNowIntentCount: number;
  anonymizedEnquiryCount: number;
};

/**
 * Safely and idempotently expires overdue PENDING_PAYMENT orders (releasing inventory reservations
 * and applied coupon redemptions) and scrubs PII from expired CheckoutDraft rows even if the guest
 * never returns to the website. Intended for scheduled cron/worker execution in production.
 */
export async function runExpiryAndPrivacyCleanup(
  db: CartDb = getPrisma(),
  now = new Date(),
  batchLimit = 200,
): Promise<MaintenanceCleanupSummary> {
  const overdueOrders = await db.order.findMany({
    where: {
      orderStatus: "PENDING_PAYMENT",
      paymentStatus: "PENDING",
      reservationExpiresAt: { lte: now },
    },
    orderBy: { reservationExpiresAt: "asc" },
    take: Math.max(1, Math.min(batchLimit, 500)),
    select: { id: true },
  });

  let expiredOrderCount = 0;
  let releasedReservationCount = 0;

  for (const row of overdueOrders) {
    const res = await expirePendingOrderReservation(
      row.id,
      db,
      now,
      "Scheduled maintenance cleanup: payment reservation window expired without payment completion.",
    );
    if (res.kind === "expired") {
      expiredOrderCount += 1;
      releasedReservationCount += res.releasedCount;
    }
  }

  // Scrub personal checkout details on expired drafts (both newly expired ACTIVE/VALIDATED and any EXPIRED with residual fields)
  const { status: _scrubStatus, ...nullPiiData } = scrubExpiredCheckoutDraftData();
  void _scrubStatus;

  const draftRes = await db.checkoutDraft.updateMany({
    where: {
      OR: [
        {
          status: { in: ["ACTIVE", "VALIDATED"] },
          expiresAt: { lte: now },
        },
        {
          status: "EXPIRED",
          OR: [
            { fullName: { not: null } },
            { email: { not: null } },
            { mobile: { not: null } },
            { deliveryAddressLine1: { not: null } },
            { billingAddressLine1: { not: null } },
            { businessLegalName: { not: null } },
            { gstin: { not: null } },
          ],
        },
      ],
    },
    data: {
      status: "EXPIRED",
      ...nullPiiData,
    },
  });

  const cartRes = await db.cart.updateMany({
    where: { status: "ACTIVE", expiresAt: { lte: now } },
    data: { status: "EXPIRED" },
  });

  const intentRes = await db.directPurchaseIntent.updateMany({
    where: { status: "ACTIVE", expiresAt: { lte: now } },
    data: { status: "EXPIRED" },
  });

  // Closed business enquiry 24-month retention anonymization (respecting legalHold)
  const enquiryCutoff = new Date(now);
  enquiryCutoff.setUTCMonth(enquiryCutoff.getUTCMonth() - 24);

  const expiredEnquiries = await db.enquiry.findMany({
    where: {
      status: { in: ["RESOLVED", "CLOSED"] },
      legalHold: false,
      anonymizedAt: null,
      OR: [
        { resolvedAt: { lte: enquiryCutoff } },
        { resolvedAt: null, updatedAt: { lte: enquiryCutoff } },
      ],
    },
    take: Math.max(1, Math.min(batchLimit, 500)),
    select: { id: true },
  });

  let anonymizedEnquiryCount = 0;
  if (expiredEnquiries.length > 0) {
    const anonRes = await db.enquiry.updateMany({
      where: { id: { in: expiredEnquiries.map((e) => e.id) }, anonymizedAt: null, legalHold: false },
      data: {
        fullName: "Anonymized",
        organisation: null,
        email: "anonymized@redacted.local",
        mobile: "0000000000",
        message: "[Redacted after 24-month closed enquiry retention]",
        anonymizedAt: now,
      },
    });
    anonymizedEnquiryCount = anonRes.count;
  }

  return {
    executedAt: now.toISOString(),
    scannedOverdueOrders: overdueOrders.length,
    expiredOrderCount,
    releasedReservationCount,
    scrubbedDraftCount: draftRes.count,
    expiredCartCount: cartRes.count,
    expiredBuyNowIntentCount: intentRes.count,
    anonymizedEnquiryCount,
  };
}
