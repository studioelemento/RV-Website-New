import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/db/client";

export type CartDb = Prisma.TransactionClient | PrismaClient;

const mediaSelect = { source: true, storageKey: true, alt: true } as const;

export const cartVariantSelect = {
  id: true,
  sku: true,
  isActive: true,
  regularPrice: true,
  salePrice: true,
  saleStartsAt: true,
  saleEndsAt: true,
  stockQuantity: true,
  manageStock: true,
  allowBackorders: true,
  weightGrams: true,
  lengthMm: true,
  widthMm: true,
  heightMm: true,
  image: { select: mediaSelect },
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      publication: true,
      visibility: true,
      purchaseEnabled: true,
      hsnCode: true,
      gstRate: true,
      packageInformation: true,
      brand: { select: { name: true, slug: true, isActive: true } },
      categories: { select: { categoryId: true } },
      images: { orderBy: { position: "asc" }, take: 1, select: mediaSelect },
    },
  },
  selections: {
    orderBy: [{ value: { attribute: { position: "asc" } } }, { attributeId: "asc" }],
    select: {
      value: {
        select: {
          key: true,
          label: true,
          attribute: { select: { key: true, name: true } },
        },
      },
    },
  },
} satisfies Prisma.ProductVariantSelect;

export const cartInclude = {
  items: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      variant: { select: cartVariantSelect },
    },
  },
} satisfies Prisma.CartInclude;

export type LoadedCartVariant = Prisma.ProductVariantGetPayload<{ select: typeof cartVariantSelect }>;
export type LoadedCart = Prisma.CartGetPayload<{ include: typeof cartInclude }>;
export type LoadedCartItem = LoadedCart["items"][number];
export type LoadedDirectPurchaseIntent = Prisma.DirectPurchaseIntentGetPayload<{
  include: { variant: { select: typeof cartVariantSelect } };
}>;

export function withCartTx<T>(db: CartDb, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  if ("$transaction" in db && typeof db.$transaction === "function") {
    return db.$transaction(fn, {
      timeout: 15000,
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  }
  return fn(db);
}

export function findCartVariantBySku(sku: string, db: CartDb = getPrisma()) {
  return db.productVariant.findUnique({ where: { sku }, select: cartVariantSelect });
}

export function findCartByTokenHash(sessionTokenHash: string, db: CartDb = getPrisma()) {
  return db.cart.findUnique({
    where: { sessionTokenHash },
    include: cartInclude,
  });
}

export function findCartById(cartId: string, db: CartDb = getPrisma()) {
  return db.cart.findUniqueOrThrow({
    where: { id: cartId },
    include: cartInclude,
  });
}

export async function lockCartRow(cartId: string, tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT id FROM Cart WHERE id = ${cartId} FOR UPDATE`;
}

export async function lockCartItemByVariant(cartId: string, variantId: string, tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<{ id: string; quantity: number }[]>`
    SELECT id, quantity FROM CartItem WHERE cartId = ${cartId} AND variantId = ${variantId} FOR UPDATE
  `;
  return rows[0] ?? null;
}

export async function lockCartActionKey(cartId: string, actionKey: string, tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<{ payloadHash: string }[]>`
    SELECT payloadHash FROM CartActionKey WHERE cartId = ${cartId} AND actionKey = ${actionKey} FOR UPDATE
  `;
  return rows[0] ?? null;
}

export function findDirectPurchaseByTokenHash(tokenHash: string, db: CartDb = getPrisma()) {
  return db.directPurchaseIntent.findUnique({
    where: { tokenHash },
    include: { variant: { select: cartVariantSelect } },
  });
}
