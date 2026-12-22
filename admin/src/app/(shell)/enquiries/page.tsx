import type { Metadata } from "next";
import { EnquiriesManagementView } from "@/components/cms/enquiries-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business Enquiries | RV Brothers Admin" };

export default async function EnquiriesPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["enquiries.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const canManage = guard.session.admin.permissions.includes("enquiries.manage");
  return <EnquiriesManagementView canManage={canManage} />;
}
