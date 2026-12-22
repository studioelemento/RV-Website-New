import type { AdminCouponListResponseDto } from "@shared/admin-coupons";
import type { Metadata } from "next";
import { CouponsManagementView } from "@/components/coupons/coupons-management-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminErrorState, AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Coupons | RV Brothers Admin",
};

type SearchParams = Promise<{
  search?: string;
  discountType?: string;
  status?: string;
  validFrom?: string;
  validTo?: string;
  sort?: string;
  page?: string;
  limit?: string;
  fixturePreview?: string;
}>;

export default async function CouponsPage({ searchParams }: { searchParams: SearchParams }) {
  const gate = await checkAdminRoutePermission({ permissions: ["coupons.read"] });
  if (!gate.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(gate.session.admin)} />;
  }

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page || "1") || 1);
  const limit = Math.min(50, Math.max(1, Number(sp.limit || "15") || 15));
  const includeFixtures =
    sp.fixturePreview === "1" && process.env.NODE_ENV !== "production";

  const qs = new URLSearchParams();
  if (sp.search) qs.set("search", sp.search);
  if (sp.discountType) qs.set("discountType", sp.discountType);
  if (sp.status) qs.set("status", sp.status);
  if (sp.validFrom) qs.set("validFrom", sp.validFrom);
  if (sp.validTo) qs.set("validTo", sp.validTo);
  if (sp.sort) qs.set("sort", sp.sort);
  if (includeFixtures) qs.set("fixturePreview", "1");
  qs.set("page", String(page));
  qs.set("limit", String(limit));

  const res = await relayAdminBackend(`/api/v1/admin/coupons?${qs.toString()}`, {
    method: "GET",
    includeSession: true,
  });

  if (!res.ok || res.payload?.ok !== true || !res.payload.data) {
    return (
      <>
        <AdminPageHeader
          title="Discount Coupons"
          description="Create and manage fixed INR and percentage merchandise coupons."
          breadcrumbs={[{ label: "Coupons" }]}
        />
        <AdminSectionPanel>
          <AdminErrorState
            description={
              typeof (res.payload?.error as { message?: string } | undefined)?.message === "string"
                ? (res.payload.error as { message: string }).message
                : "Could not load coupons from backend."
            }
          />
        </AdminSectionPanel>
      </>
    );
  }

  const canManage = gate.session.admin.permissions.includes("coupons.manage");

  return (
    <CouponsManagementView
      initialData={res.payload.data as AdminCouponListResponseDto}
      canManage={canManage}
      includeFixtures={includeFixtures}
      initialQuery={{
        search: sp.search ?? "",
        discountType: sp.discountType ?? "",
        status: sp.status ?? "",
        validFrom: sp.validFrom ?? "",
        validTo: sp.validTo ?? "",
        sort: sp.sort ?? "newest",
        page,
        limit,
      }}
    />
  );
}
