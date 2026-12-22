import type {
  AdminBrandDto,
  AdminInventoryItemDto,
  AdminInventoryMovementDto,
} from "@shared/admin-catalogue";
import type { Metadata } from "next";
import { InventoryView } from "@/components/catalogue/inventory-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminErrorState, AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Inventory | RV Brothers Admin",
};

export default async function AdminInventoryPage() {
  const gate = await checkAdminRoutePermission({ permissions: ["inventory.read"] });
  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  const [invRes, movRes, brandRes] = await Promise.all([
    relayAdminBackend("/api/v1/admin/catalogue/inventory?limit=25", { method: "GET", includeSession: true }),
    relayAdminBackend("/api/v1/admin/catalogue/inventory/movements?limit=30", { method: "GET", includeSession: true }),
    relayAdminBackend("/api/v1/admin/catalogue/brands?includeArchived=1", { method: "GET", includeSession: true }),
  ]);

  if (!invRes.ok || invRes.payload?.ok !== true || !invRes.payload.data) {
    return (
      <div>
        <AdminPageHeader title="Inventory Management" />
        <AdminSectionPanel>
          <AdminErrorState description="Unable to load SKU inventory." />
        </AdminSectionPanel>
      </div>
    );
  }

  const invData = invRes.payload.data as {
    items: AdminInventoryItemDto[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  };
  const movements = ((movRes.payload?.data as { items?: AdminInventoryMovementDto[] } | undefined)?.items) ?? [];
  const brands = ((brandRes.payload?.data as { items?: AdminBrandDto[] } | undefined)?.items) ?? [];

  return (
    <InventoryView
      initialItems={invData.items}
      initialPagination={invData.pagination}
      initialMovements={movements}
      brands={brands}
      canAdjust={gate.session.admin.permissions.includes("inventory.adjust")}
    />
  );
}
