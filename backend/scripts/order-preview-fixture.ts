import { existsSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { Prisma } from "../src/generated/prisma/client";

if (process.env.NODE_ENV === "production") {
  throw new Error("order:preview-fixture is strictly blocked in NODE_ENV=production.");
}

if (!process.env.DATABASE_URL) {
  const candidates = [path.resolve(process.cwd(), ".env"), path.resolve(process.cwd(), "backend/.env")];
  const envFile = candidates.find((p) => existsSync(p));
  if (envFile) loadEnvFile(envFile);
}

const ORDER_REFS = [
  "RVB-9A-CONF-001",
  "RVB-9A-PACK-002",
  "RVB-9A-DELV-003",
  "RVB-9A-UNPD-004",
  "RVB-9A-CNCL-005",
] as const;

const RETURN_REF = "RVB-RET-9A-DEMO1";
const REFUND_REFS = ["RVB-REF-9A-DEMO1", "RVB-REF-9A-DEMO2"] as const;

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

async function cleanFixtures() {
  const prisma = getPrisma();
  try {
    const orders = await prisma.order.findMany({
      where: { orderReference: { in: [...ORDER_REFS] }, isPreviewFixtureOrder: true },
      select: { id: true },
    });
    const orderIds = orders.map((o) => o.id);
    if (orderIds.length > 0) {
      await prisma.creditNote.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.taxInvoice.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.marketingConsentRecord.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.notificationEvent.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderRefundStatusHistory.deleteMany({ where: { refund: { orderId: { in: orderIds } } } });
      await prisma.orderRefundItem.deleteMany({ where: { refund: { orderId: { in: orderIds } } } });
      await prisma.orderRefund.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.returnCaseEvidence.deleteMany({ where: { returnCase: { orderId: { in: orderIds } } } });
      await prisma.returnCaseEvent.deleteMany({ where: { returnCase: { orderId: { in: orderIds } } } });
      await prisma.returnCaseItem.deleteMany({ where: { returnCase: { orderId: { in: orderIds } } } });
      await prisma.orderShipment.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.returnCase.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderNote.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderAddressCorrection.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.cancellationRequest.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.paymentAttempt.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.inventoryReservation.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.couponRedemption.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderAddress.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    }
    console.log("PHASE9A_FIXTURE_CLEANED: Isolated Phase 9A order preview fixtures removed.");
  } finally {
    await prisma.$disconnect();
  }
}

async function seedFixtures() {
  const prisma = getPrisma();
  try {
    await cleanFixtures();
    const prisma2 = getPrisma();
    const now = new Date();
    const daysAgo = (d: number) => new Date(now.getTime() - d * 86400_000);

    // Ensure fixture brand/product/variant
    const brand = await prisma2.brand.upsert({
      where: { slug: "preview-fixture-catalogue" },
      create: { slug: "preview-fixture-catalogue", name: "Preview Fixture" },
      update: {},
    });
    const prod = await prisma2.product.upsert({
      where: { slug: "preview-fixture-nutri-mix" },
      create: {
        slug: "preview-fixture-nutri-mix",
        name: "Greenbae Nutri Mix (Isolated Preview Fixture)",
        type: "SIMPLE",
        publication: "PUBLISHED",
        visibility: "VISIBLE",
        brandId: brand.id,
        purchaseEnabled: true,
        hsnCode: "21069099",
        gstRate: new Prisma.Decimal("12.00"),
      },
      update: {},
    });
    const variant = await prisma2.productVariant.upsert({
      where: { sku: "PFX-9A-NUTRI-250" },
      create: {
        productId: prod.id,
        sku: "PFX-9A-NUTRI-250",
        combinationKey: "",
        regularPrice: new Prisma.Decimal("420.00"),
        salePrice: new Prisma.Decimal("399.00"),
        isActive: true,
        manageStock: true,
        stockQuantity: 40,
        weightGrams: new Prisma.Decimal("250.00"),
        lengthMm: 100,
        widthMm: 100,
        heightMm: 150,
      },
      update: {},
    });

    const createFixtureOrder = async (cfg: {
      ref: string;
      customerName: string;
      customerEmail: string;
      customerMobile: string;
      qty: number;
      orderStatus: "CONFIRMED" | "PACKED" | "DELIVERED" | "PENDING_PAYMENT" | "PROCESSING";
      paymentStatus: "PAID" | "PENDING" | "PARTIALLY_REFUNDED";
      createdAt: Date;
      paidAt?: Date | null;
      packedAt?: Date | null;
      shippedAt?: Date | null;
      deliveredAt?: Date | null;
      guestToken?: string;
    }) => {
      const subtotal = 399 * cfg.qty;
      const taxable = Number(((subtotal * 100) / 112).toFixed(2));
      const gst = Number((subtotal - taxable).toFixed(2));
      const ship = 50;
      const total = subtotal + ship;
      const tokenHash = hashToken(cfg.guestToken ?? randomBytes(24).toString("hex"));

      const ord = await prisma2.order.create({
        data: {
          orderReference: cfg.ref,
          guestAccessTokenHash: tokenHash,
          source: "CART",
          isPreviewFixtureOrder: true,
          customerName: cfg.customerName,
          customerEmail: cfg.customerEmail,
          customerMobile: cfg.customerMobile,
          termsAndPrivacyAcknowledgedAt: cfg.createdAt,
          termsVersion: "v1.0-draft",
          privacyPolicyVersion: "v1.0-draft",
          shippingPolicyVersion: "v1.0-draft",
          returnRefundPolicyVersion: "v1.0-draft",
          currency: "INR",
          productSubtotalInr: new Prisma.Decimal(subtotal.toFixed(2)),
          includedSaleSavingsInr: new Prisma.Decimal((21 * cfg.qty).toFixed(2)),
          couponDiscountInr: new Prisma.Decimal("0.00"),
          discountedProductTotalInr: new Prisma.Decimal(subtotal.toFixed(2)),
          productTaxableAmountInr: new Prisma.Decimal(taxable.toFixed(2)),
          productTaxAmountInr: new Prisma.Decimal(gst.toFixed(2)),
          taxSupplyType: "INTRA_STATE",
          cgstAmountInr: new Prisma.Decimal((gst / 2).toFixed(2)),
          sgstAmountInr: new Prisma.Decimal((gst / 2).toFixed(2)),
          utgstAmountInr: new Prisma.Decimal("0.00"),
          igstAmountInr: new Prisma.Decimal("0.00"),
          supplierStateCode: "KL",
          placeOfSupplyStateCode: "KL",
          totalShippingWeightGrams: new Prisma.Decimal((250 * cfg.qty).toFixed(2)),
          shippingSlabMinGrams: 0,
          shippingSlabMaxGrams: 999,
          shippingSlabVersion: 1,
          shippingChargeInr: new Prisma.Decimal(ship.toFixed(2)),
          finalPayableAmountInr: new Prisma.Decimal(total.toFixed(2)),
          quoteRevision: hashToken(`quote-${cfg.ref}`),
          orderStatus: cfg.orderStatus,
          paymentStatus: cfg.paymentStatus,
          reservationExpiresAt: new Date(cfg.createdAt.getTime() + 15 * 60_000),
          confirmedAt: cfg.paidAt ?? null,
          paidAt: cfg.paidAt ?? null,
          packedAt: cfg.packedAt ?? null,
          shippedAt: cfg.shippedAt ?? null,
          deliveredAt: cfg.deliveredAt ?? null,
          createdAt: cfg.createdAt,
          addresses: {
            create: [
              {
                type: "DELIVERY",
                recipientName: cfg.customerName,
                country: "IN",
                addressLine1: "42 Demo Test Lane, Fixture Block",
                postalCode: "695020",
                city: "Thiruvananthapuram",
                stateCode: "KL",
                stateName: "Kerala",
              },
              {
                type: "BILLING",
                recipientName: cfg.customerName,
                country: "IN",
                addressLine1: "42 Demo Test Lane, Fixture Block",
                postalCode: "695020",
                city: "Thiruvananthapuram",
                stateCode: "KL",
                stateName: "Kerala",
              },
            ],
          },
          items: {
            create: {
              variantId: variant.id,
              productName: "Greenbae Nutri Mix (Isolated Preview Fixture)",
              brandName: "Preview Fixture",
              productSlug: prod.slug,
              sku: variant.sku,
              quantity: cfg.qty,
              hsnCode: "21069099",
              gstRate: new Prisma.Decimal("12.00"),
              unitRegularPriceInr: new Prisma.Decimal("420.00"),
              unitEffectivePriceInr: new Prisma.Decimal("399.00"),
              lineGrossAmountInr: new Prisma.Decimal(subtotal.toFixed(2)),
              couponDiscountAllocatedInr: new Prisma.Decimal("0.00"),
              lineDiscountedGrossInr: new Prisma.Decimal(subtotal.toFixed(2)),
              taxableAmountInr: new Prisma.Decimal(taxable.toFixed(2)),
              gstAmountInr: new Prisma.Decimal(gst.toFixed(2)),
              cgstAmountInr: new Prisma.Decimal((gst / 2).toFixed(2)),
              sgstAmountInr: new Prisma.Decimal((gst / 2).toFixed(2)),
              utgstAmountInr: new Prisma.Decimal("0.00"),
              igstAmountInr: new Prisma.Decimal("0.00"),
              unitShippingWeightGrams: new Prisma.Decimal("250.00"),
              lineShippingWeightGrams: new Prisma.Decimal((250 * cfg.qty).toFixed(2)),
            },
          },
          paymentAttempts: {
            create: {
              gateway: "RAZORPAY",
              status: cfg.paymentStatus === "PENDING" ? "PENDING" : "PAID",
              amountInr: new Prisma.Decimal(total.toFixed(2)),
              currency: "INR",
              gatewayOrderId: cfg.paymentStatus === "PENDING" ? null : `order_fx_${cfg.ref}`,
              gatewayPaymentId: cfg.paymentStatus === "PENDING" ? null : `pay_fx_${cfg.ref}`,
              stockDeductedAt: cfg.paidAt ?? null,
            },
          },
          statusHistory: {
            create: {
              previousOrderStatus: null,
              orderStatus: cfg.orderStatus,
              previousPaymentStatus: null,
              paymentStatus: cfg.paymentStatus,
              actorType: "SYSTEM",
              customerFacing: true,
              reason: "Seeded isolated Phase 9A preview fixture order.",
              createdAt: cfg.createdAt,
            },
          },
        },
        include: { items: true, paymentAttempts: true },
      });
      return ord;
    };

    const ordConf = await createFixtureOrder({
      ref: ORDER_REFS[0],
      customerName: "Ananya Testbuyer",
      customerEmail: "ananya.fixture@example.test",
      customerMobile: "+919000000001",
      qty: 2,
      orderStatus: "CONFIRMED",
      paymentStatus: "PAID",
      createdAt: daysAgo(1),
      paidAt: daysAgo(1),
    });

    await createFixtureOrder({
      ref: ORDER_REFS[1],
      customerName: "Rohan Sample",
      customerEmail: "rohan.fixture@example.test",
      customerMobile: "+919000000002",
      qty: 1,
      orderStatus: "PACKED",
      paymentStatus: "PAID",
      createdAt: daysAgo(2),
      paidAt: daysAgo(2),
      packedAt: daysAgo(1),
    });

    const ordDelv = await createFixtureOrder({
      ref: ORDER_REFS[2],
      customerName: "Meera Preview",
      customerEmail: "meera.fixture@example.test",
      customerMobile: "+919000000003",
      qty: 2,
      orderStatus: "DELIVERED",
      paymentStatus: "PARTIALLY_REFUNDED",
      createdAt: daysAgo(6),
      paidAt: daysAgo(6),
      packedAt: daysAgo(5),
      shippedAt: daysAgo(5),
      deliveredAt: daysAgo(2),
    });

    await createFixtureOrder({
      ref: ORDER_REFS[3],
      customerName: "Kiran Unpaid",
      customerEmail: "kiran.fixture@example.test",
      customerMobile: "+919000000004",
      qty: 1,
      orderStatus: "PENDING_PAYMENT",
      paymentStatus: "PENDING",
      createdAt: daysAgo(0),
    });

    const ordCancel = await createFixtureOrder({
      ref: ORDER_REFS[4],
      customerName: "Devika CancelReq",
      customerEmail: "devika.fixture@example.test",
      customerMobile: "+919000000005",
      qty: 1,
      orderStatus: "PROCESSING",
      paymentStatus: "PAID",
      createdAt: daysAgo(1),
      paidAt: daysAgo(1),
    });

    await prisma2.orderShipment.create({
      data: {
        orderId: ordDelv.id,
        courierName: "Blue Dart (Fixture)",
        trackingNumber: "FX-AWB-9A-003",
        trackingUrl: "https://example.com/track/FX-AWB-9A-003",
        dispatchDate: daysAgo(5),
        estimatedDeliveryDate: daysAgo(2),
        deliveredAt: daysAgo(2),
        notes: "Manual fixture tracking record.",
        isManualEntry: true,
        recordedByEmail: "fixture@rvbrothers.test",
      },
    });

    await prisma2.orderNote.create({
      data: {
        orderId: ordConf.id,
        content: "Fixture internal note: verify outer carton cushioning before dispatch.",
        actorEmail: "fixture@rvbrothers.test",
      },
    });

    await prisma2.cancellationRequest.create({
      data: {
        orderId: ordCancel.id,
        status: "PENDING_REVIEW",
        scope: "FULL_ORDER",
        reason: "Fixture request: placed duplicate order by mistake before dispatch.",
        policyVersion: "v1.0-draft",
        requestedAt: daysAgo(0),
      },
    });

    const retCase = await prisma2.returnCase.create({
      data: {
        caseReference: RETURN_REF,
        orderId: ordDelv.id,
        issueCategory: "DAMAGED",
        status: "UNDER_REVIEW",
        resolutionType: "PARTIAL_REFUND",
        customerReason: "Fixture complaint: one jar seal was damaged upon courier delivery.",
        returnShippingPaidByRv: true,
        policyVersion: "v1.0-draft",
        isPreviewFixture: true,
        items: {
          create: { orderItemId: ordDelv.items[0].id, quantity: 1, disposition: "PENDING_INSPECTION" },
        },
        events: {
          create: [
            { fromStatus: null, toStatus: "RECEIVED", note: "Case received.", actorEmail: "fixture@rvbrothers.test", createdAt: daysAgo(1) },
            { fromStatus: "RECEIVED", toStatus: "UNDER_REVIEW", note: "Inspecting courier damage report.", actorEmail: "fixture@rvbrothers.test", createdAt: daysAgo(0) },
          ],
        },
      },
    });

    await prisma2.orderRefund.create({
      data: {
        refundReference: REFUND_REFS[0],
        orderId: ordDelv.id,
        paymentAttemptId: ordDelv.paymentAttempts[0]?.id ?? null,
        returnCaseId: retCase.id,
        refundType: "PARTIAL",
        status: "COMPLETED",
        requestedAmountInr: new Prisma.Decimal("399.00"),
        approvedAmountInr: new Prisma.Decimal("399.00"),
        confirmedRefundedAmountInr: new Prisma.Decimal("399.00"),
        reason: "Confirmed fixture partial refund for 1 damaged unit.",
        providerRefundReference: "rfnd_fx_9a_001",
        approvedAt: daysAgo(1),
        initiatedAt: daysAgo(1),
        initiationDeadlineAt: new Date(daysAgo(1).getTime() + 5 * 86400_000),
        completedAt: daysAgo(0),
        requestedByEmail: "fixture@rvbrothers.test",
        approvedByEmail: "fixture@rvbrothers.test",
        isPreviewFixture: true,
        items: {
          create: { orderItemId: ordDelv.items[0].id, quantity: 1, allocatedAmountInr: new Prisma.Decimal("399.00") },
        },
        history: {
          create: [
            { fromStatus: null, toStatus: "REQUESTED", note: "Requested partial refund.", actorType: "ADMIN", actorEmail: "fixture@rvbrothers.test", createdAt: daysAgo(1) },
            { fromStatus: "REQUESTED", toStatus: "APPROVED", note: "Approved within 5 biz days policy.", actorType: "ADMIN", actorEmail: "fixture@rvbrothers.test", createdAt: daysAgo(1) },
            { fromStatus: "APPROVED", toStatus: "COMPLETED", note: "Fixture verified callback.", actorType: "PAYMENT_WEBHOOK", providerRef: "rfnd_fx_9a_001", createdAt: daysAgo(0) },
          ],
        },
      },
    });

    await prisma2.orderRefund.create({
      data: {
        refundReference: REFUND_REFS[1],
        orderId: ordConf.id,
        paymentAttemptId: ordConf.paymentAttempts[0]?.id ?? null,
        refundType: "PARTIAL",
        status: "REQUESTED",
        requestedAmountInr: new Prisma.Decimal("150.00"),
        reason: "Fixture pending partial refund awaiting financial approval.",
        requestedByEmail: "fixture@rvbrothers.test",
        isPreviewFixture: true,
        history: {
          create: { fromStatus: null, toStatus: "REQUESTED", note: "Prepared pending approval.", actorType: "ADMIN", actorEmail: "fixture@rvbrothers.test" },
        },
      },
    });

    console.log("PHASE9A_FIXTURE_SEEDED: 5 isolated fixture orders, 1 cancellation request, 1 return case, 2 refunds (1 completed partial, 1 requested).");
    await prisma2.$disconnect();
  } finally {
    await prisma.$disconnect();
  }
}

const cmd = process.argv[2] ?? "seed";
if (cmd === "clean") {
  void cleanFixtures();
} else if (cmd === "seed") {
  void seedFixtures();
} else {
  throw new Error(`Unknown command: ${cmd}. Use seed or clean.`);
}
