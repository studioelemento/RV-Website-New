import "server-only";
import { emptyPublicCart, type PublicCart, type PublicCartItem, type PublicDirectPurchaseIntent } from "@shared/cart";
import { Prisma } from "@/generated/prisma/client";
import { type LoadedCart, type LoadedCartItem, type LoadedCartVariant, type LoadedDirectPurchaseIntent } from "@/db/cart";
import { withAvailableStock } from "@/db/inventory";
import { catalogueAvailability, isPurchasable, maxOrderQuantity } from "@/services/catalogue/inventory";
import { catalogueMedia } from "@/services/catalogue/media";
import { cataloguePrice, priceText } from "@/services/catalogue/pricing";

function formatVariantContext(variant: LoadedCartVariant) {
  const { product } = variant;
  const media = catalogueMedia(variant.image) ?? catalogueMedia(product.images[0]);
  const attributes = variant.selections.map(({ value }) => ({
    key: value.attribute.key,
    name: value.attribute.name,
    value: value.key,
    label: value.label,
  }));
  return { product, media, attributes };
}

function mapCartItem(
  item: LoadedCartItem,
  now: Date,
  reservedMap: Map<string, number>,
): { dto: PublicCartItem; lineDecimal: Prisma.Decimal | null } {
  const effectiveVariant = withAvailableStock(item.variant, reservedMap);
  const { product, media, attributes } = formatVariantContext(item.variant);
  const publicProductOk = product.publication === "PUBLISHED" && product.visibility === "VISIBLE" && effectiveVariant.isActive;

  const offer = cataloguePrice(effectiveVariant, now);
  const availability = catalogueAvailability(effectiveVariant);
  const variantPurchasable = publicProductOk && isPurchasable(product, effectiveVariant, offer.effective);
  const allowedMax = publicProductOk ? maxOrderQuantity(product, effectiveVariant, offer.effective) : 0;

  const unitDecimal = publicProductOk ? offer.effective : null;
  const lineDecimal = unitDecimal ? unitDecimal.mul(item.quantity) : null;

  const priceChanged = Boolean(
    unitDecimal
    && item.observedUnitPrice
    && unitDecimal.comparedTo(item.observedUnitPrice) !== 0,
  );

  let requiresAttention = false;
  let notice: string | null = null;

  if (!publicProductOk || !variantPurchasable) {
    requiresAttention = true;
    notice = availability === "OUT_OF_STOCK"
      ? "This item is currently out of stock."
      : "This item is currently unavailable for online purchase.";
  } else if (item.quantity > allowedMax) {
    requiresAttention = true;
    notice = allowedMax === 0
      ? "This item is currently unavailable."
      : `Only ${allowedMax} available right now. Adjust quantity to continue.`;
  } else if (priceChanged && item.observedUnitPrice && unitDecimal) {
    notice = `Unit price updated from ₹${item.observedUnitPrice.toFixed(2)} to ₹${unitDecimal.toFixed(2)}.`;
  }

  return {
    lineDecimal,
    dto: {
      itemId: item.id,
      sku: item.variant.sku,
      productSlug: product.slug,
      productName: product.name,
      brandName: product.brand.isActive ? product.brand.name : null,
      packageInformation: product.packageInformation,
      image: media,
      attributes,
      quantity: item.quantity,
      maxOrderQuantity: allowedMax,
      availability,
      purchasable: variantPurchasable && item.quantity <= allowedMax,
      unitPrice: priceText(unitDecimal),
      regularPrice: offer.onSale ? priceText(offer.regular) : null,
      onSale: Boolean(publicProductOk && offer.onSale),
      lineSubtotal: priceText(lineDecimal),
      observedUnitPrice: priceText(item.observedUnitPrice),
      priceChanged,
      requiresAttention,
      notice,
    },
  };
}

export function mapPublicCart(
  cart: LoadedCart | null,
  now: Date,
  reservedMap: Map<string, number> = new Map(),
): PublicCart {
  if (!cart) return emptyPublicCart();

  let totalQuantity = 0;
  let productSubtotalDecimal = new Prisma.Decimal(0);
  let hasUnavailableItems = false;
  let hasPriceChanges = false;
  const items: PublicCartItem[] = [];

  for (const item of cart.items) {
    const mapped = mapCartItem(item, now, reservedMap);
    items.push(mapped.dto);
    totalQuantity += item.quantity;
    if (mapped.lineDecimal && !mapped.dto.requiresAttention) {
      productSubtotalDecimal = productSubtotalDecimal.add(mapped.lineDecimal);
    } else if (mapped.lineDecimal && mapped.dto.purchasable) {
      productSubtotalDecimal = productSubtotalDecimal.add(mapped.lineDecimal);
    }
    if (mapped.dto.requiresAttention) hasUnavailableItems = true;
    if (mapped.dto.priceChanged) hasPriceChanges = true;
  }

  return {
    items,
    totalQuantity,
    lineCount: items.length,
    productSubtotal: productSubtotalDecimal.toFixed(2),
    currency: "INR",
    hasUnavailableItems,
    hasPriceChanges,
    expiresAt: cart.expiresAt.toISOString(),
  };
}

export function mapDirectPurchaseIntent(
  intent: LoadedDirectPurchaseIntent,
  now: Date,
  reservedMap: Map<string, number> = new Map(),
): PublicDirectPurchaseIntent {
  const variant = withAvailableStock(intent.variant, reservedMap);
  const { product, media, attributes } = formatVariantContext(intent.variant);
  const publicProductOk = product.publication === "PUBLISHED" && product.visibility === "VISIBLE" && variant.isActive;
  const offer = cataloguePrice(variant, now);
  const availability = catalogueAvailability(variant);
  const variantPurchasable = publicProductOk && isPurchasable(product, variant, offer.effective);
  const allowedMax = publicProductOk ? maxOrderQuantity(product, variant, offer.effective) : 0;

  const unitDecimal = publicProductOk ? offer.effective : null;
  const lineDecimal = unitDecimal ? unitDecimal.mul(intent.quantity) : null;

  return {
    sku: variant.sku,
    productSlug: product.slug,
    productName: product.name,
    brandName: product.brand.isActive ? product.brand.name : null,
    packageInformation: product.packageInformation,
    image: media,
    attributes,
    quantity: intent.quantity,
    maxOrderQuantity: allowedMax,
    availability,
    purchasable: variantPurchasable && intent.quantity <= allowedMax,
    unitPrice: priceText(unitDecimal),
    regularPrice: offer.onSale ? priceText(offer.regular) : null,
    onSale: Boolean(publicProductOk && offer.onSale),
    lineSubtotal: priceText(lineDecimal),
    currency: "INR",
    expiresAt: intent.expiresAt.toISOString(),
  };
}
