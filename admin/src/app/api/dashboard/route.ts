import type { AdminDashboardPayloadDto } from "@shared/admin-dashboard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { adminNoStoreJson, ensureAdminRelayEnabled } from "@/lib/relay-route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function websiteOrigin(): string {
  return (process.env.WEBSITE_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}

function resolveProductThumbnail(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("/")) {
    return `${websiteOrigin()}${url}`;
  }
  return url;
}

export async function GET(request: Request) {
  const disabled = ensureAdminRelayEnabled();
  if (disabled) return disabled;

  const incoming = new URL(request.url);
  const query = new URLSearchParams();
  for (const key of ["preset", "from", "to", "fixtureScope"]) {
    const val = incoming.searchParams.get(key);
    if (val) query.set(key, val);
  }
  const suffix = query.toString() ? `?${query.toString()}` : "";

  const relayed = await relayAdminBackend(`/api/v1/admin/dashboard${suffix}`, {
    method: "GET",
    includeSession: true,
  });

  if (relayed.ok && relayed.payload?.ok === true && relayed.payload.data) {
    const data = relayed.payload.data as AdminDashboardPayloadDto;
    if (data.topProducts) {
      data.topProducts.byUnits = data.topProducts.byUnits.map((item) => ({
        ...item,
        thumbnailUrl: resolveProductThumbnail(item.thumbnailUrl),
      }));
      data.topProducts.byRevenue = data.topProducts.byRevenue.map((item) => ({
        ...item,
        thumbnailUrl: resolveProductThumbnail(item.thumbnailUrl),
      }));
    }
  }

  return adminNoStoreJson(relayed.payload, relayed.status);
}
