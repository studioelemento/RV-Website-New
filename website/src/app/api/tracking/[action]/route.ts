import { NextResponse } from "next/server";
import { orderCookieName } from "@shared/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function backendBase(): string {
  return (process.env.BACKEND_API_URL?.trim() || "http://127.0.0.1:3001").replace(/\/+$/, "");
}

const ALLOWED: Record<string, string> = {
  "otp-request": "/api/v1/tracking/otp/request",
  "otp-verify": "/api/v1/tracking/otp/verify",
  "link-exchange": "/api/v1/tracking/link/exchange",
};

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const backendPath = ALLOWED[action];
  if (!backendPath) {
    return NextResponse.json({ ok: false, error: { code: "INVALID_ACTION", message: "Unsupported tracking action." } }, { status: 404 });
  }
  const rawBody = await request.text();
  const upstream = await fetch(`${backendBase()}${backendPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: rawBody,
    cache: "no-store",
  });
  const json = (await upstream.json().catch(() => ({ ok: false }))) as {
    ok?: boolean;
    data?: { issuedOrderToken?: string; order?: unknown; orderReference?: string; message?: string; cooldownSeconds?: number; devCapturedOtp?: string };
    error?: unknown;
  };

  if (upstream.ok && json.ok && json.data?.issuedOrderToken) {
    const token = json.data.issuedOrderToken;
    const safeData = { ...json.data };
    delete safeData.issuedOrderToken;
    const res = NextResponse.json({ ok: true, data: safeData }, { status: upstream.status, headers: { "cache-control": "no-store" } });
    res.cookies.set(orderCookieName, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 24 * 60 * 60,
    });
    return res;
  }

  return NextResponse.json(json, { status: upstream.status, headers: { "cache-control": "no-store" } });
}
