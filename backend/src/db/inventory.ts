import "server-only";
import type { CartDb } from "@/db/cart";
import { getPrisma } from "@/db/client";

export async function getActiveReservedQuantityMap(
  variantIds: string[],
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<Map<string, number>> {
  const uniqueIds = Array.from(new Set(variantIds));
  const map = new Map<string, number>();
  if (uniqueIds.length === 0) return map;

  const grouped = await db.inventoryReservation.groupBy({
    by: ["variantId"],
    where: {
      variantId: { in: uniqueIds },
      status: "ACTIVE",
      expiresAt: { gt: now },
    },
    _sum: { quantity: true },
  });

  for (const row of grouped) {
    map.set(row.variantId, row._sum.quantity ?? 0);
  }
  return map;
}

export function withAvailableStock<T extends { id: string; stockQuantity: number | null; manageStock: boolean; allowBackorders: boolean }>(
  variant: T,
  reservedMap: Map<string, number>,
): T {
  if (!variant.manageStock || variant.allowBackorders || variant.stockQuantity === null) {
    return variant;
  }
  const reserved = reservedMap.get(variant.id) ?? 0;
  if (reserved <= 0) return variant;
  return {
    ...variant,
    stockQuantity: Math.max(0, variant.stockQuantity - reserved),
  };
}
