import { relayCheckoutRequest } from "@/lib/checkout-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  return relayCheckoutRequest({
    request,
    method: "PATCH",
    backendPath: "/api/v1/checkout/details",
  });
}
