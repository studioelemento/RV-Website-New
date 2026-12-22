import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const pathParam = request.nextUrl.searchParams.get("path")?.trim() ?? "";
  if (!/^\/(?:products|home|businesses)\/[a-z0-9][a-z0-9./_-]*$/i.test(pathParam) || pathParam.includes("..")) {
    return new NextResponse("Not found", { status: 404 });
  }
  const websiteBase = (process.env.WEBSITE_URL?.trim() || "http://127.0.0.1:3000").replace(/\/+$/, "");

  try {
    const res = await fetch(new URL(pathParam, websiteBase), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      return new NextResponse("Not found", { status: res.status });
    }
    const buf = await res.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": res.headers.get("content-type") || "image/png",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Image unavailable", { status: 503 });
  }
}
