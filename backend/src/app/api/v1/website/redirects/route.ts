import { NextResponse } from "next/server";
import { listUrlRedirects } from "@/services/settings/website-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const all = await listUrlRedirects();
  const active = all
    .filter((r) => r.isActive)
    .map((r) => ({ sourcePath: r.sourcePath, targetPath: r.targetPath, statusCode: r.statusCode }));
  return NextResponse.json(
    { ok: true, redirects: active },
    { status: 200, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } },
  );
}
