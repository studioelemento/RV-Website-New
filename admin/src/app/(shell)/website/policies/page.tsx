import type { Metadata } from "next";
import { PoliciesManagementView } from "@/components/cms/policies-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Website Policies | RV Brothers Admin" };

export default async function WebsitePoliciesPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["policies.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const perms = guard.session.admin.permissions;
  return (
    <PoliciesManagementView
      canEdit={perms.includes("policies.update")}
      canPublish={perms.includes("policies.publish")}
    />
  );
}
