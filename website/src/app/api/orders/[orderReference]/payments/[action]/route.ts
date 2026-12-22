import { relayOrderRequest } from "@/lib/order-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ orderReference: string; action: string }>;
};

const ALLOWED_ACTIONS = new Set(["razorpay", "verify", "failure"]);

export async function POST(request: Request, context: RouteContext) {
  const { orderReference, action } = await context.params;
  if (!ALLOWED_ACTIONS.has(action)) {
    return new Response(
      JSON.stringify({ ok: false, error: { code: "INVALID_PAYMENT_ACTION", message: "Invalid payment action." } }),
      { status: 404, headers: { "content-type": "application/json", "cache-control": "no-store" } },
    );
  }
  return relayOrderRequest({
    request,
    method: "POST",
    backendPath: `/api/v1/orders/${encodeURIComponent(orderReference)}/payments/${action}`,
  });
}
