import { NextResponse } from "next/server";
import { processRazorpayWebhook } from "@/services/payments/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("x-razorpay-signature");
  const eventIdHeader = request.headers.get("x-razorpay-event-id");
  const result = await processRazorpayWebhook({
    mode: "LIVE",
    rawBody,
    signatureHeader,
    eventIdHeader,
  });
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: { code: result.code, message: result.message } },
      { status: result.status },
    );
  }
  return NextResponse.json({ ok: true, data: result }, { status: 200 });
}
