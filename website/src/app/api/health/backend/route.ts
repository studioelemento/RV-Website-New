import { backendIsReachable } from "@/lib/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (process.env.NODE_ENV !== "development") {
    return Response.json({ ok: false }, { status: 404, headers });
  }

  const ok = await backendIsReachable();
  return Response.json({ ok }, { status: ok ? 200 : 503, headers });
}
