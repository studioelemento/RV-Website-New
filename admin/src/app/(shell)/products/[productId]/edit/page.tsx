import type {
  AdminBrandDto,
  AdminCatalogueAttributeDto,
  AdminCategoryDto,
  AdminProductDetailDto,
} from "@shared/admin-catalogue";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductEditorView } from "@/components/catalogue/product-editor-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminErrorState, AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveWebsitePublicBaseUrl } from "@/lib/catalogue-media-url";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Edit Product | RV Brothers Admin",
};

type Params = { params: Promise<{ productId: string }> };

export default async function AdminEditProductPage({ params }: Params) {
  const gate = await checkAdminRoutePermission({ permissions: ["products.read"] });
  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  const { productId } = await params;

  const [prodRes, brandRes, catRes, attrRes] = await Promise.all([
    relayAdminBackend(`/api/v1/admin/catalogue/products/${encodeURIComponent(productId)}`, {
      method: "GET",
      includeSession: true,
    }),
    relayAdminBackend("/api/v1/admin/catalogue/brands?includeArchived=1", { method: "GET", includeSession: true }),
    relayAdminBackend("/api/v1/admin/catalogue/categories?includeArchived=1", { method: "GET", includeSession: true }),
    relayAdminBackend("/api/v1/admin/catalogue/attributes", { method: "GET", includeSession: true }),
  ]);

  if (prodRes.status === 404) {
    notFound();
  }

  const product = (prodRes.payload?.data as { product?: AdminProductDetailDto } | undefined)?.product;
  if (!prodRes.ok || prodRes.payload?.ok !== true || !product) {
    return (
      <div>
        <AdminPageHeader title="Edit Product" description="Product editor" />
        <AdminSectionPanel>
          <AdminErrorState
            description={
              (prodRes.payload?.error as { message?: string } | undefined)?.message ||
              "Could not load product from backend."
            }
          />
        </AdminSectionPanel>
      </div>
    );
  }

  const brands = ((brandRes.payload?.data as { items?: AdminBrandDto[] } | undefined)?.items) ?? [];
  const categories = ((catRes.payload?.data as { items?: AdminCategoryDto[] } | undefined)?.items) ?? [];
  const attrs = ((attrRes.payload?.data as { items?: AdminCatalogueAttributeDto[] } | undefined)?.items) ?? [];

  return (
    <ProductEditorView
      initialProduct={product}
      brands={brands}
      categories={categories}
      reusableAttributes={attrs}
      permissions={gate.session.admin.permissions}
      websiteBaseUrl={resolveWebsitePublicBaseUrl()}
    />
  );
}
