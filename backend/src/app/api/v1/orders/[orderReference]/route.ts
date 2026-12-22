import { orderSessionHeader } from "@shared/orders";
import { guardOrderRead, orderSuccess } from "@/http/orders";
import { failure } from "@/http/responses";
import { readSessionTokenHeader } from "@/security/cart-session";
import { getProtectedGuestOrder } from "@/services/orders/orders";
import { getRazorpayCheckoutReadiness } from "@/services/payments/razorpay";
import { validOrderReference } from "@/validation/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ orderReference: string }> };

export async function GET(request: Request, { params }: Params) {
  const blocked = guardOrderRead();
  if (blocked) return blocked;

  const { orderReference } = await params;
  if (!validOrderReference(orderReference)) {
    return failure(404, "ORDER_NOT_FOUND", "Order not found.");
  }

  try {
    const orderSessionToken = readSessionTokenHeader(request, orderSessionHeader);
    const result = await getProtectedGuestOrder(orderReference, orderSessionToken);
    if (result.kind === "found") {
      const readiness = await getRazorpayCheckoutReadiness();
      return orderSuccess(
        {
          order: {
            ...result.order,
            paymentLiveEnabled: readiness.ready,
            paymentIntegrationMode: readiness.mode,
            paymentReadinessReason: readiness.reason,
          },
        },
        200,
      );
    }
    if (result.kind === "unauthorized") {
      return failure(403, "ORDER_ACCESS_DENIED", "Valid guest session credentials are required to view this order.");
    }
    return failure(404, "ORDER_NOT_FOUND", "Order not found.");
  } catch {
    return failure(503, "ORDER_UNAVAILABLE", "Unable to retrieve order details right now.");
  }
}
