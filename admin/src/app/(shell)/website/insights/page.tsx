import type { Metadata } from "next";
import { ArticlesManagementView } from "@/components/cms/articles-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Insights & Articles | RV Brothers Admin" };

export default async function WebsiteInsightsPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["articles.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const perms = guard.session.admin.permissions;
  return (
    <ArticlesManagementView
      canEdit={perms.includes("articles.update")}
      canPublish={perms.includes("articles.publish")}
    />
  );
}
