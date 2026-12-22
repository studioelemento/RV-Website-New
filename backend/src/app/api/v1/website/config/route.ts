import { NextResponse } from "next/server";
import { getPublicWebsiteConfig } from "@/services/settings/website-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getPublicWebsiteConfig();
  return NextResponse.json(
    { ok: true, settings },
    { status: 200, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } },
  );
}
