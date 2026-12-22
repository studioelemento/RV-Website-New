import { AdminAccessDeniedPanel } from "@/components/shell/module-foundation-view";
import { IntegrationsView } from "@/components/settings/integrations-view";
import { checkAdminRoutePermission } from "@/lib/admin-auth-guard";
import { resolveFirstAccessibleAdminRoute } from "@/lib/navigation";

export const dynamic = "force-dynamic";

export default async function IntegrationsSettingsPage() {
  const guard = await checkAdminRoutePermission({ permissions: ["integrations.read"] });
  if (!guard.allowed) {
    return <AdminAccessDeniedPanel returnHref={resolveFirstAccessibleAdminRoute(guard.session.admin)} />;
  }
  return <IntegrationsView />;
}
