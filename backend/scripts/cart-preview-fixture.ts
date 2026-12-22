import assert from "node:assert/strict";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";

const FIXTURE_BRAND_SLUG = "preview-fixture-catalogue";
const FIXTURE_SLUGS = ["preview-fixture-nutri-mix", "preview-fixture-ginger-reserve"] as const;
const FIXTURE_COUPON_CODES = ["PREVIEW50", "PREVIEW10"] as const;
const GENUINE_SLUGS = new Set([
  "greenbae-nutri-mix",
  "greenbae-veggie-vitals",
  "micae-ginger-can",
  "hairoca-hair-oil",
]);

async function cleanFixtures() {
  const db = getPrisma();
  const products = await db.product.findMany({
    where: { slug: { in: [...FIXTURE_SLUGS] } },
    select: { id: true, slug: true },
  });

  for (const p of products) {
    assert(!GENUINE_SLUGS.has(p.slug), `Refusing to touch genuine product ${p.slug}`);
  }

  const productIds = products.map((p) => p.id);
  const variants = productIds.length
    ? await db.productVariant.findMany({
        where: { productId: { in: productIds } },
        select: { id: true },
      })
    : [];
  const variantIds = variants.map((v) => v.id);

  const fixtureOrders = await db.order.findMany({
    where: {
      OR: [
        { isPreviewFixtureOrder: true },
        ...(variantIds.length > 0 ? [{ items: { some: { variantId: { in: variantIds } } } }] : []),
      ],
    },
    select: { id: true },
  });
  const orderIds = fixtureOrders.map((o) => o.id);
  if (orderIds.length > 0) {
    await db.cancellationRequest.deleteMany({ where: { orderId: { in: orderIds } } });
    await db.couponRedemption.deleteMany({ where: { orderId: { in: orderIds } } });
    await db.paymentAttempt.deleteMany({ where: { orderId: { in: orderIds } } });
    await db.inventoryReservation.deleteMany({ where: { orderId: { in: orderIds } } });
    await db.orderStatusHistory.deleteMany({ where: { orderId: { in: orderIds } } });
    await db.orderAddress.deleteMany({ where: { orderId: { in: orderIds } } });
    await db.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await db.order.deleteMany({ where: { id: { in: orderIds } } });
  }

  const fixtureCoupons = await db.coupon.findMany({
    where: {
      OR: [{ isPreviewFixture: true }, { code: { in: [...FIXTURE_COUPON_CODES] } }],
    },
    select: { id: true },
  });
  const couponIds = fixtureCoupons.map((c) => c.id);
  if (couponIds.length > 0) {
    await db.couponRedemption.deleteMany({ where: { couponId: { in: couponIds } } });
    await db.couponProduct.deleteMany({ where: { couponId: { in: couponIds } } });
    await db.couponCategory.deleteMany({ where: { couponId: { in: couponIds } } });
    await db.coupon.deleteMany({ where: { id: { in: couponIds } } });
  }

  await db.shippingWeightSlab.deleteMany({ where: { isPreviewFixture: true } });

  if (productIds.length > 0) {
    const affectedCarts = await db.cart.findMany({
      where: { items: { some: { variant: { productId: { in: productIds } } } } },
      select: { id: true },
    });
    const cartIds = affectedCarts.map((c) => c.id);
    const affectedIntents = await db.directPurchaseIntent.findMany({
      where: { variant: { productId: { in: productIds } } },
      select: { id: true },
    });
    const intentIds = affectedIntents.map((i) => i.id);

    if (cartIds.length > 0 || intentIds.length > 0) {
      await db.checkoutDraft.deleteMany({
        where: {
          OR: [
            ...(cartIds.length > 0 ? [{ cartId: { in: cartIds } }] : []),
            ...(intentIds.length > 0 ? [{ directPurchaseIntentId: { in: intentIds } }] : []),
          ],
        },
      });
    }
    if (cartIds.length > 0) {
      await db.cartActionKey.deleteMany({ where: { cartId: { in: cartIds } } });
      await db.cartItem.deleteMany({ where: { cartId: { in: cartIds } } });
      await db.cart.deleteMany({ where: { id: { in: cartIds } } });
    }
    if (variantIds.length > 0) {
      await db.inventoryReservation.deleteMany({ where: { variantId: { in: variantIds } } });
      await db.inventoryMovement.deleteMany({ where: { variantId: { in: variantIds } } });
    }
    await db.directPurchaseIntent.deleteMany({ where: { variant: { productId: { in: productIds } } } });
    await db.variantAttributeValue.deleteMany({ where: { productId: { in: productIds } } });
    await db.productVariant.deleteMany({ where: { productId: { in: productIds } } });
    await db.attributeValue.deleteMany({ where: { productId: { in: productIds } } });
    await db.productAttribute.deleteMany({ where: { productId: { in: productIds } } });
    await db.productShortDescriptionItem.deleteMany({ where: { productId: { in: productIds } } });
    await db.productCategory.deleteMany({ where: { productId: { in: productIds } } });
    await db.productImage.deleteMany({ where: { productId: { in: productIds } } });
    await db.product.deleteMany({ where: { id: { in: productIds } } });
  }

  await db.brand.deleteMany({ where: { slug: FIXTURE_BRAND_SLUG } });
}

async function seedFixtures() {
  await cleanFixtures();
  const db = getPrisma();

  const brand = await db.brand.create({
    data: {
      name: "Preview Fixture",
      slug: FIXTURE_BRAND_SLUG,
    },
  });

  const fmcg = await db.category.findUnique({ where: { slug: "fmcg" }, select: { id: true } });

  const variableProduct = await db.product.create({
    data: {
      brandId: brand.id,
      name: "Greenbae Nutri Mix (Isolated Preview Fixture)",
      slug: FIXTURE_SLUGS[0],
      type: "VARIABLE",
      publication: "PUBLISHED",
      visibility: "VISIBLE",
      purchaseEnabled: true,
      hsnCode: "21069099",
      gstRate: 5,
      packageInformation: "Illustrative preview pack (150 g / 300 g)",
      shortDescription: "Temporary development fixture for interactive Shopping Cart and Cart Drawer visual preview.",
      shortDescriptionItems: {
        create: [
          { content: "Illustrative local development fixture — genuine catalogue items remain purchase-disabled.", position: 0 },
          { content: "Includes two pack sizes and an active sale price to demonstrate cart line subtotals and verified savings.", position: 1 },
        ],
      },
      categories: fmcg ? { create: { categoryId: fmcg.id } } : undefined,
      images: {
        create: [
          { source: "WEBSITE_PUBLIC", storageKey: "/products/greenbae-nutri-mix.png", alt: "Greenbae Nutri Mix preview fixture", position: 0 },
          { source: "WEBSITE_PUBLIC", storageKey: "/products/greenbae-veggie-vitals.png", alt: "Greenbae Veggie Vitals preview fixture", position: 1 },
        ],
      },
    },
    include: { images: { orderBy: { position: "asc" } } },
  });

  const attr = await db.productAttribute.create({
    data: { productId: variableProduct.id, key: "pack-size", name: "Pack Size", position: 0 },
  });
  const val150 = await db.attributeValue.create({
    data: { productId: variableProduct.id, attributeId: attr.id, key: "150g", label: "150 g Jar", position: 0 },
  });
  const val300 = await db.attributeValue.create({
    data: { productId: variableProduct.id, attributeId: attr.id, key: "300g", label: "300 g Family Jar", position: 1 },
  });

  const variant150 = await db.productVariant.create({
    data: {
      productId: variableProduct.id,
      sku: "PREVIEW-FIX-NUTRI-150",
      combinationKey: "pack-size=150g",
      regularPrice: 399,
      salePrice: 349,
      manageStock: true,
      stockQuantity: 6,
      allowBackorders: false,
      weightGrams: 180,
      lengthMm: 85,
      widthMm: 85,
      heightMm: 115,
      imageId: variableProduct.images[0]?.id,
    },
  });
  const variant300 = await db.productVariant.create({
    data: {
      productId: variableProduct.id,
      sku: "PREVIEW-FIX-NUTRI-300",
      combinationKey: "pack-size=300g",
      regularPrice: 699,
      manageStock: true,
      stockQuantity: 5,
      allowBackorders: false,
      weightGrams: 340,
      lengthMm: 98,
      widthMm: 98,
      heightMm: 138,
      imageId: variableProduct.images[1]?.id,
    },
  });

  await db.variantAttributeValue.createMany({
    data: [
      { productId: variableProduct.id, variantId: variant150.id, attributeId: attr.id, valueId: val150.id },
      { productId: variableProduct.id, variantId: variant300.id, attributeId: attr.id, valueId: val300.id },
    ],
  });

  await db.product.create({
    data: {
      brandId: brand.id,
      name: "MICAE Ginger Can (Isolated Preview Fixture)",
      slug: FIXTURE_SLUGS[1],
      type: "SIMPLE",
      publication: "PUBLISHED",
      visibility: "VISIBLE",
      purchaseEnabled: true,
      hsnCode: "20089999",
      gstRate: 12,
      packageInformation: "Pack of 10 cans (10 g each) — illustrative preview fixture",
      shortDescription: "Temporary development fixture for multi-item Shopping Cart preview.",
      shortDescriptionItems: {
        create: [
          { content: "Illustrative local development fixture for testing multi-product cart lines.", position: 0 },
        ],
      },
      categories: fmcg ? { create: { categoryId: fmcg.id } } : undefined,
      images: {
        create: [
          { source: "WEBSITE_PUBLIC", storageKey: "/products/micae-ginger-can.png", alt: "MICAE Ginger Can preview fixture", position: 0 },
        ],
      },
      variants: {
        create: [
          {
            sku: "PREVIEW-FIX-GINGER-10",
            combinationKey: "simple",
            regularPrice: 670,
            manageStock: true,
            stockQuantity: 5,
            allowBackorders: false,
            weightGrams: 160,
            lengthMm: 120,
            widthMm: 90,
            heightMm: 60,
          },
        ],
      },
    },
  });

  await db.shippingWeightSlab.createMany({
    data: [
      {
        label: "Illustrative preview fixture slab (0–499 g)",
        minWeightGrams: 0,
        maxWeightGrams: 499,
        chargeInr: 50,
        isActive: true,
        isPreviewFixture: true,
      },
      {
        label: "Illustrative preview fixture slab (500–999 g)",
        minWeightGrams: 500,
        maxWeightGrams: 999,
        chargeInr: 60,
        isActive: true,
        isPreviewFixture: true,
      },
      {
        label: "Illustrative preview fixture slab (1000–5000 g)",
        minWeightGrams: 1000,
        maxWeightGrams: 5000,
        chargeInr: 90,
        isActive: true,
        isPreviewFixture: true,
      },
    ],
  });

  await db.coupon.createMany({
    data: [
      {
        code: "PREVIEW50",
        description: "Illustrative preview fixed ₹50 discount on ₹400+ orders (preview fixtures only)",
        discountType: "FIXED",
        discountValue: 50,
        minPurchaseInr: 400,
        usageLimit: 100,
        isActive: true,
        isPreviewFixture: true,
      },
      {
        code: "PREVIEW10",
        description: "Illustrative preview 10% discount up to ₹150 on ₹300+ orders (preview fixtures only)",
        discountType: "PERCENTAGE",
        discountValue: 10,
        minPurchaseInr: 300,
        maxDiscountInr: 150,
        usageLimit: 100,
        isActive: true,
        isPreviewFixture: true,
      },
    ],
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("cart-preview-fixture is strictly blocked when NODE_ENV=production.");
  }
  if (!process.env.DATABASE_URL) loadEnvFile(".env");
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert(
    url.protocol === "mysql:" && ["localhost", "127.0.0.1"].includes(url.hostname),
    "cart-preview-fixture only runs against a local MySQL database.",
  );

  const action = (process.argv[2] ?? "").toLowerCase();
  if (action !== "seed" && action !== "clean") {
    throw new Error("Usage: npm run cart:preview-fixture -- <seed|clean>");
  }

  const db = getPrisma();
  try {
    if (action === "seed") {
      await seedFixtures();
      console.log("Seeded isolated cart preview fixtures:");
      console.log("  - http://localhost:3000/shop/preview-fixture-nutri-mix");
      console.log("  - http://localhost:3000/shop/preview-fixture-ginger-reserve");
      console.log("  - http://localhost:3000/cart");
      console.log("Run `npm run cart:preview-fixture -- clean` when finished to remove all preview fixture rows.");
    } else {
      await cleanFixtures();
      console.log("Removed isolated cart preview fixtures and associated fixture carts. Genuine catalogue untouched.");
    }
  } finally {
    await db.$disconnect();
  }
}

void main();
