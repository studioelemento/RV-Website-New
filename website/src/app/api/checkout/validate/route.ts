import { relayCheckoutRequest } from "@/lib/checkout-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return relayCheckoutRequest({
    request,
    method: "POST",
    backendPath: "/api/v1/checkout/validate",
  });
}
