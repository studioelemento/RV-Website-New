import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { CartDb } from "@/db/cart";
import { getPrisma } from "@/db/client";

export const fullOrderInclude = {
  items: { orderBy: { id: "asc" } },
  addresses: { orderBy: { type: "asc" } },
  statusHistory: { orderBy: { createdAt: "asc" } },
  shipments: { orderBy: { createdAt: "desc" } },
  reservations: { orderBy: { id: "asc" } },
  paymentAttempts: { orderBy: { createdAt: "asc" } },
  couponRedemption: true,
  cancellationRequests: { orderBy: { requestedAt: "desc" } },
} satisfies Prisma.OrderInclude;

export type LoadedOrder = Prisma.OrderGetPayload<{ include: typeof fullOrderInclude }>;

export function findOrderByReference(orderReference: string, db: CartDb = getPrisma()) {
  return db.order.findUnique({
    where: { orderReference },
    include: fullOrderInclude,
  });
}

export function findOrderByIdempotencyKey(idempotencyKey: string, db: CartDb = getPrisma()) {
  return db.order.findUnique({
    where: { idempotencyKey },
    include: fullOrderInclude,
  });
}

export async function lockOrderRow(orderId: string, tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${orderId} FOR UPDATE`;
}

export async function lockVariantRowsInOrder(variantIds: readonly string[], tx: Prisma.TransactionClient) {
  const sorted = Array.from(new Set(variantIds)).sort();
  for (const variantId of sorted) {
    await tx.$queryRaw`SELECT id FROM ProductVariant WHERE id = ${variantId} FOR UPDATE`;
  }
}
