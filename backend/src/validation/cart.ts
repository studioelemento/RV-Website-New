import "server-only";
import { maxQuantityPerCartLine } from "@shared/cart";

const skuPattern = /^[A-Za-z0-9._-]{1,100}$/;
const itemIdPattern = /^[a-z0-9_-]{10,40}$/i;
const uuidV4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const forbiddenClientKeys = new Set([
  "unitPrice",
  "price",
  "regularPrice",
  "salePrice",
  "effectivePrice",
  "total",
  "subtotal",
  "lineSubtotal",
  "productSubtotal",
  "discount",
  "cartId",
  "sessionId",
  "sessionToken",
  "tokenHash",
  "status",
  "userId",
  "customerId",
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasForbiddenKeys(record: Record<string, unknown>): boolean {
  return Object.keys(record).some(key => forbiddenClientKeys.has(key));
}

export type ValidAddCartItemInput = {
  sku: string;
  quantity: number;
  idempotencyKey: string | null;
};

export function validateAddCartItemInput(
  raw: unknown,
): { ok: true; data: ValidAddCartItemInput } | { ok: false; message: string; fields?: Record<string, string> } {
  if (!isPlainRecord(raw)) {
    return { ok: false, message: "Invalid cart request payload." };
  }
  if (hasForbiddenKeys(raw)) {
    return { ok: false, message: "Client-supplied prices or cart identifiers are not permitted." };
  }

  const fields: Record<string, string> = {};
  const sku = typeof raw.sku === "string" ? raw.sku.trim() : "";
  if (!sku || !skuPattern.test(sku)) {
    fields.sku = "Select a valid product variant before continuing.";
  }

  const qty = raw.quantity;
  if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > maxQuantityPerCartLine) {
    fields.quantity = `Enter a whole quantity between 1 and ${maxQuantityPerCartLine}.`;
  }

  let idempotencyKey: string | null = null;
  if (raw.idempotencyKey !== undefined && raw.idempotencyKey !== null && raw.idempotencyKey !== "") {
    if (typeof raw.idempotencyKey !== "string" || !uuidV4Pattern.test(raw.idempotencyKey.trim())) {
      fields.idempotencyKey = "Invalid request identifier.";
    } else {
      idempotencyKey = raw.idempotencyKey.trim().toLowerCase();
    }
  }

  if (Object.keys(fields).length > 0) {
    return { ok: false, message: Object.values(fields)[0], fields };
  }

  return { ok: true, data: { sku, quantity: qty as number, idempotencyKey } };
}

export function validateUpdateCartItemInput(
  raw: unknown,
): { ok: true; data: { quantity: number } } | { ok: false; message: string; fields?: Record<string, string> } {
  if (!isPlainRecord(raw)) {
    return { ok: false, message: "Invalid cart update payload." };
  }
  if (hasForbiddenKeys(raw)) {
    return { ok: false, message: "Client-supplied prices or cart identifiers are not permitted." };
  }

  const qty = raw.quantity;
  if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > maxQuantityPerCartLine) {
    return {
      ok: false,
      message: `Enter a whole quantity between 1 and ${maxQuantityPerCartLine}.`,
      fields: { quantity: `Quantity must be between 1 and ${maxQuantityPerCartLine}.` },
    };
  }

  return { ok: true, data: { quantity: qty } };
}

export function validCartItemId(value: string): boolean {
  return itemIdPattern.test(value);
}
