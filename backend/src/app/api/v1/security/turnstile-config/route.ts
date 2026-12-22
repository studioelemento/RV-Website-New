import { NextResponse } from "next/server";
import { resolveTurnstileRuntimeConfig } from "@/services/integrations/turnstile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = await resolveTurnstileRuntimeConfig().catch(() => ({ ok: false as const, code: "DECRYPTION_ERROR" as const }));
  if (!cfg.ok) {
    return NextResponse.json({ ok: true, data: { enabled: false, siteKey: null, enabledForms: [] } }, { status: 200 });
  }
  return NextResponse.json(
    { ok: true, data: { enabled: cfg.enabled, siteKey: cfg.siteKey, enabledForms: cfg.enabledForms, mode: cfg.mode } },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}
