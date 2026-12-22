import { buyNowSessionHeader, maxCartBodyBytes } from "@shared/cart";
import { readBoundedJson } from "@shared/http-json";
import { cartSuccess, guardCartMutation, guardCartRead } from "@/http/cart";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { cancelDirectPurchaseIntent, createDirectPurchaseIntent, getDirectPurchaseIntent } from "@/services/cart/cart";
import { validateAddCartItemInput } from "@/validation/cart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const blocked = guardCartRead();
  if (blocked) return blocked;

  try {
    const token = readSessionTokenHeader(request, buyNowSessionHeader);
    const result = await getDirectPurchaseIntent(token);
    return cartSuccess({ intent: result.intent }, 200, {
      clearHeader: "x-clear-buy-now-session",
      clear: result.clearToken,
    });
  } catch {
    return failure(503, "BUY_NOW_UNAVAILABLE", "Direct purchase information is temporarily unavailable.");
  }
}

export async function POST(request: Request) {
  const blocked = await guardCartMutation(request);
  if (blocked) return blocked;

  const body = await readBoundedJson(request, maxCartBodyBytes);
  if (!body.ok) return failure(body.status, body.code, body.message);

  const validated = validateAddCartItemInput(body.data);
  if (!validated.ok) {
    return failure(422, "INVALID_BUY_NOW_INPUT", validated.message, validated.fields);
  }

  try {
    const existingToken = readSessionTokenHeader(request, buyNowSessionHeader);
    const outcome = await createDirectPurchaseIntent(existingToken, validated.data);

    switch (outcome.kind) {
      case "created":
      case "idempotent":
        return cartSuccess(
          { intent: outcome.intent },
          outcome.kind === "created" ? 201 : 200,
          { issuedHeader: "x-issued-buy-now-session", issuedToken: outcome.issuedToken },
        );
      case "not_found":
        return failure(404, "SKU_NOT_FOUND", outcome.message);
      case "unavailable":
        return failure(422, "ITEM_UNAVAILABLE", outcome.message);
      case "not_purchasable":
        return failure(422, "ITEM_NOT_PURCHASABLE", outcome.message);
      case "quantity_limit":
        return failure(422, "QUANTITY_LIMIT_EXCEEDED", outcome.message, outcome.fields);
      case "conflict":
        return failure(409, "CART_CONFLICT", outcome.message);
    }
  } catch {
    return failure(503, "BUY_NOW_UNAVAILABLE", "We couldn’t prepare direct purchase right now. Please try again.");
  }
}

export async function DELETE(request: Request) {
  const blocked = await guardCartMutation(request);
  if (blocked) return blocked;

  try {
    const existingToken = readSessionTokenHeader(request, buyNowSessionHeader);
    await cancelDirectPurchaseIntent(existingToken);
    return cartSuccess({ cleared: true }, 200, {
      clearHeader: "x-clear-buy-now-session",
      clear: true,
    });
  } catch {
    return failure(503, "BUY_NOW_UNAVAILABLE", "We couldn’t clear the direct purchase session.");
  }
}
