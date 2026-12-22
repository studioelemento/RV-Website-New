import { NextResponse } from "next/server";
import { getTrustedClientIp } from "@/security/persistent-rate-limit";
import { verifyOrderTrackingOtp } from "@/services/orders/tracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { orderReference?: string; email?: string; otpCode?: string };
  try { body = (await request.json()) as typeof body; } catch {
    return NextResponse.json({ ok: false, error: { code: "INVALID_JSON", message: "Invalid request." } }, { status: 400 });
  }
  if (!body.orderReference?.trim() || !body.email?.trim() || !body.otpCode?.trim()) {
    return NextResponse.json({ ok: false, error: { code: "MISSING_FIELDS", message: "Order reference, email, and 6-digit code are required." } }, { status: 400 });
  }
  const res = await verifyOrderTrackingOtp({
    orderReference: body.orderReference,
    email: body.email,
    otpCode: body.otpCode,
    clientIp: getTrustedClientIp(request),
  });
  if (!res.ok) {
    return NextResponse.json({ ok: false, error: { code: res.code, message: res.message } }, { status: res.status });
  }
  return NextResponse.json(
    { ok: true, data: { order: res.order, issuedOrderToken: res.issuedOrderToken } },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}
