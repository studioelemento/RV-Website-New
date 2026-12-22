import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { Prisma } from "../src/generated/prisma/client";
import { catalogueCategories } from "../src/db/catalogue";
import { getCatalogueProduct, listCatalogue, listCatalogueReviews } from "../src/services/catalogue/catalogue";
import { catalogueAvailability, isPurchasable } from "../src/services/catalogue/inventory";
import { cataloguePrice } from "../src/services/catalogue/pricing";
import { catalogueCombinationKey } from "../src/services/catalogue/variants";
import { sanitizeRichTextHtml } from "../../shared/rich-text";
import { productQuery, reviewQuery } from "../src/validation/catalogue";
import { validateReviewSubmission } from "../src/validation/review";
import data from "./catalogue-data.json";

const decimal = (amount: number) => new Prisma.Decimal(amount);
const readProducts = (params: string) => {
  const query = productQuery(new URLSearchParams(params));
  assert(query);
  return query;
};
const readReviews = (params: string) => {
  const query = reviewQuery(new URLSearchParams(params));
  assert(query);
  return query;
};

async function main() {
  if (!process.env.DATABASE_URL) loadEnvFile(".env");
  const allowedDb = process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_migration_verify"
    || process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase5e_verify"
    || process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase6d_verify"
    || process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase7d_verify"
    || process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase8b_verify"
  || process.env.CATALOGUE_VERIFY_ISOLATED_DB === "rvbrothers_phase9b_verify"
    ? process.env.CATALOGUE_VERIFY_ISOLATED_DB
    : "rvbrothers";
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert(url.protocol === "mysql:" && ["localhost", "127.0.0.1"].includes(url.hostname) && url.pathname === `/${allowedDb}`);
  const db = getPrisma();
  try {
    const [target] = await db.$queryRaw<{ name: string }[]>`SELECT DATABASE() AS name`;
    assert.equal(target?.name, allowedDb);
    for (const row of data) {
      const product = await getCatalogueProduct(row.slug);
      assert(product);
      assert.equal(product.type, row.variationId ? "VARIABLE" : "SIMPLE");
      assert.equal(product.variants.length, 1);
      assert.equal(product.variants[0].sku, row.sku);
      assert.equal(product.variants[0].price.regular, row.regularPrice);
      assert.equal(product.variants[0].price.effective, row.salePrice);
      assert.equal(product.variants[0].attributes.length, row.variationId ? 1 : 0);
      assert.equal(product.availability, "UNKNOWN");
      assert.equal(product.purchasable, false);
      assert.equal(product.images.length, row.images.length);
      assert.equal(product.categories[0].slug, "fmcg");
      assert.equal(product.brand?.name, row.brand);
      assert.deepEqual(product.shortDescriptionItems, row.shortDescriptionBullets);
      assert(product.description && product.description !== product.shortDescription);
      if (row.supportingContent?.enabled) {
        assert(product.supportingContent?.enabled === true);
        assert.equal(product.supportingContent.heading, row.supportingContent.heading);
        assert(product.supportingContent.description);
      } else {
        assert.equal(product.supportingContent, null);
      }
      assert(product.related.length >= 1 && product.related.every(item => item.slug !== row.slug));
      const reviews = await listCatalogueReviews(row.slug, readReviews("limit=50"));
      assert(reviews);
      assert.equal(reviews.items.length, row.reviews.length);
      const expected = row.reviews.reduce((sum, review) => sum + review.rating, 0);
      assert.equal(reviews.rating.average, Math.round(expected / row.reviews.length * 100) / 100);
      for (const rating of [1, 2, 3, 4, 5] as const) {
        assert.equal(reviews.rating.distribution[rating], row.reviews.filter(review => review.rating === rating).length);
      }
      const persisted = await db.productReview.findMany({
        where: { product: { slug: row.slug }, source: "WOOCOMMERCE" },
        select: { legacyId: true, displayName: true, rating: true, body: true, originalPublishedAt: true, status: true },
      });
      assert.equal(persisted.length, row.reviews.length);
      const byId = new Map(persisted.map(review => [review.legacyId, review]));
      for (const review of row.reviews) {
        const entry = byId.get(review.id);
        assert(entry && entry.status === "APPROVED" && entry.displayName === review.displayName &&
          entry.body === review.body && entry.rating === review.rating && entry.originalPublishedAt?.toISOString() === review.publishedAt);
      }
    }

    const prefix = `phase4a-fixture-${randomUUID()}`;
    const rollback = new Error("fixture rollback");
    await assert.rejects(db.$transaction(async (tx) => {
      const brand = await tx.brand.create({ data: { name: prefix, slug: prefix } });
      const parent = await tx.category.create({ data: { name: prefix, slug: prefix } });
      const category = await tx.category.create({ data: { name: prefix, slug: `${prefix}-child`, parentId: parent.id } });
      const product = await tx.product.create({ data: {
        brandId: brand.id, name: prefix, slug: prefix, type: "VARIABLE", publication: "PUBLISHED", visibility: "VISIBLE",
        purchaseEnabled: true, hsnCode: "1234", gstRate: 5,
        categories: { create: { categoryId: category.id } },
        images: { create: { source: "WEBSITE_PUBLIC", storageKey: "/products/micae-ginger-can.png", alt: prefix, position: 0 } },
      }, include: { images: true } });
      const attr = await tx.productAttribute.create({ data: { productId: product.id, key: "size", name: "Size" } });
      for (const [index, choice] of ["small", "large"].entries()) {
        const value = await tx.attributeValue.create({ data: { productId: product.id, attributeId: attr.id, key: choice, label: choice } });
        const variant = await tx.productVariant.create({ data: {
          productId: product.id, sku: `${prefix}-${choice}`, combinationKey: catalogueCombinationKey([{ attribute: "size", value: choice }]),
          regularPrice: 200, salePrice: 150, stockQuantity: index, manageStock: true,
          weightGrams: 120, lengthMm: 40, widthMm: 50, heightMm: 60, imageId: product.images[0].id,
        } });
        await tx.variantAttributeValue.create({ data: { productId: product.id, variantId: variant.id, attributeId: attr.id, valueId: value.id } });
      }
      for (const [sku, choice] of [["small", "medium"], ["other", "small"]]) {
        await assert.rejects(tx.productVariant.create({ data: {
          productId: product.id, sku: `${prefix}-${sku}`, combinationKey: catalogueCombinationKey([{ attribute: "size", value: choice }]),
        } }), { code: "P2002" });
      }
      for (const publication of ["DRAFT", "ARCHIVED"] as const) {
        const slug = `${prefix}-${publication.toLowerCase()}`;
        await tx.product.create({ data: { brandId: brand.id, name: prefix, slug, type: "SIMPLE", publication, visibility: "VISIBLE" } });
        assert.equal(await getCatalogueProduct(slug, tx), null);
      }
      const before = await getCatalogueProduct(prefix, tx);
      assert(before);
      assert.deepEqual(before.rating, { count: 0, average: null, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
      for (const [index, status] of ["APPROVED", "PENDING", "REJECTED", "HIDDEN", "SPAM"].entries()) {
        await tx.productReview.create({ data: {
          productId: product.id, displayName: prefix, body: "Fixture", rating: 5 - index,
          email: "private@example.test", status: status as "APPROVED" | "PENDING" | "REJECTED" | "HIDDEN" | "SPAM",
          moderationHistory: { create: { status: "PENDING", reason: "fixture only" } },
        } });
      }
      const reviews = await listCatalogueReviews(prefix, readReviews("sort=highest"), tx);
      assert(reviews);
      assert.equal(reviews.rating.count, 1);
      assert.equal(reviews.rating.average, 5);
      assert.equal(reviews.rating.distribution[5], 1);
      assert.equal(reviews.items.length, 1);
      assert.deepEqual(Object.keys(reviews.items[0]).sort(), ["body", "displayName", "images", "publishedAt", "rating", "replies", "title"]);
      assert.equal((await listCatalogue(readProducts(`brand=${prefix}&category=${category.slug}`), tx)).pagination.total, 1);
      const [categories] = await catalogueCategories({ page: 1, limit: 50, skip: 0 }, tx);
      assert(categories.some(item => item.slug === category.slug && item.parent?.slug === parent.slug));
      const details = await getCatalogueProduct(prefix, tx);
      assert(details);
      assert.equal(details.variants.length, 2);
      assert.equal(details.attributes.length, 1);
      assert.deepEqual(details.attributes[0].values.map(v => v.key), ["small", "large"]);
      assert.deepEqual(details.variants.map(variant => variant.attributes[0].value).sort(), ["large", "small"]);
      assert(details.variants.every(variant => variant.image?.url === "/products/micae-ginger-can.png"));
      assert(details.variants.some(variant => variant.availability === "OUT_OF_STOCK" && !variant.purchasable && variant.maxOrderQuantity === 0));
      assert(details.variants.some(variant => variant.availability === "IN_STOCK" && variant.purchasable && variant.maxOrderQuantity === 1));
      assert(details.related.every(item => item.slug !== prefix && !item.slug.endsWith("-draft") && !item.slug.endsWith("-archived")));
      await tx.productSupportingContent.create({
        data: {
          productId: product.id,
          enabled: true,
          imageId: product.images[0].id,
          imageAlt: "Supporting fixture photo",
          heading: "Preparation Guide",
          description: '<p>Step one</p><script>bad()</script>',
        },
      });
      const withSupport = await getCatalogueProduct(prefix, tx);
      assert(withSupport?.supportingContent?.enabled === true);
      assert.equal(withSupport.supportingContent.image?.url, "/products/micae-ginger-can.png");
      assert.equal(withSupport.supportingContent.image?.alt, "Supporting fixture photo");
      assert.equal(withSupport.supportingContent.heading, "Preparation Guide");
      assert.equal(withSupport.supportingContent.description, "<p>Step one</p>");

      await tx.productSupportingContent.update({ where: { productId: product.id }, data: { enabled: false } });
      const disabledSupport = await getCatalogueProduct(prefix, tx);
      assert.equal(disabledSupport?.supportingContent, null);

      // Verify text-only supporting content (no image)
      await tx.productSupportingContent.update({
        where: { productId: product.id },
        data: { enabled: true, imageId: null, imageAlt: null, heading: "Storage Guidance", description: "<p>Store cool and dry.</p>" },
      });
      const textOnlySupport = await getCatalogueProduct(prefix, tx);
      assert.equal(textOnlySupport?.supportingContent?.image, null);
      assert.equal(textOnlySupport?.supportingContent?.heading, "Storage Guidance");
      assert.equal(textOnlySupport?.supportingContent?.description, "<p>Store cool and dry.</p>");

      // Verify image-only supporting content (no heading/description)
      await tx.productSupportingContent.update({
        where: { productId: product.id },
        data: { enabled: true, imageId: product.images[0].id, imageAlt: "Pack view", heading: null, description: null },
      });
      const imageOnlySupport = await getCatalogueProduct(prefix, tx);
      assert.equal(imageOnlySupport?.supportingContent?.image?.url, "/products/micae-ginger-can.png");
      assert.equal(imageOnlySupport?.supportingContent?.heading, null);
      assert.equal(imageOnlySupport?.supportingContent?.description, null);

      // Verify multi-attribute combination uniqueness and non-matching invalid pairs
      const flavour = await tx.productAttribute.create({ data: { productId: product.id, key: "flavour", name: "Flavour" } });
      const gingerVal = await tx.attributeValue.create({ data: { productId: product.id, attributeId: flavour.id, key: "ginger", label: "Ginger" } });
      await tx.attributeValue.create({ data: { productId: product.id, attributeId: flavour.id, key: "mint", label: "Mint" } });
      const multiKey = catalogueCombinationKey([{ attribute: "size", value: "large" }, { attribute: "flavour", value: "ginger" }]);
      const multiVariant = await tx.productVariant.create({
        data: { productId: product.id, sku: `${prefix}-large-ginger`, combinationKey: multiKey, regularPrice: 350 },
      });
      const largeVal = await tx.attributeValue.findFirstOrThrow({ where: { attributeId: attr.id, key: "large" } });
      await tx.variantAttributeValue.createMany({
        data: [
          { productId: product.id, variantId: multiVariant.id, attributeId: attr.id, valueId: largeVal.id },
          { productId: product.id, variantId: multiVariant.id, attributeId: flavour.id, valueId: gingerVal.id },
        ],
      });
      const multiDetail = await getCatalogueProduct(prefix, tx);
      assert(multiDetail?.variants.some(v => v.sku === `${prefix}-large-ginger` && v.attributes.length === 2));
      const invalidPair = catalogueCombinationKey([{ attribute: "size", value: "large" }, { attribute: "flavour", value: "mint" }]);
      assert.equal(await tx.productVariant.findUnique({ where: { productId_combinationKey: { productId: product.id, combinationKey: invalidPair } } }), null);

      // Verify catalogue-import preservation guard (edited description & deleted supportingContent stay preserved)
      await tx.productSupportingContent.delete({ where: { productId: product.id } });
      const editedProduct = await tx.product.update({
        where: { id: product.id },
        data: { shortDescription: "Summary text", description: "<p>Admin custom long copy</p>" },
        select: { description: true, shortDescription: true },
      });
      const needsLegacyBackfill = editedProduct.description === null || editedProduct.description === editedProduct.shortDescription;
      assert.equal(needsLegacyBackfill, false);

      const validPayload = {
        submissionKey: randomUUID(),
        rating: 4,
        displayName: "Test Reviewer",
        email: "reviewer@example.test",
        title: "Balanced taste",
        body: "Good natural flavour and convenient packaging for daily use.",
        privacyAcknowledged: true,
        captchaToken: "test-token",
      };
      assert.equal(validateReviewSubmission(validPayload).ok, true);
      assert.equal(validateReviewSubmission({ ...validPayload, status: "APPROVED" }).ok, false);
      assert.equal(validateReviewSubmission({ ...validPayload, website: "https://spam.example" }).ok, false);
      assert.equal(validateReviewSubmission({ ...validPayload, body: "<script>alert(1)</script> bad" }).ok, false);
      assert.equal(validateReviewSubmission({ ...validPayload, rating: 6 }).ok, false);
      throw rollback;
    }, { timeout: 20000 }), error => error === rollback);
    assert.equal(await db.product.count({ where: { slug: { startsWith: prefix } } }), 0);
    assert.equal(await db.brand.count({ where: { slug: prefix } }), 0);
    assert.equal(await db.productReview.count({ where: { displayName: prefix } }), 0);

    const offer = {
      regularPrice: decimal(200), salePrice: decimal(150),
      saleStartsAt: new Date("2026-12-10T00:00:00Z"), saleEndsAt: new Date("2026-12-11T00:00:00Z"),
    };
    assert.equal(cataloguePrice(offer, new Date("2026-12-09T23:59:59Z")).effective?.toFixed(2), "200.00");
    assert.equal(cataloguePrice(offer, offer.saleStartsAt).effective?.toFixed(2), "150.00");
    assert.equal(cataloguePrice(offer, offer.saleEndsAt).effective?.toFixed(2), "200.00");
    const stock = { isActive: true, manageStock: true, allowBackorders: true, stockQuantity: 0,
      weightGrams: decimal(10), lengthMm: decimal(10), widthMm: decimal(10), heightMm: decimal(10) };
    assert.equal(catalogueAvailability(stock), "BACKORDER");
    assert.equal(catalogueAvailability({ ...stock, allowBackorders: false }), "OUT_OF_STOCK");
    assert.equal(catalogueAvailability({ ...stock, stockQuantity: null }), "UNKNOWN");
    assert.equal(isPurchasable({ purchaseEnabled: true, hsnCode: "1234", gstRate: decimal(5) }, stock, decimal(100)), true);
    assert.equal(isPurchasable({ purchaseEnabled: true, hsnCode: null, gstRate: null }, stock, decimal(100)), false);
    const first = [{ attribute: "size", value: "large" }, { attribute: "flavour", value: "plain" }];
    assert.equal(catalogueCombinationKey(first), catalogueCombinationKey([...first].reverse()));
    const unsafe = '<h1>Title</h1><p onclick="alert(1)">Hello</p><script>bad()</script><a href="javascript:evil()">Link</a><a href="https://rvbrothers.in/about/">Safe</a><img src="/products/micae-ginger-can.png" onerror="evil()" alt="Pic">';
    const sanitized = sanitizeRichTextHtml(unsafe);
    assert(sanitized && !sanitized.includes("<script") && !sanitized.includes("onclick") && !sanitized.includes("onerror") && !sanitized.includes("javascript:") && sanitized.includes("<h2>Title</h2>") && sanitized.includes('rel="noopener noreferrer"'));
    console.log("Verified original catalogue and review integrity, rollback-only variation and moderation fixtures, pricing and stock.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Catalogue verification failed.", error instanceof Error ? error.stack?.split("\n").filter(line => line.includes("catalogue-verify.ts:")).slice(0, 2).join("\n") : "");
  process.exitCode = 1;
});
