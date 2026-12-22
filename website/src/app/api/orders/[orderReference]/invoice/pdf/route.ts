import { cookies } from "next/headers";
import { orderCookieName, orderSessionHeader } from "@shared/orders";
import { orderFunctionalityEnabled } from "@/lib/cart-preview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ orderReference: string }> }) {
  if (!orderFunctionalityEnabled()) {
    return new Response(JSON.stringify({ ok: false, error: { code: "NOT_FOUND", message: "Not found." } }), {
      status: 404,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  const { orderReference } = await context.params;
  const cookieStore = await cookies();
  const token = cookieStore.get(orderCookieName)?.value;
  const backendBase = process.env.API_BASE_URL?.trim() || "http://127.0.0.1:3001";
  const headers: Record<string, string> = {};
  if (token) headers[orderSessionHeader] = token;

  try {
    const res = await fetch(`${backendBase}/api/v1/orders/${encodeURIComponent(orderReference)}/invoice/pdf`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const text = await res.text();
      return new Response(text, {
        status: res.status,
        headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
      });
    }
    const bytes = await res.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": res.headers.get("content-disposition") || "attachment",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false, error: { code: "UNAVAILABLE", message: "Invoice service unavailable." } }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
    });
  }
}
