import type { AdminBrandDto } from "@shared/admin-catalogue";
import type { Metadata } from "next";
import { BrandsView } from "@/components/catalogue/brands-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminErrorState, AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Brands | RV Brothers Admin",
};

export default async function AdminBrandsPage() {
  const gate = await checkAdminRoutePermission({ permissions: ["brands.read"] });
  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  const res = await relayAdminBackend("/api/v1/admin/catalogue/brands?includeArchived=1", {
    method: "GET",
    includeSession: true,
  });

  if (!res.ok || res.payload?.ok !== true) {
    return (
      <div>
        <AdminPageHeader title="Brands" />
        <AdminSectionPanel>
          <AdminErrorState description="Unable to load brands." />
        </AdminSectionPanel>
      </div>
    );
  }

  const items = ((res.payload.data as { items?: AdminBrandDto[] } | undefined)?.items) ?? [];
  return (
    <BrandsView
      initialItems={items}
      canManage={gate.session.admin.permissions.includes("brands.manage")}
      canUploadMedia={gate.session.admin.permissions.includes("media.manage")}
    />
  );
}
