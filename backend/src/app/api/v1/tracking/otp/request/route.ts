import { NextResponse } from "next/server";
import { getTrustedClientIp } from "@/security/persistent-rate-limit";
import { requestOrderTrackingOtp } from "@/services/orders/tracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { orderReference?: string; email?: string };
  try { body = (await request.json()) as typeof body; } catch {
    return NextResponse.json({ ok: false, error: { code: "INVALID_JSON", message: "Invalid request." } }, { status: 400 });
  }
  if (!body.orderReference?.trim() || !body.email?.trim()) {
    return NextResponse.json({ ok: false, error: { code: "MISSING_FIELDS", message: "Order reference and email address are required." } }, { status: 400 });
  }
  const res = await requestOrderTrackingOtp({
    orderReference: body.orderReference,
    email: body.email,
    clientIp: getTrustedClientIp(request),
  });
  if (!res.ok) {
    return NextResponse.json({ ok: false, error: { code: res.code, message: res.message } }, { status: res.status });
  }
  return NextResponse.json({ ok: true, data: res }, { status: 200, headers: { "cache-control": "no-store" } });
}
