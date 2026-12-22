import type { Metadata } from "next";
import { WebsiteSettingsView } from "@/components/settings/website-settings-view";
import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Website Settings | RV Brothers Admin" };

export default async function SettingsGeneralPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["corporate.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  const canEdit = guard.session.admin.permissions.includes("corporate.update");
  return <WebsiteSettingsView canEdit={canEdit} />;
}
