import { existsSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { Prisma } from "../src/generated/prisma/client";

if (process.env.NODE_ENV === "production") {
  throw new Error("dashboard:preview-fixture is strictly blocked in NODE_ENV=production.");
}

if (!process.env.DATABASE_URL) {
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "backend/.env"),
  ];
  const envFile = candidates.find((p) => existsSync(p));
  if (envFile) loadEnvFile(envFile);
}

const FIXTURE_PREFIX = "[PHASE7C-FIXTURE]";
const FIXTURE_ORDER_REFS = [
  "RVB-7C-PAID-001",
  "RVB-7C-PAID-002",
  "RVB-7C-UNPAID-003",
  "RVB-7C-CANCEL-004",
  "RVB-7C-REFUND-005",
] as const;

async function ensureFixtureProducts(prisma: ReturnType<typeof getPrisma>) {
  const brand = await prisma.brand.upsert({
    where: { slug: "preview-fixture-catalogue" },
    create: {
      slug: "preview-fixture-catalogue",
      name: "Preview Fixture",
    },
    update: {},
  });

  const prodA = await prisma.product.upsert({
    where: { slug: "preview-fixture-nutri-mix" },
    create: {
      slug: "preview-fixture-nutri-mix",
      name: "Greenbae Nutri Mix (Isolated Preview Fixture)",
      type: "SIMPLE",
      brandId: brand.id,
      hsnCode: "21069099",
      gstRate: new Prisma.Decimal("5.00"),
      publication: "PUBLISHED",
      visibility: "VISIBLE",
      purchaseEnabled: true,
    },
    update: { purchaseEnabled: true, publication: "PUBLISHED" },
  });

  const prodB = await prisma.product.upsert({
    where: { slug: "preview-fixture-ginger-reserve" },
    create: {
      slug: "preview-fixture-ginger-reserve",
      name: "MICAE Ginger Can (Isolated Preview Fixture)",
      type: "SIMPLE",
      brandId: brand.id,
      hsnCode: "20089999",
      gstRate: new Prisma.Decimal("12.00"),
      publication: "PUBLISHED",
      visibility: "VISIBLE",
      purchaseEnabled: true,
    },
    update: { purchaseEnabled: true, publication: "PUBLISHED" },
  });

  const varLow = await prisma.productVariant.upsert({
    where: { sku: "PREVIEW-FIX-NUTRI-150" },
    create: {
      productId: prodA.id,
      sku: "PREVIEW-FIX-NUTRI-150",
      combinationKey: createHash("sha256").update("PREVIEW-FIX-NUTRI-150").digest("hex"),
      regularPrice: new Prisma.Decimal("399.00"),
      salePrice: new Prisma.Decimal("349.00"),
      manageStock: true,
      stockQuantity: 3,
      lowStockThreshold: 5,
      weightGrams: new Prisma.Decimal("180.00"),
      isActive: true,
    },
    update: { manageStock: true, stockQuantity: 3, lowStockThreshold: 5 },
  });

  const varOos = await prisma.productVariant.upsert({
    where: { sku: "PREVIEW-FIX-GINGER-10" },
    create: {
      productId: prodB.id,
      sku: "PREVIEW-FIX-GINGER-10",
      combinationKey: createHash("sha256").update("PREVIEW-FIX-GINGER-10").digest("hex"),
      regularPrice: new Prisma.Decimal("670.00"),
      manageStock: true,
      stockQuantity: 0,
      lowStockThreshold: 4,
      weightGrams: new Prisma.Decimal("160.00"),
      isActive: true,
    },
    update: { manageStock: true, stockQuantity: 0, lowStockThreshold: 4 },
  });

  return { prodA, prodB, varLow, varOos };
}

async function seed() {
  const prisma = getPrisma();
  try {
    await clean(prisma);
    const { prodA, prodB, varLow, varOos } = await ensureFixtureProducts(prisma);
    const now = new Date();
    const dayAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60_000);

    const createFixtureOrder = async (cfg: {
      ref: string;
      customerName: string;
      customerEmail: string;
      createdAt: Date;
      paidAt: Date | null;
      orderStatus: "PENDING_PAYMENT" | "CONFIRMED" | "DELIVERED" | "CANCELLED";
      paymentStatus: "PENDING" | "PAID" | "FAILED" | "REFUNDED";
      variantId: string;
      productName: string;
      productSlug: string;
      sku: string;
      qty: number;
      unitPrice: string;
      couponDiscount: string;
      shipping: string;
      gstRate: string;
      taxable: string;
      gst: string;
      discountedGross: string;
      payable: string;
      withCancellation?: boolean;
    }) => {
      const order = await prisma.order.create({
        data: {
          orderReference: cfg.ref,
          guestAccessTokenHash: createHash("sha256").update(`tok:${cfg.ref}`).digest("hex"),
          source: "CART",
          isPreviewFixtureOrder: true,
          customerName: cfg.customerName,
          customerEmail: cfg.customerEmail,
          customerMobile: "+919876543210",
          termsAndPrivacyAcknowledgedAt: cfg.createdAt,
          termsVersion: "v1.0-draft",
          privacyPolicyVersion: "v1.0-draft",
          productSubtotalInr: new Prisma.Decimal(
            (Number(cfg.unitPrice) * cfg.qty).toFixed(2),
          ),
          includedSaleSavingsInr: new Prisma.Decimal("0.00"),
          couponDiscountInr: new Prisma.Decimal(cfg.couponDiscount),
          discountedProductTotalInr: new Prisma.Decimal(cfg.discountedGross),
          productTaxableAmountInr: new Prisma.Decimal(cfg.taxable),
          productTaxAmountInr: new Prisma.Decimal(cfg.gst),
          taxSupplyType: "INTRA_STATE",
          cgstAmountInr: new Prisma.Decimal((Number(cfg.gst) / 2).toFixed(2)),
          sgstAmountInr: new Prisma.Decimal((Number(cfg.gst) / 2).toFixed(2)),
          utgstAmountInr: new Prisma.Decimal("0.00"),
          igstAmountInr: new Prisma.Decimal("0.00"),
          supplierStateCode: "KL",
          placeOfSupplyStateCode: "KL",
          totalShippingWeightGrams: new Prisma.Decimal("300.00"),
          shippingSlabMinGrams: 0,
          shippingSlabMaxGrams: 499,
          shippingSlabVersion: 1,
          shippingChargeInr: new Prisma.Decimal(cfg.shipping),
          finalPayableAmountInr: new Prisma.Decimal(cfg.payable),
          quoteRevision: createHash("sha256").update(`rev:${cfg.ref}`).digest("hex"),
          orderStatus: cfg.orderStatus,
          paymentStatus: cfg.paymentStatus,
          reservationExpiresAt: new Date(cfg.createdAt.getTime() + 15 * 60_000),
          paidAt: cfg.paidAt,
          confirmedAt: cfg.paidAt,
          cancelledAt: cfg.orderStatus === "CANCELLED" ? cfg.createdAt : null,
          createdAt: cfg.createdAt,
          items: {
            create: [
              {
                variantId: cfg.variantId,
                productName: cfg.productName,
                productSlug: cfg.productSlug,
                sku: cfg.sku,
                quantity: cfg.qty,
                hsnCode: "21069099",
                gstRate: new Prisma.Decimal(cfg.gstRate),
                unitRegularPriceInr: new Prisma.Decimal(cfg.unitPrice),
                unitEffectivePriceInr: new Prisma.Decimal(cfg.unitPrice),
                lineGrossAmountInr: new Prisma.Decimal((Number(cfg.unitPrice) * cfg.qty).toFixed(2)),
                couponDiscountAllocatedInr: new Prisma.Decimal(cfg.couponDiscount),
                lineDiscountedGrossInr: new Prisma.Decimal(cfg.discountedGross),
                taxableAmountInr: new Prisma.Decimal(cfg.taxable),
                gstAmountInr: new Prisma.Decimal(cfg.gst),
                cgstAmountInr: new Prisma.Decimal((Number(cfg.gst) / 2).toFixed(2)),
                sgstAmountInr: new Prisma.Decimal((Number(cfg.gst) / 2).toFixed(2)),
                utgstAmountInr: new Prisma.Decimal("0.00"),
                igstAmountInr: new Prisma.Decimal("0.00"),
                unitShippingWeightGrams: new Prisma.Decimal("180.00"),
                lineShippingWeightGrams: new Prisma.Decimal((180 * cfg.qty).toFixed(2)),
                createdAt: cfg.createdAt,
              },
            ],
          },
        },
      });

      if (cfg.withCancellation) {
        await prisma.cancellationRequest.create({
          data: {
            orderId: order.id,
            status: "PENDING_REVIEW",
            reason: "Fixture cancellation request awaiting admin decision.",
          },
        });
      }
    };

    // 1. Paid Delivered Order (2 units Nutri Mix = ₹698, shipping ₹50 -> ₹748)
    await createFixtureOrder({
      ref: FIXTURE_ORDER_REFS[0],
      customerName: "Ananya Menon",
      customerEmail: "ananya.fixture@preview.rvbrothers.invalid",
      createdAt: dayAgo(2),
      paidAt: dayAgo(2),
      orderStatus: "DELIVERED",
      paymentStatus: "PAID",
      variantId: varLow.id,
      productName: prodA.name,
      productSlug: prodA.slug,
      sku: varLow.sku,
      qty: 2,
      unitPrice: "349.00",
      couponDiscount: "0.00",
      shipping: "50.00",
      gstRate: "5.00",
      taxable: "664.76",
      gst: "33.24",
      discountedGross: "698.00",
      payable: "748.00",
    });

    // 2. Paid Confirmed Order by same customer (1 unit Ginger = ₹670 - ₹50 coupon = ₹620, shipping ₹50 -> ₹670)
    await createFixtureOrder({
      ref: FIXTURE_ORDER_REFS[1],
      customerName: "Ananya Menon",
      customerEmail: "ANANYA.FIXTURE@preview.rvbrothers.invalid",
      createdAt: dayAgo(5),
      paidAt: dayAgo(5),
      orderStatus: "CONFIRMED",
      paymentStatus: "PAID",
      variantId: varOos.id,
      productName: prodB.name,
      productSlug: prodB.slug,
      sku: varOos.sku,
      qty: 1,
      unitPrice: "670.00",
      couponDiscount: "50.00",
      shipping: "50.00",
      gstRate: "12.00",
      taxable: "553.57",
      gst: "66.43",
      discountedGross: "620.00",
      payable: "670.00",
      withCancellation: true,
    });

    // 3. Unpaid Order (excluded from Net Sales, included in Total Orders & Awaiting Payment)
    await createFixtureOrder({
      ref: FIXTURE_ORDER_REFS[2],
      customerName: "Vikram Joshi",
      customerEmail: "vikram.fixture@preview.rvbrothers.invalid",
      createdAt: dayAgo(1),
      paidAt: null,
      orderStatus: "PENDING_PAYMENT",
      paymentStatus: "PENDING",
      variantId: varLow.id,
      productName: prodA.name,
      productSlug: prodA.slug,
      sku: varLow.sku,
      qty: 1,
      unitPrice: "349.00",
      couponDiscount: "0.00",
      shipping: "50.00",
      gstRate: "5.00",
      taxable: "332.38",
      gst: "16.62",
      discountedGross: "349.00",
      payable: "399.00",
    });

    // 4. Cancelled Order
    await createFixtureOrder({
      ref: FIXTURE_ORDER_REFS[3],
      customerName: "Meera Kulkarni",
      customerEmail: "meera.fixture@preview.rvbrothers.invalid",
      createdAt: dayAgo(8),
      paidAt: null,
      orderStatus: "CANCELLED",
      paymentStatus: "FAILED",
      variantId: varLow.id,
      productName: prodA.name,
      productSlug: prodA.slug,
      sku: varLow.sku,
      qty: 1,
      unitPrice: "349.00",
      couponDiscount: "0.00",
      shipping: "50.00",
      gstRate: "5.00",
      taxable: "332.38",
      gst: "16.62",
      discountedGross: "349.00",
      payable: "399.00",
    });

    // 5. Completed Refunded Order (paidAt in window, status REFUNDED -> excluded from Net Sales)
    await createFixtureOrder({
      ref: FIXTURE_ORDER_REFS[4],
      customerName: "Suresh Babu",
      customerEmail: "suresh.fixture@preview.rvbrothers.invalid",
      createdAt: dayAgo(10),
      paidAt: dayAgo(10),
      orderStatus: "CANCELLED",
      paymentStatus: "REFUNDED",
      variantId: varOos.id,
      productName: prodB.name,
      productSlug: prodB.slug,
      sku: varOos.sku,
      qty: 1,
      unitPrice: "670.00",
      couponDiscount: "0.00",
      shipping: "50.00",
      gstRate: "12.00",
      taxable: "598.21",
      gst: "71.79",
      discountedGross: "670.00",
      payable: "720.00",
    });

    // Isolated Fixture Pending Review
    await prisma.productReview.create({
      data: {
        productId: prodA.id,
        source: "WEBSITE",
        status: "PENDING",
        displayName: "Fixture Reviewer",
        email: "reviewer.fixture@preview.rvbrothers.invalid",
        rating: 4,
        title: "Isolated Preview Review",
        body: "Sample pending review for isolated Phase 7C fixture dashboard.",
        submissionKey: randomUUID(),
        privacyAcknowledgedAt: now,
        privacyPolicyVersion: "v1.0-draft",
      },
    });

    // Isolated Fixture Enquiries
    const enquiryDefs = [
      { ref: "RVB-7C-ENQ-001", cat: "INDUSTRIAL_FASTENERS_BEARINGS" as const, org: "Apex Engineering", status: "NEW" as const },
      { ref: "RVB-7C-ENQ-002", cat: "EDUCATIONAL_TOYS" as const, org: "Vidya Learning Trust", status: "IN_PROGRESS" as const },
      { ref: "RVB-7C-ENQ-003", cat: "FMCG_HEALTH_ESSENTIALS" as const, org: null, status: "AWAITING_RESPONSE" as const },
    ];
    for (const def of enquiryDefs) {
      await prisma.enquiry.create({
        data: {
          reference: def.ref,
          submissionKey: randomUUID(),
          payloadHash: createHash("sha256").update(def.ref).digest("hex"),
          duplicateKey: createHash("sha256").update(`dup:${def.ref}`).digest("hex"),
          fullName: "Preview Contact",
          organisation: def.org,
          email: `${def.ref.toLowerCase()}@preview.rvbrothers.invalid`,
          mobile: "+919876543210",
          category: def.cat,
          subject: `${FIXTURE_PREFIX} ${def.ref}`,
          message: "Isolated Phase 7C fixture enquiry.",
          status: def.status,
          privacyAcknowledgedAt: now,
          privacyPolicyVersion: "v1.0-draft",
        },
      });
    }

    console.log("PHASE7C_FIXTURE_SEEDED: Isolated fixture orders, reviews, stock alerts & enquiries created.");
  } finally {
    await prisma.$disconnect();
  }
}

async function clean(existingPrisma?: ReturnType<typeof getPrisma>) {
  const prisma = existingPrisma ?? getPrisma();
  try {
    const orders = await prisma.order.findMany({
      where: {
        OR: [
          { orderReference: { in: [...FIXTURE_ORDER_REFS] } },
          { isPreviewFixtureOrder: true },
        ],
      },
      select: { id: true },
    });
    const orderIds = orders.map((o) => o.id);
    if (orderIds.length > 0) {
      await prisma.cancellationRequest.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.inventoryReservation.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.couponRedemption.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.paymentAttempt.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderAddress.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    }

    const fixProds = await prisma.product.findMany({
      where: { slug: { startsWith: "preview-fixture-" } },
      select: { id: true },
    });
    if (fixProds.length > 0) {
      await prisma.productReview.deleteMany({
        where: { productId: { in: fixProds.map((p) => p.id) } },
      });
    }

    await prisma.enquiry.deleteMany({
      where: { subject: { startsWith: FIXTURE_PREFIX } },
    });

    if (!existingPrisma) {
      console.log("PHASE7C_FIXTURE_CLEANED: Isolated Phase 7C fixture records removed.");
    }
  } finally {
    if (!existingPrisma) {
      await prisma.$disconnect();
    }
  }
}

const cmd = process.argv[2];
if (cmd === "seed") {
  void seed();
} else if (cmd === "clean") {
  void clean();
} else {
  console.error("Usage: dashboard-preview-fixture.ts <seed|clean>");
  process.exit(1);
}
