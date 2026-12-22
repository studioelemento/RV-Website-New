import type { AdminCategoryDto } from "@shared/admin-catalogue";
import type { Metadata } from "next";
import { CategoriesView } from "@/components/catalogue/categories-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminErrorState, AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Categories | RV Brothers Admin",
};

export default async function AdminCategoriesPage() {
  const gate = await checkAdminRoutePermission({ permissions: ["categories.read"] });
  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  const res = await relayAdminBackend("/api/v1/admin/catalogue/categories?includeArchived=1", {
    method: "GET",
    includeSession: true,
  });

  if (!res.ok || res.payload?.ok !== true) {
    return (
      <div>
        <AdminPageHeader title="Categories" />
        <AdminSectionPanel>
          <AdminErrorState description="Unable to load categories." />
        </AdminSectionPanel>
      </div>
    );
  }

  const items = ((res.payload.data as { items?: AdminCategoryDto[] } | undefined)?.items) ?? [];
  return (
    <CategoriesView
      initialItems={items}
      canManage={gate.session.admin.permissions.includes("categories.manage")}
    />
  );
}
