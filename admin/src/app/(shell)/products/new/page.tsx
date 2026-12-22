import type {
  AdminBrandDto,
  AdminCatalogueAttributeDto,
  AdminCategoryDto,
} from "@shared/admin-catalogue";
import type { Metadata } from "next";
import { ProductEditorView } from "@/components/catalogue/product-editor-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveWebsitePublicBaseUrl } from "@/lib/catalogue-media-url";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Add Product | RV Brothers Admin",
};

export default async function AdminNewProductPage() {
  const gate = await checkAdminRoutePermission({ permissions: ["products.create"] });
  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  const [brandRes, catRes, attrRes] = await Promise.all([
    relayAdminBackend("/api/v1/admin/catalogue/brands?includeArchived=1", { method: "GET", includeSession: true }),
    relayAdminBackend("/api/v1/admin/catalogue/categories?includeArchived=1", { method: "GET", includeSession: true }),
    relayAdminBackend("/api/v1/admin/catalogue/attributes", { method: "GET", includeSession: true }),
  ]);

  const brands = ((brandRes.payload?.data as { items?: AdminBrandDto[] } | undefined)?.items) ?? [];
  const categories = ((catRes.payload?.data as { items?: AdminCategoryDto[] } | undefined)?.items) ?? [];
  const attrs = ((attrRes.payload?.data as { items?: AdminCatalogueAttributeDto[] } | undefined)?.items) ?? [];

  return (
    <ProductEditorView
      initialProduct={null}
      brands={brands}
      categories={categories}
      reusableAttributes={attrs}
      permissions={gate.session.admin.permissions}
      websiteBaseUrl={resolveWebsitePublicBaseUrl()}
    />
  );
}
