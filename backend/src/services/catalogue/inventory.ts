import type { Prisma } from "@/generated/prisma/client";

type StockFields = {
  isActive: boolean;
  manageStock: boolean;
  allowBackorders: boolean;
  stockQuantity: number | null;
  maxOrderQuantity?: number | null;
  weightGrams: Prisma.Decimal | null;
  lengthMm: Prisma.Decimal | null;
  widthMm: Prisma.Decimal | null;
  heightMm: Prisma.Decimal | null;
};
type PurchaseFields = { purchaseEnabled: boolean; hsnCode: string | null; gstRate: Prisma.Decimal | null };

export function catalogueAvailability(variant: StockFields) {
  if (!variant.isActive || !variant.manageStock || variant.stockQuantity === null) return "UNKNOWN";
  if (variant.stockQuantity > 0) return "IN_STOCK";
  return variant.allowBackorders ? "BACKORDER" : "OUT_OF_STOCK";
}

export function isPurchasable(product: PurchaseFields, variant: StockFields, effectivePrice: Prisma.Decimal | null) {
  const availability = catalogueAvailability(variant);
  const chargeable = effectivePrice?.greaterThan(0) === true;
  const taxConfigured = product.hsnCode !== null && /^(?:\d{4}|\d{6}|\d{8})$/.test(product.hsnCode)
    && product.gstRate !== null && product.gstRate.greaterThanOrEqualTo(0) && product.gstRate.lessThanOrEqualTo(100);
  const shippingConfigured = [variant.weightGrams, variant.lengthMm, variant.widthMm, variant.heightMm]
    .every(value => value !== null && value.greaterThan(0));
  return product.purchaseEnabled && taxConfigured && chargeable && shippingConfigured
    && (availability === "IN_STOCK" || availability === "BACKORDER");
}

const defaultMaxQuantityPerOrder = 10;

export function maxOrderQuantity(product: PurchaseFields, variant: StockFields, effectivePrice: Prisma.Decimal | null): number {
  if (!isPurchasable(product, variant, effectivePrice)) return 0;
  const configuredCap =
    variant.maxOrderQuantity !== undefined && variant.maxOrderQuantity !== null && variant.maxOrderQuantity >= 1
      ? Math.min(variant.maxOrderQuantity, 50)
      : defaultMaxQuantityPerOrder;
  if (variant.manageStock && !variant.allowBackorders && variant.stockQuantity !== null) {
    return Math.max(0, Math.min(variant.stockQuantity, configuredCap));
  }
  return configuredCap;
}
