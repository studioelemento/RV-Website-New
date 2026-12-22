import { relayCheckoutRequest } from "@/lib/checkout-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return relayCheckoutRequest({
    request,
    method: "GET",
    backendPath: "/api/v1/checkout",
  });
}
