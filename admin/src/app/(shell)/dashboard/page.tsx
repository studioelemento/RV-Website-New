import type { AdminDashboardPayloadDto } from "@shared/admin-dashboard";
import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminErrorState, AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard | RV Brothers Admin",
};

type SearchParams = Promise<{ fixturePreview?: string }>;

function resolveProductThumbnail(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("/")) {
    const base = (process.env.WEBSITE_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
    return `${base}${url}`;
  }
  return url;
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const gate = await checkAdminRoutePermission({ permissions: ["dashboard.read"] });
  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  const params = await searchParams;
  const fixturePreview =
    process.env.NODE_ENV === "development" && params.fixturePreview === "1";
  const suffix = fixturePreview ? "?preset=30d&fixtureScope=isolated_preview" : "?preset=30d";

  const res = await relayAdminBackend(`/api/v1/admin/dashboard${suffix}`, {
    method: "GET",
    includeSession: true,
  });

  if (!res.ok || res.payload?.ok !== true || !res.payload.data) {
    return (
      <div>
        <AdminPageHeader
          title="Dashboard"
          description="Live analytics and operational metrics."
        />
        <AdminSectionPanel>
          <AdminErrorState
            title="Dashboard data unavailable"
            description="Unable to load reporting data from the backend service. Please refresh or check backend connectivity."
          />
        </AdminSectionPanel>
      </div>
    );
  }

  const data = res.payload.data as AdminDashboardPayloadDto;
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

  return <DashboardView initialData={data} />;
}
