import type { AdminCatalogueAttributeDto } from "@shared/admin-catalogue";
import type { Metadata } from "next";
import { AttributesView } from "@/components/catalogue/attributes-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminErrorState, AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Attributes | RV Brothers Admin",
};

export default async function AdminAttributesPage() {
  const gate = await checkAdminRoutePermission({ permissions: ["variants.read"] });
  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  const res = await relayAdminBackend("/api/v1/admin/catalogue/attributes?includeArchived=1", {
    method: "GET",
    includeSession: true,
  });

  if (!res.ok || res.payload?.ok !== true) {
    return (
      <div>
        <AdminPageHeader title="Product Attributes" />
        <AdminSectionPanel>
          <AdminErrorState description="Unable to load product attributes." />
        </AdminSectionPanel>
      </div>
    );
  }

  const items = ((res.payload.data as { items?: AdminCatalogueAttributeDto[] } | undefined)?.items) ?? [];
  return (
    <AttributesView
      initialItems={items}
      canManage={gate.session.admin.permissions.includes("variants.manage")}
    />
  );
}
