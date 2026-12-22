import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { adminSessionCookieName, adminSessionHeader } from "@shared/admin";
import { backendBaseUrl } from "@/lib/backend-relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { key } = await params;
  if (!/^[a-z0-9][a-z0-9._-]{2,180}$/i.test(key) || key.includes("..")) {
    return new NextResponse("Not found", { status: 404 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(adminSessionCookieName)?.value;
  const headers: Record<string, string> = {};
  if (token) {
    headers[adminSessionHeader] = token;
  }

  try {
    const res = await fetch(new URL(`/api/v1/media/catalogue/${encodeURIComponent(key)}`, backendBaseUrl()), {
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return new NextResponse("Not found", {
        status: res.status,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    const buf = await res.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": res.headers.get("content-type") || "application/octet-stream",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Media service unavailable", { status: 503 });
  }
}
