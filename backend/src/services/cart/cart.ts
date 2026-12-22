import "server-only";
import { createHash } from "node:crypto";
import { emptyPublicCart, type PublicCart, type PublicDirectPurchaseIntent } from "@shared/cart";
import { getPrisma } from "@/db/client";
import {
  cartVariantSelect,
  findCartById,
  findCartByTokenHash,
  findCartVariantBySku,
  findDirectPurchaseByTokenHash,
  lockCartActionKey,
  lockCartItemByVariant,
  lockCartRow,
  withCartTx,
  type CartDb,
  type LoadedCartVariant,
} from "@/db/cart";
import { getActiveReservedQuantityMap, withAvailableStock } from "@/db/inventory";
import { buyNowLifetimeMs, cartLifetimeMs, generateSessionToken, hashSessionToken } from "@/security/cart-session";
import { catalogueAvailability, isPurchasable, maxOrderQuantity } from "@/services/catalogue/inventory";
import { cataloguePrice } from "@/services/catalogue/pricing";
import type { ValidAddCartItemInput } from "@/validation/cart";
import { mapDirectPurchaseIntent, mapPublicCart } from "./cart-response";

function hashActionPayload(sku: string, quantity: number): string {
  return createHash("sha256").update(`${sku}\n${quantity}`).digest("hex");
}

async function evaluatePurchaseEligibility(variant: LoadedCartVariant, db: CartDb, now: Date) {
  const { product } = variant;
  if (product.publication !== "PUBLISHED" || product.visibility !== "VISIBLE") {
    return { ok: false as const, code: "NOT_FOUND" as const, message: "Product not found." };
  }
  if (!variant.isActive) {
    return { ok: false as const, code: "ITEM_UNAVAILABLE" as const, message: "Selected variation is currently unavailable." };
  }

  const reservedMap = await getActiveReservedQuantityMap([variant.id], db, now);
  const effectiveVariant = withAvailableStock(variant, reservedMap);
  const offer = cataloguePrice(effectiveVariant, now);
  const availability = catalogueAvailability(effectiveVariant);
  const allowed = isPurchasable(product, effectiveVariant, offer.effective);
  if (!allowed) {
    return {
      ok: false as const,
      code: "ITEM_NOT_PURCHASABLE" as const,
      message: availability === "OUT_OF_STOCK"
        ? "This product variation is currently out of stock."
        : "Online purchasing is not yet enabled for this item.",
    };
  }

  const allowedMax = maxOrderQuantity(product, effectiveVariant, offer.effective);
  return { ok: true as const, offer, availability, allowedMax };
}

export async function getPublicCart(
  sessionToken: string | null,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<{ cart: PublicCart; clearSession: boolean }> {
  if (!sessionToken) {
    return { cart: emptyPublicCart(), clearSession: false };
  }

  const existing = await findCartByTokenHash(hashSessionToken(sessionToken), db);
  if (!existing) {
    return { cart: emptyPublicCart(), clearSession: true };
  }

  if (existing.status !== "ACTIVE" || existing.expiresAt <= now) {
    if (existing.status === "ACTIVE" && existing.expiresAt <= now) {
      await db.cart.update({ where: { id: existing.id }, data: { status: "EXPIRED" } });
    }
    return { cart: emptyPublicCart(), clearSession: true };
  }

  const reservedMap = await getActiveReservedQuantityMap(
    existing.items.map((item) => item.variantId),
    db,
    now,
  );
  return { cart: mapPublicCart(existing, now, reservedMap), clearSession: false };
}

export type AddCartItemOutcome =
  | { kind: "created" | "updated" | "idempotent"; cart: PublicCart; issuedSessionToken: string | null }
  | { kind: "not_found" | "unavailable" | "not_purchasable" | "quantity_limit" | "conflict"; message: string; fields?: Record<string, string> };

export async function addCartItem(
  sessionToken: string | null,
  input: ValidAddCartItemInput,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<AddCartItemOutcome> {
  return withCartTx(db, async (tx) => {
    const variant = await findCartVariantBySku(input.sku, tx);
    if (!variant) {
      return { kind: "not_found", message: "Selected product SKU was not found." };
    }

    const eligibility = await evaluatePurchaseEligibility(variant, tx, now);
    if (!eligibility.ok) {
      if (eligibility.code === "NOT_FOUND") return { kind: "not_found", message: eligibility.message };
      if (eligibility.code === "ITEM_UNAVAILABLE") return { kind: "unavailable", message: eligibility.message };
      return { kind: "not_purchasable", message: eligibility.message };
    }

    const nextExpiresAt = new Date(now.getTime() + cartLifetimeMs());
    let issuedSessionToken: string | null = null;
    let cartId: string;
    let createdNewCart = false;

    if (sessionToken) {
      const prior = await tx.cart.findUnique({
        where: { sessionTokenHash: hashSessionToken(sessionToken) },
        select: { id: true, status: true, expiresAt: true },
      });
      if (prior && prior.status === "ACTIVE" && prior.expiresAt > now) {
        cartId = prior.id;
      } else {
        if (prior && prior.status === "ACTIVE" && prior.expiresAt <= now) {
          await tx.cart.update({ where: { id: prior.id }, data: { status: "EXPIRED" } });
        }
        issuedSessionToken = generateSessionToken();
        const created = await tx.cart.create({
          data: { sessionTokenHash: hashSessionToken(issuedSessionToken), expiresAt: nextExpiresAt },
          select: { id: true },
        });
        cartId = created.id;
        createdNewCart = true;
      }
    } else {
      issuedSessionToken = generateSessionToken();
      const created = await tx.cart.create({
        data: { sessionTokenHash: hashSessionToken(issuedSessionToken), expiresAt: nextExpiresAt },
        select: { id: true },
      });
      cartId = created.id;
      createdNewCart = true;
    }

    await lockCartRow(cartId, tx);

    const payloadHash = hashActionPayload(input.sku, input.quantity);
    if (input.idempotencyKey) {
      const priorAction = await lockCartActionKey(cartId, input.idempotencyKey, tx);
      if (priorAction) {
        if (priorAction.payloadHash !== payloadHash) {
          return { kind: "conflict", message: "A different cart request already used this identifier." };
        }
        const currentCart = await findCartById(cartId, tx);
        const resMap = await getActiveReservedQuantityMap(currentCart.items.map(i => i.variantId), tx, now);
        return { kind: "idempotent", cart: mapPublicCart(currentCart, now, resMap), issuedSessionToken };
      }
    }

    const existingItem = await lockCartItemByVariant(cartId, variant.id, tx);

    const currentQuantity = existingItem?.quantity ?? 0;
    const nextQuantity = currentQuantity + input.quantity;
    if (nextQuantity > eligibility.allowedMax) {
      const remaining = Math.max(0, eligibility.allowedMax - currentQuantity);
      const message = currentQuantity > 0
        ? `You already have ${currentQuantity} in your cart; only ${remaining} more can be added (limit ${eligibility.allowedMax}).`
        : `Only ${eligibility.allowedMax} available per order right now.`;
      return { kind: "quantity_limit", message, fields: { quantity: message } };
    }

    if (input.idempotencyKey) {
      await tx.cartActionKey.create({
        data: { cartId, actionKey: input.idempotencyKey, payloadHash },
      });
    }

    if (existingItem) {
      await tx.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: nextQuantity, observedUnitPrice: eligibility.offer.effective },
      });
    } else {
      await tx.cartItem.create({
        data: {
          cartId,
          variantId: variant.id,
          quantity: nextQuantity,
          observedUnitPrice: eligibility.offer.effective,
        },
      });
    }

    await tx.cart.update({ where: { id: cartId }, data: { expiresAt: nextExpiresAt } });
    const updatedCart = await findCartById(cartId, tx);
    const resMap = await getActiveReservedQuantityMap(updatedCart.items.map(i => i.variantId), tx, now);
    return {
      kind: createdNewCart || !existingItem ? "created" : "updated",
      cart: mapPublicCart(updatedCart, now, resMap),
      issuedSessionToken,
    };
  });
}

export type MutateCartItemOutcome =
  | { kind: "updated"; cart: PublicCart }
  | { kind: "not_found" | "not_purchasable" | "quantity_limit" | "session_expired"; message: string; clearSession?: boolean; fields?: Record<string, string> };

export async function updateCartItemQuantity(
  sessionToken: string | null,
  itemId: string,
  quantity: number,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<MutateCartItemOutcome> {
  if (!sessionToken) {
    return { kind: "not_found", message: "Cart item not found." };
  }

  return withCartTx(db, async (tx) => {
    const cart = await tx.cart.findUnique({
      where: { sessionTokenHash: hashSessionToken(sessionToken) },
      select: { id: true, status: true, expiresAt: true },
    });
    if (!cart) {
      return { kind: "not_found", message: "Cart item not found.", clearSession: true };
    }
    if (cart.status !== "ACTIVE" || cart.expiresAt <= now) {
      if (cart.status === "ACTIVE" && cart.expiresAt <= now) {
        await tx.cart.update({ where: { id: cart.id }, data: { status: "EXPIRED" } });
      }
      return { kind: "session_expired", message: "Your shopping cart session has expired.", clearSession: true };
    }

    await lockCartRow(cart.id, tx);

    const existingItem = await tx.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id },
      include: { variant: { select: cartVariantSelect } },
    });
    if (!existingItem) {
      return { kind: "not_found", message: "Cart item not found." };
    }

    const eligibility = await evaluatePurchaseEligibility(existingItem.variant, tx, now);
    if (!eligibility.ok) {
      return { kind: "not_purchasable", message: eligibility.message };
    }

    if (quantity > eligibility.allowedMax) {
      const message = `Only ${eligibility.allowedMax} available per order right now.`;
      return { kind: "quantity_limit", message, fields: { quantity: message } };
    }

    await tx.cartItem.update({
      where: { id: existingItem.id },
      data: { quantity, observedUnitPrice: eligibility.offer.effective },
    });
    await tx.cart.update({
      where: { id: cart.id },
      data: { expiresAt: new Date(now.getTime() + cartLifetimeMs()) },
    });

    const refreshed = await findCartById(cart.id, tx);
    const resMap = await getActiveReservedQuantityMap(refreshed.items.map(i => i.variantId), tx, now);
    return { kind: "updated", cart: mapPublicCart(refreshed, now, resMap) };
  });
}

export async function removeCartItem(
  sessionToken: string | null,
  itemId: string,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<{ kind: "updated"; cart: PublicCart } | { kind: "not_found" | "session_expired"; message: string; clearSession?: boolean }> {
  if (!sessionToken) {
    return { kind: "not_found", message: "Cart item not found." };
  }

  return withCartTx(db, async (tx) => {
    const cart = await tx.cart.findUnique({
      where: { sessionTokenHash: hashSessionToken(sessionToken) },
      select: { id: true, status: true, expiresAt: true },
    });
    if (!cart) {
      return { kind: "not_found", message: "Cart item not found.", clearSession: true };
    }
    if (cart.status !== "ACTIVE" || cart.expiresAt <= now) {
      if (cart.status === "ACTIVE" && cart.expiresAt <= now) {
        await tx.cart.update({ where: { id: cart.id }, data: { status: "EXPIRED" } });
      }
      return { kind: "session_expired", message: "Your shopping cart session has expired.", clearSession: true };
    }

    await lockCartRow(cart.id, tx);

    const existingItem = await tx.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id },
      select: { id: true },
    });
    if (!existingItem) {
      return { kind: "not_found", message: "Cart item not found." };
    }

    await tx.cartItem.delete({ where: { id: existingItem.id } });
    await tx.cart.update({
      where: { id: cart.id },
      data: { expiresAt: new Date(now.getTime() + cartLifetimeMs()) },
    });

    const refreshed = await findCartById(cart.id, tx);
    const resMap = await getActiveReservedQuantityMap(refreshed.items.map(i => i.variantId), tx, now);
    return { kind: "updated", cart: mapPublicCart(refreshed, now, resMap) };
  });
}

export async function clearCartItems(
  sessionToken: string | null,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<{ cart: PublicCart; clearSession: boolean }> {
  if (!sessionToken) {
    return { cart: emptyPublicCart(), clearSession: false };
  }

  return withCartTx(db, async (tx) => {
    const cart = await tx.cart.findUnique({
      where: { sessionTokenHash: hashSessionToken(sessionToken) },
      select: { id: true, status: true, expiresAt: true },
    });
    if (!cart) {
      return { cart: emptyPublicCart(), clearSession: true };
    }
    if (cart.status !== "ACTIVE" || cart.expiresAt <= now) {
      if (cart.status === "ACTIVE" && cart.expiresAt <= now) {
        await tx.cart.update({ where: { id: cart.id }, data: { status: "EXPIRED" } });
      }
      return { cart: emptyPublicCart(), clearSession: true };
    }

    await lockCartRow(cart.id, tx);
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({
      where: { id: cart.id },
      data: { expiresAt: new Date(now.getTime() + cartLifetimeMs()) },
    });

    const refreshed = await findCartById(cart.id, tx);
    const resMap = await getActiveReservedQuantityMap(refreshed.items.map(i => i.variantId), tx, now);
    return { cart: mapPublicCart(refreshed, now, resMap), clearSession: false };
  });
}

export type DirectPurchaseOutcome =
  | { kind: "created" | "idempotent"; intent: PublicDirectPurchaseIntent; issuedToken: string | null }
  | { kind: "not_found" | "unavailable" | "not_purchasable" | "quantity_limit" | "conflict"; message: string; fields?: Record<string, string> };

export async function createDirectPurchaseIntent(
  existingToken: string | null,
  input: ValidAddCartItemInput,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<DirectPurchaseOutcome> {
  return withCartTx(db, async (tx) => {
    const variant = await findCartVariantBySku(input.sku, tx);
    if (!variant) {
      return { kind: "not_found", message: "Selected product SKU was not found." };
    }

    const eligibility = await evaluatePurchaseEligibility(variant, tx, now);
    if (!eligibility.ok) {
      if (eligibility.code === "NOT_FOUND") return { kind: "not_found", message: eligibility.message };
      if (eligibility.code === "ITEM_UNAVAILABLE") return { kind: "unavailable", message: eligibility.message };
      return { kind: "not_purchasable", message: eligibility.message };
    }

    if (input.quantity > eligibility.allowedMax) {
      const message = `Only ${eligibility.allowedMax} available per order right now.`;
      return { kind: "quantity_limit", message, fields: { quantity: message } };
    }

    if (input.idempotencyKey) {
      const priorByAction = await tx.directPurchaseIntent.findUnique({
        where: { actionKey: input.idempotencyKey },
        include: { variant: { select: cartVariantSelect } },
      });
      if (priorByAction && priorByAction.status === "ACTIVE" && priorByAction.expiresAt > now) {
        if (priorByAction.variant.sku !== input.sku || priorByAction.quantity !== input.quantity) {
          return { kind: "conflict", message: "A different request already used this identifier." };
        }
        const resMap = await getActiveReservedQuantityMap([priorByAction.variantId], tx, now);
        return { kind: "idempotent", intent: mapDirectPurchaseIntent(priorByAction, now, resMap), issuedToken: null };
      }
    }

    if (existingToken) {
      await tx.directPurchaseIntent.updateMany({
        where: { tokenHash: hashSessionToken(existingToken), status: "ACTIVE" },
        data: { status: "CANCELLED" },
      });
    }

    const issuedToken = generateSessionToken();
    const expiresAt = new Date(now.getTime() + buyNowLifetimeMs());
    const created = await tx.directPurchaseIntent.create({
      data: {
        tokenHash: hashSessionToken(issuedToken),
        actionKey: input.idempotencyKey,
        variantId: variant.id,
        quantity: input.quantity,
        observedUnitPrice: eligibility.offer.effective,
        expiresAt,
      },
      include: { variant: { select: cartVariantSelect } },
    });

    const resMap = await getActiveReservedQuantityMap([created.variantId], tx, now);
    return { kind: "created", intent: mapDirectPurchaseIntent(created, now, resMap), issuedToken };
  });
}

export async function getDirectPurchaseIntent(
  token: string | null,
  db: CartDb = getPrisma(),
  now = new Date(),
): Promise<{ intent: PublicDirectPurchaseIntent | null; clearToken: boolean }> {
  if (!token) return { intent: null, clearToken: false };
  const record = await findDirectPurchaseByTokenHash(hashSessionToken(token), db);
  if (!record) return { intent: null, clearToken: true };
  if (record.status !== "ACTIVE" || record.expiresAt <= now) {
    if (record.status === "ACTIVE" && record.expiresAt <= now) {
      await db.directPurchaseIntent.update({ where: { id: record.id }, data: { status: "EXPIRED" } });
    }
    return { intent: null, clearToken: true };
  }
  const resMap = await getActiveReservedQuantityMap([record.variantId], db, now);
  return { intent: mapDirectPurchaseIntent(record, now, resMap), clearToken: false };
}

export async function cancelDirectPurchaseIntent(token: string | null, db: CartDb = getPrisma()) {
  if (!token) return { cleared: true };
  await db.directPurchaseIntent.updateMany({
    where: { tokenHash: hashSessionToken(token), status: "ACTIVE" },
    data: { status: "CANCELLED" },
  });
  return { cleared: true };
}
