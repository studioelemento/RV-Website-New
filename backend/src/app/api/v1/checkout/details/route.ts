import { buyNowSessionHeader, cartSessionHeader } from "@shared/cart";
import { maxCheckoutBodyBytes } from "@shared/checkout";
import { readBoundedJson } from "@shared/http-json";
import { checkoutFailure, checkoutSuccess, guardCheckoutMutation } from "@/http/checkout";
import { readSessionTokenHeader } from "@/security/cart-session";
import { saveCheckoutDraftDetails } from "@/services/checkout/checkout";
import { validateCheckoutDraftPatchInput } from "@/validation/checkout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const blocked = await guardCheckoutMutation(request);
  if (blocked) return blocked;

  const body = await readBoundedJson(request, maxCheckoutBodyBytes);
  if (!body.ok) return checkoutFailure(body.status, body.code, body.message);

  const validated = validateCheckoutDraftPatchInput(body.data);
  if (!validated.ok) {
    return checkoutFailure(422, "INVALID_CHECKOUT_INPUT", validated.message, { fields: validated.fields });
  }

  try {
    const cartSessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const buyNowSessionToken = readSessionTokenHeader(request, buyNowSessionHeader);
    const outcome = await saveCheckoutDraftDetails(
      { cartSessionToken, buyNowSessionToken },
      validated.data,
    );

    switch (outcome.kind) {
      case "saved":
        return checkoutSuccess({ checkout: outcome.checkout }, 200);
      case "session_expired":
        return checkoutFailure(404, "CHECKOUT_SESSION_EXPIRED", outcome.message, {
          checkout: outcome.checkout,
          clearCartSession: outcome.clearCartSession,
          clearBuyNowSession: outcome.clearBuyNowSession,
        });
      case "blocked":
        return checkoutFailure(422, "CHECKOUT_ITEMS_UNAVAILABLE", outcome.message, {
          checkout: outcome.checkout,
        });
    }
  } catch {
    return checkoutFailure(503, "CHECKOUT_UNAVAILABLE", "We couldn’t save your checkout details right now. Your entered fields remain preserved.");
  }
}
