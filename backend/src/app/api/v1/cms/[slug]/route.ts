import { NextResponse } from "next/server";
import { getPublicPublishedCmsPage } from "@/services/cms/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: Params) {
  const { slug } = await context.params;
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) {
    return NextResponse.json({ ok: false, error: { code: "INVALID_SLUG", message: "Invalid CMS page slug." } }, { status: 400 });
  }
  const page = await getPublicPublishedCmsPage(slug);
  if (!page) {
    return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "Published CMS page not found." } }, { status: 404 });
  }
  return NextResponse.json(
    { ok: true, page },
    {
      status: 200,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    },
  );
}
