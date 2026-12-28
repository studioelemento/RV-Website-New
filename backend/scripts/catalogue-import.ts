import { loadEnvFile } from "node:process";
import { getPrisma } from "../src/db/client";
import { catalogueCombinationKey } from "../src/services/catalogue/variants";
import { INITIAL_CATALOGUE_KEY } from "../src/services/catalogue/initialization";
import data from "./catalogue-data.json";

const source = "woo:rvbrothers.in";
const pack = { attribute: "pack-size", value: "pack-of-10" };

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
  if (url.protocol !== "mysql:" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== `/${allowedDb}`) {
    throw new Error(`Catalogue import requires the local ${allowedDb} database.`);
  }
  const db = getPrisma();
  try {
    const [target] = await db.$queryRaw<{ name: string }[]>`SELECT DATABASE() AS name`;
    if (target?.name !== allowedDb) throw new Error("Unexpected database target.");

    // After one-time initialization even this older import path must not replay
    // deleted products/reviews or backfill administrator-edited content.
    if (await db.dataInitialization.findUnique({ where: { key: INITIAL_CATALOGUE_KEY } })) {
      console.log("Initial catalogue is permanently recorded as complete; legacy import skipped.");
      return;
    }

    for (const row of data) {
      const result = await db.$transaction(async (tx) => {
        const brandSlug = row.brand.toLowerCase();
        const brandKey = `${source}:brand:${brandSlug}`;
        const brand = await tx.brand.upsert({
          where: { sourceKey: brandKey }, update: {},
          create: { name: row.brand, slug: brandSlug, sourceKey: brandKey },
        });
        const categoryKey = `${source}:category:19`;
        const category = await tx.category.upsert({
          where: { sourceKey: categoryKey }, update: {},
          create: { name: "FMCG", slug: "fmcg", sourceKey: categoryKey },
        });
        const sourceKey = `${source}:product:${row.id}`;
        const existing = await tx.product.findUnique({
          where: { sourceKey },
          select: {
            id: true,
            description: true,
            shortDescription: true,
            supportingContent: { select: { productId: true } },
            _count: { select: { shortDescriptionItems: true } },
          },
        });
        const product = existing ?? await tx.product.create({
          data: {
            sourceKey, sourceUrl: row.sourceUrl, sourceName: row.sourceName, sourceDescription: row.sourceDescription,
            name: row.name, slug: row.slug, brandId: brand.id,
            type: row.variationId ? "VARIABLE" : "SIMPLE",
            publication: "PUBLISHED", visibility: "VISIBLE", isFeatured: true,
            shortDescription: row.shortDescription, description: row.longDescription,
            shortDescriptionItems: {
              create: row.shortDescriptionBullets.map((content, position) => ({ content, position })),
            },
            supportingContent: row.supportingContent ? {
              create: {
                enabled: row.supportingContent.enabled,
                imageSource: row.supportingContent.imageUrl ? "WEBSITE_PUBLIC" : null,
                imageKey: row.supportingContent.imageUrl,
                imageAlt: row.supportingContent.imageAlt,
                heading: row.supportingContent.heading,
                description: row.supportingContent.description,
              },
            } : undefined,
            ingredients: row.ingredients, usageInstructions: row.usageInstructions, packageInformation: row.packageInformation,
            categories: { create: { categoryId: category.id } },
            images: { create: row.images.map((storageKey, position) => ({
              source: "WEBSITE_PUBLIC", storageKey, position,
              alt: position === 0 ? row.name : `${row.name} packaging`,
            })) },
            specifications: row.packageInformation ? { create: { label: "Package", value: row.packageInformation } } : undefined,
          },
          select: { id: true },
        });
        if (existing) {
          // Only backfill pre-Phase-4C legacy descriptions; preserve any later admin edits or removals.
          const needsLegacyBackfill = existing.description === null || existing.description === existing.shortDescription;
          if (needsLegacyBackfill) {
            if (existing.supportingContent === null && row.supportingContent) {
              await tx.productSupportingContent.create({
                data: {
                  productId: existing.id,
                  enabled: row.supportingContent.enabled,
                  imageSource: row.supportingContent.imageUrl ? "WEBSITE_PUBLIC" : null,
                  imageKey: row.supportingContent.imageUrl,
                  imageAlt: row.supportingContent.imageAlt,
                  heading: row.supportingContent.heading,
                  description: row.supportingContent.description,
                },
              });
            }
            await tx.product.update({ where: { id: existing.id }, data: { description: row.longDescription } });
          }
          if (needsLegacyBackfill && existing._count.shortDescriptionItems === 0 && row.shortDescriptionBullets.length > 0) {
            await tx.productShortDescriptionItem.createMany({
              data: row.shortDescriptionBullets.map((content, position) => ({ productId: existing.id, content, position })),
            });
          }
        }
        if (!existing) {
          const variant = await tx.productVariant.create({
            data: {
              productId: product.id, sku: row.sku,
              sourceKey: row.variationId ? `${source}:variation:${row.variationId}` : sourceKey,
              combinationKey: catalogueCombinationKey(row.variationId ? [pack] : []),
              regularPrice: row.regularPrice, salePrice: row.salePrice,
            },
          });
          if (row.variationId) {
            const attribute = await tx.productAttribute.create({
              data: { productId: product.id, key: pack.attribute, name: "Pack Size" },
            });
            const value = await tx.attributeValue.create({
              data: { productId: product.id, attributeId: attribute.id, key: pack.value, label: "Pack of 10" },
            });
            await tx.variantAttributeValue.create({
              data: { productId: product.id, variantId: variant.id, attributeId: attribute.id, valueId: value.id },
            });
          }
        }

        const prior = await tx.productReview.findMany({
          where: { source: "WOOCOMMERCE", legacyId: { in: row.reviews.map((review) => review.id) } },
          select: { legacyId: true, productId: true },
        });
        if (prior.some((review) => review.productId !== product.id)) throw new Error("Review source ID belongs to a different product.");
        const priorIds = new Set(prior.map((review) => review.legacyId));
        const additions = row.reviews.filter((review) => !priorIds.has(review.id));
        for (const review of additions) {
          const originalPublishedAt = new Date(review.publishedAt);
          await tx.productReview.create({
            data: {
              productId: product.id, source: "WOOCOMMERCE", legacyId: review.id,
              displayName: review.displayName, body: review.body, rating: review.rating,
              status: "APPROVED", originalPublishedAt, createdAt: originalPublishedAt, approvedAt: new Date(),
              moderationHistory: { create: { status: "APPROVED", reason: "Publicly published on the original WooCommerce site." } },
            },
          });
        }
        return { product: existing ? "existing" : "created", imported: additions.length, skipped: prior.length };
      }, { timeout: 30000 });
      console.log(row.slug, result);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "configuration or data validation";
  console.error("Catalogue import failed (%s).", code);
  process.exitCode = 1;
});
