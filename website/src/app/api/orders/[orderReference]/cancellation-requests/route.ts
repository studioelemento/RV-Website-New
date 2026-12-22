import { relayOrderRequest } from "@/lib/order-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ orderReference: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { orderReference } = await context.params;
  return relayOrderRequest({
    request,
    method: "POST",
    backendPath: `/api/v1/orders/${encodeURIComponent(orderReference)}/cancellation-requests`,
  });
}
