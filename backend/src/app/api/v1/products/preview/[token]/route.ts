import { NextResponse } from "next/server";
import { getProductPreviewByToken } from "@/services/admin/catalogue-products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

function privateNoStoreError(status: number, code: string, message: string) {
  return NextResponse.json(
    { ok: false, error: { code, message } },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}

export async function GET(request: Request, { params }: Params) {
  const { token } = await params;
  // Require capability token (64-char hex cryptographic token stored hashed in AdminPreviewSnapshot with 10m TTL)
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    return privateNoStoreError(404, "NOT_FOUND", "Preview not found or expired.");
  }
  const url = new URL(request.url);
  if (url.search) {
    return privateNoStoreError(404, "NOT_FOUND", "Preview not found or expired.");
  }

  const preview = await getProductPreviewByToken(token);
  if (!preview) {
    return privateNoStoreError(404, "PREVIEW_EXPIRED", "Product preview link has expired or been revoked.");
  }

  return NextResponse.json(
    { ok: true, data: preview },
    {
      status: 200,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}
