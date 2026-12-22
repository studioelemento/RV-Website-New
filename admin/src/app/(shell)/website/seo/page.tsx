import type { Metadata } from "next";
import { SeoManagementView } from "@/components/seo/seo-management-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "SEO Settings | RV Brothers Admin" };

export default async function WebsiteSeoPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["seo.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const canEdit = guard.session.admin.permissions.includes("seo.configure");
  return <SeoManagementView canEdit={canEdit} />;
}
