import { sanitizeRichTextHtml } from "@shared/rich-text";
import type { ProductDetail, ProductSummary, PublicReview } from "@/db/catalogue";
import { catalogueAvailability, isPurchasable, maxOrderQuantity } from "./inventory";
import { catalogueMedia, type CatalogueMedia } from "./media";
import { cataloguePrice, priceText } from "./pricing";
import { catalogueRating } from "./rating";

function availability(product: ProductSummary) {
  const states = product.variants.map(catalogueAvailability);
  return states.includes("IN_STOCK") ? "IN_STOCK" : states.includes("BACKORDER") ? "BACKORDER"
    : !states.length || states.includes("UNKNOWN") ? "UNKNOWN" : "OUT_OF_STOCK";
}

function gallery(images: readonly CatalogueMedia[]) {
  return images.map(catalogueMedia).filter(image => image !== null);
}

function legacyProductUrl(value: string | null) {
  const safe = httpsUrl(value);
  if (!safe) return null;
  const url = new URL(safe);
  return url.origin === "https://rvbrothers.in" && /^\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(url.pathname)
    && !url.search && !url.hash ? url.href : null;
}

export function publicProductSummary(product: ProductSummary, rating: ReturnType<typeof catalogueRating>, now: Date) {
  const offers = product.variants.map(variant => cataloguePrice(variant, now));
  const amounts = offers.map(offer => offer.effective).filter(value => value !== null);
  amounts.sort((a, b) => a.comparedTo(b));
  return {
    name: product.name, slug: product.slug, type: product.type, featured: product.isFeatured,
    shortDescription: product.shortDescription, packageInformation: product.packageInformation,
    legacyProductUrl: legacyProductUrl(product.sourceUrl),
    brand: product.brand.isActive ? { name: product.brand.name, slug: product.brand.slug } : null,
    categories: product.categories.map(({ category }) => category),
    image: catalogueMedia(product.images[0]), currency: "INR", price: {
      min: priceText(amounts[0] ?? null), max: priceText(amounts.at(-1) ?? null), onSale: offers.some(offer => offer.onSale),
    },
    availability: availability(product),
    purchasable: product.variants.some((variant, i) => isPurchasable(product, variant, offers[i].effective)),
    rating,
  };
}

function httpsUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function publicProductDetail(
  product: ProductDetail,
  rating: ReturnType<typeof catalogueRating>,
  related: ReturnType<typeof publicProductSummary>[],
  now: Date,
) {
  const activeOptionKeys = new Map<string, Set<string>>();
  for (const variant of product.variants) {
    for (const selection of variant.selections) {
      const attrKey = selection.value.attribute.key;
      const values = activeOptionKeys.get(attrKey) ?? new Set<string>();
      values.add(selection.value.key);
      activeOptionKeys.set(attrKey, values);
    }
  }
  const attributes = product.attributes
    .map((attribute) => {
      const used = activeOptionKeys.get(attribute.key);
      const values = used ? attribute.values.filter(value => used.has(value.key)) : [];
      return { key: attribute.key, name: attribute.name, values };
    })
    .filter(attribute => attribute.values.length > 0);

  return {
    ...publicProductSummary(product, rating, now),
    shortDescriptionItems: product.shortDescriptionItems.map(({ content }) => content),
    description: sanitizeRichTextHtml(product.description),
    supportingContent: (() => {
      const support = product.supportingContent;
      if (!support || !support.enabled) return null;
      const image = support.image
        ? catalogueMedia({ ...support.image, alt: support.imageAlt?.trim() || support.image.alt })
        : support.imageSource && support.imageKey
          ? catalogueMedia({ source: support.imageSource, storageKey: support.imageKey, alt: support.imageAlt?.trim() || product.name })
          : null;
      const heading = support.heading?.trim() || null;
      const description = sanitizeRichTextHtml(support.description);
      if (!image && !heading && !description) return null;
      return { enabled: true, image, heading, description };
    })(),
    ingredients: product.ingredients, usageInstructions: product.usageInstructions,
    storageInstructions: product.storageInstructions, specifications: product.specifications,
    images: gallery(product.images),
    attributes,
    variants: product.variants.map(variant => {
      const offer = cataloguePrice(variant, now);
      return {
        sku: variant.sku, price: {
          regular: priceText(offer.regular), sale: priceText(offer.sale), effective: priceText(offer.effective), onSale: offer.onSale,
        },
        availability: catalogueAvailability(variant),
        purchasable: isPurchasable(product, variant, offer.effective),
        maxOrderQuantity: maxOrderQuantity(product, variant, offer.effective),
        image: catalogueMedia(variant.image),
        attributes: variant.selections.map(({ value }) => ({
          key: value.attribute.key, name: value.attribute.name, value: value.key, label: value.label,
        })),
      };
    }),
    seo: {
      canonicalSlug: product.slug, canonicalUrl: httpsUrl(product.seo?.canonicalUrl),
      title: product.seo?.title ?? null, description: product.seo?.description ?? null,
      focusKeyword: product.seo?.focusKeyword ?? null, openGraphTitle: product.seo?.openGraphTitle ?? null,
      openGraphDescription: product.seo?.openGraphDescription ?? null,
      openGraphImage: catalogueMedia(product.seo?.openGraphImage),
      indexable: product.seo?.indexable ?? false,
    },
    related,
  };
}

export function publicReview(review: PublicReview, verifiedPurchase = false) {
  return {
    displayName: review.displayName,
    rating: review.rating,
    title: review.title,
    body: review.body,
    publishedAt: review.originalPublishedAt ?? review.createdAt,
    ...(verifiedPurchase ? { verifiedPurchase: true as const } : {}),
    images: gallery(review.images),
    replies: review.replies.map(reply => ({
      authorName: "Response from RV Brothers",
      body: reply.body,
      publishedAt: reply.publishedAt ?? reply.originalPublishedAt ?? reply.createdAt,
    })),
  };
}
