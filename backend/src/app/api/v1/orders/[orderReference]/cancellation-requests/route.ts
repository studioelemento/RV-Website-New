import { readBoundedJson } from "@shared/http-json";
import { maxOrderBodyBytes, orderSessionHeader } from "@shared/orders";
import { guardOrderMutation, orderSuccess } from "@/http/orders";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { submitGuestCancellationRequest } from "@/services/orders/orders";
import { validateCancellationRequestInput, validOrderReference } from "@/validation/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orderReference: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = await guardOrderMutation(request);
  if (blocked) return blocked;

  const { orderReference } = await params;
  if (!validOrderReference(orderReference)) {
    return failure(404, "ORDER_NOT_FOUND", "Order not found.");
  }

  const body = await readBoundedJson(request, maxOrderBodyBytes);
  if (!body.ok) return failure(body.status, body.code, body.message);

  const validated = validateCancellationRequestInput(body.data);
  if (!validated.ok) {
    return failure(422, "INVALID_CANCELLATION_INPUT", validated.message, validated.fields);
  }

  try {
    const orderSessionToken = readSessionTokenHeader(request, orderSessionHeader);
    const result = await submitGuestCancellationRequest(orderReference, orderSessionToken, validated.reason);
    switch (result.kind) {
      case "created":
        return orderSuccess({ order: result.order }, 201);
      case "not_found":
        return failure(404, "ORDER_NOT_FOUND", result.message);
      case "unauthorized":
        return failure(403, "ORDER_ACCESS_DENIED", result.message);
      case "not_eligible":
        return failure(422, "CANCELLATION_NOT_ELIGIBLE", result.message);
    }
  } catch {
    return failure(503, "ORDER_UNAVAILABLE", "Unable to submit your cancellation request right now.");
  }
}
