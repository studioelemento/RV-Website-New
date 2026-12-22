import { NextResponse } from "next/server";
import { getCmsPreviewByToken } from "@/services/cms/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

export async function GET(_request: Request, context: Params) {
  const { token } = await context.params;
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(token)) {
    return NextResponse.json({ ok: false, error: { code: "INVALID_TOKEN", message: "Invalid preview token." } }, { status: 400 });
  }
  const preview = await getCmsPreviewByToken(token);
  if (!preview) {
    return NextResponse.json(
      { ok: false, error: { code: "PREVIEW_EXPIRED", message: "Preview link has expired or is invalid." } },
      { status: 404, headers: { "X-Robots-Tag": "noindex, nofollow, noarchive" } },
    );
  }
  return NextResponse.json(
    { ok: true, page: preview },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
