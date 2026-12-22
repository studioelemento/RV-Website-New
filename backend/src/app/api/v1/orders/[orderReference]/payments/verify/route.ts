import { orderSessionHeader } from "@shared/orders";
import { guardOrderRead, orderSuccess } from "@/http/orders";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { orderRateLimit } from "@/security/order-rate-limit";
import { verifyRazorpayCheckoutSignature } from "@/services/payments/razorpay";
import { validOrderReference } from "@/validation/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orderReference: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardOrderRead();
  if (blocked) return blocked;
  const retryAfter = await orderRateLimit(request);
  if (retryAfter) {
    const resp = failure(429, "RATE_LIMITED", "Too many payment verification requests. Please wait a moment and try again.");
    resp.headers.set("Retry-After", String(retryAfter));
    return resp;
  }
  const { orderReference } = await params;
  if (!validOrderReference(orderReference)) {
    return failure(404, "ORDER_NOT_FOUND", "Order not found.");
  }

  let body: { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return failure(400, "INVALID_JSON", "Invalid request payload.");
  }
  if (!body.razorpay_order_id || !body.razorpay_payment_id || !body.razorpay_signature) {
    return failure(400, "MISSING_SIGNATURE_FIELDS", "razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.");
  }

  const orderSessionToken = readSessionTokenHeader(request, orderSessionHeader);
  const result = await verifyRazorpayCheckoutSignature({
    orderReference,
    guestAccessToken: orderSessionToken,
    razorpayOrderId: body.razorpay_order_id,
    razorpayPaymentId: body.razorpay_payment_id,
    razorpaySignature: body.razorpay_signature,
  });
  if (!result.ok) {
    return failure(result.status, result.code, result.message);
  }
  return orderSuccess(result, 200);
}
