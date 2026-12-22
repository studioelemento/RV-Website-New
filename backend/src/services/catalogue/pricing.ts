import type { Prisma } from "@/generated/prisma/client";

type PriceFields = {
  regularPrice: Prisma.Decimal | null;
  salePrice: Prisma.Decimal | null;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
};

export function cataloguePrice(variant: PriceFields, now: Date) {
  const { regularPrice, salePrice, saleStartsAt, saleEndsAt } = variant;
  const onSale = Boolean(regularPrice && salePrice && salePrice.greaterThan(0) && salePrice.lessThan(regularPrice)
    && (!saleStartsAt || now >= saleStartsAt) && (!saleEndsAt || now < saleEndsAt));
  return { regular: regularPrice, sale: onSale ? salePrice : null, effective: onSale ? salePrice : regularPrice, onSale };
}

export function priceText(value: Prisma.Decimal | null) {
  return value?.toFixed(2) ?? null;
}
