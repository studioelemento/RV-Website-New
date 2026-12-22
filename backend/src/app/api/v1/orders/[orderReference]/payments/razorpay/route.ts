import { orderSessionHeader } from "@shared/orders";
import { guardOrderRead, orderSuccess } from "@/http/orders";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { orderRateLimit } from "@/security/order-rate-limit";
import { createRazorpayOrderForPayment } from "@/services/payments/razorpay";
import { validOrderReference } from "@/validation/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orderReference: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardOrderRead();
  if (blocked) return blocked;
  const retryAfter = await orderRateLimit(request);
  if (retryAfter) {
    const resp = failure(429, "RATE_LIMITED", "Too many payment initiation requests. Please wait a moment and try again.");
    resp.headers.set("Retry-After", String(retryAfter));
    return resp;
  }
  const { orderReference } = await params;
  if (!validOrderReference(orderReference)) {
    return failure(404, "ORDER_NOT_FOUND", "Order not found.");
  }

  let body: { idempotencyKey?: string } = {};
  try {
    body = (await request.json()) as { idempotencyKey?: string };
  } catch {
    body = {};
  }

  const orderSessionToken = readSessionTokenHeader(request, orderSessionHeader);
  const result = await createRazorpayOrderForPayment({
    orderReference,
    guestAccessToken: orderSessionToken,
    idempotencyKey: body.idempotencyKey ?? request.headers.get("idempotency-key"),
  });
  if (!result.ok) {
    return failure(result.status, result.code, result.message);
  }
  return orderSuccess(result.checkout, 200);
}
