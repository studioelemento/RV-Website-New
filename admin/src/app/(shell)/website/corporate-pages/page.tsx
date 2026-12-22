import type { Metadata } from "next";
import { CmsPageEditorView } from "@/components/cms/cms-page-editor";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Corporate Pages | RV Brothers Admin" };

export default async function WebsiteCorporatePagesPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["corporate.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const canEdit = guard.session.admin.permissions.includes("corporate.update");
  const websiteUrl = (process.env.WEBSITE_URL?.trim() || "http://127.0.0.1:3000").replace(/\/+$/, "");
  return <CmsPageEditorView mode="corporate" canEdit={canEdit} websiteUrl={websiteUrl} />;
}
