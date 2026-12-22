import { buyNowSessionHeader, cartSessionHeader } from "@shared/cart";
import { maxCheckoutBodyBytes } from "@shared/checkout";
import { readBoundedJson } from "@shared/http-json";
import { checkoutFailure, checkoutSuccess, guardCheckoutMutation } from "@/http/checkout";
import { readSessionTokenHeader } from "@/security/cart-session";
import { validateCheckoutSubmission } from "@/services/checkout/checkout";
import { validateCheckoutSubmissionInput } from "@/validation/checkout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = await guardCheckoutMutation(request);
  if (blocked) return blocked;

  const body = await readBoundedJson(request, maxCheckoutBodyBytes);
  if (!body.ok) return checkoutFailure(body.status, body.code, body.message);

  const validated = validateCheckoutSubmissionInput(body.data);
  if (!validated.ok) {
    return checkoutFailure(422, "INVALID_CHECKOUT_INPUT", validated.message, { fields: validated.fields });
  }

  try {
    const cartSessionToken = readSessionTokenHeader(request, cartSessionHeader);
    const buyNowSessionToken = readSessionTokenHeader(request, buyNowSessionHeader);
    const outcome = await validateCheckoutSubmission(
      { cartSessionToken, buyNowSessionToken },
      validated.data,
    );

    switch (outcome.kind) {
      case "validated":
      case "idempotent":
        return checkoutSuccess(
          {
            checkout: outcome.checkout,
            validation: {
              ready: true,
              orderCreated: false,
              paymentCollected: false,
              notice: outcome.validationNotice,
              validatedAt: outcome.checkout.validatedAt,
            },
          },
          200,
        );
      case "session_expired":
        return checkoutFailure(404, "CHECKOUT_SESSION_EXPIRED", outcome.message, {
          checkout: outcome.checkout,
          clearCartSession: outcome.clearCartSession,
          clearBuyNowSession: outcome.clearBuyNowSession,
        });
      case "items_unavailable":
        return checkoutFailure(422, "CHECKOUT_ITEMS_UNAVAILABLE", outcome.message, {
          checkout: outcome.checkout,
        });
      case "price_updated":
        return checkoutFailure(409, "CHECKOUT_PRICE_UPDATED", outcome.message, {
          checkout: outcome.checkout,
        });
      case "policy_changed":
        return checkoutFailure(409, "POLICY_VERSION_CHANGED", outcome.message, {
          checkout: outcome.checkout,
        });
    }
  } catch {
    return checkoutFailure(503, "CHECKOUT_UNAVAILABLE", "We couldn’t validate your checkout details right now. Your entered information has been preserved.");
  }
}
