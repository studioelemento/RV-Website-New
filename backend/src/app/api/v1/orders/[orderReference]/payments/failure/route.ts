import { orderSessionHeader } from "@shared/orders";
import { guardOrderRead, orderSuccess } from "@/http/orders";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { recordRazorpayCheckoutFailure } from "@/services/payments/razorpay";
import { validOrderReference } from "@/validation/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orderReference: string }> };

export async function POST(request: Request, { params }: Params) {
  const blocked = guardOrderRead();
  if (blocked) return blocked;
  const { orderReference } = await params;
  if (!validOrderReference(orderReference)) {
    return failure(404, "ORDER_NOT_FOUND", "Order not found.");
  }

  let body: { razorpay_order_id?: string; reason?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return failure(400, "INVALID_JSON", "Invalid request payload.");
  }
  if (!body.razorpay_order_id) {
    return failure(400, "MISSING_ORDER_ID", "razorpay_order_id is required.");
  }

  const orderSessionToken = readSessionTokenHeader(request, orderSessionHeader);
  const result = await recordRazorpayCheckoutFailure({
    orderReference,
    guestAccessToken: orderSessionToken,
    razorpayOrderId: body.razorpay_order_id,
    reason: body.reason,
  });
  if (!result.ok) {
    return failure(result.status, result.code, result.message);
  }
  return orderSuccess(result, 200);
}
