import type { AdminBrandDto, AdminCategoryDto, AdminProductListResponseDto } from "@shared/admin-catalogue";
import type { Metadata } from "next";
import { ProductsListView } from "@/components/catalogue/products-list-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminErrorState, AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveWebsitePublicBaseUrl } from "@/lib/catalogue-media-url";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Products | RV Brothers Admin",
};

type SearchParams = Promise<{
  search?: string;
  brandId?: string;
  categoryId?: string;
  type?: string;
  publication?: string;
  purchaseEnabled?: string;
  stockStatus?: string;
  sort?: string;
  page?: string;
  limit?: string;
}>;

export default async function AdminProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const gate = await checkAdminRoutePermission({ permissions: ["products.read"] });
  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || "1") || 1);
  const limit = Math.min(50, Math.max(1, Number(sp.limit || "15") || 15));

  const qs = new URLSearchParams();
  if (sp.search) qs.set("search", sp.search);
  if (sp.brandId) qs.set("brandId", sp.brandId);
  if (sp.categoryId) qs.set("categoryId", sp.categoryId);
  if (sp.type) qs.set("type", sp.type);
  if (sp.publication) qs.set("publication", sp.publication);
  if (sp.purchaseEnabled) qs.set("purchaseEnabled", sp.purchaseEnabled);
  if (sp.stockStatus) qs.set("stockStatus", sp.stockStatus);
  if (sp.sort) qs.set("sort", sp.sort);
  qs.set("page", String(page));
  qs.set("limit", String(limit));

  const [prodRes, brandRes, catRes] = await Promise.all([
    relayAdminBackend(`/api/v1/admin/catalogue/products?${qs.toString()}`, { method: "GET", includeSession: true }),
    relayAdminBackend("/api/v1/admin/catalogue/brands?includeArchived=1", { method: "GET", includeSession: true }),
    relayAdminBackend("/api/v1/admin/catalogue/categories?includeArchived=1", { method: "GET", includeSession: true }),
  ]);

  if (!prodRes.ok || prodRes.payload?.ok !== true || !prodRes.payload.data) {
    return (
      <div>
        <AdminPageHeader title="Products" description="Manage RV Brothers product catalogue entries." />
        <AdminSectionPanel>
          <AdminErrorState
            description={
              (prodRes.payload?.error as { message?: string } | undefined)?.message ||
              "Unable to load product catalogue from backend."
            }
          />
        </AdminSectionPanel>
      </div>
    );
  }

  const brands = ((brandRes.payload?.data as { items?: AdminBrandDto[] } | undefined)?.items) ?? [];
  const categories = ((catRes.payload?.data as { items?: AdminCategoryDto[] } | undefined)?.items) ?? [];
  const perms = gate.session.admin.permissions;

  return (
    <ProductsListView
      initialData={prodRes.payload.data as AdminProductListResponseDto}
      brands={brands}
      categories={categories}
      canCreate={perms.includes("products.create")}
      canUpdate={perms.includes("products.update")}
      canPublish={perms.includes("products.publish")}
      websiteBaseUrl={resolveWebsitePublicBaseUrl()}
      initialQuery={{
        search: sp.search ?? "",
        brandId: sp.brandId ?? "",
        categoryId: sp.categoryId ?? "",
        type: sp.type ?? "",
        publication: sp.publication ?? "",
        purchaseEnabled: sp.purchaseEnabled ?? "",
        stockStatus: sp.stockStatus ?? "",
        sort: sp.sort ?? "updated_desc",
        page,
        limit,
      }}
    />
  );
}
