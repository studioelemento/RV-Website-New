import type { AdminReviewListResponseDto } from "@shared/admin-reviews";
import type { Metadata } from "next";
import { ReviewsManagementView } from "@/components/reviews/reviews-management-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { AdminErrorState, AdminPageHeader, AdminSectionPanel } from "@/components/ui";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { relayAdminBackend } from "@/lib/backend-relay";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reviews | RV Brothers Admin",
};

type SearchParams = Promise<{
  search?: string;
  status?: string;
  productId?: string;
  rating?: string;
  source?: string;
  fromDate?: string;
  toDate?: string;
  sort?: string;
  page?: string;
  limit?: string;
  fixturePreview?: string;
}>;

export default async function ReviewsPage({ searchParams }: { searchParams: SearchParams }) {
  const gate = await checkAdminRoutePermission({ permissions: ["reviews.read"] });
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
  if (sp.status) qs.set("status", sp.status);
  if (sp.productId) qs.set("productId", sp.productId);
  if (sp.rating) qs.set("rating", sp.rating);
  if (sp.source) qs.set("source", sp.source);
  if (sp.fromDate) qs.set("fromDate", sp.fromDate);
  if (sp.toDate) qs.set("toDate", sp.toDate);
  if (sp.sort) qs.set("sort", sp.sort);
  if (includeFixtures) qs.set("fixturePreview", "1");
  qs.set("page", String(page));
  qs.set("limit", String(limit));

  const res = await relayAdminBackend(`/api/v1/admin/reviews?${qs.toString()}`, {
    method: "GET",
    includeSession: true,
  });

  if (!res.ok || res.payload?.ok !== true || !res.payload.data) {
    return (
      <>
        <AdminPageHeader
          title="Product Reviews"
          description="Moderate customer reviews and publish official RV Brothers responses."
          breadcrumbs={[{ label: "Reviews" }]}
        />
        <AdminSectionPanel>
          <AdminErrorState
            description={
              typeof (res.payload?.error as { message?: string } | undefined)?.message === "string"
                ? (res.payload.error as { message: string }).message
                : "Could not load reviews from backend."
            }
          />
        </AdminSectionPanel>
      </>
    );
  }

  const canModerate = gate.session.admin.permissions.includes("reviews.moderate");

  return (
    <ReviewsManagementView
      initialData={res.payload.data as AdminReviewListResponseDto}
      canModerate={canModerate}
      includeFixtures={includeFixtures}
      initialQuery={{
        search: sp.search ?? "",
        status: sp.status ?? "",
        productId: sp.productId ?? "",
        rating: sp.rating ?? "",
        source: sp.source ?? "",
        fromDate: sp.fromDate ?? "",
        toDate: sp.toDate ?? "",
        sort: sp.sort ?? "newest",
        page,
        limit,
      }}
    />
  );
}
