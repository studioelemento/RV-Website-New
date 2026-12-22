import { relayOrderRequest } from "@/lib/order-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return relayOrderRequest({
    request,
    method: "POST",
    backendPath: "/api/v1/orders",
  });
}
